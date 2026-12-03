import * as q from '../rational';
import { formatQuantity } from '../quantity';
import { Notation } from './Notation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AnalysisPanel, MeasurementKind } from './AnalysisTools';
import type {
  CircuitDocument, CompileResult, EndpointRef, Diagnostic, CircuitObservation,
} from '../domain';
import { equivalentResistance } from '../simulation';
import { quantityFormatForTargets } from '../component-library';
import { createMeasurementRecord } from '../measurement';
import {
  ProbeGlyph,
  CurrentGlyph,
  anchorName,
  type MeasurementAnchor,
  type MeasurementTool,
} from './measurement-tools';
import type { CurrentReading, MeasurementResult, ProbeVoltage } from '../measurement';
import { ArrowLeftRight, Plus, NotebookPen, Power } from 'lucide-react';
import './measurement.css';
import { diagnosticText } from './diagnostic-text';
import { referenceGroupLabel } from '../visualization';
import { useMeasurementRecords } from './useMeasurementRecords';
import { MeasurementTable } from './MeasurementTable';
import { SelectionButton } from './SelectionButton';
import { CompactMeasurementBar } from './CompactMeasurementBar';
import { MeasurementDisplay } from './MeasurementDisplay';

interface Props {
  pairedNotebook?: boolean;
  mayChoose?:(kind:MeasurementKind)=>boolean;
  mayPlaceProbe?:(probe:'red'|'black')=>boolean;
  swapDisabled?:boolean;
  guideProbe?: 'red'|'black';
  guideDescription?:string;
  kind: MeasurementKind | null;
  enabled: boolean;
  isolated: boolean;
  onExit: () => void;
  panel: AnalysisPanel;
  onPanel: (panel: AnalysisPanel) => void;
  children: ReactNode;
  document: CircuitDocument;
  compilation: CompileResult;
  result: CircuitObservation;
  canRecord?: () => boolean;
  stopped?: boolean;
  resistanceDisabled?: boolean;
  voltageReading: MeasurementResult<ProbeVoltage>;
  voltageLabel: string;
  active: boolean;
  red: string;
  black: string;
  activeProbe: 'red' | 'black';
  anchors: Record<MeasurementTool, MeasurementAnchor | null>;
  currentReading: MeasurementResult<CurrentReading>;
  onReset: () => void;
  onSwap: () => void;
  onActiveProbe: (probe: 'red' | 'black') => void;
  consoleHost?: HTMLElement | null;
  mobile?: {
    viewControls: ReactNode;
    measuring: boolean;
    onBack: () => void;
    onChoose: (kind: MeasurementKind) => void;
    needsIsolation: boolean;
    onIsolate: () => void;
  };
}
function Diagnostics({ items }: { items: Diagnostic[] }) {
  return (
    <>
      {items.map((d, i) => (
        <p className="tiny-note" key={i}>
          {diagnosticText[d.code]?.title ?? '측정할 수 없어요'} ·{' '}
          {diagnosticText[d.code]?.action ?? '대상과 연결 상태를 확인하세요.'}
        </p>
      ))}
    </>
  );
}
export function MeasurementPanel(props: Props) {
  const { document: doc, compilation, red, black } = props;
  const { kind, panel, onPanel, enabled, isolated } = props;
  const modelApproximation = props.result.provenance?.physicalModel === 'component';
  const showNotebook = panel === 'records';
  const compactBar = useRef<HTMLDivElement>(null);
  const previousMeasuring = useRef(props.mobile?.measuring);
  useEffect(() => {
    // Activity tools stay visible; retain the student's chosen control instead of focusing Back.
    if (!props.pairedNotebook && props.active && props.mobile && previousMeasuring.current !== props.mobile.measuring) {
      compactBar.current?.querySelector<HTMLButtonElement>(props.mobile.measuring ? '.compact-back' : '.compact-measure-start')?.focus();
    }
    previousMeasuring.current = props.mobile?.measuring;
  }, [props.mobile?.measuring, props.active, props.pairedNotebook]);

  const { entries, setEntries, storageWarning, deleteEntries, deletedCount, restoreDeleted } = useMeasurementRecords(!props.pairedNotebook);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 1800);
    return () => window.clearTimeout(timeout);
  }, [message, entries]);
  const endpoints = [
    ...doc.components.flatMap((c) =>
      c.terminals.map((t) => ({ kind: 'terminal' as const, id: t.id })),
    ),
    ...doc.junctions.map((j) => ({ kind: 'junction' as const, id: j.id })),
  ];
  const ref = (id: string): EndpointRef | null => endpoints.find((e) => e.id === id) ?? null;
  const voltage = props.voltageReading;
  const redNet = compilation.circuit.endpointToNet[red],
    blackNet = compilation.circuit.endpointToNet[black];
  const potentialsAvailable = !compilation.diagnostics.some(d => d.severity === 'error');
  const probePotentials = (color: 'red' | 'black') => {
    const net = color === 'red' ? redNet : blackNet;
    const value = potentialsAvailable && ref(color === 'red' ? red : black)
      ? props.result.nodeVoltages[net] : undefined;
    const groups = props.result.referenceGroups ?? [];
    const index = groups.findIndex(group => group.netIds.includes(net));
    const suffix = groups.length > 1 && index >= 0 ? ` · ${referenceGroupLabel(index)}` : '';
    return value === undefined ? '—' : formatQuantity(value, 'V', { modelApproximation }) + suffix;
  };
  const excluded = compilation.circuit.elements
    .filter((e) => e.type === 'dc-voltage-source')
    .map((e) => e.id);
  const resistance =
    enabled && !props.stopped && !props.resistanceDisabled &&
    isolated &&
    kind === 'resistance' &&
    redNet &&
    blackNet &&
    !compilation.diagnostics.some((d) => d.severity === 'error')
      ? equivalentResistance(compilation.circuit, redNet, blackNet, { excludeSourceIds: excluded })
      : null;
  const current = props.currentReading.ok
    ? q.abs(props.currentReading.value.amperes)
    : undefined;
  const measuredTarget = props.anchors.current;
  const targetName = anchorName(doc, measuredTarget);
  const reading =
    kind === 'voltage'
      ? voltage.ok
        ? voltage.value.voltageV
        : undefined
      : kind === 'current'
        ? current
        : resistance?.ohms;
  const unit = kind === 'voltage' ? 'V' : kind === 'current' ? 'A' : 'Ω';
  function record() {
    if (props.canRecord?.() === false) return;
    if (!enabled || !kind || reading === undefined || !q.isRational(reading)) {
      setMessage('측정 위치를 먼저 골라 주세요.');
      return;
    }
    const saved = createMeasurementRecord(doc, {
      condition: kind === 'resistance' ? '모든 전원 분리' : '정상 연결',
      source: 'simulation',
      quantity: kind,
      value:
        kind === 'current' && props.currentReading.ok
          ? props.currentReading.value.amperes
          : reading,
      unit,
      targetIds: kind === 'current' ? [measuredTarget!.id] : [red, black],
      recordedAt: new Date().toISOString(),
      ...('rcFrame' in props.result ? { transient: props.result.rcFrame.context }
        : kind !== 'resistance' ? { provenance: props.result.provenance } : {}),
    });
    if (saved.ok) {
      setEntries((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          record: saved.value,
          note: '',
          sourcesDisconnected: kind === 'resistance',
          anchors: structuredClone(
            kind === 'current'
              ? { red: null, black: null, current: props.anchors.current }
              : { red: props.anchors.red, black: props.anchors.black, current: null },
          ),
          ...(kind === 'current' && props.currentReading.ok
            ? {
                currentDirection: {
                  from: props.currentReading.value.from,
                  to: props.currentReading.value.to,
                },
              }
            : {}),
        },
      ]);
      setMessage('측정값을 기록했어요.');
    } else setMessage('기록 형식을 확인하세요.');
  }
  const connected = kind === 'current' ? reading !== undefined : Boolean(ref(red) && ref(black));
  const ready = enabled && props.canRecord?.() !== false && reading !== undefined && q.isRational(reading);
  const diagnostics = props.stopped ? [] :
    kind === 'voltage'
      ? connected && !voltage.ok
        ? voltage.diagnostics
        : []
      : kind === 'resistance'
        ? (resistance?.diagnostics ?? [])
        : measuredTarget && !props.currentReading.ok
          ? props.currentReading.diagnostics
          : [];
  const formattedReading =
    kind === 'resistance' && resistance?.status === 'open'
      ? '∞ Ω'
      : kind === 'voltage'
        ? props.voltageLabel
        : formatQuantity(
            reading,
            unit,
            { ...quantityFormatForTargets(
              doc,
              kind === 'current' ? [measuredTarget?.id ?? ''] : [red, black],
            ), modelApproximation: kind !== 'resistance' && modelApproximation },
          );
  const recordsToggle = !props.pairedNotebook && (
    <button
      className={`notebook-toggle${enabled ? '' : ' standalone'}`}
      aria-label={`기록 보기 ${entries.length}`}
      data-tooltip="측정 기록 보기"
      aria-expanded={showNotebook}
      aria-controls="measurement-notebook"
      onClick={() => onPanel(showNotebook ? null : 'records')}
    >
      <NotebookPen size={14} />
      {enabled ? '보기' : `기록 보기 ${entries.length}`}
    </button>
  );
  const measurementConsole = enabled ? (
    <div className="measure-console" data-paired-console={props.pairedNotebook ? kind : undefined}>
      <div className="measure-connections">
        {kind !== 'current' ? (
          <div className="probe-pair">
            {(['red', 'black'] as const).map((color) => {
              const name = color === 'red' ? '빨강' : '검정',
                attached = Boolean(ref(color === 'red' ? red : black));
              return (
                <SelectionButton
                  key={color}
                  className={`probe-choice probe-${color}`}
                  disabled={props.mayPlaceProbe?.(color)===false}
                  data-coach={props.guideProbe===color||undefined}
                  aria-describedby={props.guideProbe===color?props.guideDescription:undefined}
                  aria-label={`${name} 탐침`}
                  selected={props.activeProbe === color}
                  onClick={() => props.onActiveProbe(color)}
                  data-tooltip={anchorName(doc, props.anchors[color]) || `${name} 탐침 놓기`}
                >
                  <svg width="28" height="44" viewBox="-14 -46 28 50" aria-hidden="true">
                    <ProbeGlyph color={color} />
                  </svg>
                  <span>{props.guideProbe===color?name+' 선택':name}</span>
                  <i
                    className={attached ? 'attached' : ''}
                    aria-label={attached ? '연결됨' : '연결 안 됨'}
                  />
                </SelectionButton>
              );
            })}
            <button
              className="measure-icon-button"
              aria-label="두 탐침 맞바꾸기"
              disabled={props.swapDisabled}
              data-tooltip="두 탐침 맞바꾸기"
              onClick={props.onSwap}
            >
              <ArrowLeftRight size={17} />
            </button>
          </div>
        ) : (
          <div className="current-tool" data-tooltip={measuredTarget ? targetName : undefined}>
            <svg width="24" height="32" viewBox="-18 -39 36 54" aria-hidden="true">
              <CurrentGlyph />
            </svg>
            <span>
              {measuredTarget ? (
                <Notation
                  symbol={measuredTarget.kind === 'component'}
                  text={measuredTarget.kind === 'component' ? targetName : '도선 전류'}
                />
              ) : (
                '전류 센서'
              )}
            </span>
          </div>
        )}
      </div>
      {(!props.pairedNotebook || kind==='resistance') && <div className="measure-readout">
        <MeasurementDisplay reading={formattedReading} live={'rcFrame' in props.result && props.canRecord?.() === false ? 'off' : 'polite'}>
          <div className="measure-lcd-header">
            <span className="measure-lcd-caption">
              {kind === 'voltage' ? '전압' : kind === 'current' ? '전류' : '저항'}
            </span>
            {kind === 'voltage' && (
              <div className="measure-probe-potentials">
                {(['red', 'black'] as const).map(color => {
                  const text = probePotentials(color);
                  const label = `${color === 'red' ? '빨강' : '검정'} 탐침 전위 ${text}`;
                  return (
                    <span key={color} className="measure-probe-potential" role="img"
                      aria-label={label} data-tooltip={label}>
                      <svg width="11" height="17" viewBox="-11 -47 22 42" aria-hidden="true">
                        <ProbeGlyph color={color} compact />
                      </svg>
                      <span>{text}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </MeasurementDisplay>
        <div className="measure-record-row" role="group" aria-label="측정 기록과 도구 종료">
          {!props.pairedNotebook && <><span className="measure-record-label">기록</span>
          <button
            className="record-reading"
            aria-label="측정값 기록"
            data-tooltip="측정값 기록"
            disabled={!ready}
            onClick={record}
          >
            <Plus size={14} />
            {message === '측정값을 기록했어요.' ? '완료' : '추가'}
          </button>
          {recordsToggle}</>}
          <button
            className="measure-exit"
            onClick={props.onExit}
            aria-label="도구 종료"
            data-tooltip="도구 종료 · Esc"
          >
            <Power size={16} />
          </button>
        </div>
      </div>}
      <span className="measurement-sr-only" role="status">
        {message}
      </span>
      {enabled && diagnostics.length > 0 && (
        <div className="measure-diagnostics" role="status">
          <Diagnostics items={diagnostics} />
        </div>
      )}
    </div>
  ) : null;
  const recordsFooter = (
    <>
      {!enabled && recordsToggle}
      {storageWarning && !showNotebook && (
        <p className="record-storage-warning" role="status">
          {storageWarning}
        </p>
      )}
    </>
  );
  return (
    <section
      className={`measurement-panel${showNotebook ? ' notebook-open' : ''}`}
      aria-label="측정 작업 공간"
    >
      {props.mobile ? <>
        <div ref={compactBar} className="compact-analysis-bar tool-group" aria-label={props.mobile.measuring ? '측정 도구' : '회로 시각화'}>
          {props.mobile.measuring && kind ? <CompactMeasurementBar
            pairedNotebook={props.pairedNotebook}
            guideProbe={props.guideProbe}
            mayChoose={props.mayChoose} mayPlaceProbe={props.mayPlaceProbe} swapDisabled={props.swapDisabled}
            guideDescription={props.guideDescription}
            stopped={props.stopped}
            resistanceDisabled={props.resistanceDisabled}
            quiet={'rcFrame' in props.result && props.canRecord?.() === false}
            kind={kind} onChoose={props.mobile.onChoose} onBack={props.mobile.onBack}
            reading={formattedReading} ready={ready} potentials={{red: probePotentials('red'), black: probePotentials('black')}}
            activeProbe={props.activeProbe} onActiveProbe={props.onActiveProbe} targetName={targetName}
            needsIsolation={props.mobile.needsIsolation} isolated={isolated} onIsolate={props.mobile.onIsolate}
            onRecord={record} onRecords={() => onPanel('records')} records={entries.length}
            onSwap={props.onSwap} onReset={props.onReset} diagnostics={<Diagnostics items={diagnostics} />}
          /> : props.mobile.viewControls}
          {message && <span className="compact-record-status" role="status">{message}</span>}
          {storageWarning && !showNotebook && <span className="compact-record-status" role="status">{storageWarning}</span>}
        </div>
      </> : props.consoleHost ? (
        <>
          {createPortal(
            <>
              {measurementConsole}
              {recordsFooter}
            </>,
            props.consoleHost,
          )}
        </>
      ) : (
        <>
          {measurementConsole}
          {recordsFooter}
        </>
      )}
      <div className="measure-circuit">{props.children}</div>
      <MeasurementTable
        entries={entries}
        open={showNotebook && props.active}
        storageWarning={storageWarning}
        onClose={() => onPanel(null)}
        onNote={(id, note) =>
          setEntries((previous) =>
            previous.map((entry) => (entry.id === id ? { ...entry, note } : entry)),
          )
        }
        onDelete={deleteEntries}
        onClear={() => deleteEntries()}
        deletedCount={deletedCount}
        onRestoreDeleted={restoreDeleted}
      />
    </section>
  );
}
