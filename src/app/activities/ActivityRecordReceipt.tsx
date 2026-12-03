import { normalGroups, type ActivityRun, type ActivitySample } from '../../activity';
import { notationWidth } from '../../component-library';
import * as q from '../../rational';
import { Notation } from '../Notation';
import { axisLimit, baseUnitReading, sampleReadings } from './notebook-readings';

export interface ActivityRecordReceiptData {
  sample: ActivitySample;
  kind: 'first' | 'added' | 'updated' | 'overload-added' | 'overload-updated';
  rowNumber: number;
  sequence: number;
}

/** Called only for a successful addSample. A replacement keeps the earlier row's ID. */
export function createActivityRecordReceipt(before: ActivityRun, next: ActivityRun, captured: ActivitySample, sequence: number): ActivityRecordReceiptData {
  const added = next.samples.length > before.samples.length;
  const sample = added ? next.samples[next.samples.length - 1] : next.samples.find((s, i) => s !== before.samples[i])!;
  const overload = captured.classification === 'overload';
  const rows = overload ? next.samples.filter(s => s.classification === 'overload') : normalGroups(next).find(group => group.includes(sample))!;
  const kind = overload ? (added ? 'overload-added' : 'overload-updated')
    : !before.firstRecorded ? 'first' : added ? 'added' : 'updated';
  return { sample, kind, rowNumber: rows.indexOf(sample) + 1, sequence };
}

function FirstPoint({ sample }: { sample: ActivitySample }) {
  const current = q.abs(sample.current);
  const xLimit = axisLimit([sample.voltage]), yLimit = axisLimit([current]);
  const xLabel = `${baseUnitReading(xLimit, 'V')} V`, yLabel = `${baseUnitReading(yLimit, 'A')} A`;
  const left = Math.ceil(notationWidth(yLabel, 10)) + 6;
  const right = left + 62, top = 8, bottom = 38;
  const x = left + q.toNumber(q.div(sample.voltage, xLimit)) * (right - left);
  const y = bottom - q.toNumber(q.div(current, yLimit)) * (bottom - top);
  return <svg className="activity-receipt-chart" viewBox={`0 0 ${right + 9} 53`} aria-hidden="true">
    <path d={`M${left} ${top}V${bottom}H${right}`} className="activity-axis-line" />
    <text x={left - 4} y={top + 3} textAnchor="end">{yLabel}</text>
    <text x={left - 4} y={bottom + 4} textAnchor="end">0</text>
    <text x={right} y={51} textAnchor="end">{xLabel}</text>
    <path d={`M${left} ${y}H${x}V${bottom}`} className="activity-grid-line" />
    <circle cx={x} cy={y} r={3.8} className="activity-receipt-dot" />
  </svg>;
}

const receiptText = {
  first: '첫 기록 완성. 첫 측정이 표와 그래프에 기록됐어요.',
  added: '새 기록과 그래프 점을 추가했어요.',
  updated: '같은 전압의 기록과 점을 갱신했어요.',
  'overload-added': '과부하 관찰을 따로 기록했어요.',
  'overload-updated': '같은 전압의 과부하 관찰을 갱신했어요.',
};

export function ActivityRecordReceipt({ receipt, notebookOpen = false }: { receipt?: ActivityRecordReceiptData | null; notebookOpen?: boolean }) {
  if (!receipt) return <div className="activity-receipt-status" role="status" aria-atomic="true" />;
  const { kind, sample, rowNumber, sequence } = receipt;
  const { voltage, current } = sampleReadings(sample);
  const overload = sample.classification === 'overload';
  const firstGuide = notebookOpen ? `노트에서 ${rowNumber}번 행과 점을 찾아보세요.` : '탐구 노트를 열어 첫 점을 확인해 보세요.';
  return <div className="activity-receipt-status" role="status" aria-atomic="true">
    <div className={`activity-record-receipt ${kind === 'first' ? 'is-first' : ''} ${overload ? 'is-overload' : ''}`} key={sequence}>
      <span className="activity-sr-only">{receiptText[kind]} {overload ? '관찰' : '기록'} {rowNumber}번, 전압 {voltage} V, 전류 {current} A.
        {kind === 'first' && ` ${firstGuide}`}</span>
      {kind === 'first' ? <div className="activity-first-receipt" aria-hidden="true">
        <div className="activity-first-completion">
          <strong><svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m3.5 12.5 5.6 5.6L21 6.2" />
          </svg>첫 기록 완성</strong>
          <p>{firstGuide}</p>
        </div>
        <div className="activity-receipt-transfer">
          <table><thead><tr><th>노트 기록</th><th>전압</th><th>전류</th></tr></thead>
            <tbody><tr><th>{rowNumber}번</th><td><Notation text={`${voltage} V`} /></td><td><Notation text={`${current} A`} /></td></tr></tbody>
          </table>
          <span className="activity-receipt-arrow" />
          <figure className="activity-receipt-plot"><FirstPoint sample={sample} /><figcaption>{rowNumber}번 점</figcaption></figure>
        </div>
      </div> : <div className="activity-next-receipt" aria-hidden="true">
        <strong>{overload ? '과부하 관찰' : '측정 기록'} {rowNumber}번</strong>
        <span className="activity-receipt-values"><Notation text={`${voltage} V`} /> · <Notation text={`${current} A`} /></span>
        <span>{kind === 'added' ? `그래프에 ${rowNumber}번 점을 추가했어요.` : receiptText[kind]}</span>
      </div>}
    </div>
  </div>;
}
