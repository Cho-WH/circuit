import type { CircuitDocument, MeasurementAnchor } from '../domain';
import { wirePoints } from '../component-library';

/** Reference/position validity only. Tool roles and recorded targets belong to the caller. */
export function isMeasurementAnchor(document: CircuitDocument, data: unknown): data is MeasurementAnchor {
  if (!data || typeof data !== 'object') return false;
  const anchor = data as MeasurementAnchor;
  if (typeof anchor.id !== 'string') return false;
  if (anchor.kind === 'endpoint') return anchor.endpointKind === 'terminal'
    ? document.components.some(c => c.terminals.some(t => t.id === anchor.id))
    : anchor.endpointKind === 'junction' && document.junctions.some(j => j.id === anchor.id);
  if (anchor.kind === 'component') return document.components.some(c => c.id === anchor.id);
  if (anchor.kind !== 'wire') return false;
  const wire = document.wires.find(w => w.id === anchor.id);
  return !!wire && Number.isInteger(anchor.segment) && anchor.segment >= 0 &&
    anchor.segment < wirePoints(document, wire).length - 1 &&
    Number.isFinite(anchor.t) && anchor.t >= 0 && anchor.t <= 1;
}
