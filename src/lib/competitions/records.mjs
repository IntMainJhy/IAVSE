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
  const details={};
  if(validDay(raw.registrationStart)&&raw.deadline&&raw.registrationStart<=raw.deadline)
    details.registrationStart=raw.registrationStart;
  if(typeof raw.entry==='string' && raw.entry!==url.href &&
      /^https:\/\/(?:modelscope\.cn\/events\/\d+|tianchi\.aliyun\.com\/competition\/entrance\/\d+(?:\/introduction)?)\/?$/.test(raw.entry))
    details.entry=raw.entry;
  if(Number.isInteger(raw.teamMin)&&Number.isInteger(raw.teamMax)&&raw.teamMin>=2&&raw.teamMin<=raw.teamMax&&raw.teamMax<=12){
    details.teamMin=raw.teamMin;
    details.teamMax=raw.teamMax;
  }
  return {id,title,...details,url:url.href,sourceId,kind,mode,country:clean(raw.country,55),region:clean(raw.region,80),
    start:raw.start||'',end:raw.end||'',deadline:raw.deadline||'',isArchive:raw.isArchive===true,summary:clean(raw.summary,260)};
}
function identity(row){
  let title=row.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  if(row.kind==='hackathon')title=title.replace(/(?:线上|线下|online|offline)?(?:黑客松|hackathon)$/,'')||title;
  return title;
}
// Keep the exact URL and its id for existing links. Only Luma's language
// selector is interchangeable, and only on an individual event page.
function lumaPage(link){
  return /^(https:\/\/luma\.com\/[\w-]+)(?:\?locale=[a-z]{2,3}(?:-[A-Za-z]{2,8}){0,2})?$/.exec(link)?.[1];
}
function sameEdition(a,b){
  if((a.country && b.country && a.country!==b.country) || a.region!==b.region)return false;
  const page=lumaPage(a.url);
  if(page && page===lumaPage(b.url)){
    return !!a.start && !!a.end && a.start===b.start && a.end===b.end &&
      a.isArchive===b.isArchive && (!a.deadline || !b.deadline || a.deadline===b.deadline);
  }
  if(!a.start || !b.start)return !!a.deadline && a.deadline===b.deadline && (!a.end||!b.end||a.end===b.end);
  if(a.start===b.start)return true;
  // Some online calendars shift midnight into the previous day. Require a matching end as well.
  return a.mode==='online' && b.mode==='online' && !!a.end && a.end===b.end &&
    Math.abs(Date.parse(a.start)-Date.parse(b.start))===86400000;
}
export function sameCompetition(a,b){
  const key=identity(a),page=lumaPage(a.url);
  return ((!!key && key===identity(b)) || (!!page && page===lumaPage(b.url))) && sameEdition(a,b);
}
function richness(item){
  return (item.deadline?4:0)+(item.entry?2:0)+(item.teamMin?1:0);
}
function platformEventKey(link){
  const match=/^(https:\/\/(?:modelscope\.cn\/events|tianchi\.aliyun\.com\/competition\/entrance)\/\d+)(?:\/introduction)?\/?$/.exec(link||'');
  return match?.[1];
}
export function mergeRecords(groups,today) {
  const seen=new Map(),byIdentity=new Map(),byPlatform=new Map(),out=[];
  for (const row of groups.flat()) {
    const identities=[lumaPage(row.url),identity(row)||row.id].filter(Boolean);
    const existing=seen.get(row.id);
    if(existing && existing.sourceId===row.sourceId)continue;
    const platformKeys=[platformEventKey(row.url),platformEventKey(row.entry)].filter(Boolean);
    const platformMatch=platformKeys.map(key=>byPlatform.get(key)).find(Boolean);
    const match=existing || platformMatch ||
      identities.map(key=>byIdentity.get(key)?.find(item=>sameEdition(item,row))).find(Boolean);
    if(!match){
      const item={...row};
      for(const key of identities){
        const matches=byIdentity.get(key)||[];
        matches.push(item);
        byIdentity.set(key,matches);
      }
      seen.set(row.id,item);
      for(const p of platformKeys)byPlatform.set(p,item);
      out.push(item);
      continue;
    }
    seen.set(row.id,match);
    for(const p of platformKeys)byPlatform.set(p,match);
    const previous={...match};
    if(richness(row)>richness(match))Object.assign(match,row);
    // A second feed discovering an existing event does not make it new.
    if(!previous.listedDay||!row.listedDay)delete match.listedDay;
    else match.listedDay=previous.listedDay<row.listedDay?previous.listedDay:row.listedDay;
    // A feed's registration period is only evidence for its own deadline.
    const starts=new Set([previous,row].filter(r=>r.deadline===match.deadline && r.registrationStart).map(r=>r.registrationStart));
    if(starts.size===1)match.registrationStart=[...starts][0];
    else delete match.registrationStart;
    // Improve the listing without changing the id used by existing reminders, bookmarks and teams.
    match.id=previous.id;
    const others=[previous,row];
    match.eventLinks=[...new Set(others.flatMap(item=>[item.url,item.entry,...(item.eventLinks||[])]))]
      .filter(link=>link&&link!==match.url&&link!==match.entry).slice(0,4);
    match.aliases=[...new Set(others.flatMap(r=>[r.id,...(r.aliases||[])]))].filter(id=>id!==match.id);
    match.alsoVia=[...new Set(others.flatMap(r=>[r.sourceId,...(r.alsoVia||[])]))].filter(id=>id!==match.sourceId);
    const alternateTitles=others.map(r=>r.title).filter(title=>title!==match.title);
    match.keywords=clean([...alternateTitles,...others.map(r=>r.keywords||r.summary)].join(' '),500);
    if(!match.country)match.country=previous.country||row.country;
    if(match.mode==='unknown')match.mode=others.find(r=>r.mode!=='unknown')?.mode||'unknown';
  }
  return out.sort((a,b)=>scheduleOrder(a,today).localeCompare(scheduleOrder(b,today))||
    Number(!!b.deadline&&b.deadline>=today)-Number(!!a.deadline&&a.deadline>=today)||a.title.localeCompare(b.title,'zh'));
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
