import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const dir=await mkdtemp(path.join(tmpdir(),'iavse-competition-teams-'));
const origin='http://127.0.0.1:3008',endpoint=origin+'/api/competitions/teams';
process.env.APP_DATA_DIR=dir;
process.env.APP_SURFACE='combined';
process.env.PUBLIC_URL=origin;
process.env.INITIAL_ADMIN_PASSWORD=randomUUID();
const {db,hash,now,setConfig}=await import('../src/lib/db.mjs');
const {COOKIE,login}=await import('../src/lib/auth.mjs');
const {policyBundle}=await import('../src/lib/community-policies.mjs');
const {teamApi}=await import('../src/lib/competitions/teams.mjs');
const {normalizeRecord}=await import('../src/lib/competitions/records.mjs');
const {ensureTable}=await import('../src/lib/competitions/sync.mjs');
const d=db();
test.after(async()=>{d.close();delete globalThis.__personalSiteDb;await rm(dir,{recursive:true,force:true})});

function request(token,method='GET',query=''){
  return new Request(endpoint+query,{method,headers:{origin,host:new URL(origin).host,cookie:token?COOKIE+'='+token:''}});
}
const policy=policyBundle(request());
function member(name,verification='accepted',consent=true){
  const id=randomUUID(),token=randomUUID();
  d.prepare(`INSERT INTO community_users(id,username,password,nickname,verification,email,created,updated)
    VALUES(?,?,'!',?,?,?,?,?)`).run(id,'login-'+id,name,verification,id+'@example.org',now(),now());
  d.prepare('INSERT INTO sessions(token,expires,user_id) VALUES(?,?,?)').run(hash(token),Date.now()+3600000,id);
  d.prepare("INSERT INTO session_realms(token,realm,authentication) VALUES(?,'combined','password')").run(hash(token));
  if(consent)d.prepare('INSERT INTO community_acceptances VALUES(?,?,?,?,?,?)').run(randomUUID(),id,policy.version,policy.hash,'registration',now());
  return {token,id};
}
function get(user,query=''){
  const req=request(user?.token,'GET',query);
  return teamApi(req,'GET',{},new URL(req.url));
}
function post(user,action,body){
  const req=request(user?.token,'POST');
  return teamApi(req,'POST',{...body,action},new URL(req.url));
}
const denied=(status,fn)=>assert.throws(fn,err=>err.status===status);
const event=(title,deadline='2099-01-01')=>normalizeRecord({title,url:'https://example.org/'+randomUUID(),kind:'hackathon',deadline},'aieventnow');
const regular=event('Local test'),sg={...event('Build on SGLang'),teamMin:3,teamMax:5},expired=event('Expired','2000-01-01'),archive={...event('Archive'),isArchive:true};
ensureTable(d);
const insertEvents=(...items)=>d.prepare('INSERT OR REPLACE INTO competition_cache(source,attempted,updated,records) VALUES(?,?,?,?)').run('aieventnow',1,1,JSON.stringify(items));
insertEvents(regular,sg,expired,archive);
const draft={name:'测试团队',description:'寻找可以合作的算法工程师',competitionId:regular.id,capacity:2};
const note='私密申请内容';
const teamOf=(user,id)=>get(user).items.find(item=>item.id===id);
const messages=user=>d.prepare('SELECT * FROM community_notifications WHERE user_id=? ORDER BY rowid').all(user.id);

test('team creation checks sessions, publishing policy, moderation, authoritative dates and team limits',()=>{
  const captain=member('队长用户');
  denied(401,()=>post(null,'create',draft));
  denied(401,()=>get(null,'?mine=1'));
  denied(403,()=>post(member('未确认','accepted',false),'create',draft));
  denied(403,()=>post(member('不可发布','pending'),'create',draft));
  for(const item of [expired,archive,{id:'unknown'}])denied(409,()=>post(captain,'create',{...draft,competitionId:item.id}));
  for(const capacity of [1,2,6,3.5,'4'])denied(400,()=>post(captain,'create',{...draft,competitionId:sg.id,capacity}));
  for(const description of ['https://example.org','赌博','<img src=x>','someone@example.org','13800138000']){
    denied(422,()=>post(captain,'create',{...draft,description}));
  }
  setConfig('community',{paused:true});
  denied(403,()=>post(captain,'create',draft));
  setConfig('community',{paused:false});
  d.prepare('INSERT OR REPLACE INTO config(key,value) VALUES(?,?)').run('moderation',JSON.stringify({mode:'manual'}));
  denied(403,()=>post(captain,'create',draft));
  setConfig('moderation',{mode:'automatic'});
  const {id}=post(captain,'create',{...draft,competitionId:sg.id,capacity:3});
  assert.equal(teamOf(captain,id).role,'captain');
  assert.equal(get(null,'?competitionId='+sg.id).items[0].id,id);
  assert.equal(get(null,'?competitionId='+regular.id).total,0);
  denied(409,()=>post(captain,'create',{...draft,competitionId:sg.id,capacity:5}));
  d.prepare("UPDATE community_users SET status='suspended' WHERE id=?").run(captain.id);
  assert.equal(teamOf(null,id),undefined);
});

