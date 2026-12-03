import { Check, CornerUpLeft, Redo2 } from 'lucide-react';
import { createComponent, symbolMarkup, terminalPosition } from '../../component-library';
import type { CircuitDocument } from '../../domain';
import { resistanceChoices, type Resistance } from '../../activity';
import { slots, type Slot } from './ohm-circuit';

export function PartSymbol({ slot, horizontal=false }: { slot: Slot; horizontal?:boolean }) {
  const part = createComponent(slot === 'source' ? 'adjustable-voltage-source' : 'resistor', slot, {x:0,y:0});
  if(horizontal) part.rotation=0;
  return <g fill="var(--surface, white)" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"
    dangerouslySetInnerHTML={{__html:symbolMarkup(part)}}/>;
}
type Part = 'source' | Resistance;
export function OhmParts({ selected, document, resistance, requested, hintId, onPreview, onChoose, onUndo, onRedo, canUndo, canRedo }: {
  selected: Part | null; document: CircuitDocument; resistance: Resistance | null;
  requested:Slot|null; hintId:string; onPreview:(slot:Slot|null)=>void;
  onChoose: (part: Part | null)=>void; onUndo:()=>void; onRedo:()=>void; canUndo:boolean; canRedo:boolean;
}) {
  const hasSource = document.components.some(c=>c.id==='source');
  return <section className="ohm-parts" aria-label="회로 준비">
    <header><h2>부품함</h2><div>
      <button type="button" aria-label="실행 취소" title="실행 취소" disabled={!canUndo} onClick={onUndo}><CornerUpLeft size={16}/></button>
      <button type="button" aria-label="다시 실행" title="다시 실행" disabled={!canRedo} onClick={onRedo}><Redo2 size={16}/></button></div></header>
    <div className="ohm-parts-grid" data-selecting={selected!==null||undefined}>{(['source',...resistanceChoices] as const).map(part => {
      const supply = part === 'source', placed = supply ? hasSource : resistance === part;
      return <button type="button" key={part} aria-label={supply?'직류 전원':`저항 ${part} Ω`}
        aria-describedby={!placed && selected===null && (!requested||requested===(supply?'source':'resistor'))?hintId:undefined}
        aria-pressed={placed||part===selected} disabled={supply && hasSource} draggable={!placed}
        className={`ohm-part${placed?' placed':''}`} data-in-hand={part===selected||undefined}
        data-requested={requested===(supply?'source':'resistor')||undefined}
        onFocus={()=>onPreview(supply?'source':'resistor')} onBlur={()=>onPreview(null)}
        onPointerEnter={e=>{if(e.pointerType!=='touch')onPreview(supply?'source':'resistor');}} onPointerLeave={()=>onPreview(null)}
        onClick={()=>onChoose(part===selected&&!placed?null:part)}
        onDragStart={e=>{ onChoose(part); e.dataTransfer.effectAllowed='copy'; e.dataTransfer.setData('application/x-ohm-part',String(part)); }}>
        {placed && <Check size={13} className="ohm-placed" aria-hidden="true"/>}
        <svg viewBox="-62 -31 124 62" aria-hidden="true"><PartSymbol slot={supply?'source':'resistor'} horizontal/></svg>
        <span>{supply?'직류 전원':part+' Ω'}</span></button>;
    })}</div>
  </section>;
}
export function OhmSlots({ document, selected, preview, onPlace, scale, placed, hintId }: {
  document:CircuitDocument; selected:Part|null; preview:Slot|null; onPlace:(slot:Slot,part:Part|null)=>void; scale:number; placed:Slot|null; hintId:string;
}) {
  return <>{(['source','resistor'] as const).map(slot=>{
    const component=document.components.find(c=>c.id===slot);
    if (component) {
      if(placed!==slot) return null;
      const contacts=component.terminals.map((_,i)=>terminalPosition(component,i));
      const {x,y}=component.position;
      return <g key={'placed-'+slot} className="ohm-slot-settled" data-installed={slot} pointerEvents="none" aria-hidden="true">
        {contacts.map((p,i)=><g key={i} transform={`translate(${p.x} ${p.y}) scale(${1/Math.max(.01,scale)})`}>
          <circle className="ohm-connection-wave" r="9"/><circle className="ohm-contact-core" r="3.5"/>
        </g>)}
        <g transform={`translate(${x} ${y}) scale(${1/Math.max(.01,scale)}) translate(${slot==='source'?64:0} ${slot==='source'?25:40})`}>
          <g className="ohm-installed-check"><rect x="-31" y="-13" width="62" height="26" rx="13"/>
            <path d="m-22 0 3 3 6-7"/><text x="8" y="4" textAnchor="middle">연결</text></g></g>
      </g>;
    }
    const {x,y,label,halfGap} = slots[slot];
    const supply=slot==='source', active=selected!==null && (selected==='source')===supply;
    return <g key={slot} data-canvas-action="slot" transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={label+'에 놓기'}
      aria-describedby={active?hintId:undefined}
      className={'ohm-slot'+(active?' selected':selected===null && preview===slot?' candidate':'')} onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}
      onClick={e=>{e.stopPropagation();onPlace(slot,selected);}}
      onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onPlace(slot,selected);}}}
      onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';}} onDrop={e=>{
        e.preventDefault();e.stopPropagation();
        const value=e.dataTransfer.getData('application/x-ohm-part');
        const part=value==='source'?'source':resistanceChoices.find(r=>String(r)===value)??null;
        if(part!==null) onPlace(slot,part);
      }}>
      <rect className="ohm-slot-hit" x={supply?-37:-58} y={supply?-54:-31} width={supply?157:116} height={supply?108:85} fill="transparent" pointerEvents="all"/>
      <g transform={supply?'rotate(90)':undefined} pointerEvents="none">
        <path className="ohm-ghost-leads" d={`M-${halfGap} 0H-48 M48 0H${halfGap}`}/>
        <rect className="ohm-ghost-zone" x="-53" y="-30" width="106" height="60" rx="22"/>
        <g className="ohm-ghost-symbol"><PartSymbol slot={slot}/></g>
        {[-48,48].map(cx=><circle key={cx} className="ohm-socket" cx={cx} r={4}/>)}
      </g>
      <g transform={`translate(${supply?39:0} ${supply?0:43}) scale(${1/Math.max(.01,scale)})`} pointerEvents="none">
        <rect className={active?'ohm-slot-prompt':undefined} x={supply?0:-48} y="-14" width={supply?90:96} height="28" rx="9" fill="transparent" pointerEvents="all"/>
        <text className="ohm-slot-label" x={supply?(active?45:0):0} y="5" textAnchor={supply&&!active?'start':'middle'}>
          {active?supply?'전원 놓기':selected+' Ω 놓기':label}</text>
      </g>
    </g>;
  })}</>;
}
