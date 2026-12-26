import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

const directory=await mkdtemp(path.join(tmpdir(),'iavse-author-test-'));
Object.assign(process.env,{APP_DATA_DIR:directory,PUBLIC_URL:'http://localhost:3198',APP_SURFACE:'combined',INITIAL_ADMIN_PASSWORD:randomUUID()});
const {db,now}=await import('../src/lib/db.mjs');
const {ownerSpace}=await import('../src/lib/spaces.mjs');
const {defaultLayout}=await import('../src/lib/spaces-model.mjs');
const {publicAuthor,authorExamples}=await import('../src/lib/author-page.mjs');
const d=db(),req=new Request(process.env.PUBLIC_URL+'/author');
after(async()=>{d.close();await rm(directory,{recursive:true,force:true})});

test('the six original sites have their own public destinations, covers and localized labels',async()=>{
 const examples=authorExamples('zh');
 assert.equal(examples.length,6);
 assert.equal(new Set(examples.map(x=>x.website)).size,6);
 for(const {website,image,href} of examples){
  assert.match(website,/^\/examples\/[a-z-]+$/);
  assert.equal(href,'/resources/designs/template-'+website.split('/').at(-1));
  await access('public'+website+'/index.html');
  await access('public'+image.split('?')[0]);
 }
 for(const locale of ['ja','en']){
  const items=authorExamples(locale);
  assert.deepEqual(items.map(x=>x.website),examples.map(x=>x.website));
  assert.ok(items.every(x=>x.title&&x.category));
  assert.notEqual(items[0].title,examples[0].title);
 }
});

test('a starter profile or an inactive binding cannot silently nominate a legacy author',()=>{
 assert.equal(publicAuthor(req),null);
 assert.equal(d.prepare('SELECT count(*) n FROM spaces').get().n,0);
 const starter=ownerSpace();
 assert.equal(publicAuthor(req),null);
 d.prepare('UPDATE spaces SET revision=2 WHERE id=?').run(starter.id);
 assert.equal(publicAuthor(req).url,'/blog/'+starter.handle);
 d.prepare("INSERT INTO config VALUES('ownerAccount','{}')").run();
 assert.equal(publicAuthor(req),null);
 d.prepare("INSERT INTO config VALUES('siteOwnerAccount','{}')").run();
 assert.equal(publicAuthor(req),null);
});

test('only the bound author’s current, discoverable release contributes public text and links',()=>{
 const owner=randomUUID(),board=randomUUID(),release=randomUUID(),stamp=now(),handle='author-sample';
 const profile={name:'Public name',intro:'Published introduction',email:'PRIVATE@example.test',resume:{note:'PRIVATE'},
  experiences:[{id:'hidden',visible:false,title:'PRIVATE'},{id:'first',visible:true,title:'First',order:1},{id:'second',title:'Second',order:2}],
  translations:{ja:{name:'公開名',experiences:{first:{title:'最初'},hidden:{title:'PRIVATE'}}}}};
 const layout=defaultLayout();
 d.prepare("INSERT OR REPLACE INTO config VALUES('siteOwnerAccount',?)").run(JSON.stringify({id:owner}));
 d.prepare("INSERT INTO community_users(id,username,password,nickname,verification,status,created,updated) VALUES(?,?,'unused',?,'local_test','active',?,?)").run(owner,handle,handle,stamp,stamp);
 d.prepare("INSERT INTO spaces(id,owner,handle,profile,layout,public_release,visibility,discoverable,created,updated) VALUES(?,?,?,?,?,?,'public',1,?,?)")
  .run(board,owner,handle,JSON.stringify({name:'PRIVATE DRAFT'}),JSON.stringify(layout),release,stamp,stamp);
 d.prepare('INSERT INTO space_handles VALUES(?,?)').run(handle,board);
 d.prepare("INSERT INTO space_reviews(id,space,kind,version,data,status,created) VALUES(?,?,'board',1,?,'approved',?)")
  .run(release,board,JSON.stringify({profile,layout,discoverable:true}),stamp);
 const project=randomUUID();
 for(const [id,type,visibility,slug] of [[project,'projects','public','作品'],[randomUUID(),'articles','public','article'],[randomUUID(),'articles','private','PRIVATE']]){
  const data={title:type,summary:'Summary',bodyHtml:'WHOLE BODY',translations:{ja:{title:'翻訳版'}}};
  d.prepare('INSERT INTO space_content(id,space,type,slug,draft,published,visibility,created,updated) VALUES(?,?,?,?,?,?,?,?,?)')
   .run(id,board,type,slug,JSON.stringify({title:'PRIVATE DRAFT'}),JSON.stringify(data),visibility,stamp,stamp);
 }
 const result=publicAuthor(req,'ja');
 assert.equal(result.name,'公開名');
 assert.deepEqual(result.experiences.map(x=>x.title),['最初','Second']);
 assert.equal(result.articles.length,1);
 assert.equal(result.articles[0].title,'翻訳版');
 assert.equal(result.projects[0].href,'/blog/'+handle+'/projects/'+encodeURIComponent('作品'));
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|WHOLE BODY|translations|resume|email|updated/);
 const report=randomUUID();
 d.prepare("INSERT INTO community_cases(id,token,kind,category,description,created,updated,frozen) VALUES(?,?,'report','test','test',?,?,1)").run(report,randomUUID(),stamp,stamp);
 d.prepare('INSERT INTO space_case_targets VALUES(?,?,?)').run(report,board,project);
 assert.equal(publicAuthor(req).projects.length,0);
 d.prepare('UPDATE space_case_targets SET content=NULL WHERE case_id=?').run(report);
 assert.equal(publicAuthor(req),null);
 d.prepare('UPDATE community_cases SET frozen=0 WHERE id=?').run(report);
 assert.equal(publicAuthor(req).projects.length,1);
 for(const [sql,id] of [
  ["UPDATE spaces SET visibility='private' WHERE id=?",board],
  ['UPDATE spaces SET discoverable=0 WHERE id=?',board],
  ["UPDATE space_reviews SET data=json_set(data,'$.discoverable',json('false')) WHERE id=?",release],
  ["UPDATE space_reviews SET data=json_set(data,'$.layout.indexable',json('false')) WHERE id=?",release],
  ["UPDATE space_reviews SET status='withdrawn' WHERE id=?",release],
  ["UPDATE community_users SET status='restricted' WHERE id=?",owner],
 ]){
  d.exec('SAVEPOINT denied');
  try{d.prepare(sql).run(id);assert.equal(publicAuthor(req),null,sql);}
  finally{d.exec('ROLLBACK TO denied; RELEASE denied');}
 }
});

