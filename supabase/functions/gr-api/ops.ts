type DB=(path:string,method?:string,body?:unknown)=>Promise<any>;
export async function operations(data:Record<string,any>,req:Request,db:DB,hash:(s:string)=>Promise<string>,url:string,key:string){
 const action=data.action;
 if(action==='champions'){
  if(data.schoolId&&!/^B\d{9}$/.test(data.schoolId))return{status:400,body:{error:'학교 코드 오류'}};
  return{status:200,body:await db('rpc/gr_champions','POST',{p_school:data.schoolId||null})};
 }
 if(action==='admin_login'){
  if((data.remember!==undefined&&typeof data.remember!=='boolean')||typeof data.username!=='string'||!/^[a-z0-9_]{3,32}$/.test(data.username)||typeof data.password!=='string'||data.password.length<8||data.password.length>128)return{status:401,body:{error:'아이디 또는 비밀번호를 확인해주세요'}};
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b=>b.toString(16).padStart(2,'0')).join('');
  const ip=req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  const result=await db('rpc/gr_admin_login_remember','POST',{p_remember:data.remember===true,p_username:data.username,p_password_hash:await hash(data.password),p_ip:await hash(ip+key),p_session:await hash(token)});
  return result.error?{status:401,body:result}:{status:200,body:{...result,token}};
 }
 if(action!=='admin')return null;
 const token=req.headers.get('x-gr-admin-token')||'';
 if(!/^[a-f0-9]{64}$/.test(token))return{status:401,body:{error:'관리자 로그인이 필요합니다'}};
 const session=await hash(token);
 try{await db('rpc/gr_admin_actor','POST',{p_session:session})}catch{return{status:401,body:{error:'로그인이 만료됐습니다. 다시 로그인해주세요'}}}
 const allowed=['dashboard','runs','settings','logo','close','moderate','logout','analytics','scores','week'];
 if(!allowed.includes(data.operation))return{status:400,body:{error:'지원하지 않는 관리 기능'}};
 const payload=data.payload&&typeof data.payload==='object'&&!Array.isArray(data.payload)?data.payload:{};
 if(data.operation==='week'){return{status:200,body:await db('rpc/gr_admin_week','POST',{p_session:session,p_week:payload.week,p_query:payload.query||'',p_level:payload.level||'',p_province:payload.province||'',p_district:payload.district||'',p_page:payload.page??0})};}
 if(data.operation==='scores'){return{status:200,body:await db('rpc/gr_admin_scores','POST',{p_session:session,p_action:payload.mode||'view',p_data:payload})};}
 if(data.operation==='analytics'){
  const {days=7,week,province='',district='',level=''}=payload;
  if((week?(typeof week!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(week)):![1,7,30,90].includes(days))||typeof province!=='string'||province.length>40||typeof district!=='string'||district.length>40||!['','초등학교','중학교','고등학교'].includes(level)||(district&&!province))return{status:400,body:{error:'집계 필터를 확인해주세요'}};
  return{status:200,body:await db(week?'rpc/gr_admin_analytics_week':'rpc/gr_admin_analytics','POST',{p_session:session,...(week?{p_week:week}:{p_days:days}),p_province:province,p_district:district,p_level:level})};
 }
 if(data.operation==='logo'&&payload.image){
  if(!/^B\d{9}$/.test(payload.schoolId)||typeof payload.image!=='string'||payload.image.length>200000)return{status:400,body:{error:'로고 파일이 너무 큽니다'}};
  let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(payload.image),c=>c.charCodeAt(0))}catch{return{status:400,body:{error:'이미지 형식 오류'}}}
  const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71;
  const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if(!png&&!jpg&&!webp)return{status:400,body:{error:'PNG·JPEG·WebP 이미지만 가능합니다'}};
  const ext=png?'png':jpg?'jpg':'webp',path=`${payload.schoolId}/${crypto.randomUUID()}.${ext}`;
  const response=await fetch(`${url}/storage/v1/object/gr-school-logos/${path}`,{method:'POST',headers:{apikey:key,...(!key.startsWith('sb_secret_')?{Authorization:`Bearer ${key}`}:{ }),'content-type':`image/${ext==='jpg'?'jpeg':ext}`},body:bytes});
  if(!response.ok)return{status:502,body:{error:'로고 저장에 실패했습니다'}};
  return{status:200,body:await db('rpc/gr_admin_action','POST',{p_session:session,p_action:'logo',p_data:{schoolId:payload.schoolId,path}})};
 }
 if(data.operation==='logo'&&payload.path!==null)return{status:400,body:{error:'이미지 파일을 선택해주세요'}};
 return{status:200,body:await db('rpc/gr_admin_action','POST',{p_session:session,p_action:data.operation,p_data:payload})};
}
