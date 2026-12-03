// @vitest-environment happy-dom
import { act, createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { OhmActionCard } from '../src/app/activities/OhmActionCard';

it('clears cancelled entry state and ignores stale callbacks during a replacement transition', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host=document.createElement('div');
  document.body.append(host);
  const root=createRoot(host);
  let width=300;
  let animatedWidth:number|null=null;
  const cancel=vi.fn(()=>{animatedWidth=null;});
  const animations:Array<{cancel:typeof cancel;onfinish:null|(()=>void);oncancel:null|(()=>void)}>=[];
  const animate=vi.fn(()=>{
    animatedWidth=width;
    const animation={cancel,onfinish:null,oncancel:null};
    animations.push(animation);
    return animation;
  });
  const original=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'animate');
  Object.defineProperty(HTMLElement.prototype,'animate',{configurable:true,value:animate});
  const bounds=vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>
    ({x:0,y:0,top:0,left:0,right:animatedWidth??width,bottom:58,width:animatedWidth??width,height:58,toJSON:()=>({})}));
  const size={current:{width:400,height:58}};
  const render=(text:string)=>act(async()=>root.render(createElement(StrictMode,null,
    createElement(OhmActionCard,{lastSize:size,label:'첫 측정 안내',heading:'첫 측정',instruction:text}))));
  try {
    await render('전원 설정을 여세요.');
    expect(animate).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(host.querySelector('.ohm-action-card')!.hasAttribute('data-transition')).toBe(false);
    width=360;
    await render('전압 탐침을 고르세요.');
    const interrupted=animations.at(-1)!;
    const staleCancel=interrupted.oncancel, staleFinish=interrupted.onfinish;
    width=420;
    await render('저항 왼쪽 단자에 빨강 탐침을 놓으세요.');
    const current=animations.at(-1)!;
    expect(current).not.toBe(interrupted);
    staleCancel?.();
    staleFinish?.();
    expect(host.querySelector('.ohm-action-card')!.getAttribute('data-transition')).toBe('resizing');
    current.onfinish?.();
    expect(host.querySelector('.ohm-action-card')!.hasAttribute('data-transition')).toBe(false);
  } finally {
    await act(async()=>root.unmount());
    host.remove();bounds.mockRestore();vi.unstubAllGlobals();
    if(original) Object.defineProperty(HTMLElement.prototype,'animate',original);
    else Reflect.deleteProperty(HTMLElement.prototype,'animate');
  }
});