test('application privacy, stale decisions, atomic capacity checks and membership-specific messages',()=>{
  const captain=member('主队长'),a=member('队员甲'),b=member('队员乙');
  const {id:teamId}=post(captain,'create',draft),apply={teamId,note};
  denied(409,()=>post(captain,'apply',apply));
  denied(422,()=>post(a,'apply',{teamId,note:'赌博'}));
  post(a,'apply',apply);
  denied(409,()=>post(a,'apply',apply));
  const first=teamOf(captain,teamId).requests[0];
  assert.equal(first.note,note);
  for(const user of [null,a,b]){
    const json=JSON.stringify(teamOf(user,teamId));
    for(const secret of [first.id,a.id,captain.id,'@example.org','login-',note,'队员甲'])assert.ok(!json.includes(secret));
  }
  assert.equal(messages(captain)[0].href,'/competitions?view=teams&event='+regular.id);
  denied(403,()=>post(b,'accept',{teamId,applicationId:first.id}));
  denied(403,()=>post(b,'close',{teamId}));
  denied(409,()=>post(b,'withdraw',{teamId}));
  post(a,'withdraw',{teamId});
  post(a,'apply',apply);
  denied(409,()=>post(captain,'accept',{teamId,applicationId:first.id}));
  const applicationId=teamOf(captain,teamId).requests[0].id;
  post(b,'apply',apply);
  const other=teamOf(captain,teamId).requests.find(r=>r.id!==applicationId);
  denied(403,()=>post(a,'message',{teamId,body:'提前发言'}));
  post(captain,'accept',{teamId,applicationId});
  denied(409,()=>post(captain,'accept',{teamId,applicationId:other.id}));
  denied(409,()=>post(b,'apply',apply));
  assert.equal(teamOf(captain,teamId).status,'full');
  assert.equal(teamOf(a,teamId).role,'member');
  assert.equal(teamOf(a,teamId).requests,undefined);
  assert.deepEqual(teamOf(captain,teamId).members,['队员甲']);
  assert.equal(messages(a)[0].title,'组队申请已通过');
  assert.equal(messages(b)[0].title,'组队申请已结束');
  d.prepare("UPDATE community_users SET status='suspended' WHERE id=?").run(a.id);
  denied(409,()=>post(b,'apply',apply));
  d.prepare("UPDATE community_users SET status='active' WHERE id=?").run(a.id);
  post(a,'message',{teamId,body:'周五一起对接接口'});
  assert.equal(teamOf(captain,teamId).messages[0].body,'周五一起对接接口');
  assert.equal(teamOf(b,teamId).messages,undefined);
  assert.ok(!JSON.stringify(messages(captain)).includes('周五一起对接接口'));
  post(a,'leave',{teamId});
  assert.equal(teamOf(a,teamId).messages,undefined);
  denied(403,()=>post(a,'message',{teamId,body:'退出后发言'}));
  assert.equal(teamOf(b,teamId).status,'open');
  post(b,'apply',apply);
  post(captain,'reject',{teamId,applicationId:teamOf(captain,teamId).requests[0].id});
  assert.equal(teamOf(b,teamId).role,'rejected');
  assert.equal(messages(b).at(-1).title,'组队申请未通过');
  post(a,'apply',apply);
  post(captain,'close',{teamId});
  assert.equal(teamOf(null,teamId),undefined);
  assert.equal(teamOf(captain,teamId).status,'closed');
  assert.equal(get(a,'?mine=1').total,0);
  denied(409,()=>post(a,'apply',apply));
});

