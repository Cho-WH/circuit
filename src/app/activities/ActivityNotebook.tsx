import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { conditionKey, normalGroups, relationshipQuestion, type ActivityResponse, type ActivityRun, type ActivitySample } from '../../activity';
import { notationWidth } from '../../component-library';
import { formatQuantity } from '../../quantity';
import * as q from '../../rational';
import { Notation, SvgNotation } from '../Notation';
import type { ActivityRecordReceiptData } from './ActivityRecordReceipt';
import { axisLimit, baseUnitReading, comparisonRecords, sampleReadings as measure, type Comparison } from './notebook-readings';
import './activity-notebook.css';

export { ActivityRecordReceipt, createActivityRecordReceipt, type ActivityRecordReceiptData } from './ActivityRecordReceipt';
export { baseUnitReading } from './notebook-readings';

const relationshipChoices=relationshipQuestion.options;

interface NotebookProps {
  run: ActivityRun;
  onRemove: (id: string) => void;
  onRestore: () => void;
  receipt?: ActivityRecordReceiptData | null;
  comparison?:Comparison|null;
}

interface GraphProps {
  samples: ActivitySample[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  recent?: ActivityRecordReceiptData;
  comparison?:Comparison|null;
}

function ScatterPlot({ samples, selectedId, onSelect, recent, comparison }: GraphProps) {
  const plot = useRef<SVGSVGElement>(null);
  const [frame, setFrame] = useState({ width: 420, height: 178 });
  useEffect(() => {
    if (!plot.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width <= 0 || height <= 0) return;
      // Keep the axis type and point targets readable inside a narrow notebook panel.
      const nextWidth = Math.min(420, Math.round(width)), nextHeight = Math.min(178, Math.round(height));
      setFrame(old => old.width === nextWidth && old.height === nextHeight ? old : { width: nextWidth, height: nextHeight });
    });
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);
  const xLimit = axisLimit(samples.map(sample => sample.voltage));
  const yLimit = axisLimit(samples.map(sample => q.abs(sample.current)));
  const ticks = [q.rational(1n, 2n), q.ONE];
  const yLabels = ticks.map(tick => baseUnitReading(q.mul(yLimit, tick), 'A'));
  const left = Math.max(40, ...yLabels.map(label => Math.ceil(notationWidth(label, 12)) + 13));
  const { width, height } = frame;
  const right = width - Math.max(34, notationWidth(baseUnitReading(xLimit, 'V'), 12) / 2 + 5);
  const top = height < 120 ? 19 : 25, bottom = height - 41;
  const x = (voltage: q.Scalar) => left + q.toNumber(q.div(voltage, xLimit)) * (right - left);
  const y = (current: q.Scalar) => bottom - q.toNumber(q.div(q.abs(current), yLimit)) * (bottom - top);
  const closePair = comparison && Math.abs(x(comparison.high.voltage) - x(comparison.low.voltage)) < 50 &&
    Math.abs(y(comparison.high.current) - y(comparison.low.current)) < 24;
  const quarterLines = [.25, .75].map(fraction =>
    `M${left + fraction * (right - left)} ${top}V${bottom} M${left} ${bottom - fraction * (bottom - top)}H${right}`
  ).join(' ');

