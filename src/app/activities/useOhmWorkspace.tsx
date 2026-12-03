import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, Check, ChevronDown, ChevronRight, ChevronUp, NotebookPen, SlidersHorizontal } from 'lucide-react';
import { addSample, canReflect, enterReflection, firstVoltage, normalGroups, removeSample, restoreSample, type Resistance } from '../../activity';
import { adjustableParameter, type documentBounds } from '../../component-library';
import type { CircuitDocument, MeasurementAnchor, MeasurementAnchors, Rational } from '../../domain';
import type { Command, ExecuteCommandResult } from '../../editor';
import { formatQuantity } from '../../quantity';
import * as q from '../../rational';
import type { analyze } from '../analyze';
import type { MeasurementKind } from '../AnalysisTools';
import { Notation } from '../Notation';
import { ActivityNotebook, ActivityRecordReceipt, createActivityRecordReceipt, type ActivityRecordReceiptData } from './ActivityNotebook';
import type { ActivityBinding } from './ActivityHost';
import { ohmPolicy, slotCommands, type Slot } from './ohm-circuit';
import { captureOhmSample, ohmAttachments } from './observation';
import { OhmParts, OhmSlots } from './OhmAssembly';
import { CanvasCoach, ConnectionMark, coachText, nextCoachTarget, type ConnectionFeedback } from './OhmCoach';
import { OhmActionCard, type CardSize } from './OhmActionCard';
import { closelySpacedVoltages } from './notebook-readings';

interface Inputs {
  activity?: ActivityBinding; document:CircuitDocument; observation:ReturnType<typeof analyze>|null; anchors:MeasurementAnchors;
  locked:boolean; canRecord:boolean; isCurrent:()=>boolean; startedAnalysis:boolean; sourceControlOpen:boolean;
  adjusting:boolean; isolated:boolean; measurementKind:MeasurementKind|null; activeProbe:'red'|'black'; in2d:boolean;
  voltage:Rational|undefined; current:Rational|undefined;
  execute:(command:Command|readonly Command[],group?:object)=>ExecuteCommandResult;
  changeMode:(mode:'analysis'|'build')=>void; controlSource:(open:boolean)=>void;
  undo:()=>void; redo:()=>void; canUndo:boolean; canRedo:boolean;
}

function meterReading(value:q.Scalar|undefined,unit:'V'|'A',modelApproximation:boolean) {
  return formatQuantity(value,unit,{unitPrefix:'none',modelApproximation});
}

