import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {syncFeeds,createFeedReader,refreshHours} from '../src/lib/competitions/sync.mjs';
import {normalizeRecord,combineSource,mergeRecords} from '../src/lib/competitions/records.mjs';
import {makeCalendar,phaseOf,todayInChina,eventDays} from '../src/lib/competitions/model.mjs';
import {sources} from '../src/lib/competitions/index.mjs';
import cn from '../src/lib/competitions/china-seed.json' with {type:'json'};
import intl from '../src/lib/competitions/global-seed.json' with {type:'json'};

const testEvent={title:'全国城市赛',url:'https://example.org/season/1?utm_source=other',country:'中国',region:'杭州',start:'2027-02-28',end:'2027-03-02',kind:'national'};
const record=normalizeRecord(testEvent,'a');

test('source catalog has links, stable keys and runnable manual fallbacks',()=>{
 const names=new Set(sources.map(s=>s.id));
 assert.equal(names.size,sources.length);
 for (const s of sources) assert.equal(new URL(s.url).protocol,'https:');
 for(const raw of [...cn,...intl]){
   assert.ok(names.has(raw.sourceId));assert.ok(normalizeRecord(raw,raw.sourceId));
 }
});
test('claim each source once for the interval, even across workers, retain valid rows on failure and allow recovery',async()=>{
 const db=new DatabaseSync(':memory:');
 const rows=()=>db.prepare('SELECT * FROM competition_cache WHERE source=?').get('a');
 let calls=0;
 let incoming=[testEvent];
 const opts={at:1710000000000,hours:6};
 const feed=[{id:'manual'},{id:'a',load:async()=>{calls++;return incoming}},{id:'b',load:async()=>{throw Error('unavailable')}}];
 const sync=()=>syncFeeds(db,feed,null,opts);
 await Promise.all([sync(),sync()]);
 assert.equal(calls,1);
 assert.equal(rows().updated,opts.at);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM competition_cache').get().n,2);
 const last=rows().updated;
 incoming=[];
 opts.at+=5*3600000;
 assert.deepEqual(await sync(),[]);
 opts.at+=3600000;
 await sync();
 assert.equal(rows().failed,1);assert.equal(rows().updated,last);assert.deepEqual(JSON.parse(rows().records),[record]);
 incoming=[{...testEvent,title:'Updated event'}];opts.at++;
 await syncFeeds(db,feed,null,{...opts,force:true});
 assert.equal(rows().failed,0);assert.equal(JSON.parse(rows().records)[0].title,'Updated event');
 db.close();
 assert.equal(refreshHours('0'),6);assert.equal(refreshHours('24'),24);
});
test('empty verified bulletin feed is distinct from a broken or unusable response',async()=>{
 const db=new DatabaseSync(':memory:');
 const result=await syncFeeds(db,[{id:'news',load:async()=>[],allowEmpty:true},{id:'malformed',load:async()=>[{}],allowEmpty:true}],null);
 assert.equal(result.find(r=>r.id==='news').count,0);
 assert.ok(result.find(r=>r.id==='malformed').error);
 db.close();
});
test('source readers reject unlisted hosts, redirects and over-sized results, retry a dropped connection once',async()=>{
 let requests=0;
 const get=createFeedReader(['example.org'],async(_,options)=>{
   requests++;assert.equal(options.redirect,'error');
   if(requests===1)throw new TypeError('network',{cause:{code:'ECONNRESET'}});
   if(requests===2)return new Response('ok');
   if(requests===3)return new Response('moved',{status:302});
   return new Response('big',{headers:{'content-length':'10000000'}});
 });
 for(const url of ['http://example.org/','https://example.org.other/','https://user@example.org/','https://example.org:123/api'])await assert.rejects(get(url));
 assert.equal(requests,0);
 assert.equal(await get('https://example.org/feed'),'ok');
 await assert.rejects(get('https://example.org/feed'));await assert.rejects(get('https://example.org/feed'));
 assert.equal(requests,4);
});
test('deduplicate tracking variants but retain a simultaneous event in another city',()=>{
 assert.equal(record.url,'https://example.org/season/1');
 for(const url of ['javascript:alert(1)','data:text/html,anything','https://localhost/','https://127.0.0.1/a'])assert.equal(normalizeRecord({...testEvent,url},'a'),null);
 assert.equal(normalizeRecord({...testEvent,deadline:'2026-02-29'},'a'),null);
 const shanghai=normalizeRecord({...testEvent,region:'上海',url:'https://example.org/season/2'},'b');
 assert.equal(mergeRecords([[record,record],[shanghai]],'2027-02-01').length,2);
 const [updated]=combineSource([{...record,start:'',end:'',region:''}],[record],'2027-02-01');
 assert.deepEqual(updated,record);
 const [rescheduled]=combineSource([{...record,start:'2027-03-01'}],[record],'2027-02-01');
 assert.equal(rescheduled.start,'2027-03-01');
});
test('registration, event dates, Beijing day boundary and inclusive all-day export',()=>{
 assert.equal(todayInChina(Date.parse('2026-12-31T16:00:00Z')),'2027-01-01');
 assert.equal(phaseOf(record,'2027-02-01'),'soon');
 const event={...record,title:'测试,分类;场次'.repeat(11),deadline:'2027-02-21'};
 assert.equal(phaseOf(event,'2027-02-21'),'deadline');
 assert.equal(phaseOf(event,'2027-02-22'),'closed');
 assert.equal(phaseOf(event,'2027-02-28'),'live');
 assert.equal(phaseOf(event,'2027-03-03'),'past');
 assert.equal(phaseOf({},'2027-02-28'),'check');
 assert.deepEqual(eventDays(event),['2027-02-28','2027-02-21','2027-03-02']);
 const calendar=makeCalendar(event,'截止 · ');
 assert.equal(calendar.match(/BEGIN:VEVENT/g).length,2);
 assert.match(calendar,/DTEND;VALUE=DATE:20270303/);
 assert.ok(calendar.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
 assert.match(calendar,/截止 · 测试\\,分类\\;场次/);
});
