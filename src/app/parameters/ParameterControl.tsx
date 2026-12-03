import * as q from '../../rational';
import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { PlaybackButton } from '../PlaybackButton';
import type { ComponentInstance } from '../../domain';
import {
  componentValueInput,
  parameterValueAt,
  type AdjustableParameter,
} from '../../component-library';
import { quantityInput, formatQuantity } from '../../quantity';
import { parseComponentValue } from '../component-value';
import { Notation } from '../Notation';
import { useLiveValue } from './useLiveValue';
import './parameters.css';

export function ParameterControl({
  component,
  parameter,
  onChange,
  disabled,
  onAdjustingChange,
  stopEpoch,
  inspectIntermediate,
  trackInputDraft = false,
  guidedRange,
  valueStep,
}: {
  component: ComponentInstance;
  parameter: AdjustableParameter;
  disabled: boolean;
  onChange: (value: q.StoredScalar, group?: object, fraction?: string) => boolean | 'stop';
  onAdjustingChange?: (id: string, adjusting: boolean) => void;
  stopEpoch?: number;
  inspectIntermediate?: boolean;
  trackInputDraft?: boolean;
  /** Optional physical increment shared by slider, playback and direct input. */
  valueStep?: number;
  guidedRange?:{descriptionId?:string; confirmed?:boolean; onConfirm?:(value:q.StoredScalar)=>void};
}) {
  const { min, max, value, unit, label } = parameter;
  const steps = valueStep === undefined ? 1000 : q.toNumber(q.div(q.sub(max, min), valueStep));
  const position = q.toNumber(q.mul(q.div(q.sub(value, min), q.sub(max, min)), steps));
  const live = useLiveValue(position, 0, steps, (step, group) =>
    onChange(parameterValueAt(parameter, step, steps), group), { stopEpoch, inspectIntermediate, disabled, orderKey: component.id },
  );
  const displayed = live.adjusting ? parameterValueAt(parameter, live.displayed, steps) : value;
  const [draft, setDraft] = useState(componentValueInput(component));
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const pendingSlide=useRef<number|null>(null);
  const adjusting = live.adjusting || (trackInputDraft && editing);
  useEffect(() => {
    onAdjustingChange?.(component.id, adjusting);
    return () => onAdjustingChange?.(component.id, false);
  }, [component.id, adjusting, onAdjustingChange]);
  useEffect(() => {
    if (!editing) setDraft(componentValueInput(component));
  }, [component, editing]);
  useEffect(() => {
    if (!disabled) return;
    setDraft(componentValueInput(component));
    setEditing(false);
    setError('');
  }, [disabled, component]);
  function commit() {
    if (disabled) return;
    const parsed = parseComponentValue(component, draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (valueStep !== undefined && q.div(q.sub(parsed.value, min), valueStep).denominator !== 1n) {
      setError(`${formatQuantity(valueStep,unit)} 단위로 입력하세요.`);
      return;
    }
    if(guidedRange && (q.compare(parsed.value,min)<0 || q.compare(parsed.value,max)>0)) {
      setError(`첫 측정에서는 ${formatQuantity(min,unit)}에서 ${formatQuantity(max,unit)} 사이로 조절하세요.`);
      return;
    }
    live.finish();
    if (!onChange(parsed.value, undefined, parsed.fraction)) setError('값을 바꿀 수 없습니다.');
    else {
      setError('');
      setEditing(false);
      guidedRange?.onConfirm?.(parsed.value);
    }
  }
  function finishSlide() {
    const step=pendingSlide.current;
    pendingSlide.current=null;
    live.finish();
    if(step!==null) guidedRange?.onConfirm?.(parameterValueAt(parameter,step,steps));
  }
  return (
    <fieldset
      className="parameter-control"
      data-guide-control={guidedRange?.descriptionId?true:undefined}
      disabled={disabled}
      aria-label={`${component.label} 조절`}
    >
      <div className="parameter-value-row">
        <label htmlFor={`parameter-${component.id}`}>{label}</label>
        <div className="unit-input">
          <input
            id={`parameter-${component.id}`}
            aria-label={`${component.label} ${label}`}
            aria-describedby={guidedRange?.descriptionId}
            value={editing ? draft : live.running ? quantityInput(displayed) : draft}
            aria-invalid={!!error}
            onFocus={() => {
              live.finish();
              setEditing(true);
            }}
            onChange={(e) => {
              setEditing(true);
              setDraft(e.target.value);
              setError('');
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              }
              if (e.key === 'Escape') {
                setDraft(componentValueInput(component));
                setEditing(false);
                setError('');
              }
            }}
          />
          <span>{unit}</span>
        </div>
      </div>
      <input
        className="parameter-slider"
        type="range"
        min="0"
        max={steps}
        step="1"
        aria-label={`${component.label} ${label} 조절`}
        aria-describedby={guidedRange?.descriptionId}
        aria-valuetext={formatQuantity(displayed, unit)}
        aria-valuemin={Number.isFinite(q.toNumber(min)) ? q.toNumber(min) : undefined}
        aria-valuemax={Number.isFinite(q.toNumber(max)) ? q.toNumber(max) : undefined}
        aria-valuenow={Number.isFinite(q.toNumber(displayed)) ? q.toNumber(displayed) : undefined}
        value={live.displayed}
        onChange={(e) => {
          if(guidedRange) {pendingSlide.current=Number(e.target.value);setEditing(false);setError('');}
          live.change(Number(e.target.value));
          // Native range commit can arrive after pointerup (including a rounded duplicate).
          // It confirms the final value; it must not reopen the adjustment session.
          if (e.nativeEvent.type === 'change') finishSlide();
        }}
        onPointerUp={finishSlide}
        onPointerCancel={()=>{pendingSlide.current=null;live.finish();}}
        onBlur={finishSlide}
        onKeyUp={finishSlide}
      />
      <div className="parameter-limits">
        <Notation text={formatQuantity(min, unit)} />
        {guidedRange?<strong className="ohm-voltage-goal">
          {guidedRange.confirmed && !adjusting && q.equal(value,max) && <span className="ohm-voltage-check" role="img" aria-label="5 V 설정 완료"><Check size={13}/></span>}
          {!adjusting&&q.equal(value,max)?'설정됨':'첫 측정 목표'} <Notation text={formatQuantity(max,unit)}/></strong>:<Notation text={formatQuantity(max, unit)} />}
      </div>
      {!guidedRange && <div className="parameter-options">
        <PlaybackButton
          paused={!live.running}
          showLabel
          playLabel={`${unit === 'Ω' ? '저항' : label} 자동 조절`}
          pauseLabel={`${unit === 'Ω' ? '저항' : label} 자동 조절 일시 정지`}
          onToggle={live.running ? live.finish : live.start}
        />
      </div>}
      {(error || live.failed) && (
        <p className="parameter-error" role="alert">
          {error || '값을 바꿀 수 없습니다.'}
        </p>
      )}
    </fieldset>
  );
}
