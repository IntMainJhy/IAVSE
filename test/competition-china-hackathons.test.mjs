import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {chinaHackathonHosts,chinaHackathonSources} from '../src/lib/competitions/china-hackathons.mjs';
import {createFeedReader,syncFeeds} from '../src/lib/competitions/sync.mjs';

beforeEach(t=>t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-28T03:00:00Z')}));
const source=id=>chinaHackathonSources.find(s=>s.id===id);
const card=(id,title,deadline='2027-01-10 10:00',action='立即报名')=>
  `<a href="/events/${id}/summary?from=list"><div><div>${title}</div><span>进行中</span></div>
    <div>应用开发赛</div><div>类型</div><div>${deadline}</div><div>报名截止</div><div>${action}</div></a>`;
const sample={name:'公开 AI 开发挑战赛',region:'中国大陆',format:'线上',category:['AI黑客松'],city:'',
  event_start:'2026-12-01',event_end:'2027-02-11',registration_deadline:'2027-01-10',official_url:'https://example.org/event'};
const calendar=events=>'<script>window.__EVENTS__='+JSON.stringify(events)+';</script>';
const loadCalendar=events=>source('makedot').load(async()=>calendar(events));

test('ModelScope uses only explicit open competitions, canonical links and real signup dates',async()=>{
  const html=card('455','魔搭 AI 公开赛2027')+card('455','魔搭 AI 公开赛2027')+
    card('468','学校招生公告')+card('467','年度评选')+card('451','Build on SGLang 线上黑客松','2027-01-04 16:00')+
    card('1','无效竞赛','2027-02-29')+card('2','旧挑战赛','2026-12-27')+card('3','已关闭大赛','2027-01-05','报名已截止')+
    card('4','投稿开发赛').replace('报名截止','作品提交截止')+card('5','外部大赛').replace('/events/5','https://example.org/events/5');
  const rows=await source('modelscope').load(async()=>html);
  assert.deepEqual(rows.map(r=>[r.url,r.deadline,r.kind,r.mode]),[
    ['https://modelscope.cn/events/455','2027-01-10','platform','unknown'],
    ['https://modelscope.cn/events/451','2027-01-04','hackathon','online']
  ]);
});

test('an organizer URL is reused only for the verified edition of VentureD',async()=>{
  const rows=await source('modelscope').load(async()=>card('466','VentureD黑客松2027上海站正式开启招募！','2027-01-15 15:59')+
    card('777','VentureD黑客松2028上海站'));
  assert.equal(rows[0].url,'https://venturedhackathon.com/');
  assert.equal(rows[0].entry,'https://modelscope.cn/events/466');
  assert.equal(rows[0].region,'上海');
  assert.equal(rows[0].start,'2027-01-19');
  assert.equal(rows[0].deadline,'2027-01-15');
  assert.equal(rows[1].url,'https://modelscope.cn/events/777');
  assert.equal(rows[1].entry,undefined);
});

test('MakeDot requires corroboration of registration, not a generic cutoff or submission date',async()=>{
  const schedules=['报名截止 2027年1月10日。','2027-01-10 23:59 报名截止','报名与作品提交截止为2027年1月10日',
    '报名2026.12.07 10:00开放，2027.01.10 12:00截止','初赛作品提交截止 2027.01.10','提交即报名，2027-01-10 报名截止',
    '报名截止 2027-01-01','仅供参考'];
  const rows=await loadCalendar(schedules.map(summary=>({...sample,summary})));
  assert.deepEqual(rows.map(x=>x.deadline),schedules.map((_,index)=>index<4?'2027-01-10':''));
  assert.ok(rows.every(r=>!r.summary.includes('仅供参考')));
});

test('the radar rejects stale, disputed, malformed and foreign listings without fetching event links',async()=>{
  const variants=[{registration_deadline:'2026-12-27'},{event_start:'2026-02-29'},{event_end:'2026-11-01'},
    {region:'全球线上'},{status:'已结束'},{official_url:'http://example.org'},{official_url:'https://user:secret@example.org/'},
    {summary:'未见独立报名官网'},{summary:'两种时间不一致'},{event_end:'',summary:'无明确时间'},
    {official_url:'https://hackertrip.cn/hackathon/ht-2027'}];
  const rows=await loadCalendar([...variants.map(patch=>({...sample,...patch})),
    {...sample,name:'城市黑客松',format:'线上+线下',city:'南京',official_url:'https://tianchi.aliyun.com/competition/entrance/999999/information'}]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,'https://tianchi.aliyun.com/competition/entrance/999999');
  assert.deepEqual([rows[0].mode,rows[0].kind,rows[0].country,rows[0].region],['hybrid','hackathon','中国','南京']);
  await assert.rejects(source('makedot').load(async()=>'<script>window.__EVENTS__=[doSomething()];</script>'),SyntaxError);
});

test('an explicit competition period replaces preparatory dates only when the end agrees',async()=>{
  const rows=await loadCalendar(['2027/02/11','2027/02/12'].map(end=>({
    ...sample,summary:'比赛期 2026/12/25—'+end+'；1月10日提交中期报告。'
  })));
  assert.deepEqual(rows.map(x=>[x.start,x.deadline]),[['2026-12-25',''],['2026-12-01','']]);
});

test('only listed public hosts are requested and broken pages leave a good snapshot intact',async t=>{
  const d=new DatabaseSync(':memory:');
  t.after(()=>d.close());
  const calls=[];
  let broken=false;
  const reader=createFeedReader(chinaHackathonHosts,async url=>{
    calls.push(url.href);
    return new Response(broken?'missing':url.hostname==='modelscope.cn'?card('123','开源黑客松'):calendar([sample]));
  });
  await assert.rejects(reader(sample.official_url),/Unexpected feed URL/);
  const at=Date.now(),sources=[source('modelscope'),source('makedot')];
  await syncFeeds(d,sources,reader,{at});
  assert.deepEqual(calls.sort(),sources.map(x=>x.url).sort());
  broken=true;
  await syncFeeds(d,sources,reader,{at:at+1,force:true});
  for(const cache of d.prepare('SELECT * FROM competition_cache').all()){
    assert.equal(cache.failed,1);
    assert.equal(cache.updated,at);
    assert.equal(JSON.parse(cache.records).length,1);
  }
});
