import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {syncFeeds,createFeedReader,refreshHours} from '../src/lib/competitions/sync.mjs';
import {normalizeRecord,combineSource,mergeRecords} from '../src/lib/competitions/records.mjs';
import {makeCalendar,phaseOf,todayInChina,eventDays,calendarMilestone,matchesStatus,daysUntilDeadline} from '../src/lib/competitions/model.mjs';
import {sources} from '../src/lib/competitions/index.mjs';
import cn from '../src/lib/competitions/china-seed.json' with {type:'json'};
import intl from '../src/lib/competitions/global-seed.json' with {type:'json'};

const testEvent={title:'全国城市赛',url:'https://example.org/season/1?utm_source=other',country:'中国',region:'杭州',start:'2027-02-28',end:'2027-03-02',kind:'national'};
const record=normalizeRecord(testEvent,'a');

test('the countdown includes the deadline day and day seven across the year boundary',()=>{
 const today='2026-12-29';
 for(const [deadline,days] of [['2026-12-29',0],['2027-01-05',7],['2027-01-06',8],['2026-12-28',null],['',null]]){
   const item={...record,deadline};
   assert.equal(daysUntilDeadline(item,today),days);
   assert.equal(matchesStatus(item,today,'week'),days!==null&&days<=7);
   assert.equal(matchesStatus(item,today,'pending'),!deadline);
   assert.equal(matchesStatus(item,today,'verified'),false);
   assert.equal(matchesStatus({...item,deadlineUrl:item.url},today,'verified'),!!deadline);
 }
 const archived={...record,deadline:today,isArchive:true};
 for(const status of ['soon','week','live','deadline','closed','pending','verified']){
   assert.equal(matchesStatus(archived,today,status),false);
 }
});

test('event phases and registration filters can match the same competition independently',()=>{
 const contest={...record,deadline:'2027-03-01'};
 for(const [day,keys] of [
   ['2027-02-27',['soon','deadline']],['2027-02-28',['live','deadline']],
   ['2027-03-01',['live','deadline']],['2027-03-02',['live','closed']],['2027-03-03',['past']]
 ]){
   assert.deepEqual(['soon','live','deadline','closed','past'].filter(key=>matchesStatus(contest,day,key)),keys);
 }
 assert.equal(matchesStatus({...contest,end:''},'2027-03-01','live'),false);
});

