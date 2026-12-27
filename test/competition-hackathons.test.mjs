import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {hackathonHosts,hackathonSources} from '../src/lib/competitions/hackathons.mjs';
import {createFeedReader,syncFeeds} from '../src/lib/competitions/sync.mjs';

beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-27T02:00:00Z')}));
const source=id=>hackathonSources.find(s=>s.id===id);
const digest=body=>'# FindHackathon 黑客松完整数据\n\n## 即将开始或进行中\n'+body;
const entry=(id,format='线上+线下 · 台北',deadline='2026-12-27',url='https://example.org/event')=>`
### ${id} 校园黑客松
- 页面: https://hackathon.thenight-watch.com/h/${id}
- 时间: 2027年1月3日 – 1月4日（2027-01-03 至 2027-01-04）
- 报名截止: ${deadline}
- 形式: ${format}
- 官方页面: ${url}
- 简介: 不应复刻的活动介绍
`;

test('FindHackathon reads the public sample only and separates registration from online or same-day cutoffs',async()=>{
  const calls=[];
  const rows=await source('findhackathon').load(async url=>{
    calls.push(url);
    return digest(entry('taipei')+entry('remote','线上')+entry('same','线下 · 北京','2027-01-04')
      +entry('expired','线下 · 上海','2026-12-26')+entry('foreign','线下 · 新加坡')
      +entry('unsafe','线上','','http://example.org')+entry('bad-day').replace('2027-01-03','2027-02-31')
      +'\n## 近 90 天已结束\n'+entry('archive'));
  });
  assert.deepEqual(calls,['https://hackathon.thenight-watch.com/llms-full.txt']);
  assert.deepEqual(rows.map(x=>[x.mode,x.country,x.region,x.deadline]),[
    ['hybrid','中国','台北','2026-12-27'],['online','','',''],['offline','中国','北京','']
  ]);
  assert.ok(rows.every(x=>!x.summary.includes('不应复刻')&&x.url==='https://example.org/event'&&x.start==='2027-01-03'));
  await assert.rejects(source('findhackathon').load(async()=>'<html>Unavailable</html>'));
});

const gtm={name:'Test event',status:'approved',is_example:false,format:'online',url:'https://example.org/contest',
  start_date:'2026-12-28T17:00:00.000Z',end_date:'2027-01-08T16:00:00.000Z',deadline:'2026-12-27T17:00:00.000Z'};
test('GTM explicitly distinguishes UTC application, joint and submission dates, and excludes demos',async()=>{
  const variants=['application','registration_and_submission','submission','unspecified'].map(deadline_type=>({...gtm,deadline_type}));
  variants[2].eligibility='Students only; age requirements apply';
  const events=variants.concat([{is_example:true},{format:'in-person'},{status:'draft'},{start_date:'2026-02-30T10:00:00Z'},
    {end_date:'2026-12-27T11:00:00Z'},{url:'https://user:pass@example.org/'}].map(patch=>({...gtm,...patch})));
  const rows=await source('gtm-hackathons').load(async()=>JSON.stringify({events}));
  assert.deepEqual(rows.map(x=>x.deadline),['2026-12-28','2026-12-28','','']);
  assert.match(rows[2].summary,/限学生参加/);
  assert.doesNotMatch(rows[0].summary,/限学生参加/);
  assert.ok(rows.every(x=>x.start==='2026-12-29'&&x.end==='2027-01-09'&&x.kind==='hackathon'&&x.mode==='online'));
});

test('hackathonmaxxing credits each source page and keeps only regional in-person contests',async()=>{
  const item={title:'Developer Hackathon',status:'upcoming',mode:'in-person',kind:'hackathon',country:'China',location:'深圳, China',
    start:'2027-01-01T16:30:00Z',end:'2027-01-03T09:30:00Z',reg_deadline:'2026-12-30T20:00:00Z',
    page_url:'https://www.hackathonmaxxing.com/event/test',url:'https://example.org/external'};
  const rows=await source('hackathonmaxxing').load(async url=>JSON.stringify({events:url.endsWith('/china.json')?[
    item,{...item,country:'Germany'},{...item,mode:'online'},{...item,kind:'event'},
    {...item,title:'Local hackathon workshop'},{...item,page_url:'https://example.org/fake'}
  ]:[{...item,country:'Singapore',reg_deadline:item.end}]}));
  assert.deepEqual(rows.map(x=>[x.country,x.region,x.deadline]),[['中国','深圳','2026-12-31'],['新加坡','','']]);
  assert.ok(rows.every(x=>x.url===item.page_url&&x.summary.includes('hackathonmaxxing.com')&&x.start==='2027-01-02'));
});

test('the allowlist excludes event links and a broken source cannot overwrite cached results',async t=>{
  const d=new DatabaseSync(':memory:');
  t.after(()=>d.close());
  let broken=false;
  const reader=createFeedReader(hackathonHosts,async url=>{
    assert.equal(url.hostname,'gtmhackathons.com');
    return new Response(broken?'{}':JSON.stringify({events:[gtm]}));
  });
  await assert.rejects(reader('https://example.org/contest'),/Unexpected feed URL/);
  const sources=[source('gtm-hackathons')];
  const at=Date.now();
  assert.equal((await syncFeeds(d,sources,reader,{at}))[0].count,1);
  broken=true;
  assert.equal((await syncFeeds(d,sources,reader,{at:at+1,force:true}))[0].error,'Error');
  const cache=d.prepare('SELECT * FROM competition_cache').get();
  assert.equal(JSON.parse(cache.records)[0].url,gtm.url);
  assert.equal(cache.updated,at);
  assert.equal(cache.failed,1);
});
