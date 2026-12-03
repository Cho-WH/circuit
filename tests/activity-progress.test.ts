import { describe, expect, it } from 'vitest';
import { emptyDocument, type CircuitDocument } from '../src/domain';
import { createComponent } from '../src/component-library';
import { probeCurrent, probeVoltage } from '../src/measurement';
import { analyze } from '../src/app/analyze';
import * as q from '../src/rational';
import {
  addSample, canReflect, enterReflection, newActivityRun, normalGroups,
  removeSample, restoreSample, submitResponse, type ActivityRun, type ActivitySample,
} from '../src/activity';

// Independent small circuit: progression assertions use actual engine/measurement
// results rather than a table of values copied from the activity implementation.
function circuit(voltage: number): CircuitDocument {
  const document = emptyDocument('activity-progression');
  const source = createComponent('adjustable-voltage-source', 'source', { x: 100, y: 100 });
  source.properties.voltageV = q.store(voltage);
  source.properties.voltageMinV = q.store(0);
  source.properties.voltageMaxV = q.store(20);
  const resistor = createComponent('resistor', 'resistor', { x: 300, y: 100 });
  resistor.properties.resistanceOhm = q.store(10);
  document.components.push(source, resistor);
  document.wires = [
    { id: 'out', start: { kind: 'terminal', id: source.terminals[0].id }, end: { kind: 'terminal', id: resistor.terminals[0].id }, waypoints: [] },
    { id: 'return', start: { kind: 'terminal', id: resistor.terminals[1].id }, end: { kind: 'terminal', id: source.terminals[1].id }, waypoints: [] },
  ];
  return document;
}
function run(): ActivityRun {
  return { ...newActivityRun('progress-run', circuit(1)), resistance: 10, stage: 'experiment' };
}
function observation(voltage: number, id = `point-${voltage}`): ActivitySample {
  const documentSnapshot = circuit(voltage);
  const resistor = documentSnapshot.components[1];
  const { compilation, result, assessment } = analyze(documentSnapshot);
  const red = { kind: 'terminal' as const, id: resistor.terminals[0].id };
  const black = { kind: 'terminal' as const, id: resistor.terminals[1].id };
  const v = probeVoltage(compilation, result, red, black);
  const i = probeCurrent(documentSnapshot, compilation, result, { kind: 'component', id: resistor.id });
  if (!v.ok || !i.ok || !result.provenance) throw new Error('Invalid test observation');
  return {
    id, recordedAt: '2026-12-03T12:00:00.000Z', documentSnapshot,
    sourceVoltage: q.store(voltage), voltage: q.store(v.value.voltageV), current: q.store(i.value.amperes),
    voltageUnit: 'V', currentUnit: 'A',
    anchors: { red: { kind: 'endpoint', id: red.id, endpointKind: 'terminal' }, black: { kind: 'endpoint', id: black.id, endpointKind: 'terminal' }, current: { kind: 'component', id: resistor.id } },
    currentDirection: { from: i.value.from, to: i.value.to }, provenance: result.provenance,
    classification: assessment.status === 'overload' ? 'overload' : 'normal',
    reasons: assessment.components.map(c => c.reason),
  };
}
function record(state: ActivityRun, voltage: number, id?: string): ActivityRun {
  const sample = observation(voltage, id);
  return addSample({ ...state, document: sample.documentSnapshot }, sample);
}

describe('student-led activity progression', () => {
  it('ends first-record guidance and accepts arbitrary voltages/order with three-point gating', () => {
    let state = run();
    expect(state.firstRecorded).toBe(false);
    state = record(state, 5);
    expect(state.firstRecorded).toBe(true);
    expect(canReflect(state)).toBe(false);
    state = record(state, 0);
    expect(canReflect(state)).toBe(false);
    state = record(state, 3);
    expect(canReflect(state)).toBe(true);
    expect(state.stage).toBe('experiment');
    state = record(state, 8);
    expect(normalGroups(state)[0]).toHaveLength(4);
    expect(state.stage).toBe('experiment');
  });

  it('does not count repeat recordings as new points', () => {
    let state = record(record(run(), 5), 2);
    state = record(state, 2, 'repeat');
    expect(state.samples).toHaveLength(2);
    expect(canReflect(state)).toBe(false);
    expect(enterReflection(state)).toBe(state);
  });

  it('separates a normal component-model sample from normal textbook samples', () => {
    const high = observation(16);
    expect(high.classification).toBe('normal');
    expect(high.provenance.physicalModel).toBe('component');
    expect(q.equal(high.voltage, high.sourceVoltage)).toBe(false);
    let state = record(record(record(run(), 5), 2), 16);
    expect(normalGroups(state).map(group => group.length)).toEqual([2, 1]);
    expect(canReflect(state)).toBe(false);
    state = record(state, 3);
    expect(canReflect(state)).toBe(true);
  });

  it('requires a normal 5 V first record and preserves later overloads outside the three-point count', () => {
    for (const voltage of [0, 1, 3, 20]) {
      const rejected = record(run(), voltage);
      expect(rejected.samples).toHaveLength(0);
      expect(rejected.firstRecorded).toBe(false);
    }
    let state = record(record(run(), 5), 20);
    expect(state.samples[1].classification).toBe('overload');
    expect(state.firstRecorded).toBe(true);
    state = record(state, 2);
    expect(state.samples).toHaveLength(3);
    expect(canReflect(state)).toBe(false);
    state = record(state, 3);
    expect(canReflect(state)).toBe(true);
  });

  it('rechecks counts after deletion while retaining drafts and restores removed evidence', () => {
    let state = record(record(record(run(), 5), 2), 3);
    state = enterReflection({ ...state, draft: { choice: 'proportional', explanation: '관찰한 관계' } });
    state = removeSample(state, state.samples[0].id);
    expect(canReflect(state)).toBe(false);
    expect(submitResponse(state)).toBe(state);
    expect(state.draft.explanation).toBe('관찰한 관계');
    state = restoreSample(state);
    expect(canReflect(state)).toBe(true);
    expect(state.samples).toHaveLength(3);
  });

  it('accepts an empty optional explanation and preserves response evidence across later inquiry', () => {
    let state = record(record(record(run(), 5), 2), 3);
    state = submitResponse(enterReflection({ ...state, draft: { choice: 'proportional', explanation: '' } }));
    expect(state.stage).toBe('result');
    const evidence = structuredClone(state.response!.evidence);
    state = removeSample({ ...state, stage: 'experiment' }, state.samples[0].id);
    state = record(state, 8);
    expect(state.response!.evidence).toEqual(evidence);
  });

  it('rejects stale observations, recording while repairing and early result transitions', () => {
    const state = run();
    expect(addSample(state, observation(2))).toBe(state);
    const repairing = { ...state, repairing: true };
    expect(addSample(repairing, observation(1))).toBe(repairing);
    const preparing = { ...record(record(record(state, 5), 2), 3), stage: 'assembly' as const };
    expect(canReflect(preparing)).toBe(false);
    expect(enterReflection(preparing)).toBe(preparing);
  });
});
