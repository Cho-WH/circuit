import type { ActivitySample } from '../../activity';
import { isStoredScalar, type CircuitDocument, type CompileResult, type EndpointRef, type MeasurementAnchors, type MeasurementAnchor } from '../../domain';
import { probeCurrent, probeVoltage, createMeasurementRecord, isMeasurementAnchor } from '../../measurement';
import { anchorEndpoint } from '../measurement-tools';
import type { analyze } from '../analyze';
import { operatingReason } from '../operating-text';

export type OhmObservation = ReturnType<typeof analyze>;
export function validAnchors(document: CircuitDocument, data: unknown): data is MeasurementAnchors {
  if (!data || typeof data !== 'object') return false;
  const anchors = data as MeasurementAnchors;
  return (['red', 'black', 'current'] as const).every(key => {
    const a: MeasurementAnchor | null = anchors[key];
    if (a === null) return true;
    return isMeasurementAnchor(document, a) &&
      (a.kind === 'wire' || (key === 'current' ? a.kind === 'component' : a.kind === 'endpoint'));
  });
}
export type CaptureResult = { ok: true; sample: ActivitySample } | { ok: false; reason: string };
/** Placement guidance and recording share the same electrical targets, including equivalent points on a wire. */
export function ohmAttachments(document: CircuitDocument, compilation: CompileResult | undefined, anchors: MeasurementAnchors) {
  const resistor = document.components.find(c => c.id === 'resistor');
  const nets = compilation?.circuit.endpointToNet ?? {};
  const red = anchorEndpoint(document, anchors.red);
  const black = anchorEndpoint(document, anchors.black);
  function matches(endpoint: EndpointRef | null, terminalIndex: number) {
    const terminal = resistor?.terminals[terminalIndex];
    return !!endpoint && !!terminal && !!nets[terminal.id] && nets[endpoint.id] === nets[terminal.id];
  }
  const sensor = anchors.current;
  const currentTarget = sensor && (sensor.kind === 'component' && sensor.id === resistor?.id ||
    sensor.kind === 'wire' && document.wires.some(wire => wire.id === sensor.id)) ? sensor : null;
  return { red, black, redReady: matches(red, 0), blackReady: matches(black, 1),
    reversed: matches(red, 1) && matches(black, 0), currentTarget };
}
export function captureOhmSample(document: CircuitDocument, observation: OhmObservation,
  anchors: MeasurementAnchors, id: string, recordedAt: string): CaptureResult {
  const fail = (reason: string): CaptureResult => ({ ok: false, reason });
  const { compilation, result, assessment } = observation;
  if (observation.observedDocument !== document) return fail('현재 회로의 분석을 기다려 주세요.');
  const resistor = document.components.find(c => c.id === 'resistor');
  const sourceVoltage = document.components.find(c => c.id === 'source')?.properties.voltageV;
  if (!resistor || !isStoredScalar(sourceVoltage) || !result.provenance || (assessment.status !== 'normal' && assessment.status !== 'overload'))
    return fail('회로를 준비하고 다시 분석하세요.');
  if (!validAnchors(document, anchors)) return fail('탐침과 센서 위치를 다시 선택하세요.');
  const { red, black, redReady, blackReady, currentTarget: sensor } = ohmAttachments(document, compilation, anchors);
  if (!red || !black || !redReady || !blackReady) {
    return fail('저항 왼쪽에 빨강 탐침을, 오른쪽에 검정 탐침을 놓으세요.');
  }
  if (!sensor)
    return fail('저항이나 같은 직렬 도선에 전류 센서를 놓으세요.');
  const voltage = probeVoltage(compilation, result, red, black);
  const current = probeCurrent(document, compilation, result, sensor);
  if (!voltage.ok || !current.ok) return fail('현재 연결에서 두 값을 함께 읽을 수 없어요.');
  const common = { source: 'simulation' as const, recordedAt, condition: assessment.status, provenance: result.provenance };
  const v = createMeasurementRecord(document, { ...common, quantity: 'voltage', unit: 'V', targetIds: [red.id,black.id], value: voltage.value.voltageV });
  const i = createMeasurementRecord(document, { ...common, quantity: 'current', unit: 'A', targetIds: [sensor.id], value: current.value.amperes });
  if (!v.ok || !i.ok || !v.value.value || !i.value.value) return fail('현재 측정값을 기록할 수 없어요.');
  return { ok: true, sample: { id, recordedAt, documentSnapshot: v.value.documentSnapshot,
    sourceVoltage, voltage: v.value.value, current: i.value.value, voltageUnit: 'V', currentUnit: 'A', anchors: structuredClone(anchors),
    currentDirection: { from: current.value.from, to: current.value.to }, classification: assessment.status,
    provenance: result.provenance, reasons: assessment.components.map(c =>
      (document.components.find(component => component.id === c.componentId)?.label ?? '') + ' · ' + operatingReason(c)) } };
}
