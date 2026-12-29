import {test, beforeEach, after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const root=await mkdtemp(path.join(tmpdir(),'iavse-subscriptions-'));
const base='http://localhost:3008';
Object.assign(process.env,{APP_DATA_DIR:root,APP_SURFACE:'combined',PUBLIC_URL:base,
  INITIAL_ADMIN_PASSWORD:'isolated-subscription-test',COMPETITION_SYNC:'off'});
const {db,hash,now}=await import('../src/lib/db.mjs');
const {handle}=await import('../src/lib/api.mjs');
const {readCompetitions,checkReminders}=await import('../src/lib/competitions/index.mjs');
const {sendDueReminders}=await import('../src/lib/competitions/subscriptions.mjs');
const {normalizeRecord}=await import('../src/lib/competitions/records.mjs');

async function request(user,body,status=200,origin=base,route='/api/competitions/subscriptions') {
  const response=await handle(new Request(base+route,{
    method:body?'POST':'GET',body:JSON.stringify(body),headers:{
      'content-type':'application/json',origin,cookie:user?'site_admin='+user:''
    }
  }));
  const data=await response.json();
  assert.equal(response.status,status,JSON.stringify(data));
  assert.equal(response.headers.get('cache-control'),'no-store');
  return data.items;
}
const save=fields=>({action:'save',days:3,...fields});
const sglang=()=>readCompetitions().items.find(item=>item.sourceId==='aieventnow'&&item.title.includes('SGLang'));
const inbox=user=>request(user,undefined,200,base,'/api/community/notifications');
const paris=normalizeRecord({title:'Test event',url:'https://example.org/event',kind:'hackathon',country:'法国',
  region:'Paris',mode:'offline',start:'2027-01-10'},'hackalendar');

beforeEach(async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-26T08:00:00Z')});
  for(const user of ['alice','bob']) {
    db().prepare(`INSERT OR IGNORE INTO community_users(id,username,password,nickname,created,updated) VALUES(?,?,?,?,?,?)`)
      .run(user,user,'!',user,now(),now());
    db().prepare('INSERT OR REPLACE INTO sessions(token,expires,user_id) VALUES(?,?,?)')
      .run(hash(user),Date.now()+3600000,user);
  }
  db().exec("UPDATE community_users SET status='active'");
  await request('alice');
  db().exec('DELETE FROM competition_subscriptions; DELETE FROM community_notifications; DELETE FROM limits');
  const fixture={...sglang(),country:'中国',deadline:'2027-01-04'};
  db().prepare('INSERT OR REPLACE INTO competition_cache(source,attempted,updated,records) VALUES(?,?,?,?)')
    .run(fixture.sourceId,1,1,JSON.stringify([fixture]));
  db().prepare('INSERT OR REPLACE INTO competition_cache(source,attempted,updated,records) VALUES(?,?,?,?)')
    .run(paris.sourceId,1,1,JSON.stringify([paris]));
});
after(async()=>{db().close();await rm(root,{recursive:true,force:true})});

test('subscriptions require a session, same origin, valid fields, and ownership on every mutation',async()=>{
  const rule=save({area:'cn',kind:'hackathon',mode:'online'});
  await request('',undefined,401);
  await request('',rule,401);
  await request('alice',rule,403,'https://other.example');
  for(const bad of [{days:2},{days:'3'},{area:'earth'},{kind:'any'},{mode:'remote'},{country:['中国']},
    {city:'X'.repeat(81)},{area:'intl',country:'中国'},{userId:'bob'},{eventId:sglang().id}]) {
    await request('alice',{...rule,...bad},400);
  }
  await request('alice',save({eventId:'0'.repeat(20)}),404);
  const [row]=await request('alice',rule);
  assert.equal(row.enabled,true);
  assert.equal(row.kind,'hackathon');
  await request('alice',{...rule,days:1},409);
  assert.deepEqual(await request('bob'),[]);
  for(const action of [{...rule},{action:'toggle',enabled:false},{action:'delete'}]) {
    await request('bob',{...action,id:row.id},404);
  }
  await request('alice',{action:'toggle',id:row.id,enabled:'false'},400);
  assert.deepEqual(await request('alice'),[row]);
  assert.deepEqual(await request('alice',{action:'delete',id:row.id}),[]);
});

