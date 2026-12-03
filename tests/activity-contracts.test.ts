import { describe, expect, it } from 'vitest';
import * as q from '../src/rational';
import { validateDocument, type MeasurementAnchors } from '../src/domain';
import { createHistory, executeCommand, executeCommands, previewCommand, undo, redo, type Command } from '../src/editor';
import { newActivityRun, addSample, type Resistance } from '../src/activity';
import { analyze } from '../src/app/analyze';
import { createOhmCircuit, ohmPolicy, slotCommands } from '../src/app/activities/ohm-circuit';
import { captureOhmSample, validAnchors } from '../src/app/activities/observation';
import { activeRunKey, activityRunKey, loadActivity, parseActivityRun, saveActivity } from '../src/app/activities/storage';

function assemble(resistance: Resistance = 10, reverse = false) {
  let history = createHistory(createOhmCircuit());
  for (const slot of reverse ? ['resistor', 'source'] as const : ['source', 'resistor'] as const) {
    const result = executeCommands(history, slotCommands(slot, resistance, history.present.components.map(c => c.label)), ohmPolicy(null, false));
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    history = result.history;
  }
  return history;
}
const anchors: MeasurementAnchors = {
  red: { kind: 'endpoint', id: 'resistor.a', endpointKind: 'terminal' },
  black: { kind: 'endpoint', id: 'resistor.b', endpointKind: 'terminal' },
  current: { kind: 'component', id: 'resistor' },
};
function atVoltage(voltage: number, resistance: Resistance = 10) {
  const result = executeCommand(assemble(resistance), { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(voltage) } }, ohmPolicy(resistance, true));
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.history.present;
}
function captured(voltage = 1) {
  const document = atVoltage(voltage);
  const capture = captureOhmSample(document, analyze(document), anchors, `point-${voltage}`, '2026-12-03T12:00:00.000Z');
  if (!capture.ok) throw new Error(capture.reason);
  return { document, sample: capture.sample };
}
function storedRun() {
  const { document, sample } = captured(5);
  return addSample({ ...newActivityRun('acceptance-run', document), resistance: 10, stage: 'experiment', anchors }, sample);
}
function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

