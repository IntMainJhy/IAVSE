import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {validDay,scheduleOrder} from './model.mjs';

const clean=(value,n)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const keys=['start','end','deadline'];
export function normalizeRecord(raw,sourceId) {
  if (!raw || typeof raw.url!=='string' || raw.url.length>1500) return null;
  let url;
  try {url=new URL(raw.url)} catch {return null}
  if (url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||isIP(url.hostname)||/[:\[\]]|\.(local|localhost|internal)\.?$/i.test(url.hostname)) return null;
  for (const k of [...url.searchParams.keys()]) if (/^(utm_|gclid$|fbclid$)/i.test(k)) url.searchParams.delete(k);
  const title=clean(raw.title,175);
  if (!title || (raw.start && raw.end && raw.start>raw.end) || keys.some(k=>raw[k]&&!validDay(raw[k]))) return null;
  const kind=raw.kind,mode=raw.mode||'unknown';
  if (!['national','hackathon','platform','programming','innovation'].includes(kind)||!['offline','online','hybrid','unknown'].includes(mode)) return null;
  const id=createHash('sha256').update(url.href).digest('hex').slice(0,20);
  return {id,title,url:url.href,sourceId,kind,mode,country:clean(raw.country,55),region:clean(raw.region,80),
    start:raw.start||'',end:raw.end||'',deadline:raw.deadline||'',isArchive:raw.isArchive===true,summary:clean(raw.summary,260)};
}
export function mergeRecords(groups,today) {
  const seen=new Set(),out=[];
  for (const item of groups.flat()) {
    const key=item.start && (item.start+' '+item.title.normalize('NFKC').toLowerCase().replace(/\s+/g,'')+' '+item.country+' '+item.region);
    if (seen.has(item.id)||key&&seen.has(key)) continue;
    seen.add(item.id);
    if (key) seen.add(key);
    out.push(item);
  }
  return out.sort((a,b)=>scheduleOrder(a,today).localeCompare(scheduleOrder(b,today))||a.title.localeCompare(b.title,'zh'));
}

// Use a verified seed only for the same edition of a contest. Never replace an updated schedule.
export function combineSource(current,seeds,today){
  if(!current.length)return seeds;
  const facts=new Map(seeds.map(row=>[row.id,row]));
  const merged=current.map(row=>{
    const seed=facts.get(row.id);
    if(!seed||keys.some(k=>row[k]&&seed[k]&&row[k]!==seed[k]))return row;
    if(!row.start&&!row.end&&!row.deadline && row.title.replace(/\s+/g,'')!==seed.title.replace(/\s+/g,'') && row.kind!=='national')return row;
    const dated={...row};
    if(!row.region)dated.region=seed.region;
    if(row.mode==='unknown')dated.mode=seed.mode;
    if(row.kind==='national')dated.summary=seed.summary||row.summary;
    for(const key of keys)if(!row[key])dated[key]=seed[key];
    if(dated.start&&dated.end&&dated.start>dated.end)return row;
    if(seed.isArchive&&!row.start&&!row.end&&!row.deadline)dated.isArchive=true;
    return dated;
  });
  // Keep manually verified national notices when they fall off the short front-page list.
  return mergeRecords([merged,seeds.filter(row=>row.kind==='national')],today);
}