test('the timeline editor uses the owner’s existing draft, publish and removal lifecycle',async()=>{
 const {mine,spacesApi}=await import('../src/lib/spaces.mjs');
 const {canEditAuthorTimeline}=await import('../src/lib/author-page.mjs');
 const {login}=await import('../src/lib/auth.mjs');
 const {passwordHash}=await import('../src/lib/db.mjs');
 const id=randomUUID(),username='timeline-author',password=randomUUID(),stamp=now();
 d.prepare("INSERT INTO community_users(id,username,password,nickname,role,status,verification,created,updated) VALUES(?,?,?,?,'owner','active','local_test',?,?)")
  .run(id,username,passwordHash(password),username,stamp,stamp);
 d.prepare("DELETE FROM config WHERE key IN ('ownerAccount','siteOwnerAccount')").run();
 const token=login(req,{username,password});
 const request=new Request(process.env.PUBLIC_URL+'/api/spaces/save',{method:'POST',headers:{cookie:'site_admin='+token}});
 assert.equal(canEditAuthorTimeline(req),false);
 assert.equal(canEditAuthorTimeline(request),false,'administrative status alone does not claim the author page');
 d.prepare("INSERT INTO config VALUES('siteOwnerAccount',?)").run(JSON.stringify({id}));
 assert.equal(canEditAuthorTimeline(request),true);
 let board=mine(request);
 const save=(experiences,publish)=>{
  board=spacesApi(request,['spaces','save'],{...board,profile:{...board.profile,experiences},publish},new URL(request.url));
 };
 const first={id:randomUUID(),title:'First',start:'2024-10',end:'2025-05',description:'Published note',visible:true,order:0};
 const second={id:randomUUID(),title:'Second',start:'2026-05',visible:true,order:1};
 save([first,second],true);
 assert.deepEqual(publicAuthor(req).experiences.map(x=>x.title),['First','Second']);
 save([{...first,title:'Edited',order:1},{...second,order:0}],false);
 assert.equal(mine(request).profile.experiences[0].title,'Edited');
 assert.deepEqual(publicAuthor(req).experiences.map(x=>x.title),['First','Second']);
 save(board.profile.experiences,true);
 assert.deepEqual(publicAuthor(req).experiences.map(x=>x.title),['Second','Edited']);
 save([{...first,visible:false},second],true);
 assert.deepEqual(publicAuthor(req).experiences.map(x=>x.title),['Second']);
 save([],true);
 assert.deepEqual(publicAuthor(req).experiences,[]);
});
