import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {competitionHighlights} from '../src/lib/competitions/highlights.mjs';
import {normalizeRecord,mergeRecords} from '../src/lib/competitions/records.mjs';
import {syncFeeds} from '../src/lib/competitions/sync.mjs';

const today='2027-01-01';
const event=(id,changes={})=>({id,title:id,kind:'national',url:'https://example.org/'+id,deadline:'2027-01-10',...changes});

test('the spotlight uses application dates and listing dates independently of the contest start',()=>{
 const items=[event('start',{start:today}),event('new',{listedDay:'2026-12-31'}),
   event('opener',{registrationStart:'2026-12-28'}),event('old',{listedDay:'2026-12-25'}),
   event('opened today',{registrationStart:today})];
 assert.deepEqual(competitionHighlights(items,today).map(({item,reason})=>[item.id,reason]),[
   ['opened today','registration'],['opener','registration'],['new','listed'],['start','upcoming'],['old','upcoming']]);
 assert.equal(items[0].id,'start');
});

test('the carousel excludes unknown, future registration, expired, archived and ended events',()=>{
 const excluded=[{deadline:''},{deadline:'2027-02-31'},{deadline:'2026-12-31'},{registrationStart:'2027-01-02'},{isArchive:true},{end:'2026-12-28'}];
 assert.deepEqual(competitionHighlights(excluded.map(v=>event('no',v)),today),[]);
 const items=[event('a'),event('b'),event('c',{kind:'hackathon'}),event('d'),event('e'),event('f')];
 assert.deepEqual(competitionHighlights(items,today).map(r=>r.item.id),['a','c','b','d','e']);
 assert.equal(competitionHighlights([event('a',{deadline:today})],today).length,1);
});

test('the fallback prioritizes approaching deadlines, independent of opening day',()=>{
 const items=[event('today',{start:today}),event('closing',{deadline:'2027-01-02'})];
 assert.deepEqual(competitionHighlights(items,today).map(r=>r.item.id),['closing','today']);
});

test('the opening date is evidence only for the selected application period',()=>{
 const a=normalizeRecord(event('same',{registrationStart:today}),'source-a');
 const b=normalizeRecord(event('same',{deadline:'2027-01-16',teamMin:2,teamMax:3}),'source-b');
 for(const rows of [[a,b],[b,a]]){
   const [merged]=mergeRecords([rows],today);
   assert.equal(merged.deadline,b.deadline);
   assert.equal(merged.registrationStart,undefined);
 }
});

test('a successful refresh dates additions only, without relabeling unchanged records or known aliases',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const at=Date.parse('2026-12-31T17:00:00Z');
  let items=[event('a')];
  const sync=time=>syncFeeds(db,[{id:'feed',allowEmpty:true,load:async()=>items}],null,{force:true,at:time});
  const cached=()=>JSON.parse(db.prepare('SELECT records FROM competition_cache').get().records);
  await sync(at);
  assert.equal(cached()[0].listedDay,undefined);
  items.push(event('b',{registrationStart:'2026-12-30'}));
  await sync(at+1);
  await sync(at+86400000);
  const [a,b]=cached();
  assert.equal(a.listedDay,undefined);
  assert.equal(b.listedDay,today);
  assert.equal(b.registrationStart,'2026-12-30');
  const saved=items;
  items=[];
  await sync(at+2*86400000);
  assert.equal(cached().length,0);
  items=saved;
  await sync(at+3*86400000);
  assert.deepEqual(cached().map(item=>item.listedDay),[undefined,today]);
  const original=normalizeRecord(items[1],'older-source');
  assert.equal(mergeRecords([[b],[original]],today)[0].listedDay,undefined);
  assert.equal(normalizeRecord(event('c',{registrationStart:'2027-03-01'}),'feed').registrationStart,undefined);
 }finally{db.close()}
});
