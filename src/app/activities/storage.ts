import { canReflect, conditionKey, type ActivityRun, type ActivitySample } from '../../activity';
import { validateDocument } from '../../domain';
import { decodeActivityRun, readActivitySource, type ActivityStorage } from '../../persistence';
export { activeRunKey, activityRunKey, saveActivity } from '../../persistence';
import { exactText } from '../../rational';
import { analyze } from '../analyze';
import { captureOhmSample, validAnchors } from './observation';
import { equalData, ohmPolicy, resistanceOf } from './ohm-circuit';

/** Validate revision 1 against its deterministic DC contract on read. Preserve the historical evidence unchanged. */
export function parseActivityRun(text: string): ActivityRun | null {
  try {
    const run = decodeActivityRun(JSON.parse(text));
    if (!run || !validateDocument(run.document).ok || run.resistance !== resistanceOf(run.document) || !validAnchors(run.document,run.anchors)) return null;
    const started = run.stage !== 'assembly' && run.stage !== 'prediction';
    const policy = ohmPolicy(run.resistance, started, undefined, !run.response);
    if (!policy.accepts(run.document) || (run.stage === 'prediction' && run.document.components.length)) return null;
    const accepted = new Set<string>();
    const validSample = (sample: ActivitySample) => {
      const signature = JSON.stringify(sample);
      if (accepted.has(signature)) return true;
      if (!Number.isFinite(Date.parse(sample.recordedAt))
        || !validateDocument(sample.documentSnapshot).ok || !ohmPolicy(run.resistance,true,undefined,!run.response).accepts(sample.documentSnapshot)) return false;
      const captured = captureOhmSample(sample.documentSnapshot, analyze(sample.documentSnapshot), sample.anchors, sample.id, sample.recordedAt);
      if (!captured.ok || !equalData(captured.sample,sample)) return false;
      accepted.add(signature);
      return true;
    };
    const validList = (samples: ActivitySample[]) => Array.isArray(samples) && samples.every(validSample) &&
      new Set(samples.map(s => s.id)).size === samples.length &&
      new Set(samples.map(s => JSON.stringify([s.classification,conditionKey(s),exactText(s.voltage)]))).size === samples.length;
    if (!validList(run.samples) || (run.deleted !== null && (!Number.isInteger(run.deleted.index) ||
      run.deleted.index < 0 || !validSample(run.deleted.sample)))) return null;
    if (!started && (run.samples.length || run.deleted || run.firstRecorded || run.response || run.repairing ||
      run.draft.choice !== null || run.draft.explanation || Object.values(run.anchors).some(Boolean))) return null;
    if (run.response !== null) {
      const r = run.response;
      if (!validList(r.evidence) || r.evidence.length < 3 || r.evidence.some(s => s.classification !== 'normal' || conditionKey(s) !== conditionKey(r.evidence[0]))) return null;
    }
    if ((!run.firstRecorded && (run.samples.some(s => s.classification === 'normal') || run.deleted?.sample.classification === 'normal' || run.response))
      || (run.stage === 'result' && !run.response)) return null;
    if (run.stage === 'reflection' && !canReflect(run)) run.stage = 'experiment';
    return run;
  } catch { return null; }
}
export interface SavedActivity { run: ActivityRun | null; raw: string | null; active: string | null; failed: boolean }
export const classroomStorage:ActivityStorage={
  getItem:key=>window.sessionStorage.getItem('eyemeet:'+key),
  setItem:(key,value)=>window.sessionStorage.setItem('eyemeet:'+key,value),
};
export function loadActivity(storage?: ActivityStorage): SavedActivity {
  const source = readActivitySource(storage);
  const run = source.raw !== null ? parseActivityRun(source.raw) : null;
  if (run && run.runId === source.active) return { ...source, run };
  return { ...source, run:null, failed:source.failed || source.active !== null };
}
