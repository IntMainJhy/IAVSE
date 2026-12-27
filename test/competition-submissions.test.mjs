import {after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const root=await mkdtemp(path.join(os.tmpdir(),'iavse-submissions-'));
const base='http://127.0.0.1:3008',publicApi='/api/competitions/submissions',adminApi='/api/admin/competitions';
Object.assign(process.env,{APP_DATA_DIR:root,APP_SURFACE:'combined',PUBLIC_URL:base,INITIAL_ADMIN_PASSWORD:randomUUID()});
const {db,hash,now}=await import('../src/lib/db.mjs');
const {handle}=await import('../src/lib/api.mjs');
const {submissionApi}=await import('../src/lib/competitions/submissions.mjs');
const {readCompetitions}=await import('../src/lib/competitions/index.mjs');
const {HttpError}=await import('../src/lib/content.mjs');
const {normalizeRecord}=await import('../src/lib/competitions/records.mjs');
const d=db();
const url='https://events.example.org/winter/2032';
const listing={url,title:'冬日创意黑客松',kind:'hackathon',country:'中国',region:'杭州',mode:'offline',start:'2032-01-11',end:'2032-01-12',deadline:'2032-01-03'};
const request=(user,route=publicApi,body,origin=base)=>new Request(base+route,{
  method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie:user?'site_admin='+user:''},
  body:body?JSON.stringify(body):undefined
});
const api=async(status,user,route=publicApi,body,origin)=>{
  const res=await handle(request(user,route,body,origin));
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data).slice(0,300));
  assert.equal(res.headers.get('cache-control'),'no-store');
  return data;
};
const post=(user='',source=url,extract=async()=>listing)=>submissionApi(request(user,publicApi,{url:source}),'POST',{url:source},extract);
const review=(row,extra={})=>({action:'approve',id:row.id,version:1,fields:{},...extra});
const lookup=()=>readCompetitions().items.find(i=>i.url===url);

beforeEach(()=>{
  readCompetitions();
  d.exec('DELETE FROM competition_cache;DELETE FROM competition_submissions;DELETE FROM community_notifications;DELETE FROM limits;');
  for(const name of ['alice','bob','owner']){
    if(name!=='owner')d.prepare('INSERT OR IGNORE INTO community_users(id,username,password,nickname,created,updated) VALUES(?,?,?,?,?,?)').run(name,name,'!',name,now(),now());
    d.prepare('INSERT OR REPLACE INTO sessions(token,expires,user_id) VALUES(?,?,?)').run(hash(name),Date.now()+60000,name==='owner'?null:name);
  }
});
after(async()=>{d.close();await rm(root,{recursive:true,force:true})});

test('one guest URL, owner-only review, edits, instant inclusion and takedown',async()=>{
  const item=await post();
  assert.equal(item.status,'pending');
  assert.ok(!lookup());
  assert.equal((await api(200,'')).items.length,0);
  await api(401,'',adminApi);
  await api(401,'alice',adminApi,review(item));
  await api(403,'owner',adminApi,review(item),'https://other.example.org');
  const page=await api(200,'owner',adminApi);
  assert.equal(page.counts.pending,1);
  assert.equal(page.items[0].title,listing.title);
  for(const fields of [{url:'https://other.example.org/'},{start:'2032-03-03'},{deadline:'2032-02-02'},{title:' '}])
    await api(400,'owner',adminApi,review(item,{fields}));
  assert.ok(!lookup());
  const approved=await api(200,'owner',adminApi,review(item,{fields:{region:'上海'}}));
  assert.equal(approved.eventId,lookup().id);
  assert.equal(lookup().region,'上海');
  assert.equal(readCompetitions().sources.find(r=>r.id==='community').count,1);
  assert.equal((await api(200,'',publicApi,{url:url+'?utm_source=test'})).status,'listed');
  await api(409,'owner',adminApi,review(item));
  await api(200,'owner',adminApi,{action:'remove',id:item.id,version:2,reason:'活动取消'});
  assert.ok(!lookup());
  assert.ok(!readCompetitions().sources.some(r=>r.id==='community'));
  assert.equal(d.prepare('SELECT COUNT(*) n FROM community_notifications').get().n,0);
});

