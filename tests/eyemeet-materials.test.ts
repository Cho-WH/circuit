import { strFromU8, unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { buildEyemeetWorkbook } from '../src/app/activities/eyemeet-workbook';
import { eyemeetHash, studentLink } from '../src/app/activities/eyemeet-links';

it('exports two single-choice questions and the revision link as a three-sheet workbook',async()=>{
  const {url}=studentLink(new URL('https://school.example/circuit/dev/?run=private#old'),'https://old.example/circuit/');
  const blob=buildEyemeetWorkbook(url);
  const files=unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml=(name:string)=>strFromU8(files[name]);
  const workbook=xml('xl/workbook.xml');
  expect([...workbook.matchAll(/<sheet name="([^"]+)"/g)].map(match=>match[1])).toEqual(['링크자료','문제','명단']);
  expect(xml('xl/worksheets/sheet1.xml')).toContain(url);
  const quiz=xml('xl/worksheets/sheet2.xml');
  expect(quiz).toContain('<c r="B2" t="inlineStr"><is><t>1</t>');
  expect(quiz).toContain('<c r="B3" t="inlineStr"><is><t>2</t>');
  expect(quiz.match(/<t>객관식<\/t>/g)).toHaveLength(2);
  expect(xml('xl/worksheets/sheet3.xml').match(/<row r=/g)).toHaveLength(1);
});

it('preserves the deployment path and drops private query and fragment data',()=>{
  const remote=studentLink(new URL('https://school.example/sim/circuit/?token=private#old'),null);
  expect(remote.url).toBe('https://school.example/sim/circuit/'+eyemeetHash);
  const local=new URL('http://localhost:5173/?run=private');
  expect(studentLink(local,null).shareable).toBe(false);
  expect(studentLink(local,'https://school.example/dev/').url).toBe('https://school.example/dev/'+eyemeetHash);
});

it.each([
  'https://portal.example/sim/circuit/',
  'https://lesson-preview.example/',
])('uses the current HTTPS deployment %s even if its build metadata points elsewhere',base=>{
  const link=studentLink(new URL(base+'?run=private#activity/ohms-law'),'https://old.example/another-channel/');
  expect(link).toEqual({url:base+eyemeetHash,local:false,shareable:true});
});
