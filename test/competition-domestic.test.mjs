import test from 'node:test';
import assert from 'node:assert/strict';
import {domesticSources,domesticHosts} from '../src/lib/competitions/domestic.mjs';
import {createFeedReader} from '../src/lib/competitions/sync.mjs';

async function parse(id,body) {
  const source = domesticSources.find(s => s.id === id);
  const get = createFeedReader(domesticHosts,async url => {
    assert.equal(url.origin,new URL(source.url).origin);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body));
  });
  return source.load(get);
}

test('Contest DDL selects current domestic competitions and keeps registration distinct from submissions',async () => {
  const event = {name:'【本周末开考】算法编程能力大赛',event_type:'competition',region:'china',status:'registration_open',
    official_url:'https://example.org/contest',registration_deadline:'2027-02-05T23:59:59+08:00',
    competition_start:'2027-02-06T08:00:00+08:00',competition_end:'2027-02-07T13:00:00+08:00',
    registration_start:'2027-01-10',submission_deadline:'2027-02-07',primary_deadline:'2027-02-07'};
  const rows = await parse('contest-ddl',{timezone:'Asia/Shanghai',items:[
    event,{...event,registration_deadline:null,official_url:'https://example.org/other'},
    {...event,stale:true},{...event,archived:true},{...event,status:'ended'},{...event,event_type:'summer_camp'},
    {...event,event_type:'conference'},{...event,region:'global'},{...event,official_url:'http://example.org'},
    {...event,name:'高校技能等级测评'},{...event,name:'算法大赛结果公布时间通知'},{...event,name:'数学竞赛考点预报名（校内登记）'},
    {...event,registration_deadline:'2027-02-08'},{...event,registration_deadline:null,competition_start:null}
  ]});
  assert.equal(rows.length,2);
  assert.deepEqual([rows[0].title,rows[0].kind,rows[0].country],['算法编程能力大赛','programming','中国']);
  assert.deepEqual([rows[0].start,rows[0].end,rows[0].deadline],['2027-02-06','2027-02-07','2027-02-05']);
  assert.equal(rows[0].registrationStart,'2027-01-10');
  assert.equal(rows[1].deadline,'');
  await assert.rejects(parse('contest-ddl',{items:[]}));
});

test('AI contest channels merge notices, extract labelled dates and do not use publication or submission dates',async () => {
  const card = '<item><link>https://www.aicomp.cn/notice/notice-2/889.html</link><pubDate>2090-01-05</pubDate>' +
    '<title>关于举办人工智能算法大赛（线上赛）的通知</title>' +
    '<content:encoded><![CDATA[<p>作品提交截止：2090年2月3日</p><p>比赛时间：2090年2月5至6日</p>]]></content:encoded></item>';
  const xml = '<rss><channel><link>https://www.aicomp.cn</link>' + card + card.replace('关于举办','关于公布').replace('889','111') +
    card.replace('www.aicomp.cn','example.org') + card.replace('线上赛','赛前培训').replace('889','890') +
    card.replace('889','891').replace('比赛时间：2090年','决定于') +
    card.replace('889','892').replace('作品提交截止','报名截止').replace('比赛时间：2090年','2090年2月5日开幕。决定于') +
    '</channel></rss>';
  const rows = await parse('aicomp',xml);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(r => [r.mode,r.start,r.end,r.deadline]),[
    ['online','2090-02-05','2090-02-06',''],['online','','',''],['online','2090-02-05','2090-02-06','2090-02-03']
  ]);
  await assert.rejects(parse('aicomp',xml.replace('</rss>','')));
});

test('NSCSCC links to registration and archives only the edition with final results',async () => {
  const post = (title,id) => '<item><title>' + title + '</title><link>https://www.nscscc.com/?p=' + id +
    '</link><pubDate>Wed, 25 Mar 2026 09:36:08 +0000</pubDate></item>';
  const xml = '<rss version="2.0"><channel><link>https://www.nscscc.com/</link>' + post('NSCSCC 2027 开始报名',45) + post('2026 龙芯杯决赛获奖名单',44) +
    post('NSCSCC2026 龙芯杯报名通知',43) + post('龙芯杯报名通知',42) + '</channel></rss>';
  const rows = await parse('nscscc',xml);
  assert.deepEqual(rows.map(r => [r.isArchive,r.start,r.deadline]),[[false,'',''],[true,'','']]);
  assert.match(rows[1].url,/\?p=43$/);
});
