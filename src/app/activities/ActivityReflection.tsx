import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { componentValue } from '../../component-library';
import { Notation } from '../Notation';
import { canReflect, normalGroups, predictionQuestion, relationshipQuestion, type ActivityRun } from '../../activity';
import { useCompactLayout } from '../useCompactLayout';
import { ActivityEvidencePreview, ActivityNotebook, ActivityResponseReview } from './ActivityNotebook';
import { comparisonRecords } from './notebook-readings';

const explanationLimit = 240;

interface ReflectionProps {
  run: ActivityRun;
  classroom?:boolean;
  onChangeDraft: (draft: ActivityRun['draft']) => void;
  onSubmit: () => void;
  onExplore: () => void;
  onRevise: () => void;
  onRemove: (id: string) => void;
  onRestore: () => void;
}

export function ActivityReflection({ run,classroom=false, onChangeDraft, onSubmit, onExplore,onRevise, onRemove, onRestore }: ReflectionProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [showNotebook, setShowNotebook] = useState(false);
  const compact = useCompactLayout();
  const formId = useId();
  const statusId = useId();
  const result = run.stage === 'result' ? run.response : null;
  const resultResistor = result?.evidence[0]?.documentSnapshot.components.find(c => c.id === 'resistor');
  const evidence = normalGroups(run)[0] ?? [];
  const comparison=comparisonRecords(evidence);
  const count = evidence.length;
  const eligible = canReflect(run);
  useEffect(() => { heading.current?.focus(); }, [run.stage]);

  if(classroom) return <section className="activity-reflection" aria-label="내 실험 기록">
    <header className="activity-reflection-head"><h2 ref={heading} tabIndex={-1}>내 실험 기록</h2>
      <button type="button" onClick={onExplore}><ArrowLeft size={16}/>더 탐구하기</button></header>
    <p>두 기록을 비교해 보세요. 선생님이 정리 문제를 보내면 눈맞춤 교실에서 답하세요.</p>
    <ActivityNotebook run={run} comparison={comparison} onRemove={onRemove} onRestore={onRestore}/>
  </section>;

  return <section className="activity-reflection" aria-label={result ? '탐구 결과' : '정리하고 응답하기'}>
    <header className="activity-reflection-head">
      <h2 ref={heading} tabIndex={-1}>{result ? '탐구 결과' : '정리하고 응답하기'}</h2>
      {result && <button type="button" title="인쇄 창에서 ‘PDF로 저장’을 선택하세요" onClick={()=>window.print()}>
        <Printer size={16} aria-hidden="true"/>PDF로 출력</button>}
      <button type="button" onClick={onExplore}><ArrowLeft size={16} aria-hidden="true" />더 탐구하기</button>
    </header>
    {result ? <article className="activity-final-card">
      <header className="activity-print-heading"><h1>옴의 법칙 탐구 결과</h1>
        {resultResistor && <p>저항 <Notation text={componentValue(resultResistor)}/></p>}
      </header>
      {run.prediction && <p className="activity-result-prediction"><strong>실험 전 내 예측:</strong> {predictionQuestion.options.find(option=>option.value===run.prediction)?.label}</p>}
      <ActivityResponseReview response={result} onRevise={()=>{setShowNotebook(false);onRevise();}} />
    </article> : <>
      {compact && <div className="activity-view-switch activity-reflection-switch" role="group" aria-label="정리 화면 보기">
        <button type="button" aria-pressed={showNotebook} onClick={() => setShowNotebook(true)}>내 기록 · {count}점</button>
        <button type="button" aria-pressed={!showNotebook} onClick={() => setShowNotebook(false)}>내 응답</button>
      </div>}
      <div className="activity-reflection-body">
        <div className="activity-reflection-notebook" hidden={compact && !showNotebook}>
          <ActivityNotebook run={run} onRemove={onRemove} onRestore={onRestore} comparison={comparison} />
        </div>
        <form className="activity-response-form" hidden={compact && showNotebook}
          onSubmit={event => { event.preventDefault(); onSubmit(); }}>
          {compact && <ActivityEvidencePreview samples={evidence} comparison={comparison} />}
          <fieldset>
            <legend>{relationshipQuestion.prompt}</legend>
            <div className="activity-relationship-choices">
              {relationshipQuestion.options.map(option => (
                <label key={option.value}>
                  <input type="radio" name={formId} value={option.value} checked={run.draft.choice === option.value}
                    onChange={() => onChangeDraft({ ...run.draft, choice: option.value })} />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="activity-explanation-label">
            한 줄 설명 <span>(선택, {explanationLimit}자 이내)</span>
            <input type="text" maxLength={explanationLimit} value={run.draft.explanation}
              placeholder="판단에 도움이 된 기록이나 경향을 적어 보세요."
              onChange={event => {
                const explanation = event.currentTarget.value.replace(/[\r\n]+/g, ' ').slice(0, explanationLimit);
                onChangeDraft({ ...run.draft, explanation });
              }} />
          </label>
          <div className="activity-submit">
            <button className="primary" type="submit" disabled={!eligible || !run.draft.choice} aria-describedby={statusId}>결과 확인</button>
            <p id={statusId}>{!eligible
              ? `같은 조건의 정상 기록을 ${Math.max(0, 3 - count)}점 더 모으면 결과를 확인할 수 있어요.`
              : !run.draft.choice ? '내 기록에서 찾은 관계를 하나 고르세요.' : ''}</p>
          </div>
        </form>
      </div>
    </>}
  </section>;
}
