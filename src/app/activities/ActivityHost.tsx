import { useId, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { enterReflection, newActivityRun, predictionQuestion, removeSample, restoreSample, resistanceChoices, submitResponse, type ActivityRun } from '../../activity';
import { ArrowLeft, ArrowRight, Check, CheckCheck, Circle, Clock3, Ellipsis, ChartLine, Link2, RotateCcw, TrendingDown, TrendingUp, Minus, ChevronRight } from 'lucide-react';
import { ActionMenu } from '../ActionMenu';
import { GuideDialog } from '../GuideDialog';
import { useDialogFocus } from '../useDialogFocus';
import { PartSymbol } from './OhmAssembly';
import { ActivityReflection } from './ActivityReflection';
import { createOhmCircuit } from './ohm-circuit';
import { classroomStorage, loadActivity, saveActivity } from './storage';
import { EyemeetDialog } from './EyemeetDialog';
import './activity.css';

export interface ActivityBinding {
  run: ActivityRun;
  classroom?:boolean;
  update: Dispatch<SetStateAction<ActivityRun>>;
}
const predictionIcons={increases:TrendingUp,constant:Minus,decreases:TrendingDown};
function freshRun(classroom:boolean):ActivityRun {
  const run=newActivityRun(crypto.randomUUID(),createOhmCircuit());
  return classroom?{...run,stage:'assembly'}:run;
}
export function ActivityHost({ onExit, children,classroom=false }: { onExit: () => void; children: (binding: ActivityBinding) => ReactNode;classroom?:boolean }) {
  const storage=classroom?classroomStorage:undefined;
  const [saved, setSaved] = useState(() => loadActivity(storage));
  const previous = useRef({ active: saved.active, raw: saved.raw });
  const [run, setRun] = useState<ActivityRun | null>(()=>!classroom?null:
    saved.run && !saved.run.prediction && !saved.run.response && !saved.run.draft.choice && !saved.run.draft.explanation &&
    ['assembly','experiment','reflection'].includes(saved.run.stage)?saved.run:freshRun(true));
  const [connectOpen,setConnectOpen]=useState(false);
  const [warning,setWarning] = useState('');
  const [confirmRestart,setConfirmRestart] = useState(false);
  function start() {
    const fresh = loadActivity(storage);
    previous.current = { active: fresh.active, raw: fresh.raw };
    setWarning(''); setConfirmRestart(false);
    setRun(freshRun(classroom));
  }
  function update(action: SetStateAction<ActivityRun>) {
    setRun(value => value && (typeof action === 'function' ? action(value) : action));
  }
  useLayoutEffect(() => {
    if (!run) return;
    if (previous.current.active === run.runId && previous.current.raw === JSON.stringify(run)) return;
    const result = saveActivity(run,previous.current,storage);
    if (result.ok) { previous.current = result; setWarning(''); }
    else setWarning(result.reason === 'conflict' ? '다른 탭에서 활동이 바뀌어 이 탭의 저장을 멈췄어요.' : '이 기기에 저장하지 못했어요. 현재 화면에서 탐구를 계속할 수 있어요.');
  },[run,storage]);
  function catalog() {
    if (warning && !window.confirm('이 탭에 저장되지 않은 실험이 있어요. 활동 목록으로 돌아갈까요?')) return;
    setRun(null); setSaved(loadActivity()); setWarning(''); setConfirmRestart(false);
  }
  if (!run) return <main className="activity-catalog">
    <div className="ohm-catalog-inner">
      <div className="ohm-catalog-tools"><button className="activity-back" onClick={onExit}><ArrowLeft size={16}/>회로 만들기로 돌아가기</button>
        <button type="button" className="eyemeet-connect" aria-haspopup="dialog" onClick={()=>setConnectOpen(true)}>
          <Link2 size={16}/>눈맞춤 교실 연결하기</button></div>
      <h1>탐구 활동</h1>
      <article className="ohm-lesson-card">
        <div className="ohm-cover" aria-hidden="true"><CircuitCover/></div>
        <div className="ohm-lesson-copy"><div className="activity-subject"><ChartLine size={15}/>중학교 과학 <span>·</span><Clock3 size={14}/>10~15분</div>
          <h2>옴의 법칙</h2><p className="ohm-lesson-goal">같은 저항에서 전압을 바꾸면<br/>전류는 어떻게 달라질까요?</p>
          <p>직접 만든 회로에서 전압과 전류를 재고, 내 표와 그래프로 그 관계를 설명해 보세요.</p>
          <dl><div><dt>전원</dt><dd>0~20 V · 1 V 단위</dd></div><div><dt>저항</dt><dd>{resistanceChoices.join(' · ')} Ω 중 선택</dd></div></dl>
          {saved.failed && <p role="alert">이전 활동을 읽을 수 없어요. 원본을 보존한 채 새 활동을 시작할 수 있어요.</p>}
          <div className="activity-actions">{saved.run ? <><button className="primary" onClick={()=>{
            previous.current=saved; setRun(saved.run);
          }}>이어하기<ArrowRight size={16}/></button><button onClick={()=>setConfirmRestart(true)}>새로 시작하기</button></> :
            <button className="primary" onClick={start}>활동 시작하기<ArrowRight size={16}/></button>}</div>
          {confirmRestart && <Restart onConfirm={start} onCancel={()=>setConfirmRestart(false)}/>}
        </div></article></div>{connectOpen && <EyemeetDialog onClose={()=>setConnectOpen(false)}/>}</main>;
  const step=run.stage==='prediction'||run.stage==='assembly'?0:run.stage==='experiment'?1:2;
  return <div className="activity-session" data-stage={run.stage} data-repairing={run.repairing||undefined}>
    <header className="activity-header"><div className="ohm-title"><ChartLine size={18}/><strong>옴의 법칙</strong></div>
      <ol className="ohm-stages" aria-label="활동 진행">{['준비','탐구','정리'].map((label,i)=>
        <li key={label} aria-current={i===step?'step':undefined} data-complete={i<step||undefined}>
          {i<step?<Check size={13}/>:<Circle size={8} fill={i===step?'currentColor':'none'}/>} {label}</li>)}</ol>
      <div className="ohm-session-menu"><span className="ohm-save" role="status" title={warning||(classroom?'이 탭에서 이어하기':'이 기기에 저장됨')}>
        <CheckCheck size={15} aria-hidden="true"/><span>{warning?'저장 대기':classroom?'이 탭에 저장':'저장됨'}</span></span>
        <ActionMenu label="활동 메뉴" contentLabel="활동 작업" trigger={<Ellipsis size={19}/>}>{close=><>
          <button role="menuitem" onClick={()=>close(()=>setConfirmRestart(true))}><RotateCcw size={15}/>새로 시작하기</button>
          {!classroom && <button role="menuitem" onClick={()=>close(catalog)}><ArrowLeft size={15}/>활동 목록</button>}
        </>}</ActionMenu></div></header>
    {warning && <p className="activity-warning" role="alert">{warning}</p>}
    {confirmRestart && <Restart onConfirm={start} onCancel={()=>setConfirmRestart(false)}/>}
    {run.stage==='prediction'?<section className="activity-intro"><div className="ohm-prediction-mark"><ChartLine size={22}/></div>
      <p className="activity-subject">실험 전 예측</p><h1>{predictionQuestion.prompt}</h1>
      <div className="ohm-prediction-options">{predictionQuestion.options.map(({value,label})=>{
        const Icon=predictionIcons[value];return <button key={value} aria-pressed={run.prediction===value} onClick={()=>update(r=>({...r,prediction:value}))}><Icon size={22}/>{label}
          {run.prediction===value&&<Check size={13} className="ohm-choice-mark"/>}</button>;})}</div>
      <button className="primary" onClick={()=>update(r=>({...r,stage:'assembly'}))}>{run.prediction?'예측을 남기고 실험하기':'먼저 실험하기'}<ChevronRight size={17}/></button>
    </section> : run.stage === 'reflection' || run.stage === 'result'
      ? <ActivityReflection run={run} classroom={classroom} onChangeDraft={draft=>{if(!classroom)update(r=>({...r,draft}));}} onSubmit={()=>{if(!classroom)update(submitResponse);}}
          onRevise={()=>update(r=>r.stage==='result'?enterReflection(r):r)}
          onExplore={()=>update(r=>({...r,stage:'experiment'}))} onRemove={id=>update(r=>removeSample(r,id))} onRestore={()=>update(restoreSample)} />
      : children({run,update,classroom})}
  </div>;
}
function Restart({ onConfirm,onCancel }: { onConfirm:()=>void; onCancel:()=>void }) {
  const dialog=useDialogFocus(true,onCancel);
  const title=useId();
  return createPortal(<GuideDialog dialogRef={dialog} titleId={title} title="새로 시작할까요?" eyebrow="새 활동 확인"
    size="compact" onClose={onCancel} closeLabel="새 활동 확인 닫기"
    footer={<><button onClick={onCancel}>취소</button><button className="primary" onClick={onConfirm}>새 활동 시작</button></>}>
    <p>처음부터 다시 실험합니다. ‘이어하기’도 새 활동으로 바뀝니다.</p>
  </GuideDialog>,document.body);
}

function CircuitCover() {
  return <svg viewBox="0 0 320 200" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
      <path d="M52 58V44H112 M208 44H268V156H52V148"/>
      <g transform="translate(52 103) rotate(90)"><PartSymbol slot="source"/></g>
      <g transform="translate(160 44)"><PartSymbol slot="resistor"/></g>
    </g>
  </svg>;
}