export function useOhmWorkspace(input:Inputs) {
  const { activity,document:doc,observation,anchors,execute }=input;
  const run=activity?.run;
  const [part,setPart]=useState<'source'|Resistance|null>(null);
  const [previewSlot,setPreviewSlot]=useState<Slot|null>(null);
  const [requestedSlot,setRequestedSlot]=useState<Slot|null>(null);
  const [notebookOpen,setNotebookOpen]=useState(false);
  const [paperMounted,setPaperMounted]=useState(false);
  const openedAfterSequence=useRef(0);
  const [inviteNotebook,setInviteNotebook]=useState(false);
  const notebookToggle=useRef<HTMLButtonElement>(null);
  const notebookWasOpened=useRef(false);
  const notebookId=useId();
  const [message,setMessage]=useState('');
  const [placed,setPlaced]=useState<Slot|null>(null);
  const [connection,setConnection]=useState<ConnectionFeedback|null>(null);
  const [receipt,setReceipt]=useState<ActivityRecordReceiptData|null>(null);
  const sequence=useRef(0);
  const pending=useRef<{tool:keyof MeasurementAnchors;anchor:MeasurementAnchor;document:CircuitDocument}|null>(null);
  const hintId=useId();
  const lastCardSize=useRef<CardSize|null>(null);
  const source=run && doc.components.find(c=>c.id==='source');
  const parameter=source&&adjustableParameter(source);
  const sourceAtFive=!!parameter && q.equal(parameter.value,firstVoltage);
  const atFirstVoltage=sourceAtFive && observation?.observedDocument===doc && !input.adjusting;
  const voltageEarned=useRef(run?.stage==='experiment' && sourceAtFive);
  const [voltageClaim,setVoltageClaim]=useState(false);
  const [voltageCheck,setVoltageCheck]=useState(false);
  const earnedContacts=useRef(new Set<keyof MeasurementAnchors>());
  const attachments=useMemo(()=>run?.stage==='experiment'?ohmAttachments(doc,observation?.compilation,anchors):null,
    [run?.stage,doc,observation?.compilation,anchors.red,anchors.black,anchors.current]);
  const redReady=!!attachments?.redReady, blackReady=!!attachments?.blackReady;
  const currentReady=input.current!==undefined && !!attachments?.currentTarget;
  const voltageAvailable=run?.stage==='experiment' && !run.firstRecorded && !run.repairing &&
    !input.locked && !input.isolated && input.startedAnalysis;
  function confirmVoltage(value:q.StoredScalar) {
    if(voltageAvailable && !voltageEarned.current) setVoltageClaim(q.equal(value,firstVoltage));
  }
  useLayoutEffect(()=>{
    if(!voltageAvailable || !atFirstVoltage || !input.sourceControlOpen || input.measurementKind) setVoltageCheck(false);
    if(!voltageClaim || input.adjusting || observation?.observedDocument!==doc) return;
    setVoltageClaim(false);
    if(!voltageAvailable || !atFirstVoltage || voltageEarned.current) return;
    voltageEarned.current=true;
    setVoltageCheck(true);
  },[voltageClaim,voltageAvailable,atFirstVoltage,input.adjusting,input.sourceControlOpen,input.measurementKind,doc,observation?.observedDocument]);
  useEffect(()=>{
    if(!voltageCheck) return;
    const timer=window.setTimeout(()=>setVoltageCheck(false),1300);
    return ()=>window.clearTimeout(timer);
  },[voltageCheck]);
  const connectionEnabled=run?.stage==='experiment' && !run.firstRecorded && !run.repairing &&
    !input.locked && !input.isolated && !input.adjusting && input.startedAnalysis && input.canRecord && observation?.observedDocument===doc;
  function notePlacement(tool:keyof MeasurementAnchors,anchor:MeasurementAnchor|null) {
    const alreadyConnected=tool==='red'?redReady:tool==='black'?blackReady:currentReady;
    pending.current=connectionEnabled && !alreadyConnected && anchor?{tool,anchor,document:doc}:null;
    setConnection(null);
  }
  useLayoutEffect(()=>{
    // A placement pulse belongs to this active observation and tool. It cannot resume after interruption.
    pending.current=null;
    setConnection(null);
  },[doc,connectionEnabled,input.in2d,input.measurementKind]);
  useEffect(()=>{
    const attempt=pending.current;
    pending.current=null;
    const previouslyEarned=attempt && earnedContacts.current.has(attempt.tool);
    if(redReady) earnedContacts.current.add('red');
    if(blackReady) earnedContacts.current.add('black');
    if(currentReady) earnedContacts.current.add('current');
    if(!attempt || previouslyEarned) return;
    const {tool,anchor}=attempt;
    // An engine update, a tool switch or restored anchors have no student placement to acknowledge.
    if(!connectionEnabled || attempt.document!==doc || anchors[tool]!==anchor) return;
    if(!(tool==='red'?redReady:tool==='black'?blackReady:currentReady)) return;
    const paired=redReady && blackReady && input.voltage!==undefined;
    setConnection({tool,anchor,result:tool==='current'?'current':paired?'voltage':tool,sequence:++sequence.current});
  },[doc,anchors.red,anchors.black,anchors.current,redReady,blackReady,currentReady,connectionEnabled,input.voltage]);
  useEffect(()=>{
    if(!placed) return;
    const timer=window.setTimeout(()=>setPlaced(null),1400);
    return ()=>window.clearTimeout(timer);
  },[placed]);
  useEffect(()=>{
    if(!connection) return;
    const timer=window.setTimeout(()=>setConnection(null),connection.result==='voltage'||connection.result==='current'?2100:1600);
    return ()=>window.clearTimeout(timer);
  },[connection]);
  useEffect(()=>{
    if(!receipt) return;
    const timer=window.setTimeout(()=>setReceipt(null),receipt.kind==='first'?5200:3200);
    return ()=>window.clearTimeout(timer);
  },[receipt]);
  useEffect(()=>{
    setReceipt(null);
  },[run?.view,run?.stage]);
  useEffect(()=>{
    if (!message) return;
    const timer=window.setTimeout(()=>setMessage(''),2600);
    return ()=>window.clearTimeout(timer);
  },[message,run?.samples]);

  const result=useMemo(()=>{
    if (!run || run.stage!=='experiment' || run.repairing || !input.startedAnalysis || !observation || !input.canRecord || input.adjusting || input.isolated) return null;
    const captured=captureOhmSample(doc,observation,anchors,'preview','2000-01-01T00:00:00.000Z');
    if(!run.firstRecorded && captured.ok && (captured.sample.classification!=='normal' || !q.equal(captured.sample.sourceVoltage,firstVoltage))) return null;
    return captured;
  },[run?.runId,run?.stage,run?.repairing,run?.firstRecorded,input.startedAnalysis,observation,input.canRecord,input.adjusting,input.isolated,doc,anchors.red,anchors.black,anchors.current]);
  if(!activity || !run) return {};
  const {update}=activity;
  const begin=()=>{
    if(!ohmPolicy(run.resistance,true,undefined,!run.response).accepts(doc)) return;
    if(run.repairing && !run.firstRecorded) {
      const source=doc.components.find(c=>c.id==='source');
      const control=source&&adjustableParameter(source);
      if(input.adjusting || !control || !q.equal(control.value,firstVoltage)) return;
    }
    input.changeMode('analysis'); update(r=>({...r,stage:'experiment',repairing:false})); setPart(null);
  };
  if(run.stage==='assembly') {
    const count=doc.components.length;
    const ready=count===2;
    const remaining=count===1?(doc.components[0].id==='source'?'resistor':'source'):null;
    const requested=part===null&&!ready?remaining??requestedSlot:null;
    const action=ready?'실험을 시작해 전압과 전류를 재 보세요.':
      part==='source'?'전원을 회로 왼쪽 빈자리에 놓으세요.':
      part!==null?`${part} Ω 저항을 회로 위쪽 빈자리에 놓으세요.`:
      requested==='source'?'부품함에서 직류 전원을 고르세요.':
      requested==='resistor'?'부품함에서 저항값을 하나 고르세요.':'부품함에서 전원이나 저항을 먼저 고르세요.';
    const choose=(next:typeof part)=>{
      setRequestedSlot(null);
      if(typeof next==='number' && doc.components.some(c=>c.id==='resistor')) {
        execute({type:'SetProperties',id:'resistor',properties:{resistanceOhm:q.store(next)}}); setPart(null);
      } else setPart(next);
    };
    const place=(slot:Slot,selected:typeof part)=>{
      if(selected===null) {setRequestedSlot(slot);return;}
      if((slot==='source')!==(selected==='source')) return;
      if(execute(slotCommands(slot,selected==='source'?10:selected,doc.components.map(c=>c.label))).ok) {
        setPart(null); setPlaced(slot); setRequestedSlot(null); setPreviewSlot(null);
      }
    };
    return {
      guide:<OhmActionCard lastSize={lastCardSize} guiding label="회로 조립 안내" instruction={action} instructionId={hintId}
        heading={<><strong>회로 조립</strong><span className="ohm-action-step">{count} / 2 연결</span></>}>
        <button type="button" className="primary ohm-begin" disabled={!ready} aria-describedby={ready?hintId:undefined} onClick={begin}>
          실험 시작<ChevronRight size={15}/></button>
      </OhmActionCard>,
      palette:<OhmParts selected={part} requested={requested} hintId={hintId} onPreview={setPreviewSlot} document={doc} resistance={run.resistance} onChoose={choose}
        canUndo={input.canUndo} canRedo={input.canRedo} onUndo={()=>{setPlaced(null);input.undo();}} onRedo={()=>{setPlaced(null);input.redo();}}/>,
      overlay:(scale:number)=><OhmSlots document={doc} selected={part} preview={previewSlot??requestedSlot} onPlace={place} scale={scale} placed={placed} hintId={hintId}/>,
    };
  }
  const resistor=doc.components.find(c=>c.id==='resistor');
  const introductory=!run.firstRecorded;
  const metersAvailable=atFirstVoltage && !run.repairing && !input.locked && input.startedAnalysis;
  const mayChoose=(kind:MeasurementKind|null)=>!introductory || kind===null || (metersAvailable &&
    (kind==='voltage' || (kind==='current' && redReady && blackReady)));
  const mayPlace=(tool:keyof MeasurementAnchors)=>!introductory || (metersAvailable &&
    (tool==='red' || (tool==='black' && redReady) || (tool==='current' && redReady && blackReady)));
  const reversed=attachments?.reversed;
  const guiding=!run.firstRecorded;
  const nextTarget=guiding && !run.repairing && !input.locked && input.startedAnalysis
    ? input.isolated ? 'voltage'
    : nextCoachTarget({sourceOpened:input.sourceControlOpen,atFirstVoltage,redReady,blackReady,currentReady,
        tool:input.measurementKind,probe:input.activeProbe,in2d:input.in2d}) : null;
  const target=nextTarget==='record' && !result?.ok ? null : nextTarget;
  const canvasTarget=target==='source'?source?.id:target==='sensor'?resistor?.id:target==='red'?resistor?.terminals[0].id:target==='black'?resistor?.terminals[1].id:undefined;

  function record() {
    if(!run || !input.isCurrent() || !result?.ok || !observation) return;
    const captured=captureOhmSample(doc,observation,anchors,crypto.randomUUID(),new Date().toISOString());
    if(!captured.ok){setMessage(captured.reason);return;}
    if(!run.firstRecorded && (!atFirstVoltage || captured.sample.classification!=='normal' || !q.equal(captured.sample.sourceVoltage,firstVoltage))) return;
    const next=addSample(run,captured.sample);
    if(next===run)return;
    setMessage(''); setConnection(null);
    if(!run.firstRecorded && next.firstRecorded) {
      if(notebookOpen) notebookWasOpened.current=true;
      else if(!notebookWasOpened.current) setInviteNotebook(true);
    }
    setReceipt(createActivityRecordReceipt(run,next,captured.sample,++sequence.current));
    update(r=>addSample(r,captured.sample));
  }
  const repair=()=>{input.changeMode('build');input.controlSource(true);update(r=>({...r,repairing:true}));};
  function resetVoltage() {
    if(input.locked) repair();
    const committed=execute({type:'SetProperties',id:'source',properties:{voltageV:q.store(1),voltageVFraction:''}});
    if(committed.ok) { input.changeMode('analysis'); update(r=>({...r,repairing:false})); setMessage('시작 전압 1 V로 돌아왔어요.'); }
  }
  const evidence=normalGroups(run)[0]??[];
  const count=evidence.length;
  const suspended=run.repairing || input.isolated || !input.canRecord;
  const componentModel=observation?.result.provenance?.physicalModel==='component';
  const measuredVoltage=meterReading(suspended?undefined:input.voltage,'V',componentModel);
  const measuredCurrent=meterReading(!suspended && input.current!==undefined?q.abs(input.current):undefined,'A',componentModel);
  const response=connectionEnabled && connection && anchors[connection.tool]===connection.anchor?connection:null;
  const voltageFeedback=response && response.result!=='current'?response:null;
  const currentFeedback=response?.result==='current'?response:null;
  const localReading=voltageFeedback?.result==='voltage'?`전압 ${measuredVoltage}`:currentFeedback?`전류 ${measuredCurrent}`:null;
  const connectedReading=localReading?`${localReading}를 쟀어요.`:response?`${response.result==='red'?'빨강':'검정'} 탐침이 연결됐어요.`:'';
  const need=input.adjusting?'전압 입력을 확정하거나 자동 조절을 멈추세요.':input.isolated?'전압 탐침을 골라 전원을 연결한 측정으로 돌아가세요.':
    introductory&&!atFirstVoltage?'전원 설정에서 첫 측정 전압을 5 V로 맞추세요.':
    (!redReady || !blackReady)?(!anchors.red?'빨강 탐침을 저항 왼쪽에 놓으세요.':!anchors.black?'검정 탐침을 저항 오른쪽에 놓으세요.':'저항 왼쪽에 빨강, 오른쪽에 검정 탐침을 놓으세요.'):
    !currentReady?'저항이나 도선에 전류 센서를 놓으세요.':null;
  const recordStatus=run.repairing?'전압 조절 후 다시 분석':input.adjusting?'입력 확정 · 자동 조절 정지':input.isolated?'전압 탐침으로 전환':
    !input.canRecord?'현재 회로 분석 대기':introductory&&!atFirstVoltage?'첫 전압 5 V 설정 필요':
    !redReady?'빨강을 저항 왼쪽에 연결':!blackReady?'검정을 저항 오른쪽에 연결':!currentReady?'저항이나 도선에 센서 연결':
    result?.ok?'':'측정값 확인 중';
  let instruction=target ? coachText[target] : result && !result.ok ? result.reason : '현재 회로를 분석하고 있어요.';
  if (run.repairing) instruction=introductory?'5 V로 낮춘 뒤 ‘다시 분석하기’를 누르세요.':'전압을 낮춘 뒤 ‘다시 분석하기’를 누르세요.';
  else if (input.locked) instruction='정상 기록을 모으려면 ‘전압 수정하기’를 누르세요.';
  else if (input.adjusting && target==='setVoltage') instruction='5 V를 입력하고 확정하거나 슬라이더를 5 V에서 놓으세요.';
  else if (input.adjusting || input.isolated) instruction=need!;
  else if (reversed && target==='redTool') instruction='탐침 방향이 반대예요. 빨강 탐침을 선택하세요.';
  else if (reversed && target==='red') instruction='빨강 탐침을 저항 왼쪽 단자로 옮기세요.';
  else if (anchors.red && !redReady && target==='redTool') instruction='빨강 탐침을 다시 골라 저항 왼쪽으로 옮기세요.';
  else if (anchors.current && !attachments?.currentTarget && target==='sensor') instruction='전류 센서를 전원에서 저항 왼쪽 연결부로 옮기세요.';
  const freeGoal=count<3?`전압을 바꾸고 ‘노트에 기록’으로 ${3-count}점 더 모으세요.`:
    closelySpacedVoltages(evidence)?'전압 차이를 더 크게 해서 비교해 볼까요?':
    `${count}점 모았어요. 더 기록하거나 ‘${activity.classroom?'기록 살펴보기':'정리하기'}’를 누르세요.`;
  const step=!atFirstVoltage?1:!redReady?2:!blackReady?3:!currentReady?4:5;
  const milestones=[atFirstVoltage,redReady,blackReady,currentReady,run.firstRecorded];
  const firstReceipt=receipt?.kind==='first';
  const context=run.firstRecorded?(input.locked?'과부하 관찰':recordStatus||message):null;
  const action=run.repairing?instruction:input.locked?'과부하를 기록하거나 전압을 낮춰 보세요.':
    guiding?instruction:run.firstRecorded?freeGoal:recordStatus||'첫 기록을 남길 준비가 됐어요.';
  function toggleNotebook() {
    if(!notebookOpen) {
      openedAfterSequence.current=sequence.current;
      setPaperMounted(true);
      if(run?.firstRecorded) {notebookWasOpened.current=true;setInviteNotebook(false);}
    }
    setNotebookOpen(!notebookOpen);
  }
  function closeNotebook() {
    setNotebookOpen(false);
    notebookToggle.current?.focus({preventScroll:true});
  }
  const noteToggle=<button type="button" className="ohm-notebook-toggle" ref={notebookToggle} data-invite={inviteNotebook||undefined}
      aria-expanded={notebookOpen} aria-controls={notebookId} aria-label={notebookOpen?'탐구 노트 접기':'탐구 노트 열기'}
      title={inviteNotebook?'탐구 노트를 열어 표와 그래프를 확인해 보세요.':notebookOpen?'탐구 노트 접기':'탐구 노트 열기'}
      onClick={toggleNotebook}><BookOpen size={18}/><span className="ohm-notebook-action"><strong>{inviteNotebook?'탐구 노트 열기':'탐구 노트'}</strong>
        {inviteNotebook && <small>표와 그래프를 확인해 보세요</small>}</span>
      <strong className="ohm-edge-label">{notebookOpen?'접기':'노트'}</strong>
      {notebookOpen?<ChevronUp size={14}/>:<ChevronDown size={14}/>}
      {inviteNotebook && <span className="ohm-note-invite-hint" aria-hidden="true">노트 열기</span>}
    </button>;
  const noteHeader=<div className="ohm-notebook-handle"><div className="ohm-note-progress"><span className="ohm-count" aria-label={`정상 기록 ${count}점, 서로 다른 전압 3점부터 정리 가능`}>정상 {count}{count<3?' / 3':''}점</span>
    <button type="button" className="ohm-reflect" aria-label={activity.classroom?'기록 살펴보기':'정리하고 응답하기'} disabled={!canReflect(run)} title={count<3?`서로 다른 전압에서 정상 기록 ${3-count}점 더`:undefined}
      onClick={()=>update(enterReflection)}>{activity.classroom?'기록 살펴보기':'정리하기'}<ChevronRight size={16}/></button></div>
  </div>;

  return {
    notePlacement,mayChoose,mayPlace,confirmVoltage,voltageCheck,
    guide:<OhmActionCard lastSize={lastCardSize} guiding={guiding} recovery={input.locked||run.repairing} label={introductory?'첫 측정 안내':'자유 탐구 안내'}
      instruction={action} instructionId={hintId}
      heading={<><strong>{introductory?'첫 측정':'자유 탐구'}</strong>
          {(guiding || firstReceipt) && <span className="ohm-progress" role="img" aria-label={guiding?`첫 측정 5단계 중 ${step}단계`:'첫 측정 5단계 완료'}>
            {milestones.map((done,i)=><i key={i} data-done={done||firstReceipt||undefined} data-current={guiding && i===step-1||undefined}
              data-earned={Boolean([voltageCheck,response?.tool==='red',response?.tool==='black',response?.tool==='current',firstReceipt][i])||undefined}/>)}
          </span>}
          {context && <span className="ohm-action-status" role="status">{context}</span>}</>}>
      {input.locked&&!run.repairing && <button type="button" className="ohm-repair-link" aria-label="전압 수정하기" onClick={repair}>
        <AlertTriangle size={13}/>전압 수정하기</button>}
    </OhmActionCard>,
    notebook:<div className="ohm-side-notebook activity-inline-notebook" data-open={notebookOpen||undefined} data-paper-mounted={paperMounted||undefined}
      onKeyDown={e=>{if(notebookOpen && e.key==='Escape'&&!e.defaultPrevented){e.stopPropagation();closeNotebook();}}}
      onTransitionEnd={e=>{if(e.target===e.currentTarget && !notebookOpen && (e.propertyName==='width'||e.propertyName==='height')) setPaperMounted(false);}}>
      {noteToggle}
      <aside className="ohm-notebook-window" id={notebookId} aria-label="열린 탐구 노트" inert={!notebookOpen} aria-hidden={!notebookOpen}>
        {paperMounted && <div className="ohm-notebook-paper">
          <header className="ohm-notebook-panel-heading"><h2>탐구 노트</h2></header>
          <div className="ohm-notebook-pages"><ActivityNotebook run={run} receipt={notebookOpen && receipt && receipt.sequence>openedAfterSequence.current?receipt:null}
            onRemove={id=>{setReceipt(null);update(r=>removeSample(r,id));}} onRestore={()=>{setReceipt(null);update(restoreSample);}}/></div>
        </div>}
      </aside>
    </div>,
    coachTarget:target,
    hintId:target?hintId:undefined,
    describedTarget:canvasTarget?{id:canvasTarget,description:hintId}:undefined,
    canvasCoach:(scale:number,visible:ReturnType<typeof documentBounds>)=><>
      {response && <ConnectionMark feedback={response} document={doc} scale={scale} visible={visible} reading={localReading}/>}
      <CanvasCoach target={target} document={doc} scale={scale}/>
    </>,
    sourceSwitch:parameter && <button type="button" className="ohm-source-switch" aria-label="전원 전압 조절" aria-expanded={input.sourceControlOpen || run.repairing} data-coach={target==='source'||undefined}
      aria-describedby={target==='source'?hintId:undefined}
      disabled={run.repairing} onClick={()=>input.controlSource(!input.sourceControlOpen)}>
      <SlidersHorizontal size={16}/><span>전원 설정</span><b>{formatQuantity(parameter.value,'V')}</b>{input.sourceControlOpen?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</button>,
    sourceActions:<div className="ohm-source-actions">
      {!introductory && <button type="button" disabled={input.adjusting} onClick={resetVoltage}>시작 전압으로</button>}
      {run.repairing && <button className="primary" aria-describedby={guiding?hintId:undefined}
        disabled={input.adjusting || (introductory && (!parameter || !q.equal(parameter.value,firstVoltage)))} onClick={begin}>다시 분석하기</button>}
    </div>,
    footer:<section className="ohm-bench-footer" aria-label="측정과 탐구 노트">
      <div className="ohm-instrument" aria-label="현재 전압과 전류">
        <span className="activity-sr-only" role="status">{connectedReading}</span>
        <div key={'v'+(voltageFeedback?.sequence??'')} className="ohm-channel" data-connected={voltageFeedback?.result}><span>
          {voltageFeedback?<><Check size={13}/>{voltageFeedback.result==='voltage'?'전압을 쟀어요':voltageFeedback.result==='red'?'빨강 탐침 연결':'검정 탐침 연결'}</>:<><i className="ohm-v-dot"/>탐침 전압</>}</span>
          <output aria-label="측정 전압"><Notation text={measuredVoltage}/></output></div>
        <div key={'i'+(currentFeedback?.sequence??'')} className="ohm-channel" data-connected={currentFeedback?.result}><span>
          {currentFeedback?<><Check size={13}/>전류를 쟀어요</>:<><i className="ohm-i-dot"/>센서 전류</>}</span>
          <output aria-label="측정 전류"><Notation text={measuredCurrent}/></output></div>
        <div className="ohm-record-actions">
          <button type="button" className="ohm-record primary" title={!result?.ok&&need?need:undefined} data-coach={target==='record'||undefined} aria-describedby={target==='record'?hintId:undefined} disabled={!result?.ok} onClick={record}>
            <NotebookPen size={17}/>{result?.ok&&result.sample.classification==='overload'?'과부하 관찰 기록':'노트에 기록'}</button>
        </div>
      </div>
      {noteHeader}
      <div className="ohm-receipt-float"><ActivityRecordReceipt receipt={receipt} notebookOpen={notebookOpen}/></div>
    </section>,
  };
}