test('SGLang reminders honor Beijing midnight and survive overlapping rules, rereads and a database restart',async()=>{
  const event=sglang();
  const [subscription]=await request('alice',save({eventId:event.id}));
  assert.match(subscription.title,/SGLang/);
  await request('alice',save({area:'cn',kind:'hackathon',mode:'online',days:1}));
  await request('bob',save({eventId:event.id,days:7}));
  assert.equal(await checkReminders(new Date('2026-12-27T15:59:59Z')),0);
  assert.equal(await checkReminders(new Date('2026-12-27T16:00:00Z')),1);
  assert.equal((await inbox('bob')).length,1);
  assert.equal((await inbox('alice')).length,0);
  assert.equal(await checkReminders(new Date('2026-12-31T16:00:00Z')),1);
  const [message]=await inbox('alice');
  assert.equal(message.href,'/competitions?event='+event.id);
  assert.match(message.message,/SGLang.*2027-01-04/);
  await request('alice',{id:message.id},200,base,'/api/community/notifications');
  db().close();
  delete globalThis.__personalSiteDb;
  assert.equal(await checkReminders(new Date('2027-01-03T03:00:00Z')),0);
  assert.equal((await inbox('alice')).length,1);
  assert.ok((await inbox('alice'))[0].read_at);
  assert.equal(sendDueReminders([{...event,deadline:'2027-01-06'}],new Date('2027-01-04')),2);
});

test('city, country, format and type combine, edits preserve pause, and closed accounts receive nothing',async()=>{
  const event={...paris,deadline:'2027-01-04'};
  const [row]=await request('alice',save({area:'intl',days:7}));
  const toggle=enabled=>request('alice',{action:'toggle',id:row.id,enabled});
  await toggle(false);
  const [edited]=await request('alice',save({id:row.id,area:'intl',city:'Paris',country:'法国',mode:'offline',kind:'hackathon'}));
  assert.equal(edited.enabled,false);
  const send=(...events)=>sendDueReminders(events,new Date('2027-01-03'));
  assert.equal(send(event),0);
  await toggle(true);
  assert.equal(send(...[{country:''},{region:'Lyon'},{country:'中国'},{kind:'national'},{mode:'online'},
    {deadline:''},{deadline:'2027-02-30'},{deadline:'2027-01-02'},{isArchive:true},{end:'2027-01-02'}].map(p=>({...event,...p}))),0);
  assert.equal(send(event),1);
  await request('alice',{action:'delete',id:row.id});
  await request('bob',save({area:'intl'}));
  db().exec("UPDATE community_users SET status='closed' WHERE id='bob'");
  assert.equal(send({...event,deadline:'2027-01-03'}),0);
});

test('an undated listing is watchable but never uses its event date as the deadline',async()=>{
  const item=paris;
  await request('alice',save({eventId:item.id,days:1}));
  assert.equal(sendDueReminders([item],new Date(item.start)),0);
  const announced={...item,deadline:item.start};
  assert.equal(sendDueReminders([announced],new Date(item.start)),1);
  assert.match((await inbox('alice'))[0].message,/今日/);
  assert.equal(sendDueReminders([announced],new Date(item.start)),0);
});

test('merged listings keep previous single-event subscriptions and never repeat a reminder for the same deadline',async()=>{
  const [alice]=await request('alice',save({eventId:paris.id,days:7}));
  await request('bob',save({eventId:paris.id,days:1}));
  const deadline='2027-01-08';
  assert.equal(sendDueReminders([{...paris,deadline}],new Date('2027-01-01')),1);
  const primary=normalizeRecord({...paris,deadline,url:'https://example.org/current'},'aieventnow');
  db().prepare('UPDATE competition_cache SET records=? WHERE source=?')
    .run(JSON.stringify([sglang(),primary]),primary.sourceId);
  const merged=readCompetitions().items.find(item=>item.id===primary.id);
  assert.deepEqual(merged.aliases,[paris.id]);
  await request('alice',save({eventId:primary.id}),409);
  await request('bob',save({eventId:paris.id}),409);
  const [edited]=await request('alice',save({id:alice.id,eventId:paris.id,days:3}));
  assert.equal(edited.eventId,primary.id);
  assert.equal(edited.days,3);
  await request('alice',save({eventId:paris.id}),409);
  assert.equal(await checkReminders(new Date('2027-01-07')),1);
  assert.equal((await inbox('alice')).length,1);
  assert.equal((await inbox('bob'))[0].href,'/competitions?event='+primary.id);
  assert.equal(await checkReminders(new Date('2027-01-08')),0);
  assert.equal(sendDueReminders([{...merged,deadline:'2027-01-09'}],new Date('2027-01-08')),2);
});

test('programming events from contest platforms honor the same overlapping calendar categories',async()=>{
  await request('alice',save({kind:'platform',mode:'online'}));
  await request('alice',save({kind:'programming',mode:'online'}));
  await request('bob',save({kind:'platform'}));
  const event={...paris,sourceId:'nowcoder',kind:'programming',mode:'online',deadline:'2027-01-10'};
  assert.equal(sendDueReminders([event],new Date('2027-01-08')),2);
  assert.equal((await inbox('alice')).length,1);
  assert.equal((await inbox('bob')).length,1);
});