describe('activity assembly and enforced electrical scope', () => {
  it('preserves saved legacy names and measurements without permitting arbitrary label changes', () => {
    const run = storedRun();
    for (const doc of [run.document, ...run.samples.map(s => s.documentSnapshot)]) {
      for (const component of doc.components) component.label = component.label.replace('_', '');
    }
    expect(parseActivityRun(JSON.stringify(run))).toEqual(run);
    const history = createHistory(run.document);
    expect(executeCommand(history, { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(10) } }, ohmPolicy(10, true)).ok).toBe(true);
    run.document.components[0].label = 'unexpected';
    expect(parseActivityRun(JSON.stringify(run))).toBeNull();
  });
  it('enforces the first-measurement range for commands, batches and history while retaining an older unfinished document', () => {
    const history = assemble(20), policy = ohmPolicy(20, true, history.present);
    for (const voltage of [0, 3, 5]) expect(executeCommand(history, { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(voltage) } }, policy).ok).toBe(true);
    for (const voltage of [-1, 6, 20]) expect(executeCommand(history, { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(voltage) } }, policy).ok).toBe(false);
    expect(executeCommands(history, [
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(10) } },
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(5) } },
    ], policy).ok).toBe(false);
    expect(redo({ ...history, future: [atVoltage(10, 20)] }, policy).present).toEqual(history.present);
    const old = atVoltage(10, 20), resumed = ohmPolicy(20, true, old);
    expect(resumed.accepts(old)).toBe(true);
    expect(executeCommand(createHistory(old), { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(5) } }, resumed).ok).toBe(true);
    expect(executeCommand(createHistory(old), { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(12) } }, resumed).ok).toBe(false);
  });
  it.each([10, 20, 50] as const)('starts with real empty slots and assembles %s ohms in either order', resistance => {
    expect(createOhmCircuit().components).toHaveLength(0);
    for (const reverse of [false, true]) {
      const history = assemble(resistance, reverse);
      expect(validateDocument(history.present).ok).toBe(true);
      expect(history.present.components).toHaveLength(2);
      expect(history.present.components.find(c => c.id === 'resistor')?.label).toBe('R_1');
      expect(history.present.components.find(c => c.id === 'source')?.label).toBe('V_1');
      expect(ohmPolicy(resistance, true).accepts(history.present)).toBe(true);
      const { result } = analyze(history.present);
      expect(result.status).not.toBe('error');
      expect(q.equal(result.branchCurrents.resistor, q.div(1, resistance))).toBe(true);
    }
  });

  it('keeps failed placement atomic and preparation undo/redo valid', () => {
    const initial = createHistory(createOhmCircuit());
    const commands = slotCommands('resistor', 20);
    const broken = structuredClone(commands);
    if (broken[1].type === 'ConnectWire') broken[1].wire.end.id = 'missing';
    expect(executeCommands(initial, broken, ohmPolicy(null, false)).ok).toBe(false);
    expect(initial.present.components).toHaveLength(0);
    const added = executeCommands(initial, commands, ohmPolicy(null, false));
    if (!added.ok) throw new Error('Placement failed');
    expect(undo(added.history, ohmPolicy(null, false)).present).toEqual(initial.present);
    expect(redo(undo(added.history, ohmPolicy(null, false)), ohmPolicy(null, false)).present).toEqual(added.history.present);
  });

  it('checks actual target/properties and both numeric bounds, including command batches', () => {
    const history = assemble(20), policy = ohmPolicy(20, true);
    for (const voltage of [0, 20]) expect(executeCommand(history, { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(voltage) } }, policy).ok).toBe(true);
    const denied: Command[] = [
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(-1) } },
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(21) } },
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(q.rational(11n, 2n)) } },
      { type: 'SetProperties', id: 'source', properties: { voltageMaxV: q.store(30) } },
      { type: 'SetProperties', id: 'source', properties: { sourceResistanceOhm: q.store(0) } },
      { type: 'SetProperties', id: 'resistor', properties: { resistanceOhm: q.store(30) } },
      { type: 'DeleteElements', ids: ['resistor'] },
      { type: 'ReplaceDocument', document: createOhmCircuit() },
    ];
    for (const command of denied) {
      expect(previewCommand(history.present, command, policy).ok).toBe(false);
      expect(executeCommand(history, command, policy).ok).toBe(false);
      expect(executeCommands(history, [{ type: 'SetProperties', id: 'source', properties: { voltageV: q.store(5) } }, command], policy).ok).toBe(false);
    }
    expect(executeCommand(history, { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(q.rational(11n, 2n)) } }, ohmPolicy(20, true, undefined, false)).ok).toBe(true);
    // A valid final voltage must not conceal a forbidden intermediate setting.
    expect(executeCommands(history, [
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(21) } },
      { type: 'SetProperties', id: 'source', properties: { voltageV: q.store(5) } },
    ], policy).ok).toBe(false);
    expect(q.equal(history.present.components.find(c => c.id === 'source')!.properties.voltageV as q.StoredScalar, 1)).toBe(true);
    // Starting the experiment must not allow history to restore a missing part.
    expect(undo(history, policy)).toBe(history);
    const foreign = assemble(50).present;
    const withForeignFuture = { ...history, future: [foreign] };
    expect(redo(withForeignFuture, policy)).toBe(withForeignFuture);
  });
});

describe('same-observation measurement capture', () => {
  it.each([0, 1, 7, 20])('records both actual quantities at %s V with provenance and student anchors', voltage => {
    const { document, sample } = captured(voltage);
    expect(sample.documentSnapshot).toEqual(document);
    expect(sample.anchors).toEqual(anchors);
    expect(q.equal(sample.voltage, q.mul(q.abs(sample.current), 10))).toBe(true);
    expect(sample.classification).toBe(voltage === 20 ? 'overload' : 'normal');
    if (voltage === 20) {
      expect(sample.provenance.physicalModel).toBe('component');
      expect(q.equal(sample.sourceVoltage, 20)).toBe(true);
      expect(q.compare(sample.voltage, sample.sourceVoltage)).toBeLessThan(0);
    }
  });

  it('rejects missing/reversed probes and stale observations; accepts a valid same-net wire position', () => {
    const document = atVoltage(3), observation = analyze(document);
    const capture = (placed: MeasurementAnchors) => captureOhmSample(document, observation, placed, 'point', '2026-12-03T12:00:00Z');
    expect(capture({ ...anchors, current: null }).ok).toBe(false);
    expect(capture({ ...anchors, red: anchors.black, black: anchors.red }).ok).toBe(false);
    expect(captureOhmSample(atVoltage(4), observation, anchors, 'point', '2026-12-03T12:00:00Z').ok).toBe(false);
    const wire = document.wires.find(w => w.id === 'left-lead')!;
    expect(capture({ ...anchors, red: { kind: 'wire', id: wire.id, segment: 0, t: 0.5 }, current: { kind: 'wire', id: wire.id, segment: 0, t: 0.5 } }).ok).toBe(true);
    for (const invalid of [
      { kind: 'wire', id: wire.id, segment: 99, t: 0.5 },
      { kind: 'wire', id: wire.id, segment: 0.5, t: 0.5 },
      { kind: 'wire', id: wire.id, segment: 0, t: 1.2 },
      { kind: 'wire', id: 'missing', segment: 0, t: 0.5 },
      { kind: 'endpoint', id: 'resistor.a', endpointKind: 'junction' },
      { kind: 'component', id: 'resistor' },
    ]) expect(validAnchors(document, { ...anchors, red: invalid })).toBe(false);
    expect(validAnchors(document, { ...anchors, current: anchors.red })).toBe(false);
    expect(validAnchors(document, { red: null, black: null, current: null })).toBe(true);
  });
});

