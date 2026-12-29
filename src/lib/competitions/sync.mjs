import {normalizeRecord} from './records.mjs';
import {todayInChina} from './model.mjs';

const maxBytes = 6*1024*1024;
const hour = 3600000;
export function refreshHours(input = process.env.COMPETITION_SYNC_HOURS) {
  const value=Number(input);
  return Number.isInteger(value)&&value>=1&&value<=168 ? value : 24;
}
export function createFeedReader(hosts, request = fetch) {
  const permitted = new Set(hosts);
  async function read(address) {
    const url = new URL(address);
    if(url.protocol!=='https:'||url.port||url.username||url.password||!permitted.has(url.hostname)) throw Error('Unexpected feed URL');
    const options = {
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000),
      headers:{'user-agent':'IAVSE-Calendar/1.0 (+https://github.com/IntMainJhy/IAVSE)',accept:'application/json, text/calendar, text/html, text/plain, */*;q=0.5'}
    };
    const response=await request(url,options);
    if(!response.ok || !response.body || Number(response.headers.get('content-length'))>maxBytes) {
      await response.body?.cancel();
      throw Error('Invalid feed response '+response.status);
    }
    const decoder=new TextDecoder();
    let bytes=0,body='';
    for await (const chunk of response.body) {
      bytes+=chunk.byteLength;
      if(bytes>maxBytes) throw Error('Feed over limit');
      body+=decoder.decode(chunk,{stream:true});
    }
    return body+decoder.decode();
  }
  return async address=>{
    // Retry one broken transfer with a fresh timeout, never an HTTP denial.
    try {return await read(address)}
    catch(error){
      if(error.name!=='TimeoutError' && !['ECONNRESET','EAI_AGAIN','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT'].includes(error.cause?.code)) throw error;
      await new Promise(resolve=>setTimeout(resolve,800));
      return read(address);
    }
  };
}

const initialized=new WeakSet();
export function ensureTable(db) {
  if(initialized.has(db))return;
  db.exec(`CREATE TABLE IF NOT EXISTS competition_cache (
    source TEXT PRIMARY KEY, attempted INTEGER NOT NULL, updated INTEGER, failed INTEGER NOT NULL DEFAULT 0,
    records TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS competition_aliases (
    alias TEXT PRIMARY KEY, stable_id TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS competition_first_seen (
    source TEXT NOT NULL, event_id TEXT NOT NULL, listed_day TEXT,
    PRIMARY KEY(source,event_id)
  ) WITHOUT ROWID`);
  initialized.add(db);
}
// A single conditional write claims a source across workers. No DB transaction spans a fetch.
export async function syncFeeds(db,sources,read,{force=false,at=Date.now(),hours}={}) {
  ensureTable(db);
  const interval=refreshHours(hours);
  const daily=interval===24;
  // A successful collection at 23:59 Beijing time must not block the next calendar day.
  const cutoff=daily?Date.parse(todayInChina(at)+'T00:00:00+08:00')-1:at-interval*hour;
  const expired=at-15*60000;
  // A daily failure can retry on the next tick. Custom intervals retain their rolling cadence.
  const retryBefore=daily?Math.max(expired,cutoff):cutoff;
  const claim=db.prepare(`INSERT INTO competition_cache(source,attempted) VALUES(?,?)
    ON CONFLICT(source) DO UPDATE SET attempted=excluded.attempted,failed=0
    WHERE attempted < excluded.attempted
      AND (attempted=updated OR failed=1 OR attempted<=?)
      AND (?=1 OR (attempted<=? AND (updated IS NULL OR updated<=?)))`);
  const success=db.prepare('UPDATE competition_cache SET records=?,updated=?,failed=0 WHERE source=? AND attempted=?');
  // Index only committed snapshots, including the baseline from older versions.
  // A feed may drop an event temporarily or rotate a short first page.
  const remember=db.prepare(`INSERT OR IGNORE INTO competition_first_seen(source,event_id,listed_day)
    SELECT source,json_extract(item.value,'$.id'),json_extract(item.value,'$.listedDay')
    FROM competition_cache,json_each(records) item WHERE source=? AND updated IS NOT NULL`);
  const previous=db.prepare(`SELECT event_id,listed_day FROM competition_first_seen
    WHERE source=? AND event_id IN (SELECT value FROM json_each(?))`);
  const hasSnapshot=db.prepare('SELECT 1 FROM competition_cache WHERE source=? AND updated IS NOT NULL');
  const failure=db.prepare('UPDATE competition_cache SET failed=1 WHERE source=? AND attempted=?');
  const queue=sources.filter(source=>typeof source.load==='function');
  const results=[];
  async function worker(){
    while(queue.length){
      const source=queue.shift(),id=source.id;
      if(!claim.run(id,at,expired,Number(force),retryBefore,cutoff).changes)continue;
      try{
        const raw=await source.load(read);
        if(!Array.isArray(raw))throw Error('Invalid records');
        const rows=raw.map(value=>normalizeRecord(value,id)).filter(Boolean).slice(0,350);
        if(!rows.length && (raw.length || !source.allowEmpty))throw Error('No verified records');
        // A first import is a baseline. Do not mark an entire back catalogue as new.
        if(hasSnapshot.get(id)){
          remember.run(id);
          const prior=new Map(previous.all(id,JSON.stringify(rows.map(row=>row.id))).map(r=>[r.event_id,r.listed_day]));
          for(const item of rows){
            const day=prior.has(item.id)?prior.get(item.id):todayInChina(at);
            if(day)item.listedDay=day;
          }
        }
        if(success.run(JSON.stringify(rows),at,id,at).changes)results.push({id,count:rows.length});
      }catch(error){
        if(failure.run(id,at).changes)results.push({id,error:error?.cause?.code || error?.name || 'Error'});
      }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return results;
}