  return (
    <figure className="activity-scatter">
      <figcaption className="activity-plot-caption">전압–전류 그래프</figcaption>
      <svg ref={plot} viewBox={`0 0 ${width} ${height}`} role="group" aria-label="측정한 전압과 전류의 산점도">
        <text x={left} y={14} className="activity-axis-name">전류 (A)</text>
        <path d={quarterLines} className="activity-graph-ruling" aria-hidden="true" />
        {ticks.map((tick, i) => {
          const voltage = q.mul(xLimit, tick), current = q.mul(yLimit, tick);
          return (
            <g key={i} aria-hidden="true">
              <path className="activity-grid-line" d={`M${left} ${y(current)}H${right} M${x(voltage)} ${top}V${bottom}`} />
              <text x={left - 8} y={y(current) + 4} textAnchor="end" className="activity-axis-tick">{yLabels[i]}</text>
              <SvgNotation x={x(voltage)} y={bottom + 19} textAnchor="middle" fontSize={12} text={baseUnitReading(voltage, 'V')} />
            </g>
          );
        })}
        <path className="activity-axis-line" d={`M${left} ${top}V${bottom}H${right}`} />
        <text x={left - 8} y={bottom + 15} textAnchor="end" className="activity-axis-tick">0</text>
        <text x={right} y={height - 4} textAnchor="end" className="activity-axis-name">전압 (V)</text>
        {samples.map((sample, i) => {
          const reading = measure(sample);
          const label = `${i + 1}번 점, 전압 ${reading.voltage} V, 전류 ${reading.current} A`;
          const pointX = x(sample.voltage), labelOnLeft = pointX > width * .75;
          const compared=sample.id===comparison?.low.id || sample.id===comparison?.high.id;
          // Offset the lower record's number below the pair when two plotted values nearly coincide.
          const labelY=closePair && sample.id===comparison?.low.id?15:-7;
          return (
            <g key={sample.id} className="activity-scatter-point" transform={`translate(${pointX} ${y(sample.current)})`}
              role="button" tabIndex={0} aria-label={label} aria-pressed={selectedId === sample.id}
              data-compared={compared||undefined} aria-description={compared?'비교할 두 기록 중 하나':undefined}
              onClick={() => onSelect(sample.id)}
              onKeyDown={event => {
                if (event.key === ' ' || event.key === 'Enter') {
                  event.preventDefault();
                  onSelect(sample.id);
                }
              }}>
              <title>{label}</title>
              <circle r={12} fill="transparent" />
              <circle className="activity-point-ring" r={8} />
              <circle className="activity-point-dot" r={4.5} />
              {(compared || sample.id === selectedId) && <text className="activity-point-label" x={labelOnLeft ? -10 : 10} y={labelY}
                textAnchor={labelOnLeft ? 'end' : 'start'} aria-hidden="true">{i + 1}번</text>}
              {recent?.sample.id === sample.id && <circle className="activity-point-pulse" key={recent.sequence} r={9} aria-hidden="true" />}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

function comparisonQuestion(pair?:Comparison|null) {
  if(!pair) return '다른 전압에서 측정하면 전류는 어떻게 달라질까요?';
  return `${pair.lowNumber}번과 ${pair.highNumber}번`+(pair.doubled?'은 전압이 두 배 차이예요. 전류는 몇 배 차이인가요?':
    '을 보세요. 전압이 커지면서 전류는 어떻게 달라졌나요?');
}

function ComparisonQuestions({ comparison }: {comparison?:Comparison|null}) {
  return <details className="activity-help-questions" open>
    <summary>비교할 때 생각해 볼 질문</summary>
    <p>{comparisonQuestion(comparison)}</p><p>그래프의 점들은 어떤 모양으로 놓여 있나요?</p>
  </details>;
}

interface SampleGroupProps {
  samples: ActivitySample[];
  onRemove?: NotebookProps['onRemove'];
  showQuestions?: boolean;
  recent?: ActivityRecordReceiptData;
  comparison?:Comparison|null;
}

function SampleGroup({ samples, onRemove, showQuestions = false, recent,comparison }: SampleGroupProps) {
  const [selectedId, setSelectedId] = useState<string | null>(() => samples.length === 1 ? samples[0].id : null);
  useEffect(() => { if (recent) setSelectedId(recent.sample.id); }, [recent]);
  const [panel, setPanel] = useState<'table' | 'graph'>('table');
  const [dismissedSequence, setDismissedSequence] = useState<number>();
  const highlight = recent?.sequence === dismissedSequence ? undefined : recent;
  function choosePanel(next: typeof panel) {
    setPanel(next);
    setDismissedSequence(recent?.sequence);
  }
  const selectedIndex = samples.findIndex(sample => sample.id === selectedId);
  const selected = samples[selectedIndex];
  const selectedModel = selected?.provenance.physicalModel === 'component';
  return <div className="activity-sample-group" data-panel={panel}>
    <div className="activity-view-switch" role="group" aria-label="기록 보기">
      <button type="button" aria-pressed={panel === 'table'} onClick={() => choosePanel('table')}>표 보기</button>
      <button type="button" aria-pressed={panel === 'graph'} onClick={() => choosePanel('graph')}>그래프 보기</button>
    </div>
    <div className="activity-data-panes">
      <div className="activity-table-scroll">
        <table className="activity-data-table">
          <caption className="activity-sr-only">정상 측정 기록</caption>
          <thead><tr><th scope="col">기록</th><th scope="col">전압 (V)</th><th scope="col">전류 (A)</th>
            {onRemove && <th scope="col"><span className="activity-sr-only">삭제</span></th>}
          </tr></thead>
          <tbody>{samples.map((sample, i) => {
            const reading = measure(sample);
            const compared=sample.id===comparison?.low.id || sample.id===comparison?.high.id;
            return <tr key={sample.id} data-compared={compared||undefined} className={sample.id === selectedId ? 'is-selected' : undefined} onClick={() => setSelectedId(sample.id)}>
              <th scope="row"><button type="button" className="activity-record-select" aria-label={`${i + 1}번 기록 선택`}
                aria-description={compared?'비교할 두 기록 중 하나':undefined} aria-pressed={sample.id === selectedId}>
                {i + 1}번
                {highlight?.sample.id === sample.id && <span key={highlight.sequence} className="activity-row-pulse" aria-hidden="true" />}
              </button></th>
              <td><Notation text={reading.voltage} /></td><td><Notation text={reading.current} /></td>
              {onRemove && <td><button type="button" className="activity-record-remove" aria-label={`${i + 1}번 기록 삭제`}
                onClick={event => { event.stopPropagation(); onRemove(sample.id); }}><Trash2 size={14} aria-hidden="true" /></button></td>}
            </tr>;
          })}</tbody>
        </table>
      </div>
      <ScatterPlot samples={samples} selectedId={selectedId} onSelect={setSelectedId} recent={highlight} comparison={comparison} />
    </div>
    {selected && <div className="activity-selected-reading">
      <strong>{selectedIndex + 1}번 기록</strong>
      <span>전원 설정 <Notation text={`${baseUnitReading(selected.sourceVoltage, 'V')} V`} /></span>
      <span>측정 전압 <Notation text={`${selectedModel || selected.voltage.approximation ? '≈ ' : ''}${q.exactText(selected.voltage)} V`} /></span>
      <span>전류 크기 <Notation text={`${selectedModel || selected.current.approximation ? '≈ ' : ''}${q.exactText(q.abs(selected.current))} A`} /></span>
    </div>}
    {showQuestions && <ComparisonQuestions comparison={comparison} />}
  </div>;
}

function groupLabel(samples: ActivitySample[]) {
  const { physicalModel, arithmeticQuality } = samples[0].provenance;
  return (physicalModel === 'component' ? '전원 내부 저항 반영' : '이상적인 전원') +
    (arithmeticQuality === 'approximate' ? ' · 근사 계산' : '');
}

export function ActivityEvidencePreview({ samples, comparison }: { samples: ActivitySample[]; comparison:Comparison|null }) {
  if (!samples.length) return <div className="activity-evidence-preview"><p>어떤 두 전압에서 전류를 측정해 비교해 볼까요?</p></div>;
  const {low,high,lowNumber,highNumber}=comparison??{low:samples[0],high:samples[0],lowNumber:1,highNumber:1};
  return <div className="activity-evidence-preview">
    <dl aria-label="내 기록의 낮은 전압과 높은 전압">
      {(low === high ? [low] : [low, high]).map(sample => {
        const reading = measure(sample);
        const label = low === high ? '측정 전압' : sample === low ? '낮은 전압' : '높은 전압';
        return <div key={sample.id}><dt>{label} · {sample === low ? lowNumber : highNumber}번 기록</dt>
          <dd><Notation text={`${reading.voltage} V`} /> · <Notation text={`${reading.current} A`} /></dd>
        </div>;
      })}
    </dl>
    <p>{comparisonQuestion(comparison)}</p>
  </div>;
}

function OverloadObservations({ samples, onRemove }: { samples: ActivitySample[]; onRemove: NotebookProps['onRemove'] }) {
  if (!samples.length) return null;
  return <details className="activity-overloads">
    <summary>과부하 관찰 기록 · {samples.length}개</summary>
    <p>정리용 3점에는 포함되지 않아요.</p>
    <ol>{samples.map((sample, i) => {
      const reading = measure(sample);
      return <li key={sample.id}>
        <div className="activity-overload-heading">
          <strong>관찰 {i + 1}</strong>
          <button type="button" className="activity-record-remove" aria-label={`과부하 관찰 ${i + 1} 삭제`}
            onClick={() => onRemove(sample.id)}><Trash2 size={14} aria-hidden="true" /></button>
        </div>
        <dl className="activity-observation-values">
          <div><dt>전원 설정</dt><dd><Notation text={`${baseUnitReading(sample.sourceVoltage, 'V')} V`} /></dd></div>
          <div><dt>측정 전압</dt><dd><Notation text={`${reading.voltage} V`} /></dd></div>
          <div><dt>전류 크기</dt><dd><Notation text={`${reading.current} A`} /></dd></div>
        </dl>
        {sample.reasons.map((reason, index) => <p key={index}><Notation text={reason}/></p>)}
      </li>;
    })}</ol>
  </details>;
}

export function ActivityResponseReview({ response,onRevise }: { response: ActivityResponse;onRevise?:()=>void }) {
  const choice = relationshipChoices.find(option => option.value === response.choice);
  const pair=comparisonRecords(response.evidence);
  const low=pair && measure(pair.low), high=pair && measure(pair.high);
  const correct=response.choice===relationshipQuestion.correct;
  const doubledCurrent=pair?.doubled && q.equal(q.mul(q.abs(pair.low.current),2),q.abs(pair.high.current));
  return <div className="activity-response-review">
    <div className="activity-result-feedback">
      <h3>{correct?'같은 저항에서 전압과 전류는 정비례해요.':'두 기록의 전류를 다시 비교해 보세요.'}</h3>
      {pair && low && high && <p className="activity-pair-feedback">{pair.lowNumber}번에서 {pair.highNumber}번으로 전압이 <Notation text={`${low.voltage} V`}/>에서 <Notation text={`${high.voltage} V`}/>로 커졌어요.
        {' '}전류도 <Notation text={`${low.current} A`}/>에서 <Notation text={`${high.current} A`}/>로 커졌어요.</p>}
      <p>{doubledCurrent?'전압이 두 배가 되자 전류도 두 배가 됐어요.':
        correct?'같은 저항에서 전류는 전압과 같은 비율로 달라져요.':
        response.choice==='inverse'?'전압을 높였을 때 전류가 줄었나요, 늘었나요?':'전압을 높여도 전류가 그대로였나요?'}</p>
      <dl><dt>내가 고른 관계</dt><dd>{choice?.label}</dd>
        {response.explanation && <><dt>내 한 줄 설명</dt><dd>{response.explanation}</dd></>}
      </dl>
      {onRevise && <button type="button" className={correct?'activity-revise':'primary activity-revise'} onClick={onRevise}>
        {correct?'답변 수정하기':'답변 다시 생각하기'}</button>}
    </div>
    <section className="activity-result-evidence" aria-label="결과 확인 당시의 기록">
      <header className="activity-data-heading"><h3>결과 확인 당시의 기록</h3><span>{response.evidence.length}점</span>
        {response.evidence.length > 0 && <small>{groupLabel(response.evidence)}</small>}
      </header>
      {response.evidence.length > 0 && <SampleGroup samples={response.evidence} comparison={pair} />}
    </section>
  </div>;
}

export function ActivityNotebook({ run, onRemove, onRestore, receipt,comparison }: NotebookProps) {
  const groups = normalGroups(run);
  const overloads = run.samples.filter(sample => sample.classification === 'overload');
  const [condition, setCondition] = useState<string | null>(null);
  const [recent, setRecent] = useState<ActivityRecordReceiptData>();
  const { samples, stage, view } = run;
  // Opening the notebook after recording shows the data without replaying a capture.
  const consumedSequence = useRef(receipt?.sequence);
  useEffect(() => {
    if (!receipt || receipt.sequence === consumedSequence.current || stage !== 'experiment') {
      setRecent(undefined);
      return;
    }
    const stored = samples.find(sample => sample.id === receipt.sample.id && sample.recordedAt === receipt.sample.recordedAt);
    if (!stored) return;
    consumedSequence.current = receipt.sequence;
    if (stored.classification === 'normal') {
      setRecent({ ...receipt, sample: stored });
      setCondition(conditionKey(stored));
    } else setRecent(undefined);
  }, [samples, stage, view, receipt]);
  useEffect(() => {
    if (!recent) return;
    const timer = window.setTimeout(() => setRecent(undefined), 1000);
    return () => window.clearTimeout(timer);
  }, [recent]);
  const displayed = groups.find(group => conditionKey(group[0]) === condition) ?? groups[0];
  const showingEvidence = displayed === groups[0];
  const reflection = stage === 'reflection';
  const showCondition = groups.length > 1 || displayed?.[0].provenance.physicalModel === 'component'
    || displayed?.[0].provenance.arithmeticQuality === 'approximate';
  return <section className="activity-notebook" aria-label="탐구 노트">
    <header className="activity-data-heading">
      <h3>{reflection ? '내 측정 기록' : '측정 기록'}</h3>
      {run.resistance !== null && <span className="activity-page-resistance">저항 <Notation text={formatQuantity(run.resistance, 'Ω')} /></span>}
      {reflection && <span>{displayed?.length ?? 0}점</span>}
      {groups.length > 1 ? <select aria-label="비교할 측정 조건" value={conditionKey(displayed[0])}
        onChange={event => { setRecent(undefined); setCondition(event.target.value); }}>
        {groups.map((group, i) => <option key={conditionKey(group[0])} value={conditionKey(group[0])}>
          {groupLabel(group)} · {group.length}점{i === 0 ? ' (정리용)' : ''}
        </option>)}
      </select> : showCondition && displayed && <small>{groupLabel(displayed)}</small>}
      {run.deleted && <button type="button" className="activity-restore" onClick={onRestore}>
        <RotateCcw size={14} aria-hidden="true" />마지막 삭제 복구</button>}
    </header>
    {displayed ? <SampleGroup key={conditionKey(displayed[0])} samples={displayed} onRemove={onRemove}
      showQuestions={reflection && showingEvidence} comparison={showingEvidence?comparison:null}
      recent={recent && displayed.includes(recent.sample) ? recent : undefined} />
      : <p className="activity-note-empty">아직 정상 기록이 없어요. <strong>노트에 기록</strong>을 누르면 측정한 전압과 전류가 표와 그래프에 함께 나타나요.</p>}
    <OverloadObservations samples={overloads} onRemove={onRemove} />
    {run.response && run.stage !== 'result' && <details className="activity-prior-result">
      <summary>이전 결과 다시 보기</summary>
      <ActivityResponseReview response={run.response} />
    </details>}
  </section>;
}
