import { isStoredScalar, physicalProperties, type Rational, type ComponentProperties } from './scalar';
export { rcPolicy, validRcFrameContext, type RcTime, type RcFrameContext, type RcCapacitorState, type RcInitialState, type RcPrepareRequest, type RcDiagnosticCode, type RcDiagnostic, type RcResult, type RcPlanSummary, type RcPlan, type RcFrame, type RcReading, type RcEngine } from './rc';
export { validApproximation, type Approximation, type DcApproximation, type RcApproximation, isStoredScalar, physicalProperties, type Rational, type StoredScalar, type ComponentProperties } from './scalar';
import Ajv2020 from 'ajv/dist/2020';
import schema from '../../schemas/circuit-document.schema.json';
export type { CircuitObservation, RcObservation } from './rc';
import { isChangeoverSwitch, validSwitchState } from './switches';
import { isAdjustableVoltageSource, adjustableRangeDefinition } from './adjustable';
export { isAdjustableVoltageSource, adjustableRangeDefinition } from './adjustable';
export { isChangeoverSwitch, validSwitchState, switchTerminals, switchClosed, nextSwitchState } from './switches';
import { supportsOperatingProfile, type OperatingProfileRef, type OperatingProfile, type PhysicalModel, type SimulationProvenance } from './operating-profiles';
export { defaultOperatingProfileRef, operatingProfileFor, diodeProfileRef, diodeKindFor, isDiodeKind, type DiodeKind, type OperatingBoundary, type OperatingProfile, type OperatingProfileRef, type OperatingQuantity, type PhysicalModel, type SimulationProvenance } from './operating-profiles';

export type Point = { x: number; y: number };
export type EndpointRef = { kind: 'terminal' | 'junction'; id: string };
export type MeasurementAnchor =
  | { kind: 'endpoint'; id: string; endpointKind: EndpointRef['kind'] }
  | { kind: 'wire'; id: string; segment: number; t: number }
  | { kind: 'component'; id: string };
export type MeasurementAnchors = Record<'red' | 'black' | 'current', MeasurementAnchor | null>;
export type ComponentType = 'dc-voltage-source' | 'resistor' | 'switch' | 'ammeter' | 'voltmeter' | 'resistive-load' | 'diode' | 'capacitor';
export interface Terminal { id: string; role: string; localPosition?: Point }
export interface ComponentInstance {
  id: string; type: ComponentType; label: string; position: Point;
  rotation: 0 | 90 | 180 | 270;
  properties: ComponentProperties;
  operatingProfile?: OperatingProfileRef;
  terminals: Terminal[];
}
export interface Wire { id: string; start: EndpointRef; end: EndpointRef; waypoints: Point[] }
export interface Junction { id: string; position: Point }
export interface ArrowStyle { shape: 'straight' | 'corner'; length: number; legLength: number; rotation: number; reversed: boolean }
export interface Annotation {
  id: string; kind: 'label' | 'arrow' | 'blank' | 'question' | 'note' | 'point';
  anchor: EndpointRef | null; position?: Point; end?: Point; arrow?: ArrowStyle; presentation?: Record<string, string | number | boolean>; content: string; visibility: 'always' | 'hidden';
}
export interface ActivityDefinition {
  allowedCommands: string[]; revealSteps: Record<string, unknown>[];
  resetSnapshotId?: string | null; [key: string]: unknown;
}
export interface CircuitDocument {
  $schema?: string; format: 'edu-circuit'; version: 7; output?: { fontScale?: number }; documentId: string; title: string;
  components: ComponentInstance[]; wires: Wire[]; junctions: Junction[];
  annotations: Annotation[]; referenceNode: EndpointRef | null; activity: ActivityDefinition | null;
}
/** Reserve fresh document-wide IDs without time, randomness, or mutating the source document. */
export function createDocumentIdAllocator(document: CircuitDocument): (prefix: string) => string {
  const taken = new Set([
    ...document.components, ...document.components.flatMap(c => c.terminals),
    ...document.wires, ...document.junctions, ...document.annotations,
  ].map(item => item.id));
  return prefix => {
    let n = 1;
    while (taken.has(`${prefix}${n}`)) n++;
    const id = `${prefix}${n}`;
    taken.add(id);
    return id;
  };
}

