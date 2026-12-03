import { emptyDocument, type Wire } from '../domain';

export const ohmLayout = { left:100, right:600, top:80, bottom:320, resistorGap:100 } as const;

export function ohmWiring() {
  const {left,right,top,bottom,resistorGap} = ohmLayout;
  const center = (left + right) / 2;
  const document = emptyDocument('ohms-law-r1');
  document.title = '옴의 법칙 실험';
  document.junctions = [
    { id: 'source-top', position: { x: left, y: top } },
    { id: 'source-bottom', position: { x: left, y: bottom } },
    { id: 'resistor-left', position: { x: center-resistorGap, y: top } },
    { id: 'resistor-right', position: { x: center+resistorGap, y: top } },
  ];
  const wire = (id: string, start: string, end: string, waypoints: Wire['waypoints']): Wire =>
    ({ id, start: { kind: 'junction', id: start }, end: { kind: 'junction', id: end }, waypoints });
  document.wires = [
    wire('upper-wire', 'source-top', 'resistor-left', []),
    wire('return-wire', 'resistor-right', 'source-bottom', [{ x: right, y: top }, { x: right, y: bottom }]),
  ];
  document.referenceNode = { kind: 'junction', id: 'source-bottom' };
  return document;
}