test('canonical links, redirects, duplicate titles and simultaneous posts cannot enter twice',async()=>{
  const row=await post('alice',url+'/?utm_source=website');
  const never=async()=>assert.fail('A known URL should not be requested');
  assert.deepEqual(await post('bob',url+'#rules',never),{status:'queued'});
  assert.deepEqual(await post('bob','https://alias.example.org/short'),{status:'queued'});
  const other='https://example.org/new';
  assert.equal((await post('bob',other,async()=>({...listing,title:'「冬日创意」黑客松',url:other}))).status,'queued');
  const another=await post('bob',other,async()=>({...listing,url:other,region:'成都'}));
  assert.equal(another.status,'pending');
  assert.equal((await api(200,'bob')).items[0].id,another.id);
  assert.equal((await api(200,'alice')).items[0].id,row.id);
  await api(200,'owner',adminApi,{action:'reject',reason:'另有官方通知',id:row.id,version:1});
  assert.equal((await api(200,'alice')).items[0].reason,'另有官方通知');
  assert.equal((await api(200,'bob')).items.length,1);
  assert.equal(d.prepare("SELECT href FROM community_notifications WHERE user_id='alice'").get().href,'/competitions?view=submit');
  const pair=await Promise.all([post('alice'),post('bob')]);
  assert.deepEqual(pair.map(x=>x.status).sort(),['pending','queued']);
});

test('daily feed can list a pending event before the reviewer acts, without a duplicate',async()=>{
  const item=await post('alice');
  const feed=normalizeRecord({...listing,url:'https://calendar.example.org/link'},'hackalendar');
  d.prepare('INSERT INTO competition_cache(source,attempted,updated,records) VALUES(?,?,?,?)').run('hackalendar',1,1,JSON.stringify([feed]));
  assert.equal((await api(200,'owner',adminApi)).items[0].conflict.eventId,feed.id);
  await api(409,'owner',adminApi,review(item));
  assert.ok(!lookup());
  assert.equal((await api(200,'',publicApi,{url:feed.url})).eventId,feed.id);
});

test('only verified HTML may fall back to review, private and arbitrary inputs are rejected',async()=>{
  await api(403,'',publicApi,{url},'https://other.example.org');
  for(const input of [{url:'http://localhost/'},{url:'https://127.0.0.1/'},{url,status:'approved'},{url:42}])
    await api(400,'',publicApi,input);
  await assert.rejects(post('alice',url,async()=>{throw new HttpError(502,'Unavailable')}),e=>e.status===502);
  assert.equal((await api(200,'owner',adminApi)).items.length,0);
  const item=await post('alice',url,async()=>{throw Object.assign(new HttpError(422,'Empty'),{pageUrl:url})});
  assert.equal(item.incomplete,true);
  await api(400,'owner',adminApi,review(item));
  const {url:ignored,...fields}=listing;
  const accepted=await api(200,'owner',adminApi,review(item,{fields}));
  assert.equal(d.prepare("SELECT href FROM community_notifications WHERE user_id='alice'").get().href,'/competitions?event='+accepted.eventId);
  assert.equal(lookup().title,listing.title);
});


test('review also rechecks the original redirect link against the latest collection',async()=>{
  const original='https://example.org/share/winter';
  const item=await post('alice',original);
  const feed=normalizeRecord({...listing,title:'另一版名称',url:original},'hackalendar');
  d.prepare('INSERT INTO competition_cache(source,attempted,updated,records) VALUES(?,?,?,?)').run('hackalendar',1,1,JSON.stringify([feed]));
  assert.equal((await api(200,'owner',adminApi)).items[0].conflict.eventId,feed.id);
  await api(409,'owner',adminApi,review(item));
  assert.ok(!lookup());
});

test('a duplicate with only an identical registration deadline is detected when the title and location match',async()=>{
  await post('alice');
  const alias='https://example.org/events/winter';
  const receipt=await post('bob',alias,async()=>({...listing,url:alias,start:'',end:''}));
  assert.equal(receipt.status,'queued');
});