export interface Diagnostic {
  code: string; severity: 'info' | 'warning' | 'error'; affectedIds: string[];
  parameters: Record<string, string | number | boolean | null>; suggestedActions: string[];
}
export const diagnostic = (code: string, affectedIds: string[] = [], severity: Diagnostic['severity'] = 'error', parameters: Diagnostic['parameters'] = {}): Diagnostic =>
  ({ code, severity, affectedIds: [...new Set(affectedIds)], parameters, suggestedActions: ['INSPECT_CONNECTIONS'] });
export interface Net { id: string; endpointIds: string[]; wireIds: string[] }
interface CompiledElementBase { id: string; a: string; b: string; value: Rational; closed: boolean; operatingProfile?: OperatingProfile; explicitCharacteristics?: boolean }
export type CompiledElement = (CompiledElementBase & { type: Exclude<ComponentType, 'capacitor'> })
  | (CompiledElementBase & { type: 'capacitor'; initialVoltageV: Rational; aTerminalId: string; bTerminalId: string });
export interface CompiledCircuit {
  nets: Net[]; elements: CompiledElement[]; endpointToNet: Record<string, string>;
  referenceNetId?: string;
  /** RC wire start -> end KCL cuts; null means an ideal conductor cycle. Runtime only. */
  wireCurrentTerms?: Record<string, readonly { componentId: string; coefficient: number }[] | null>;
}
export interface CompileResult { circuit: CompiledCircuit; diagnostics: Diagnostic[] }
export interface CircuitCompiler { compile(document: CircuitDocument): CompileResult }
export interface SolveOptions { physicalModel?: PhysicalModel; referencePolicy?: 'explicit' | 'independent' }
/** Voltages in different groups have independent zeros and cannot be subtracted. */
export interface VoltageReferenceGroup { id: string; referenceNetId: string; netIds: string[] }
export interface SimulationResult {
  referenceGroups?: VoltageReferenceGroup[];
  provenance?: SimulationProvenance;
  solution?: 'unique' | 'nonunique' | 'infeasible' | 'unverified';
  quality?: { mode: 'exact' } | { mode: 'approximate'; reason: 'integer-limit' | 'operation-limit'; policy: 'dc-budget-1'; backwardError: number; condition: number; refinements: number };
  status: 'solved' | 'warning' | 'error'; nodeVoltages: Record<string, Rational>;
  branchCurrents: Record<string, Rational>; componentVoltages: Record<string, Rational>;
  componentPowers: Record<string, Rational>; diagnostics: Diagnostic[];
}
export interface SimulationEngine { solve(circuit: CompiledCircuit, options?: SolveOptions): SimulationResult }
export interface DiagnosticInput { document: CircuitDocument; compilation: CompileResult; result: SimulationResult }
export interface DiagnosticEngine { evaluate(input: DiagnosticInput): Diagnostic[] }
export interface Exporter<TOptions> { export(document: CircuitDocument, options: TOptions): Promise<Blob> }

