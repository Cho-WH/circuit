import { firstVoltage, resistanceChoices, type Resistance } from '../../activity';
import { componentDefinitions, createComponent, createComponentLabelAllocator } from '../../component-library';
import { isStoredScalar, type CircuitDocument, type ComponentProperties, type Wire } from '../../domain';
import type { Command, EditPolicy } from '../../editor';
import { ohmLayout, ohmWiring } from '../../fixtures';
import { storedFraction } from '../../quantity';
import * as q from '../../rational';

export const createOhmCircuit = ohmWiring;
export type Slot = 'source' | 'resistor';
export const slots = {
  source: { x: ohmLayout.left, y: (ohmLayout.top+ohmLayout.bottom)/2, label:'전원 자리', halfGap:(ohmLayout.bottom-ohmLayout.top)/2 },
  resistor: { x: (ohmLayout.left+ohmLayout.right)/2, y: ohmLayout.top, label:'저항 자리', halfGap:ohmLayout.resistorGap },
};
export function slotCommands(slot: Slot, resistance: Resistance, existingLabels: Iterable<string> = []): Command[] {
  const { x, y } = slots[slot];
  const source = slot === 'source';
  const kind = source ? 'adjustable-voltage-source' : 'resistor';
  const allocateLabel = createComponentLabelAllocator(existingLabels);
  const c = createComponent(kind, slot, { x, y }, allocateLabel(componentDefinitions[kind]));
  if (source) {
    c.properties.voltageV = q.store(1);
    c.properties.voltageMaxV = q.store(20);
  } else c.properties.resistanceOhm = q.store(resistance);
  const left = { kind: 'terminal' as const, id: c.terminals[0].id };
  const right = { kind: 'terminal' as const, id: c.terminals[1].id };
  const leads: Wire[] = source ? [
    { id: 'positive-lead', start: left, end: { kind: 'junction', id: 'source-top' }, waypoints: [] },
    { id: 'negative-lead', start: { kind: 'junction', id: 'source-bottom' }, end: right, waypoints: [] },
  ] : [
    { id: 'left-lead', start: { kind: 'junction', id: 'resistor-left' }, end: left, waypoints: [] },
    { id: 'right-lead', start: right, end: { kind: 'junction', id: 'resistor-right' }, waypoints: [] },
  ];
  return [{ type: 'AddComponent', component: c }, ...leads.map(wire => ({ type: 'ConnectWire' as const, wire }))];
}
export function resistanceOf(document: CircuitDocument): Resistance | null {
  const value = document.components.find(c => c.id === 'resistor')?.properties.resistanceOhm;
  if (!isStoredScalar(value)) return null;
  return resistanceChoices.find(r => q.equal(value, r)) ?? null;
}
export function equalData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const left = Object.entries(a);
  return left.length === Object.keys(b).length && left.every(([k,v]) => Object.hasOwn(b,k) && equalData(v,(b as Record<string,unknown>)[k]));
}
function sorted<T extends { id: string }>(items: T[]) { return [...items].sort((a,b) => a.id.localeCompare(b.id)); }
function validSourceSetting(properties: ComponentProperties) {
  const {voltageV, voltageVFraction} = properties;
  return isStoredScalar(voltageV) && !voltageV.approximation && q.sign(voltageV) >= 0 && q.compare(voltageV,20) <= 0 &&
    (voltageVFraction === undefined || voltageVFraction === '' || storedFraction(properties,'voltageV','V') === voltageVFraction);
}

export function ohmPolicy(resistance: Resistance | null, started: boolean, firstMeasurementDocument?:CircuitDocument, integerVoltage = true): EditPolicy {
  const inFirstRange=(value:unknown)=>isStoredScalar(value) && q.compare(value,firstVoltage)<=0;
  return {
    permits(before, commands) {
      if (!started && commands.length === 3) {
        return (['source','resistor'] as const).some(slot => resistanceChoices
          .some(r => equalData(commands, slotCommands(slot, r, before.components.map(c => c.label)))));
      }
      let sourceProperties = before.components.find(c => c.id === 'source')?.properties ?? {};
      return commands.every(command => {
        if (command.type !== 'SetProperties') return false;
        if (!started) {
          const value = command.properties.resistanceOhm;
          return command.id === 'resistor' && Object.keys(command.properties).length === 1 && isStoredScalar(value)
            && !value.approximation && resistanceChoices.some(r => q.equal(r,value));
        }
        if (command.id !== 'source' || !Object.keys(command.properties).every(k => k === 'voltageV' || k === 'voltageVFraction')) return false;
        sourceProperties = { ...sourceProperties, ...command.properties };
        return validSourceSetting(sourceProperties) && (!integerVoltage || q.from(sourceProperties.voltageV as q.StoredScalar).denominator === 1n) &&
          (!firstMeasurementDocument || inFirstRange(sourceProperties.voltageV));
      });
    },
    accepts(doc) {
      const expected = createOhmCircuit();
      if (started && (doc.components.length !== 2 || !resistance || resistanceOf(doc) !== resistance)) return false;
      const chosen = resistanceOf(doc);
      for (const actual of doc.components) {
        if (actual.id !== 'source' && (actual.id !== 'resistor' || !chosen)) return false;
        const commands = slotCommands(actual.id, chosen ?? 10);
        for (const command of commands) {
          if (command.type === 'AddComponent') {
            const component = command.component;
            // Keep former fixed labels when resuming saved activities; all other fields stay constrained.
            if (actual.label === component.label.replace('_', '')) component.label = actual.label;
            if (actual.id === 'source' && started) {
              const { voltageV, voltageVFraction } = actual.properties;
              if (!validSourceSetting(actual.properties)) return false;
              if (integerVoltage && q.from(voltageV as q.StoredScalar).denominator !== 1n) return false;
              // An unfinished older session can resume at its saved voltage and move into the first measurement range.
              if(firstMeasurementDocument && !inFirstRange(voltageV) && !equalData(doc,firstMeasurementDocument)) return false;
              component.properties.voltageV = voltageV;
              if (voltageVFraction !== undefined) component.properties.voltageVFraction = voltageVFraction;
            }
            expected.components.push(component);
          } else if (command.type === 'ConnectWire') expected.wires.push(command.wire);
        }
      }
      return equalData({ ...doc, wires: sorted(doc.wires), components: sorted(doc.components) },
        { ...expected, wires: sorted(expected.wires), components: sorted(expected.components) });
    },
  };
}