test('owner login, rate limiting and feed expiry preserve withdrawals and prevent late admission',()=>{
  const captain={token:login(request(),{username:'admin',password:process.env.INITIAL_ADMIN_PASSWORD})},a=member('测试用户');
  const {id:teamId}=post(captain,'create',draft);
  d.prepare('INSERT INTO limits(key,count,reset) VALUES(?,?,?)').run('team-apply:'+a.id,20,Date.now()+60000);
  denied(429,()=>post(a,'apply',{teamId,note}));
  assert.equal(teamOf(captain,teamId).requests.length,0);
  d.prepare('DELETE FROM limits WHERE key=?').run('team-apply:'+a.id);
  post(a,'apply',{teamId,note});
  const applicationId=teamOf(captain,teamId).requests[0].id;
  insertEvents({...regular,deadline:'2000-01-01'});
  assert.equal(teamOf(null,teamId),undefined);
  assert.equal(teamOf(captain,teamId).status,'expired');
  denied(409,()=>post(captain,'accept',{teamId,applicationId}));
  post(a,'withdraw',{teamId});
  post(captain,'close',{teamId});
});

test('HTTP route protects team mutations and private data with origin, method and size checks',async()=>{
  const {handle}=await import('../src/lib/api.mjs');
  const captain=member('接口测试');
  const item=event('Test HTTP');
  insertEvents(item);
  const create={action:'create',...draft,competitionId:item.id};
  async function call(body,method='POST',source=origin){
    return handle(new Request(endpoint,{method,headers:{origin:source,cookie:COOKIE+'='+captain.token,'content-type':'application/json'},
      body:JSON.stringify(body)}));
  }
  assert.equal((await call(create,'POST','https://example.org')).status,403);
  assert.equal((await call(create,'PATCH')).status,405);
  assert.equal((await call({...create,captain:'forged'})).status,400);
  assert.equal((await call({...create,description:'x'.repeat(8300)})).status,413);
  const response=await call(create);
  assert.equal(response.status,200);
  const {id}=await response.json();
  const result=await call(undefined,'GET');
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal((await result.json()).items.find(team=>team.id===id).role,'captain');
  assert.equal(teamOf(null,id).role,'visitor');
});

test('a merged competition keeps recruitment under either link and blocks duplicate teams',()=>{
  const captain=member('原队长');
  const previous=event('Open meetup'),current=event('Open meetup');
  insertEvents(previous);
  const team=post(captain,'create',{...draft,competitionId:previous.id});
  insertEvents(current,previous);
  for(const competitionId of [previous.id,current.id]){
    const listing=get(null,'?competitionId='+competitionId);
    assert.equal(listing.total,1);
    assert.equal(listing.items[0].id,team.id);
    assert.equal(listing.items[0].competitionId,current.id);
    assert.equal(listing.items[0].status,'open');
    denied(409,()=>post(captain,'create',{...draft,competitionId}));
  }
});

test('public paging is stable, personal results are prioritized, and local access stays local',()=>{
  const item=event('Test paging'),localCaptain=member('本地认证','local_test');
  insertEvents(item);
  const first=post(localCaptain,'create',{...draft,competitionId:item.id});
  for(let i=0;i<12;i++)post(member('队长'+i),'create',{...draft,competitionId:item.id});
  const filter='?competitionId='+item.id;
  const pageOne=get(null,filter),pageTwo=get(null,filter+'&page=99');
  assert.equal(pageOne.items.length,12);
  assert.equal(pageTwo.page,2);
  assert.equal(pageTwo.items.length,1);
  assert.equal(new Set([...pageOne.items,...pageTwo.items].map(row=>row.id)).size,13);
  assert.equal(get(localCaptain,filter).items[0].id,first.id);
  assert.equal(get(localCaptain,filter+'&mine=1').total,1);
  const publicFeatures=process.env.PUBLIC_FEATURES_ENABLED;
  try{
    process.env.PUBLIC_URL='https://calendar.example.org';
    process.env.PUBLIC_FEATURES_ENABLED='true';
    const url=new URL(process.env.PUBLIC_URL+'/api/competitions/teams'+filter);
    const req=new Request(url,{headers:{host:url.host}});
    const visible=teamApi(req,'GET',{},url);
    assert.equal(visible.total,12);
    assert.ok(!visible.items.some(row=>row.id===first.id));
  }finally{
    process.env.PUBLIC_URL=origin;
    if(publicFeatures===undefined)delete process.env.PUBLIC_FEATURES_ENABLED;
    else process.env.PUBLIC_FEATURES_ENABLED=publicFeatures;
  }
});
