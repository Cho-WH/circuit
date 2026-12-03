import type { ActivityRun } from '../activity';
import { channelStorageKey } from '../release';
import Ajv2020 from 'ajv/dist/2020';
import circuitSchema from '../../schemas/circuit-document.schema.json';
import activitySchema from '../../schemas/activity-session.schema.json';

const validEnvelope = new Ajv2020({ strict:false }).addSchema(circuitSchema).compile<ActivityRun>(activitySchema);
export function decodeActivityRun(data: unknown): ActivityRun | null {
  return validEnvelope(data) ? data : null;
}

const prefix = 'edu-circuit:activity:ohms-law:r1:student:v1';
export const activeRunKey = channelStorageKey(prefix + ':active');
export const activityRunKey = (id: string) => channelStorageKey(prefix + ':run:' + id);
export type ActivityStorage = Pick<Storage,'getItem'|'setItem'>;
export interface ActivitySource { raw: string | null; active: string | null }
export function readActivitySource(storage?: ActivityStorage): ActivitySource & { failed: boolean } {
  let active: string | null = null;
  try {
    const store = storage ?? localStorage;
    active = store.getItem(activeRunKey);
    if (active === null) return { raw:null, active, failed:false };
    if (!/^[\w-]{1,100}$/.test(active)) return {raw:null,active,failed:true};
    const raw = store.getItem(activityRunKey(active));
    return {active, raw, failed:raw === null};
  } catch { return {active,raw:null,failed:true}; }
}
export function saveActivity(run: ActivityRun, previous: ActivitySource, storage?: ActivityStorage):
  { ok: true; raw: string; active: string } | { ok: false; reason: 'conflict'|'failure' } {
  try {
    if (!validEnvelope(run)) return { ok:false, reason:'failure' };
    const store = storage ?? localStorage;
    const key = activityRunKey(run.runId);
    const raw = JSON.stringify(run);
    const current = store.getItem(key);
    if (store.getItem(activeRunKey) !== previous.active ||
      (current !== (previous.active === run.runId ? previous.raw : null) && current !== raw)) return { ok: false, reason: 'conflict' };
    store.setItem(key, raw);
    if (previous.active !== run.runId) store.setItem(activeRunKey,run.runId);
    return { ok: true, raw, active: run.runId };
  } catch { return { ok: false, reason: 'failure' }; }
}
