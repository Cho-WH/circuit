import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

export interface CardSize { width:number; height:number }

interface CardTransition {
  currentSize:()=>CardSize|null;
  cancel:()=>void;
}

// One transition owns the frame animation, the later text reveal and all
// temporary layout state. Cancelling it cannot affect a subsequent transition.
function startTransition(frame:HTMLElement, content:HTMLElement, text:HTMLElement, from:CardSize, to:CardSize):CardTransition {
  let resizing=true;
  let disposed=false;
  let reveal:Animation|null=null;
  const restore=()=>{
    frame.removeAttribute('data-transition');
    frame.style.removeProperty('--ohm-content-width');
  };

  frame.style.setProperty('--ohm-content-width',content.getBoundingClientRect().width+'px');
  frame.dataset.transition='resizing';
  const resize=frame.animate([
    {width:from.width+'px',height:from.height+'px'},
    {width:to.width+'px',height:to.height+'px'},
  ],{duration:190,easing:'cubic-bezier(.2,.7,.3,1)'});

  function settle(dissolve:boolean) {
    if(disposed || !resizing) return;
    resizing=false;
    restore();
    if(dissolve && text.animate) {
      reveal=text.animate([{opacity:0},{opacity:1}],{duration:110,easing:'ease-out'});
    }
  }
  resize.onfinish=()=>settle(true);
  resize.oncancel=()=>settle(false);
  return {
    currentSize:()=>resizing?frame.getBoundingClientRect():null,
    cancel() {
      disposed=true;
      resizing=false;
      resize.onfinish=null;
      resize.oncancel=null;
      resize.cancel();
      reveal?.cancel();
      restore();
    },
  };
}

export function OhmActionCard({lastSize,label,guiding,recovery,heading,instruction,instructionId,children}:{
  lastSize:RefObject<CardSize|null>; label:string; guiding?:boolean; recovery?:boolean;
  heading:ReactNode; instruction:string; instructionId?:string; children?:ReactNode;
}) {
  const card=useRef<HTMLElement>(null);
  const layout=useRef<HTMLDivElement>(null);
  const copy=useRef<HTMLDivElement>(null);
  const transition=useRef<CardTransition|null>(null);
  const lastContent=useRef('');

  useLayoutEffect(()=>{
    const frame=card.current, content=layout.current, text=copy.current;
    const slot=frame?.parentElement;
    if(!frame || !content || !text || !slot) return;
    const signature=[frame.textContent,label,slot.clientWidth].join('|');
    if(signature===lastContent.current) return;
    lastContent.current=signature;

    const previous=transition.current?.currentSize()??lastSize.current;
    transition.current?.cancel();
    transition.current=null;
    // Measure only after releasing the previous transition's fixed text width.
    const next=frame.getBoundingClientRect();
    if(!next.width || !next.height) return;
    lastSize.current={width:next.width,height:next.height};
    if(!previous || !frame.animate || (previous.width===next.width && previous.height===next.height)) return;
    const style=getComputedStyle(slot);
    const availableWidth=slot.clientWidth-parseFloat(style.paddingLeft||'0')-parseFloat(style.paddingRight||'0');
    transition.current=startTransition(frame,content,text,
      {width:Math.min(previous.width,availableWidth),height:previous.height},next);
  });

  useLayoutEffect(()=>()=>{
    transition.current?.cancel();
    transition.current=null;
    lastContent.current='';
  },[]);

  return <div className="ohm-guide-slot"><section ref={card} className="ohm-action-card" aria-label={label}
    data-guiding={guiding||undefined} data-recovery={recovery||undefined}>
      <div ref={layout} className="ohm-action-content">
        <div className="ohm-action-copy">
          <div className="ohm-action-meta">{heading}</div>
          <div ref={copy} className="ohm-action-text" id={instructionId} role="status" aria-live="polite" aria-atomic="true">{instruction}</div>
        </div>
        {children}
      </div>
    </section></div>;
}