describe('isolated activity persistence', () => {
  it('rejects removed resistance choices and fractional volts before a response without migrating saved work', () => {
    const document = atVoltage(5, 50);
    document.components.find(c => c.id === 'resistor')!.properties.resistanceOhm = q.store(30);
    document.components.find(c => c.id === 'source')!.properties.voltageV = q.store(q.rational(26n, 5n));
    const capture = captureOhmSample(document, analyze(document), anchors, 'old-point', '2026-12-03T12:00:00Z');
    if (!capture.ok) throw new Error(capture.reason);
    const old = { ...storedRun(), resistance: 30 as const, document, samples: [capture.sample] };
    expect(parseActivityRun(JSON.stringify(old))).toBeNull();
    const fractional = atVoltage(5, 50);
    fractional.components.find(c => c.id === 'source')!.properties.voltageV = q.store(q.rational(26n, 5n));
    expect(parseActivityRun(JSON.stringify({ ...storedRun(), resistance: 50, document: fractional, samples: [] }))).toBeNull();
    const fresh = { ...storedRun(), resistance: 50 as const, document: atVoltage(5, 50), samples: [] };
    expect(parseActivityRun(JSON.stringify(fresh))).toEqual(fresh);
    expect(parseActivityRun(JSON.stringify({ ...fresh, resistance: 40 }))).toBeNull();
  });
  it('retains existing first records from before the 5 V tutorial', () => {
    const { document, sample } = captured(1);
    const legacy = { ...storedRun(), document, samples: [sample] };
    expect(parseActivityRun(JSON.stringify(legacy))).toEqual(legacy);
  });
  it('round-trips real records, rejecting out-of-scope circuit edits and unsupported versions', () => {
    const run = storedRun();
    expect(parseActivityRun(JSON.stringify(run))).toEqual(run);
    expect(parseActivityRun(JSON.stringify({ ...run, version: 2 }))).toBeNull();
    const changed = structuredClone(run);
    changed.document.components.find(c => c.id === 'source')!.properties.voltageMaxV = q.store(25);
    expect(parseActivityRun(JSON.stringify(changed))).toBeNull();
    const misplaced = structuredClone(run);
    misplaced.samples[0].anchors.red = null;
    expect(parseActivityRun(JSON.stringify(misplaced))).toBeNull();
  });

  it('preserves general data and unreadable originals and rejects competing writes', () => {
    const store = memoryStore();
    store.setItem('dev:edu-circuit:auto:v1', 'general-original');
    store.setItem('dev:edu-circuit:measurement-notebook:v6', 'general-notebook');
    const before = loadActivity(store);
    const run = storedRun();
    const saved = saveActivity(run, before, store);
    expect(saved.ok).toBe(true);
    expect(loadActivity(store).run).toEqual(run);
    expect(store.getItem('dev:edu-circuit:auto:v1')).toBe('general-original');
    expect(store.getItem('dev:edu-circuit:measurement-notebook:v6')).toBe('general-notebook');
    expect(saveActivity(run, before, store)).toEqual({ ok: false, reason: 'conflict' });
    store.setItem(activityRunKey(run.runId), '{broken');
    const loaded = loadActivity(store);
    expect(loaded.failed).toBe(true);
    expect(store.getItem(activityRunKey(run.runId))).toBe('{broken');
    expect(store.getItem(activeRunKey)).toBe(run.runId);
  });

  it('reports write failures while retaining the caller’s in-memory run', () => {
    const run = storedRun(), before = structuredClone(run);
    const failing = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    expect(saveActivity(run, { active: null, raw: null }, failing)).toEqual({ ok: false, reason: 'failure' });
    expect(run).toEqual(before);
  });
});
