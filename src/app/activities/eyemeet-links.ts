export const eyemeetHash='#activity/ohms-law/r1/eyemeet';
export const classroomMaker='https://sciencej1.cafe24.com/kjsclass/classmaker.html';

export function studentLink(page:URL,published:string|null) {
  const local=page.protocol!=='https:' || ['localhost','127.0.0.1','[::1]'].includes(page.hostname) || page.hostname.endsWith('.localhost');
  const url=new URL(local && published?.startsWith('https://')?published:page.href);
  url.search='';
  url.hash=eyemeetHash;
  return {url:url.href,local,shareable:url.protocol==='https:' && (!local || url.origin!==page.origin)};
}
