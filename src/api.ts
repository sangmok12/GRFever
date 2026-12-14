import {ENGINE_VERSION} from './engine';
export type School={id:string;name:string;province:string;district:string;level:string;address:string;source_date:string};
export type RankSchool=School&{score:number;hits:number;rank:number|null};
export type RankGroup={id:string;rank:number|null;total:number;score:number;gap:number;leaderboard:RankSchool[];rivals:RankSchool[];neighbors?:RankSchool[];participating?:number};
export type Rankings={school:School;week:string;groups:RankGroup[]};
export type Run={id:string;seed:number;token:string;version:string};
export type RecordedInput={t:number;x?:number;y?:number;kind?:'rescue'};
const API='/api/gr';
const PUBLIC_KEY='sb_publishable_an_8CFU-UvOoFcwIVP--8A_temOqVki';
let memoryToken="";
function readToken(){try{return localStorage.getItem('gr-player-token')||memoryToken}catch{return memoryToken}}
export async function request<T>(body:Record<string,unknown>,signal?:AbortSignal):Promise<T>{const r=await fetch(API,{signal,method:'POST',headers:{'Content-Type':'application/json',apikey:PUBLIC_KEY,'x-gr-token':readToken()},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'연결에 실패했습니다');return data}
export async function beginRun(schoolId:string){const run=await request<Run>({action:'begin',schoolId,version:ENGINE_VERSION});memoryToken=run.token;try{localStorage.setItem('gr-player-token',run.token)}catch{}return run}
export async function submitRun(run:Run,events:RecordedInput[],endedMs:number){return request<{score:number;hits:number;bonus:number;duplicate:boolean}>({action:'submit',runId:run.id,events,endedMs,version:run.version})}
export function getRankings(schoolId:string){return request<Rankings>({action:'rankings',schoolId})}

export type LeagueRow={id:string;name:string;province:string;district:string;level:string;score:number;hits:number;runs?:number;rank:number|null;tied?:number};
export type League={week:string;total:number;participating:number;totalScore:number;totalHits:number;filteredTotal:number;page:number;rows:LeagueRow[];podium:LeagueRow[];mine:LeagueRow|null;chase:LeagueRow|null;clickLeader:LeagueRow|null};
export type LeagueFilter={week?:string;scope:'national'|'local';province:string;district:string;level:string;schoolId?:string;page:number;q:string};
export function getLeague(filter:LeagueFilter,signal?:AbortSignal){return request<League>({action:'league',...filter},signal)}
export function getWatchlist(ids:string[],signal?:AbortSignal){return request<LeagueRow[]>({action:'watchlist',ids},signal)}
