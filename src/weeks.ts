export function currentWeek(){const d=new Date(Date.now()+9*3600000);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()||7)+1);return d.toISOString().slice(0,10)}
export function shiftWeek(w:string,n:number){const d=new Date(w+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n*7);return d.toISOString().slice(0,10)}
export function weekChoices(weeks:string[]){return [...new Set([...Array.from({length:53},(_,i)=>shiftWeek(currentWeek(),-i)),...weeks])].sort().reverse()}
