import { cloneDocument, isStoredScalar, type CircuitDocument, type EndpointRef, type MeasurementAnchors, type SimulationProvenance, type StoredScalar } from '../domain';
import { equal, exactText } from '../rational';

export const resistanceChoices = [10, 20, 50] as const;
export type Resistance = typeof resistanceChoices[number];
export const firstVoltage = 5;
export type Relationship = 'proportional' | 'inverse' | 'constant';
export type Prediction = 'increases' | 'constant' | 'decreases';
interface LessonQuestion<T extends string> {
  prompt:string;
  options:ReadonlyArray<{value:T;label:string}>;
  correct:T;
}
export const predictionQuestion:LessonQuestion<Prediction>={
  prompt:'같은 저항에서 전압을 높이면 전류는 어떻게 될까요?',
  options:[{value:'increases',label:'커진다'},{value:'constant',label:'그대로다'},{value:'decreases',label:'작아진다'}],
  correct:'increases',
};
export const relationshipQuestion:LessonQuestion<Relationship>={
  prompt:'같은 저항에서 전압과 전류는 어떤 관계인가요?',
  options:[
    {value:'inverse',label:'전압이 두 배가 되면 전류는 절반이 된다 (반비례).'},
    {value:'proportional',label:'전압이 두 배가 되면 전류도 두 배가 된다 (정비례).'},
    {value:'constant',label:'전압이 두 배가 되어도 전류는 같다 (일정).'},
  ],
  correct:'proportional',
};
export type Stage = 'prediction' | 'assembly' | 'experiment' | 'reflection' | 'result';
export interface ActivitySample {
  id: string;
  recordedAt: string;
  documentSnapshot: CircuitDocument;
  sourceVoltage: StoredScalar;
  voltage: StoredScalar;
  current: StoredScalar;
  voltageUnit: 'V';
  currentUnit: 'A';
  anchors: MeasurementAnchors;
  currentDirection: { from: EndpointRef; to: EndpointRef };
  provenance: SimulationProvenance;
  classification: 'normal' | 'overload';
  reasons: string[];
}
export interface ActivityResponse {
  question: 'voltage-current-1';
  choice: Relationship;
  explanation: string;
  evidence: ActivitySample[];
}
export interface ActivityRun {
  version: 1;
  lesson: 'ohms-law';
  revision: 1;
  runId: string;
  document: CircuitDocument;
  resistance: Resistance | null;
  stage: Stage;
  prediction: Prediction | null;
  firstRecorded: boolean;
  repairing: boolean;
  anchors: MeasurementAnchors;
  view: '2d' | '3d';
  samples: ActivitySample[];
  deleted: { sample: ActivitySample; index: number } | null;
  draft: { choice: Relationship | null; explanation: string };
  response: ActivityResponse | null;
}
export const emptyAnchors = (): MeasurementAnchors => ({ red: null, black: null, current: null });
export function newActivityRun(runId: string, document: CircuitDocument): ActivityRun {
  return { version: 1, lesson: 'ohms-law', revision: 1, runId, document: cloneDocument(document),
    resistance: null, stage: 'prediction', prediction: null, firstRecorded: false, repairing: false,
    anchors: emptyAnchors(), view: '2d', samples: [], deleted: null,
    draft: { choice: null, explanation: '' }, response: null };
}
export function conditionKey(sample: ActivitySample): string {
  const resistance = sample.documentSnapshot.components.find(c => c.type === 'resistor')?.properties.resistanceOhm;
  return JSON.stringify([isStoredScalar(resistance) ? exactText(resistance) : null, sample.provenance.physicalModel,
    sample.provenance.profileRevision, sample.provenance.arithmeticQuality]);
}
const samePoint = (a: ActivitySample, b: ActivitySample) =>
  a.classification === b.classification && conditionKey(a) === conditionKey(b) && exactText(a.voltage) === exactText(b.voltage);
export function normalGroups(run: Pick<ActivityRun, 'samples'>): ActivitySample[][] {
  const groups = new Map<string, ActivitySample[]>();
  for (const sample of run.samples) {
    if (sample.classification !== 'normal') continue;
    const key = conditionKey(sample);
    const group = groups.get(key) ?? [];
    if (!group.some(s => samePoint(s, sample))) group.push(sample);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length);
}
export function canReflect(run: ActivityRun): boolean {
  return run.resistance !== null && run.document.components.length === 2 &&
    (normalGroups(run)[0]?.length ?? 0) >= 3 && !['prediction', 'assembly'].includes(run.stage);
}
export function addSample(run: ActivityRun, sample: ActivitySample): ActivityRun {
  if (run.stage !== 'experiment' || run.repairing || JSON.stringify(sample.documentSnapshot) !== JSON.stringify(run.document)) return run;
  if(!run.firstRecorded) {
    const voltage=run.document.components.find(component=>component.id==='source')?.properties.voltageV;
    if(sample.classification!=='normal' || !isStoredScalar(voltage) || !equal(voltage,firstVoltage) || !equal(sample.sourceVoltage,firstVoltage)) return run;
  }
  const old = run.samples.find(s => samePoint(s, sample));
  if (!old && run.samples.some(s => s.id === sample.id)) return run;
  const samples = old ? run.samples.map(s => s === old ? { ...sample, id: old.id } : s) : [...run.samples, sample];
  return { ...run, samples, firstRecorded: run.firstRecorded || sample.classification === 'normal' };
}
export function removeSample(run: ActivityRun, id: string): ActivityRun {
  const index = run.samples.findIndex(s => s.id === id);
  return index < 0 ? run : { ...run, deleted: { index, sample: run.samples[index] }, samples: run.samples.filter(s => s.id !== id) };
}
export function restoreSample(run: ActivityRun): ActivityRun {
  if (!run.deleted) return run;
  const samples = [...run.samples];
  if (!samples.some(s => samePoint(s, run.deleted!.sample) || s.id === run.deleted!.sample.id)) {
    samples.splice(run.deleted.index, 0, run.deleted.sample);
  }
  return { ...run, samples, deleted: null };
}
export function enterReflection(run: ActivityRun): ActivityRun {
  return canReflect(run) ? { ...run, stage: 'reflection' } : run;
}
export function submitResponse(run: ActivityRun): ActivityRun {
  if (run.stage !== 'reflection' || !canReflect(run) || !run.draft.choice) return run;
  return { ...run, stage: 'result', response: { question: 'voltage-current-1', choice: run.draft.choice,
    explanation: run.draft.explanation, evidence: structuredClone(normalGroups(run)[0]) } };
}
