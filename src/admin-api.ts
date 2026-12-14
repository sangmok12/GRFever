export const ADMIN_SESSION_KEY='gr-admin-session';
export type AdminSession={token:string;username:string;expiresAt:string|null;remember?:boolean};
export function readAdmin():AdminSession|null{
 for(const persistent of [false,true])try{const storage=persistent?localStorage:sessionStorage,s=JSON.parse(storage.getItem(ADMIN_SESSION_KEY)||'null') as AdminSession|null;
  if(s&&/^[a-f0-9]{64}$/.test(s.token)&&typeof s.username==='string'&&((persistent&&s.remember===true&&s.expiresAt===null)||(typeof s.expiresAt==='string'&&Date.parse(s.expiresAt)>Date.now())))return s;
  storage.removeItem(ADMIN_SESSION_KEY);
 }catch{}return null;
}
export function saveAdmin(s:AdminSession|null,remember=false){
 for(const persistent of [false,true])try{(persistent?localStorage:sessionStorage).removeItem(ADMIN_SESSION_KEY)}catch{}
 if(s)try{(remember?localStorage:sessionStorage).setItem(ADMIN_SESSION_KEY,JSON.stringify({...s,remember}))}catch{throw Error('로그인 정보를 저장할 수 없습니다. 브라우저의 사이트 데이터 저장을 허용해주세요.')}
}
async function call<T>(body:Record<string,unknown>,token='',signal?:AbortSignal):Promise<T>{const response=await fetch('/api/gr',{signal,method:'POST',headers:{'content-type':'application/json',...(token?{'x-gr-admin-token':token}:{})},body:JSON.stringify(body)});const data=await response.json();if(!response.ok){const e=new Error(data.error||'처리에 실패했습니다') as Error&{status:number};e.status=response.status;throw e}return data}
export const adminLogin=(username:string,password:string,remember=false)=>call<AdminSession>({action:'admin_login',username,password,remember});
export const adminCall=<T,>(token:string,operation:string,payload:Record<string,unknown>={},signal?:AbortSignal)=>call<T>({action:'admin',operation,payload},token,signal);
export async function prepareLogo(file:File){if(file.size>5_000_000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('5MB 이하 PNG·JPEG·WebP 이미지를 선택해주세요');const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d')!;const scale=Math.min(240/image.width,240/image.height);ctx.drawImage(image,(256-image.width*scale)/2,(256-image.height*scale)/2,image.width*scale,image.height*scale);const result=canvas.toDataURL('image/webp',.86).split(',')[1];if(result.length>190000)throw Error('이미지를 더 작게 선택해주세요');return result}finally{URL.revokeObjectURL(url)}}
