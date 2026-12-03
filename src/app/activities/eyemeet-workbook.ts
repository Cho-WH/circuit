import { strToU8, zipSync } from 'fflate';
import { predictionQuestion, relationshipQuestion } from '../../activity';

const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rel='http://schemas.openxmlformats.org/package/2006/relationships';
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const escape=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

/** EyeMeet's three named sheets. Its teacher app reads the shared Google Sheet by column. */
export function buildEyemeetWorkbook(studentUrl:string):Blob {
  const questions=[predictionQuestion,relationshipQuestion].map(question=>{
    const answer=question.options.findIndex(option=>option.value===question.correct)+1;
    return [question.prompt,String(answer),...question.options.map(option=>option.label),'','','객관식'];
  });
  const sheets=[
    {name:'링크자료',widths:[29,82],rows:[['자료 이름','링크 주소'],['옴의 법칙 실험',studentUrl]]},
    {name:'문제',widths:[49,9,53,53,53,11,11,12],rows:[['문제','정답','보기1','보기2','보기3','보기4','보기5','유형'],...questions]},
    {name:'명단',widths:[14,12,22],rows:[['반','번호','이름']]},
  ];
  const files:Record<string,Uint8Array>={};
  const put=(path:string,xml:string)=>{files[path]=strToU8('<?xml version="1.0" encoding="UTF-8"?>'+xml);};
  put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>');
  put('_rels/.rels',`<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  put('xl/workbook.xml',`<workbook xmlns="${ns}" xmlns:r="${office}"><sheets>`+sheets.map((s,i)=>
    `<sheet name="${s.name}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>');
  put('xl/_rels/workbook.xml.rels',`<Relationships xmlns="${rel}">`+sheets.map((_,i)=>
    `<Relationship Id="rId${i+1}" Type="${office}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+'</Relationships>');
  sheets.forEach(({widths,rows},index)=>{
    const cols=widths.map((width,i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('');
    const data=rows.map((row,i)=>`<row r="${i+1}">`+row.map((value,j)=>
      `<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`).join('')+'</row>').join('');
    put(`xl/worksheets/sheet${index+1}.xml`,`<worksheet xmlns="${ns}"><cols>${cols}</cols><sheetData>${data}</sheetData></worksheet>`);
  });
  return new Blob([new Uint8Array(zipSync(files)).buffer],{type:mime});
}
