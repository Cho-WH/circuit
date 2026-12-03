import type { ActivitySample } from '../../activity';
import { createQuantityScale } from '../../quantity';
import * as q from '../../rational';

// Activity tables and graphs keep V/A; rounding remains owned by the common formatter.
export function baseUnitReading(value: q.Scalar, unit: 'V' | 'A', modelApproximation = false) {
  return createQuantityScale([value], unit, { unitPrefix: 'none', modelApproximation }).format(value);
}

export function sampleReadings(sample: ActivitySample) {
  const modelApproximation = sample.provenance.physicalModel === 'component';
  return {
    voltage: baseUnitReading(sample.voltage, 'V', modelApproximation),
    current: baseUnitReading(q.abs(sample.current), 'A', modelApproximation),
  };
}

export interface Comparison {
  low:ActivitySample; high:ActivitySample; lowNumber:number; highNumber:number; doubled:boolean;
}

export function comparisonRecords(samples:ActivitySample[]):Comparison|null {
  if(samples.length<2) return null;
  const ordered=[...samples].sort((a,b)=>q.compare(a.voltage,b.voltage));
  let low=ordered[0],high=ordered[ordered.length-1],doubled=false;
  const byVoltage=new Map(samples.map(sample=>[q.exactText(sample.voltage),sample]));
  for(const sample of samples) {
    if(q.sign(sample.voltage)<=0) continue;
    const twice=byVoltage.get(q.exactText(q.mul(sample.voltage,2)));
    if(twice) {low=sample;high=twice;doubled=true;break;}
  }
  return {low,high,lowNumber:samples.indexOf(low)+1,highNumber:samples.indexOf(high)+1,doubled};
}

export function closelySpacedVoltages(samples:ActivitySample[]) {
  if(samples.length<3) return false;
  let low=samples[0].voltage, high=low;
  for(const {voltage} of samples) {
    if(q.compare(voltage,low)<0) low=voltage;
    if(q.compare(voltage,high)>0) high=voltage;
  }
  // A group in the top tenth of its observed range looks crowded on the zero-based plot.
  return q.sign(high)>0 && q.compare(q.mul(q.sub(high,low),10),high)<=0;
}

export function axisLimit(values: q.Scalar[]) {
  const maximum = values.reduce<q.Scalar>((a, b) => q.compare(a, b) > 0 ? a : b, q.ZERO);
  if (!q.sign(maximum)) return q.ONE;
  const step = q.power10(q.decimalExponent(maximum));
  const { numerator, denominator } = q.div(maximum, step);
  return q.mul(q.rational((numerator + denominator - 1n) / denominator), step);
}
