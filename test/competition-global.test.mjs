import test from 'node:test';
import assert from 'node:assert/strict';
import {globalSources} from '../src/lib/competitions/global.mjs';
import seeds from '../src/lib/competitions/global-seed.json' with {type:'json'};
import {normalizeRecord} from '../src/lib/competitions/records.mjs';
import {phaseOf} from '../src/lib/competitions/model.mjs';

async function parse(id, data) {
  const source=globalSources.find(s=>s.id===id);
  return source.load(async url=>{
    assert.equal(new URL(url).origin,new URL(source.url).origin);
    return typeof data==='string' ? data : JSON.stringify(data);
  });
}

test('AIEventNow handles folded text, UTC dates and exclusive all-day ends without copying descriptions',async()=>{
  const ics=['BEGIN:VCALENDAR',
    'BEGIN:VEVENT','SUMMARY:Mini Hacka',' thon\\, 北京站','LOCATION:北京·海淀区',
    'URL:https://aieventnow.com/e/first/','DTSTART:20261231T170000Z','DTEND:20261231T193000Z','END:VEVENT',
    'BEGIN:VEVENT','SUMMARY:Build','LOCATION:线上','URL:https://aieventnow.com/e/second/',
    'DESCRIPTION:开发者社区主办的黑客松。来源原文','DTSTART;VALUE=DATE:20270111','DTEND;VALUE=DATE:20270118','END:VEVENT',
    'BEGIN:VEVENT','SUMMARY:黑客松','URL:https://aieventnow.com/e/canceled/','STATUS:CANCELLED','DTSTART:20270112','END:VEVENT',
    'BEGIN:VEVENT','SUMMARY:黑客松','URL:https://another.example/e/other/','DTSTART:20270112','END:VEVENT',
    'BEGIN:VEVENT','SUMMARY:开发沙龙','DESCRIPTION:分享往届黑客松的故事','DTSTART:20270101','URL:https://aieventnow.com/e/talk/','END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const rows=await parse('aieventnow',ics);
  assert.equal(rows.length,2);
  const [local,online]=rows;
  assert.equal(local.title,'Mini Hackathon, 北京站');
  assert.deepEqual([local.country,local.region,local.mode],['中国','北京','offline']);
  assert.deepEqual([local.start,local.end,local.deadline],['2027-01-01','2027-01-01','']);
  assert.match(local.summary,/01:00/);
  assert.deepEqual([online.start,online.end,online.mode,online.region],['2027-01-11','2027-01-17','online','']);
  assert.doesNotMatch(online.summary,/来源原文/);
});

test('Hackalendar separates registration deadlines, civil dates and local instants',async()=>{
  const [item]=await parse('hackalendar',{data:[{
    url:'https://hackalendar.com/e/one', name:'One', countryCode:'FR',cityLabel:'Paris',mode:'in_person',
    startAt:'2027-03-01T23:30:00Z', timezone:'Europe/Paris',endAt:null, registrationDeadline:'2027-02-26'
  }]});
  assert.deepEqual([item.start,item.end,item.deadline],['2027-03-02','','2027-02-26']);
  assert.deepEqual([item.country,item.region,item.mode],['法国','Paris','offline']);
  assert.equal(phaseOf(item,'2027-02-28'),'closed');
});

test('Hack Club credits its API and keeps hybrid and virtual events distinct',async()=>{
  const club=globalSources.find(s=>s.id==='hackclub');
  assert.equal(club.name,'Hack Club Hackathons');
  assert.equal(club.url,'https://hackathons.hackclub.com/');
  const base={name:'Example',website:'https://event.example/',start:'2027-01-01T18:00:00.000Z',virtual:true};
  const events=await parse(club.id,[base,{...base,hybrid:true,countryCode:'CA',city:'Montreal'},
    {...base,start:'2027-02-29'},{...base,website:'javascript:alert(1)'}]);
  assert.equal(events.length,2);
  assert.deepEqual(events.map(e=>[e.mode,e.country,e.region,e.start]),[
    ['online','','','2027-01-01'],['hybrid','加拿大','Montreal','2027-01-01']
  ]);
  assert.ok(events.every(e=>e.deadline==='' && e.end===''));
});

test('Codeforces excludes completed or unscheduled contests and handles a China midnight crossing',async()=>{
  const e={name:'Round',id:42,phase:'BEFORE',startTimeSeconds:Date.parse('2027-01-10T15:00:00Z')/1000,durationSeconds:7200};
  const items=await parse('codeforces',{status:'OK',result:[e,{...e,phase:'FINISHED'},{...e,startTimeSeconds:null}]});
  assert.equal(items.length,1);
  assert.equal(items[0].url,'https://codeforces.com/contest/42');
  assert.deepEqual([items[0].start,items[0].end,items[0].deadline],['2027-01-10','2027-01-11','']);
  await assert.rejects(parse('codeforces',{status:'FAILED'}));
});

test('AtCoder parses only scheduled contests and converts JST, including durations longer than one day',async()=>{
  const row='<table><tr><td><time>2027-01-02 00:30:00+0900</time></td>'+
    '<td><a href="/contests/abc001">Test &amp; Code</a></td><td>25:00</td></tr></table>';
  const items=await parse('atcoder','<div id="contest-table-recent">'+row+'</div>'+
    '<div id="contest-table-upcoming">'+row+row.replace('/contests/','//other.example/')+'</div>');
  assert.equal(items.length,1);
  assert.equal(items[0].title,'Test & Code');
  assert.deepEqual([items[0].start,items[0].end,items[0].deadline],['2027-01-01','2027-01-03','']);
});

test('Offline records all have known sources, unique event URLs and usable dates',()=>{
  assert.deepEqual(new Set(seeds.map(e=>e.sourceId)),new Set(globalSources.map(s=>s.id)));
  const normalized=seeds.map(e=>normalizeRecord(e,e.sourceId));
  assert.ok(normalized.every(e=>e && e.start && e.end));
  assert.equal(new Set(normalized.map(e=>e.id)).size,normalized.length);
  assert.ok(normalized.some(e=>e.kind==='hackathon' && e.country==='中国' && e.region));
});
