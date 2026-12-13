import {useState} from 'react';
import type {School} from './api';
import {resultShare,type ShareMode} from './social';
export function ResultShare({school,score}:{school:School;score:number}){
 const [status,Status]=useState(''),[manual,Manual]=useState('');
 async function share(mode:ShareMode){
  const data=resultShare(school,score,mode,window.location.origin);
  Status('');Manual('');
  if(navigator.share){try{await navigator.share(data);return}catch(e){if(e instanceof Error&&e.name==='AbortError')return}}
  const text=data.text+'\n'+data.url;
  try{await navigator.clipboard.writeText(text);Status('문구와 링크 복사 완료! 친구에게 붙여넣기')}catch{Manual(text);Status('아래 문구와 링크를 복사해 주세요')}
 }
 return <div className="result-share"><div className="share-actions"><button onClick={()=>void share('help')}><span aria-hidden="true">⚡</span>도움 요청</button><button onClick={()=>void share('tease')}><span aria-hidden="true">😎</span>약올리기</button></div>{status&&<p role="status">{status}</p>}{manual&&<textarea aria-label="공유 문구와 링크" readOnly value={manual} onFocus={e=>e.target.select()}/>}</div>
}
