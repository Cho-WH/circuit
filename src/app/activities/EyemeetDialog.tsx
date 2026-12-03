import { useId, useRef, useState } from 'react';
import { Copy, Download, ExternalLink, X } from 'lucide-react';
import { saveBlob } from '../download';
import { useDialogFocus } from '../useDialogFocus';
import { classroomMaker, studentLink } from './eyemeet-links';

export function EyemeetDialog({onClose}:{onClose:()=>void}) {
  const dialog=useDialogFocus(true,onClose);
  const title=useId();
  const field=useRef<HTMLInputElement>(null);
  const [message,setMessage]=useState('');
  const {url,local,shareable}=studentLink(new URL(window.location.href),document.querySelector('meta[property="og:url"]')?.getAttribute('content')??null);
  async function download() {
    try {
      const {buildEyemeetWorkbook}=await import('./eyemeet-workbook');
      saveBlob(buildEyemeetWorkbook(url),'옴의 법칙_눈맞춤 교사용.xlsx');
      setMessage('시트를 내려받았습니다. Google 스프레드시트에서 파일을 가져오세요.');
    } catch {setMessage('시트를 내려받지 못했습니다. 다운로드를 다시 눌러 주세요.');}
  }
  async function copyLink() {
    try {await navigator.clipboard.writeText(url); setMessage('학생용 실험 링크를 복사했습니다.');}
    catch {field.current?.focus();field.current?.select();setMessage('선택한 주소를 복사하거나 길게 눌러 복사하세요.');}
  }
  return <div className="eyemeet-backdrop" onClick={event=>{if(event.target===event.currentTarget) onClose();}}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby={title} tabIndex={-1} className="eyemeet-dialog">
      <header><h2 id={title}>눈맞춤 교실 연결하기</h2><button type="button" onClick={onClose} aria-label="연결 안내 닫기"><X size={20}/></button></header>
      <ol className="eyemeet-steps">
        <li><strong>교사용 수업 시트 받기</strong><p>‘문제’ 탭에 예측·정리 문제 두 개와 보기·정답이 미리 입력되어 있습니다. ‘링크자료’에는 실험 주소가 있고 ‘명단’은 비어 있습니다.</p>
          <button type="button" className="eyemeet-download" onClick={download} disabled={!shareable}><Download size={16}/>시트 다운로드 (.xlsx)</button></li>
        <li><strong>Google 스프레드시트에 가져오기</strong><p>빈 시트에서 ‘파일 → 가져오기 → 업로드’로 내려받은 파일을 선택하고 ‘스프레드시트 바꾸기’를 고르세요.</p>
          <p>가져오기가 끝나면 오른쪽 위 ‘공유’를 누르세요. ‘일반 액세스’의 ‘제한됨’을 ‘링크가 있는 모든 사용자’로 바꾸세요. 권한이 ‘뷰어’인지 확인한 뒤 ‘링크 복사’와 ‘완료’를 차례로 누르세요.</p>
          <a href="https://sheets.new" target="_blank" rel="noopener noreferrer">빈 스프레드시트 열기 <ExternalLink size={13}/></a></li>
        <li><strong>눈맞춤 교실에 시트 연결하고 수업하기</strong>
          <p>‘구글스프레드시트 주소 입력’에 시트 공유 링크를 붙여넣고 <b>만들기</b>를 누르세요. 생성된 주소는 시트와 함께 교사용으로 보관하고 <b>미리보기</b>를 여세요.</p>
          <a href={classroomMaker} target="_blank" rel="noopener noreferrer">눈맞춤 교실 만들기 열기 <ExternalLink size={13}/></a>
          <ol className="eyemeet-class-steps">
            <li><b>학생 초대</b><p>‘수업방 만들기 (선생님)’를 누르세요. 학생에게 QR 코드를 보여 주거나 ‘학생 접속 링크 복사’로 초대하세요. QR 창은 ‘QR’ 버튼으로 다시 열 수 있습니다.</p></li>
            <li><b>예측 문제</b><p>‘문제’ 탭에서 첫 번째 예측 문항의 ‘문제 내기’를 누르세요. 응답 수를 확인하고 ‘응답 마감’을 누르세요. 이때 예측의 정답은 공개하지 않습니다.</p></li>
            <li><b>실험 보내기</b><p>‘링크자료’ 탭에서 ‘옴의 법칙 실험’ 옆 ‘보내기’를 누르세요. 학생들이 정상 기록 3점을 모아 표와 그래프를 비교할 시간을 주세요.</p></li>
            <li><b>정리와 정답 공개</b><p>‘문제’ 탭에서 두 번째 정리 문항의 ‘문제 내기’를 누르세요. 응답 수를 확인한 뒤 ‘응답 마감’ → ‘정답 공개’를 차례로 누르세요.</p></li>
          </ol></li>
      </ol>
      <div className="eyemeet-student"><label htmlFor={title+'-url'}>학생용 실험 링크</label><p>학생은 이 링크에서 실험하고 기록하며, 예측·정리 문제에는 눈맞춤에서 답합니다. 시트의 ‘링크자료’에도 같은 주소가 들어 있습니다.</p>
        <div><input ref={field} id={title+'-url'} value={url} readOnly onFocus={e=>e.currentTarget.select()}/>
          <button type="button" onClick={copyLink} disabled={!shareable}><Copy size={15}/>링크 복사</button></div></div>
      {local && <p className="eyemeet-local">{shareable?'개발 화면에서는 게시용 주소를 제공합니다. 수업 전 게시본에서 실험 링크를 확인하세요.':'현재 주소는 이 기기 전용입니다. 게시된 HTTPS 회로봄에서 수업 자료를 받으세요.'}</p>}
      <p className="eyemeet-status" role="status">{message}</p>
    </section>
  </div>;
}