test('calendar dots, date filters and card captions use the same milestones',()=>{
 const contest={...record,deadline:'2027-03-01'};
 const today='2027-02-28';
 assert.deepEqual(calendarMilestone(contest,today),{date:today,type:'start'});
 assert.deepEqual(calendarMilestone(contest,today,'','2027-03'),{date:contest.deadline,type:'deadline'});
 assert.deepEqual(calendarMilestone(contest,today,'','2027-03-02'),{date:contest.end,type:'end'});
 assert.deepEqual(calendarMilestone(contest,'2027-03-02','live'),{date:contest.end,type:'end'});
 for(const status of ['week','deadline','verified','closed']){
   assert.deepEqual(eventDays(contest,status),[contest.deadline]);
   assert.equal(calendarMilestone(contest,today,status,today),null);
   assert.deepEqual(calendarMilestone(contest,today,status),{date:contest.deadline,type:'deadline'});
 }
 const sameDay={...contest,start:today,end:today,deadline:today};
 assert.deepEqual(eventDays(sameDay),[today]);
 assert.equal(calendarMilestone(sameDay,today).type,'deadline');
 assert.equal(calendarMilestone({},today),null);
});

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
 for(const value of ['','0','24','6.5','169','invalid'])assert.equal(refreshHours(value),24);
 for(const value of ['1','6','168'])assert.equal(refreshHours(value),Number(value));
});
test('one collection per Beijing calendar day across competing connections and restarts',async t=>{
 const directory=mkdtempSync(join(tmpdir(),'iavse-competition-daily-'));
 const file=join(directory,'cache.sqlite');
 const first=new DatabaseSync(file),second=new DatabaseSync(file);
 let reopened;
 const oldHours=process.env.COMPETITION_SYNC_HOURS;
 delete process.env.COMPETITION_SYNC_HOURS;
 t.after(()=>{
   if(oldHours!==undefined)process.env.COMPETITION_SYNC_HOURS=oldHours;
   for(const db of [first,second,reopened])if(db?.isOpen)db.close();
   rmSync(directory,{recursive:true,force:true});
 });
 let calls=0;
 const feed=[{id:'a',load:async()=>[{...testEvent,title:'Batch '+(++calls)}]}];
 const midnight=Date.parse('2026-12-31T16:00:00Z');
 const sync=(db,at,options={})=>syncFeeds(db,feed,null,{at,...options});
 await sync(first,midnight-1000);
 assert.deepEqual(await sync(second,midnight-1),[]);
 assert.equal(calls,1);
 const attempts=await Promise.all([sync(first,midnight),sync(second,midnight+1)]);
 assert.deepEqual(attempts.flat(),[{id:'a',count:1}]);
 assert.equal(calls,2);
 const cached=second.prepare("SELECT * FROM competition_cache WHERE source='a'").get();
 assert.equal(cached.updated,midnight);
 assert.equal(JSON.parse(cached.records)[0].title,'Batch 2');
 first.close();second.close();
 reopened=new DatabaseSync(file);
 assert.deepEqual(await sync(reopened,midnight+20*3600000),[]);
 await sync(reopened,midnight+30*3600000,{hours:24});
 assert.equal(calls,3);
 await sync(reopened,midnight+31*3600000,{force:true});
 assert.equal(calls,4);
 assert.deepEqual(await sync(reopened,midnight+32*3600000),[]);
});
test('only failed daily feeds retry, preserving their snapshot until fresh records arrive',async t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 let state='original';
 const feed=[{id:'a',load:async()=>[testEvent]},{id:'b',load:async()=>{
   if(state==='offline')throw Error('unavailable');
   return [{...testEvent,title:state}];
 }}];
 const sync=at=>syncFeeds(db,feed,null,{at,hours:24});
 const snapshot=()=>db.prepare("SELECT * FROM competition_cache WHERE source='b'").get();
 const midnight=Date.parse('2027-01-01T16:00:00Z'),tick=15*60000;
 await sync(midnight-1000);
 const original=snapshot();
 state='offline';
 const results=await sync(midnight);
 assert.equal(results.length,2);
 assert.ok(results.find(row=>row.id==='b').error);
 assert.equal(snapshot().failed,1);
 assert.equal(snapshot().updated,original.updated);
 assert.equal(snapshot().records,original.records);
 assert.deepEqual(await sync(midnight+tick-1),[]);
 state='recovered';
 assert.deepEqual(await sync(midnight+tick),[{id:'b',count:1}]);
 assert.equal(snapshot().failed,0);
 assert.equal(JSON.parse(snapshot().records)[0].title,'recovered');
 assert.deepEqual(await sync(midnight+2*tick),[]);
});
test('a lost worker releases its claim after one tick and cannot overwrite a recovered feed',async t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 const {promise,resolve}=Promise.withResolvers();
 const feed=[{id:'a',load:()=>promise}];
 const at=Date.parse('2027-01-02T15:59:59Z'),tick=15*60000;
 const pending=syncFeeds(db,feed,null,{at,hours:24});
 feed[0].load=async()=>[{...testEvent,title:'recovered'}];
 assert.deepEqual(await syncFeeds(db,feed,null,{at:at+1000,hours:24}),[]);
 assert.deepEqual(await syncFeeds(db,feed,null,{at:at+tick-1,hours:24,force:true}),[]);
 assert.deepEqual(await syncFeeds(db,feed,null,{at:at+tick,hours:24}),[{id:'a',count:1}]);
 resolve([testEvent]);
 assert.deepEqual(await pending,[]);
 const current=db.prepare("SELECT * FROM competition_cache WHERE source='a'").get();
 assert.equal(current.updated,at+tick);
 assert.equal(JSON.parse(current.records)[0].title,'recovered');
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
