const UPSTREAM='https://fwgawwwkllcqftxbnkaf.supabase.co/functions/v1/gr-api';
// Publishable key only. Supabase service keys stay in the Edge Function environment.
const PUBLIC_KEY='sb_publishable_an_8CFU-UvOoFcwIVP--8A_temOqVki';
const LIMIT=220000;
const first=value=>Array.isArray(value)?value[0]:value||'';
export function createProxyHandler(fetchImpl=fetch){return async function handle(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const fail=(status,error)=>{res.statusCode=status;res.end(JSON.stringify({error}))};
 if(req.method!=='POST'){res.setHeader('Allow','POST');return fail(405,'POST only')}
 if(!first(req.headers['content-type']).toLowerCase().startsWith('application/json'))return fail(415,'JSON 요청이 필요합니다');
 if(Number(first(req.headers['content-length']))>LIMIT)return fail(413,'요청이 너무 큽니다');
 let raw='';
 try{
  if(req.body!==undefined)raw=Buffer.isBuffer(req.body)?req.body.toString('utf8'):typeof req.body==='string'?req.body:JSON.stringify(req.body);
  else{let size=0;const chunks=[];for await(const part of req){const chunk=Buffer.isBuffer(part)?part:Buffer.from(part);size+=chunk.length;if(size>LIMIT)return fail(413,'요청이 너무 큽니다');chunks.push(chunk)}raw=Buffer.concat(chunks).toString('utf8')}
  if(Buffer.byteLength(raw)>LIMIT)return fail(413,'요청이 너무 큽니다');
  const payload=JSON.parse(raw);if(!payload||typeof payload!=='object'||Array.isArray(payload))return fail(400,'올바른 JSON 객체가 필요합니다');
 }catch{return fail(400,'요청 형식 오류')}
 const headers={'content-type':'application/json',apikey:PUBLIC_KEY,'x-gr-token':first(req.headers['x-gr-token']),'x-gr-admin-token':first(req.headers['x-gr-admin-token'])};
 // Forward the client address provided by the hosting platform for existing rate limits.
 const ip=first(req.headers['x-vercel-forwarded-for'])||first(req.headers['x-forwarded-for'])||req.socket?.remoteAddress;
 if(ip)headers['x-forwarded-for']=ip.split(',')[0].trim();
 try{
  const upstream=await fetchImpl(UPSTREAM,{method:'POST',headers,body:raw,signal:AbortSignal.timeout(20000)});
  const data=await upstream.text();res.statusCode=upstream.status;res.end(data);
 }catch{return fail(502,'점수 서버에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.')}
}}
export default createProxyHandler();