const validateSchema = new Ajv2020({ allErrors: true, strict: false }).compile<CircuitDocument>(schema);
export type DocumentValidation = { ok: true; document: CircuitDocument } | { ok: false; diagnostics: Diagnostic[] };
export function validateDocument(input: unknown): DocumentValidation {
  if (!validateSchema(input)) return { ok: false, diagnostics: [diagnostic('INVALID_DOCUMENT', [], 'error', { detail: (validateSchema.errors ?? []).map(e => `${e.instancePath} ${e.message}`).join('; ') })] };
  const doc = input;
  const ids = new Set<string>();
  const diagnostics: Diagnostic[] = [];
  const endpoints = new Map<string, EndpointRef['kind']>();
  for (const c of doc.components) {
    if (c.type === 'capacitor') {
      for (const key of ['capacitanceF', 'initialVoltageV'] as const) {
        const value = c.properties[key];
        if (!isStoredScalar(value) || value.approximation || (key === 'capacitanceF' && BigInt(value.numerator) <= 0n))
          diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: key }));
      }
    }
    if (c.properties.sourceKind !== undefined && !isAdjustableVoltageSource(c))
      diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: 'sourceKind' }));
    if (!isAdjustableVoltageSource(c) && (c.properties.voltageMinV !== undefined || c.properties.voltageMaxV !== undefined))
      diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: 'voltageRange' }));
    if (c.properties.switchKind !== undefined && (c.type !== 'switch' || c.properties.switchKind !== 'spdt'))
      diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: 'switchKind' }));
    if (isChangeoverSwitch(c)) {
      if (c.terminals.length !== 3 || ['common', 'throw-a', 'throw-b'].some(role => c.terminals.filter(t => t.role === role).length !== 1))
        diagnostics.push(diagnostic('UNSUPPORTED_TERMINALS', [c.id], 'error', { reason: 'AMBIGUOUS_SWITCH_CONTACTS' }));
      if (!validSwitchState(c)) diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: 'state' }));
    }
    if (c.operatingProfile && !supportsOperatingProfile(c.type, c.operatingProfile))
      diagnostics.push(diagnostic('INVALID_COMPONENT_PROFILE', [c.id]));
    if (c.type === 'diode' && (c.terminals.length !== 2 || c.terminals.filter(t => t.role === 'anode').length !== 1 || c.terminals.filter(t => t.role === 'cathode').length !== 1))
      diagnostics.push(diagnostic('UNSUPPORTED_TERMINALS', [c.id], 'error', { reason: 'AMBIGUOUS_DIODE_POLARITY' }));
    for (const key of physicalProperties) {
      const v = c.properties[key];
      if (v !== undefined && !isStoredScalar(v)) diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: key }));
    }
    for (const key of ['sourceResistanceOhm', 'diodeThresholdV', 'diodeOnResistanceOhm'] as const) {
      const value = c.properties[key];
      if (value === undefined) continue;
      if ((key === 'sourceResistanceOhm' ? c.type !== 'dc-voltage-source' : c.type !== 'diode') || !isStoredScalar(value) || value.approximation || (key === 'diodeThresholdV' ? BigInt(value.numerator) < 0n : BigInt(value.numerator) <= 0n))
        diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: key }));
    }
    const range = adjustableRangeDefinition(c);
    if (!range) continue;
    const min = c.properties[range.minimumProperty], max = c.properties[range.maximumProperty], value = c.properties[range.property];
    if (!range.allowZero && min === undefined && max === undefined) continue;
    const compare = (a: import('./scalar').StoredScalar, b: import('./scalar').StoredScalar) => BigInt(a.numerator)*BigInt(b.denominator)-BigInt(b.numerator)*BigInt(a.denominator);
    if (!isStoredScalar(min) || !isStoredScalar(max) || !isStoredScalar(value) ||
        (range.allowZero ? BigInt(min.numerator) < 0n : BigInt(min.numerator) <= 0n) || compare(max,min) <= 0n || compare(value,min) < 0n || compare(value,max) > 0n)
      diagnostics.push(diagnostic('INVALID_COMPONENT_VALUE', [c.id], 'error', { property: range.allowZero ? 'voltageRange' : 'resistanceRange' }));
  }
  for (const item of [...doc.components, ...doc.components.flatMap(c => c.terminals), ...doc.wires, ...doc.junctions, ...doc.annotations]) {
    if (ids.has(item.id)) diagnostics.push(diagnostic('DUPLICATE_ID', [item.id]));
    ids.add(item.id);
  }
  for (const c of doc.components) for (const t of c.terminals) endpoints.set(t.id, 'terminal');
  for (const j of doc.junctions) endpoints.set(j.id, 'junction');
  const refs = [...doc.wires.flatMap(w => [w.start, w.end]), ...doc.annotations.flatMap(a => a.anchor ? [a.anchor] : []), ...(doc.referenceNode ? [doc.referenceNode] : [])];
  for (const a of doc.annotations) if (!a.anchor && !a.position) diagnostics.push(diagnostic('INVALID_REFERENCE', [a.id]));
  for (const ref of refs) if (endpoints.get(ref.id) !== ref.kind) diagnostics.push(diagnostic('INVALID_REFERENCE', [ref.id]));
  return diagnostics.length ? { ok: false, diagnostics } : { ok: true, document: doc };
}
export function cloneDocument(document: CircuitDocument): CircuitDocument { return JSON.parse(JSON.stringify(document)) as CircuitDocument; }
export class DocumentError extends Error {
  constructor(public readonly diagnostics: Diagnostic[]) { super(diagnostics.map(d => d.code).join(', ')); this.name = 'DocumentError'; }
}
/** Read current-format data without altering the caller's document. */
export function requireDocument(input: unknown): CircuitDocument {
  const checked = validateDocument(input);
  if (!checked.ok) throw new DocumentError(checked.diagnostics);
  return cloneDocument(checked.document);
}
export function emptyDocument(id = 'untitled'): CircuitDocument {
  return { format: 'edu-circuit', version: 7, documentId: id, title: '새 회로', components: [], wires: [], junctions: [], annotations: [], referenceNode: null, activity: null };
}

export function normalizeComponentLabel(input:string):string|null {
  const label=input.trim();
  return label.length>0&&label.length<=160?label:null;
}
