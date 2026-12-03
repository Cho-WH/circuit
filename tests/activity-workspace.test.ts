// @vitest-environment happy-dom
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { QUICK_START_SEEN_KEY } from '../src/app/useQuickStart';
import { classroomStorage, loadActivity } from '../src/app/activities/storage';
import { saveLocal, loadLocal, loadMeasurementNotebook } from '../src/persistence';
import { examples } from '../src/fixtures';
import type { Potential3DProps } from '../src/potential-3d';
import { measurementHit } from '../src/app/measurement-tools';
import * as q from '../src/rational';

vi.mock('../src/potential-3d', () => ({ Potential3D: (props: Potential3DProps) => {
  useEffect(() => { props.onReady?.(); props.onEntered?.(); }, []);
  return createElement('div', { 'data-test-scene': true }, '3D');
} }));
let host: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  localStorage.setItem(QUICK_START_SEEN_KEY, 'true');
  window.history.replaceState(null, '', '/#activity/ohms-law');
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount()); host.remove(); localStorage.clear();
  window.history.replaceState(null, '', '/'); vi.unstubAllGlobals();
});
function button(name: string) {
  const result = [...document.querySelectorAll<HTMLButtonElement>('button')].find(b =>
    b.getAttribute('aria-label') === name || b.textContent?.trim() === name || b.querySelector(':scope > span:last-child')?.textContent === name);
  if (!result) throw new Error(`Missing button: ${name}`);
  return result;
}
const click = (name: string) => act(async () => button(name).click());
async function activityMenu(name: string) {
  await click('활동 메뉴'); await click(name);
}
async function enter(selector: string) {
  const element = host.querySelector(selector);
  expect(element, selector).not.toBeNull();
  await act(async () => element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
}
async function mount() { await act(async () => root.render(createElement(App))); }
it('isolates the EyeMeet experiment, skips duplicate questions and restores this tab',async()=>{
  await mount();await click('활동 시작하기');
  const standalone=loadActivity().run!;
  sessionStorage.clear();
  async function navigate(hash:string) {
    await act(async()=>{
      window.history.replaceState(null,'','/'+hash);
      window.dispatchEvent(new Event('hashchange'));
    });
  }
  const hash='#activity/ohms-law/r1/eyemeet';
  await navigate(hash);
  expect(loadActivity(classroomStorage).run?.stage).toBe('assembly');
  expect(host.querySelector('.activity-intro,.eyemeet-connect')).toBeNull();
  await click('저항 20 Ω');await enter('[aria-label="저항 자리에 놓기"]');
  const placed=loadActivity(classroomStorage).run!;
  expect(placed.runId).not.toBe(standalone.runId);
  await navigate('#activity/ohms-law');await navigate(hash);
  expect(loadActivity(classroomStorage).run?.runId).toBe(placed.runId);
  expect(loadActivity(classroomStorage).run?.resistance).toBe(20);
  expect(loadActivity().run).toEqual(standalone);
  sessionStorage.clear();
});
async function assemble(resistance = 10, setFirstVoltage = true) {
  await mount(); await click('활동 시작하기'); await click('먼저 실험하기');
  expect(button('실험 시작').disabled).toBe(true);
  await click(`저항 ${resistance} Ω`); await enter('[aria-label="저항 자리에 놓기"]');
  await click('직류 전원'); await enter('[aria-label="전원 자리에 놓기"]');
  await click('실험 시작');
  if (setFirstVoltage) await setVoltage('5');
}
async function probe() {
  await click('전압 탐침');
  await enter('[data-endpoint-id="resistor.a"]');
  await enter('[data-endpoint-id="resistor.b"]');
  expect(button('노트에 기록').disabled).toBe(true);
  await click('전류 센서'); await enter('[data-component-id="resistor"] .component');
}
async function setVoltage(value: string, repair = false) {
  if (!repair && button('전원 전압 조절').getAttribute('aria-expanded') !== 'true') await click('전원 전압 조절');
  const input = host.querySelector<HTMLInputElement>('#parameter-source')!;
  expect(input).not.toBeNull();
  await act(async () => input.focus());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  if (!repair) expect(button('노트에 기록').disabled).toBe(true);
  await enter('#parameter-source');
}
const run = () => {
  const result = loadActivity(); expect(result.failed).toBeFalsy(); expect(result.run).toBeDefined();
  return result.run!;
};

it('guides a first 5 V measurement through actual targets, then unlocks exploration without replaying rewards', async () => {
  await assemble(20, false);
  expect(host.querySelector('.coach-source')).not.toBeNull();
  const emptyAnchors = run().anchors;

  await click('전원 전압 조절');
  await setVoltage('5');
  await click('전압 탐침');
  expect(button('전원 전압 조절').getAttribute('aria-expanded')).toBe('true');
  expect(run().anchors).toEqual(emptyAnchors);

  expect(host.querySelector('.coach-red')).not.toBeNull();
  await enter('[data-endpoint-id="resistor.a"]');
  expect(host.querySelector('.coach-black')).not.toBeNull();
  await enter('[data-endpoint-id="resistor.a"]');
  expect(host.querySelector('.coach-black')).not.toBeNull();
  expect(button('노트에 기록').disabled).toBe(true);
  await click('검정 탐침'); await enter('[data-endpoint-id="resistor.b"]');
  expect(button('전류 센서').getAttribute('data-coach')).toBe('true');
  await click('전류 센서');
  expect(host.querySelector('.coach-sensor')).not.toBeNull();
  const guideTransform = host.querySelector('.coach-sensor')!.getAttribute('transform')!;
  const guidePoint = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(guideTransform)!;
  const point = { x: Number(guidePoint[1]), y: Number(guidePoint[2]) };
  // The exact place the guide points at must accept the sensor at desktop and phone scales.
  for (const scale of [.5, 1, 2]) expect(measurementHit(run().document, point, scale, 'current'))
    .toEqual({ kind: 'component', id: 'resistor' });
  await enter('[data-component-id="resistor"] .component');
  const sensorTransform = host.querySelector('[data-measurement-handle="current"]')!.getAttribute('transform')!;
  const sensorPoint = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(sensorTransform)!;
  expect(sensorPoint.slice(1)).toEqual(guidePoint.slice(1));
  expect(button('노트에 기록').getAttribute('data-coach')).toBe('true');
  expect(run().samples).toHaveLength(0);
  // Looking at an empty notebook does not replace discovering the first real record.
  await click('탐구 노트 열기');
  await click('탐구 노트 접기');
  expect(host.querySelector('.ohm-action-card[data-guiding]')).not.toBeNull();
  await click('노트에 기록');
  expect(host.querySelector('.ohm-guide-toggle, .ohm-coach-target, [data-coach=true]')).toBeNull();
  expect(run().firstRecorded).toBe(true);
  const receipt = host.querySelector('.activity-record-receipt.is-first');
  expect(receipt).not.toBeNull();
  expect(receipt?.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(receipt?.textContent).toContain('5 V');
  expect(receipt?.textContent).toContain('0.25 A');
  expect(button('탐구 노트 열기').getAttribute('data-invite')).toBe('true');
  await click('탐구 노트 열기');
  expect(button('탐구 노트 접기').hasAttribute('data-invite')).toBe(false);
  await click('1번 기록 삭제'); await click('마지막 삭제 복구');
  expect(host.querySelector('.activity-record-receipt, .activity-row-pulse, .activity-point-pulse')).toBeNull();
  expect(run().samples).toHaveLength(1);
  await click('탐구 노트 접기');
  expect(button('탐구 노트 열기').hasAttribute('data-invite')).toBe(false);
  await activityMenu('활동 목록'); await click('이어하기');
  expect(button('탐구 노트 열기').hasAttribute('data-invite')).toBe(false);
});

it('keeps one reachable notebook handle while the paper opens, closes and reverses', async () => {
  await assemble(20);
  const handle=button('탐구 노트 열기');
  const panel=document.getElementById(handle.getAttribute('aria-controls')!)!;
  const drawer=panel.parentElement!;
  const finishSlide=()=>act(async()=>{
    drawer.dispatchEvent(Object.assign(new Event('transitionend',{bubbles:true}),{propertyName:'width'}));
  });
  expect(panel.hasAttribute('inert')).toBe(true);
  expect(panel.getAttribute('aria-hidden')).toBe('true');
  await click('탐구 노트 열기');
  expect(button('탐구 노트 접기')).toBe(handle);
  expect(panel.hasAttribute('inert')).toBe(false);
  const paper=panel.querySelector('.activity-notebook');
  expect(paper).not.toBeNull();
  await click('탐구 노트 접기');
  expect(panel.hasAttribute('inert')).toBe(true);
  await click('탐구 노트 열기');
  await finishSlide();
  await act(async()=>{panel.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  expect(document.activeElement).toBe(handle);
  expect(handle.getAttribute('aria-expanded')).toBe('false');
  await finishSlide();
  expect(panel.querySelector('.activity-notebook')).toBeNull();
});

it('keeps the first measurement closed, accepts voltage drafts without advancing, and lets a misplaced red probe be corrected', async () => {
  await assemble(20, false);
  const empty = run().anchors;
  for (const name of ['전압 탐침', '전류 센서', '등가저항', '3D']) {
    expect(button(name).disabled, name).toBe(true);
    await click(name);
  }
  await enter('[data-endpoint-id="resistor.a"]');
  expect(run().anchors).toEqual(empty);
  expect(run().view).toBe('2d');
  await setVoltage('3');
  await setVoltage('3.5');
  expect(host.querySelector('.parameter-error')?.textContent).toContain('1 V 단위');
  expect(q.equal(run().document.components.find(c => c.id === 'source')!.properties.voltageV as q.StoredScalar, 3)).toBe(true);
  expect(button('전압 탐침').disabled).toBe(true);
  expect(host.querySelector('[aria-label="V_1 전압 조절"]')?.getAttribute('aria-valuemax')).toBe('5');
  expect(host.querySelector('.parameter-slider')?.getAttribute('max')).toBe('5');
  expect([...host.querySelectorAll('button')].some(b => b.getAttribute('aria-label') === '전압 자동 조절')).toBe(false);
  await setVoltage('10');
  expect(host.querySelector('#parameter-source')?.getAttribute('aria-invalid')).toBe('true');
  expect(q.equal(run().document.components.find(c => c.id === 'source')!.properties.voltageV as q.StoredScalar, 3)).toBe(true);
  expect(button('전압 탐침').disabled).toBe(true);
  await setVoltage('5');
  await activityMenu('활동 목록'); await click('이어하기');
  if(button('전원 전압 조절').getAttribute('aria-expanded')!=='true') await click('전원 전압 조절');
  await setVoltage('4'); await setVoltage('5');
  expect(button('전압 탐침').disabled).toBe(false);
  expect(button('전류 센서').disabled).toBe(true);
  await click('전압 탐침');
  await enter('[data-endpoint-id="resistor.b"]');
  expect(button('빨강 탐침').getAttribute('aria-pressed')).toBe('true');
  expect(run().anchors.black).toBeNull();
  await enter('[data-endpoint-id="resistor.a"]');
  expect(button('검정 탐침').getAttribute('aria-pressed')).toBe('true');
  await enter('[data-endpoint-id="resistor.b"]');
  await click('전류 센서'); await enter('[data-component-id="resistor"] .component');
  await click('노트에 기록');
  expect(run().firstRecorded).toBe(true);
  for (const name of ['등가저항', '3D']) expect(button(name).disabled, name).toBe(false);
  expect(host.querySelector('[aria-label="V_1 전압 조절"]')?.getAttribute('aria-valuemax')).toBe('20');
  expect(host.querySelector('.parameter-slider')?.getAttribute('max')).toBe('20');
  await setVoltage('6.1');
  expect(host.querySelector('.parameter-error')?.textContent).toContain('1 V 단위');
  expect(q.equal(run().document.components.find(c => c.id === 'source')!.properties.voltageV as q.StoredScalar, 5)).toBe(true);
  expect(button('전압 자동 조절')).toBeDefined();
});

it('lets a student place both instruments, explore freely, reflect, resume and preserve evidence', async () => {
  const general = structuredClone(examples[0].document); saveLocal(general);
  const notebookBefore = loadMeasurementNotebook();
  await assemble();
  expect(button('노트에 기록').disabled).toBe(true);
  await probe();
  expect(button('노트에 기록').disabled).toBe(false);
  await click('노트에 기록');
  expect(run().firstRecorded).toBe(true);
  expect(host.querySelector('[data-coach=true], .ohm-coach-target')).toBeNull();
  expect(button('정리하고 응답하기').disabled).toBe(true);
  await setVoltage('10'); await click('노트에 기록');
  await setVoltage('0'); await click('노트에 기록');
  expect(run().samples.map(s => q.toNumber(s.voltage))).toEqual([5,10,0]);
  expect(button('정리하고 응답하기').disabled).toBe(false);
  expect(run().stage).toBe('experiment');
  await click('노트에 기록'); expect(run().samples).toHaveLength(3);
  await click('탐구 노트 열기');
  expect(host.querySelectorAll('.activity-data-table tbody tr')).toHaveLength(3);
  expect(host.querySelectorAll('.activity-scatter-point')).toHaveLength(3);
  expect(host.querySelector('.activity-scatter')?.textContent).toContain('전류 (A)');
  await click('정리하고 응답하기');
  expect(button('결과 확인').disabled).toBe(true);
  expect(host.querySelector('.activity-result-feedback')).toBeNull();
  expect([...host.querySelectorAll('.activity-data-table tr[data-compared] th button')].map(row=>row.getAttribute('aria-label')))
    .toEqual(['1번 기록 선택','2번 기록 선택']);
  expect(host.querySelectorAll('.activity-scatter-point[data-compared]')).toHaveLength(2);
  await act(async () => host.querySelector<HTMLInputElement>('input[value="inverse"]')!.click());
  await click('결과 확인');
  expect(host.querySelector('.activity-pair-feedback')?.textContent).toContain('1번에서 2번');
  const previousAnswer=run().response;
  await click('답변 다시 생각하기');
  expect(run().stage).toBe('reflection'); expect(run().draft.choice).toBe('inverse');
  expect(run().response).toEqual(previousAnswer);
  await act(async () => host.querySelector<HTMLInputElement>('input[value="proportional"]')!.click());
  await click('더 탐구하기');
  expect(run().draft.choice).toBe('proportional');
  await setVoltage('7'); await click('노트에 기록');
  await click('정리하고 응답하기'); await click('결과 확인');
  expect(run().stage).toBe('result'); expect(run().response?.evidence).toHaveLength(4);
  expect(run().response?.explanation).toBe('');
  expect(host.textContent).toContain('같은 저항에서 전압과 전류는 정비례해요.');
  await click('답변 수정하기');
  expect(run().draft.choice).toBe('proportional'); expect(run().response?.evidence).toHaveLength(4);
  await click('결과 확인');
  await click('더 탐구하기'); await click('탐구 노트 열기'); await click('1번 기록 삭제');
  await setVoltage('6.5');
  expect(host.querySelector('#parameter-source')?.getAttribute('aria-invalid')).not.toBe('true');
  expect(q.equal(run().document.components.find(c => c.id === 'source')!.properties.voltageV as q.StoredScalar, q.rational(13n, 2n))).toBe(true);
  expect(run().samples).toHaveLength(3); expect(run().response?.evidence).toHaveLength(4);
  await activityMenu('활동 목록'); await click('이어하기');
  expect(run().anchors.current).not.toBeNull(); expect(run().samples).toHaveLength(3);
  expect(loadLocal()).toEqual({ ok: true, document: general });
  expect(loadMeasurementNotebook()).toEqual(notebookBefore);
});

it('preserves overload observations outside the three normal points and recovers with the same resistor', async () => {
  await assemble(); await probe(); await click('노트에 기록');
  await click('탐구 노트 열기');
  await setVoltage('20');
  expect(host.querySelector('[aria-label="측정 전압"]')?.textContent?.replace(/\s/g, '')).toBe('≈18.18V');
  expect(host.querySelector('[aria-label="측정 전류"]')?.textContent?.replace(/\s/g, '')).toBe('≈1.82A');
  expect(host.querySelector<HTMLInputElement>('#parameter-source')!.closest('fieldset')!.disabled).toBe(true);
  expect(button('과부하 관찰 기록').disabled).toBe(false);
  await click('과부하 관찰 기록');
  expect(run().samples.map(s => s.classification)).toEqual(['normal','overload']);
  const overload = host.querySelector('.activity-overloads')!;
  expect(overload.querySelector('sub')?.textContent).toBe('1');
  expect(overload.textContent?.replace(/\s/g, '')).toContain('≈18.18V');
  expect(overload.textContent?.replace(/\s/g, '')).toContain('≈1.82A');
  expect(button('정리하고 응답하기').disabled).toBe(true);
  await click('전압 수정하기');
  expect(button('전압 탐침').disabled).toBe(true);
  expect(button('전류 센서').disabled).toBe(true);
  expect(button('탐구 노트 접기').getAttribute('aria-expanded')).toBe('true');
  await setVoltage('3', true); await click('다시 분석하기');
  expect(button('전압 탐침').disabled).toBe(false);
  expect(button('전류 센서').disabled).toBe(false);
  expect(button('탐구 노트 접기').getAttribute('aria-expanded')).toBe('true');
  expect(run().repairing).toBe(false); expect(run().resistance).toBe(10);
  expect(button('노트에 기록').disabled).toBe(false); await click('노트에 기록');
  expect(run().samples).toHaveLength(3); expect(button('정리하고 응답하기').disabled).toBe(true);
  await setVoltage('4'); await click('노트에 기록');
  expect(button('정리하고 응답하기').disabled).toBe(false);
});

it('resumes the saved activity and starts a fresh run only after confirmation', async () => {
  await assemble(50); await probe(); await click('노트에 기록');
  expect(host.querySelector('[aria-label="측정 전류"]')?.textContent?.replace(/\s/g, '')).toBe('0.1A');
  expect(q.equal(run().samples[0].current, q.div(1, 10))).toBe(true);
  const saved = run();
  await activityMenu('활동 목록');
  await click('새로 시작하기'); await click('취소'); expect(run().runId).toBe(saved.runId);
  await click('이어하기'); expect(run()).toEqual(saved);
  await activityMenu('새로 시작하기'); await click('취소'); expect(run().runId).toBe(saved.runId);
  await activityMenu('새로 시작하기'); await click('새 활동 시작');
  expect(run().runId).not.toBe(saved.runId); expect(run().samples).toHaveLength(0);
  expect(run().resistance).toBeNull(); expect(run().stage).toBe('prediction');
});

it('retains manual anchors across views and tools and blocks recording during automatic adjustment', async () => {
  const frames = new Map<number, FrameRequestCallback>(); let frameId = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++frameId, callback); return frameId; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  await assemble(20); await probe(); await click('노트에 기록');
  const anchors = run().anchors;
  await click('3D');
  expect(host.querySelector('[data-test-scene]')).not.toBeNull();
  expect(run().anchors).toEqual(anchors); expect(button('노트에 기록').disabled).toBe(false);
  await click('전류 센서');
  expect(run().view).toBe('2d'); expect(run().anchors).toEqual(anchors);
  await click('등가저항');
  expect(button('노트에 기록').disabled).toBe(true);
  await click('전압 탐침');
  expect(button('노트에 기록').disabled).toBe(false);
  await click('전원 전압 조절'); await click('전압 자동 조절');
  expect(button('노트에 기록').disabled).toBe(true);
  for (const now of [100,200,300,400,500]) await act(async () => {
    const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback(now));
    expect(q.from(run().document.components.find(c => c.id === 'source')!.properties.voltageV as q.StoredScalar).denominator).toBe(1n);
  });
  expect(run().samples).toHaveLength(1);
  await click('전압 자동 조절 일시 정지');
  expect(button('노트에 기록').disabled).toBe(false);
  await click('노트에 기록'); expect(run().samples).toHaveLength(2);
  expect(run().anchors).toEqual(anchors);
  await click('전류 센서'); await enter('[data-component-id="resistor"] .component');
  expect(host.querySelector('#parameter-resistor')).toBeNull();
});
