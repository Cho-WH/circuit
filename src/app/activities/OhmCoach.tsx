import { notationWidth, terminalPosition, type documentBounds } from '../../component-library';
import type { CircuitDocument, MeasurementAnchor, MeasurementAnchors } from '../../domain';
import type { MeasurementKind } from '../AnalysisTools';
import { anchorPose, CurrentGlyph, ProbeGlyph } from '../measurement-tools';
import { SvgNotation } from '../Notation';
export type CoachTarget = 'source'|'setVoltage'|'voltage'|'redTool'|'blackTool'|'red'|'black'|'current'|'sensor'|'record';
interface Status { sourceOpened:boolean; atFirstVoltage:boolean; redReady:boolean; blackReady:boolean; currentReady:boolean;
  tool: MeasurementKind|null; probe: 'red'|'black'; in2d:boolean; }
export function nextCoachTarget(s:Status): CoachTarget {
  if (!s.atFirstVoltage) return s.sourceOpened?'setVoltage':'source';
  if (!s.redReady || !s.blackReady) {
    if (s.tool !== 'voltage' || !s.in2d) return 'voltage';
    if (!s.redReady) return s.probe === 'red' ? 'red' : 'redTool';
    return s.probe === 'black' ? 'black' : 'blackTool';
  }
  if (!s.currentReady) return s.tool==='current' && s.in2d ? 'sensor' : 'current';
  return 'record';
}
export const coachText:Record<CoachTarget,string> = {
  source:'5 V로 맞추려면 전원 설정을 여세요.', setVoltage:'전압을 5 V로 맞추세요.',
  voltage:'도구함에서 전압 탐침을 고르세요.', redTool:'빨강 탐침을 고르세요.',
  blackTool:'검정 탐침을 고르세요.', red:'저항 왼쪽 단자에 빨강 탐침을 놓으세요.', black:'저항 오른쪽 단자에 검정 탐침을 놓으세요.',
  current:'도구함에서 전류 센서를 고르세요.', sensor:'저항 왼쪽 연결부에 전류 센서를 놓으세요.', record:'‘노트에 기록’을 눌러 두 값을 함께 남기세요.',
};
export interface ConnectionFeedback {
  tool:keyof MeasurementAnchors;
  anchor:MeasurementAnchor;
  result:'red'|'black'|'voltage'|'current';
  sequence:number;
}
export function ConnectionMark({feedback,document,scale,reading,visible}:{
  feedback:ConnectionFeedback;document:CircuitDocument;scale:number;reading:string|null;visible:ReturnType<typeof documentBounds>;
}) {
  const pose=anchorPose(document,feedback.anchor);
  if(!pose) return null;
  const {point}=pose;
  const width=reading?Math.ceil(notationWidth(reading,14))+39:0;
  const resistor=document.components.find(c=>c.id==='resistor');
  const outward=point.x>=(resistor?.position.x??point.x)?13:-width-13;
  const left=Math.max((visible.x-point.x)*scale+5,Math.min(outward,(visible.x+visible.width-point.x)*scale-width-5));
  const below=(visible.y+visible.height-point.y)*scale>61;
  const top=below?23:-53;
  const leaderX=Math.max(left+9,Math.min(0,left+width-9));
  return <g key={feedback.sequence} className="ohm-connection-mark" data-connected={feedback.tool}
    transform={`translate(${point.x} ${point.y}) scale(${1/Math.max(scale,.01)})`} aria-hidden="true" pointerEvents="none">
    <circle className="ohm-connection-wave" r="10"/>
    {reading?<g className="ohm-connection-value">
      <path className="ohm-reading-leader" d={`M0 ${below?5:-5} L${leaderX} ${below?top:top+30}`}/>
      <g transform={`translate(${left} ${top})`}>
        <rect className="ohm-reading-tag" width={width} height="30" rx="11"/>
        <circle cx="14" cy="15" r="8" fill="#366c46"/><path className="ohm-reading-tick" d="m10 15 3 3 5-6"/>
        <SvgNotation text={reading} x={27} y={20} fontSize={14} fontWeight={700} fill="#244e32"/>
      </g>
    </g>:<g className="ohm-connection-check"><circle cx="14" cy="13" r="8.5"/><path d="m10 13 3 3 5-6"/></g>}
  </g>;
}
export function CanvasCoach({target,document,scale}: {target:CoachTarget|null;document:CircuitDocument;scale:number}) {
  if (target!=='source' && target!=='red' && target!=='black' && target!=='sensor') return null;
  const component=document.components.find(c=>c.id===(target==='source'?'source':'resistor'));
  if (!component) return null;
  const point=target==='red'||target==='black'?terminalPosition(component,target==='red'?0:1):
    target==='sensor'?anchorPose(document,{kind:'component',id:component.id})?.point:component.position;
  if (!point) return null;
  const source=target==='source';
  return <g key={target} className={'ohm-coach-target coach-'+target} pointerEvents="none" aria-hidden="true"
    transform={`translate(${point.x} ${point.y}) scale(${1/Math.max(scale,.01)})`}>
    <circle className="ohm-coach-ring" r={target==='sensor'?15:source?21:11}/>
    {!source && <g className="ohm-coach-approach"><g transform={target==='sensor'?'scale(.68)':`rotate(${target==='red'?-32:32}) scale(.72)`}>
      {target==='sensor'?<CurrentGlyph/>:<ProbeGlyph color={target==='red'?'red':'black'}/>}
    </g></g>}
  </g>;
}
