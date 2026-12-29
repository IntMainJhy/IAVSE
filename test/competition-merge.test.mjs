import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mergeRecords,normalizeRecord,sameCompetition} from '../src/lib/competitions/records.mjs';
import {ensureTable} from '../src/lib/competitions/sync.mjs';
import {resolveAliases} from '../src/lib/competitions/index.mjs';

const event={title:'Build with AI',kind:'hackathon',start:'2027-01-11',end:'2027-01-17',mode:'online'};
const listing=normalizeRecord({...event,url:'https://example.com/calendar/1'},'first');
const detailed=normalizeRecord({...event,title:'「Build with AI」线上黑客松',url:'https://example.org/events/11',
  deadline:'2027-01-04',teamMin:3,teamMax:5,entry:'https://modelscope.cn/events/10',country:'中国'},'second');

test('combine online calendar aliases without replacing the existing team or subscription id',()=>{
 const shifted=normalizeRecord({...event,title:'Build with AI Hackathon',start:'2027-01-10',url:'https://example.org/alias'},'third');
 const [joined,...rest]=mergeRecords([[listing],[shifted,detailed]],'2026-12-26');
 assert.equal(rest.length,0);
 assert.equal(joined.id,listing.id);
 assert.equal(joined.sourceId,detailed.sourceId);
 assert.equal(joined.url,detailed.url);
 assert.equal(joined.deadline,'2027-01-04');
 assert.deepEqual(joined.aliases,[shifted.id,detailed.id]);
 assert.equal(joined.teamMin,3);
 assert.equal(joined.teamMax,5);
 assert.equal(joined.entry,'https://modelscope.cn/events/10');
 assert.equal(listing.deadline,'');
 const d=new DatabaseSync(':memory:');
 ensureTable(d);
 d.prepare('INSERT INTO competition_aliases VALUES(?,?)').run(detailed.id,joined.id);
 const [later]=resolveAliases(d,[{...detailed}]);
 assert.equal(later.id,listing.id);
 assert.deepEqual(later.aliases,[detailed.id]);
 d.close();
});
test('do not merge different cities, editions or country tracks, and ignore untrusted registration URLs',()=>{
 const variants=[{region:'上海'},{region:'深圳'},{start:'2027-01-12',end:'2027-01-18'},{country:'法国'}];
 const rows=variants.map((v,i)=>normalizeRecord({...detailed,...v,url:'https://example.com/'+i,entry:'https://modelscope.cn.example.org/events/9'},'calendar'));
 assert.ok(rows.every(row=>!row.entry));
 assert.equal(mergeRecords([[detailed],rows],'2026-12-26').length,5);
});

test('direct registration and organizer pages for the same platform event merge',()=>{
  const thirdParty=normalizeRecord({title:'某大学生黑客松',url:'https://events.example.org/final',
    entry:'https://modelscope.cn/events/451',kind:'hackathon',deadline:'2027-01-04'},'aggregator');
  const official=normalizeRecord({title:'不同格式标题',url:'https://modelscope.cn/events/451/',
    kind:'platform'},'modelscope');
  const other=normalizeRecord({title:'另一场活动',url:'https://modelscope.cn/events/452',
    kind:'platform'},'modelscope');
  const rows=mergeRecords([[thirdParty],[official,other]],'2027-01-01');
  assert.equal(rows.length,2);
  const merged=rows.find(row=>row.id===thirdParty.id);
  assert.equal(merged.deadline,'2027-01-04');
  assert.deepEqual(merged.alsoVia,['modelscope']);
});

const luma={title:'青少年 AI 黑客松 @ 大湾区',kind:'hackathon',country:'中国',region:'深圳',
  start:'2027-01-23',end:'2027-01-31',mode:'hybrid',url:'https://luma.com/ym7gxt0e'};
const localized=normalizeRecord({...luma,url:luma.url+'?locale=zh'},'luma');

test('Luma locale variants preserve the first id, alternate links and all three sources despite title variations',()=>{
  const calendar=normalizeRecord({...luma,title:'青少年 AI 黑客松 @ 大湾区 · T-Spark 2027'},'wqai');
  const radar=normalizeRecord({...luma,title:'T-Spark 青少年 AI 智能体黑客松 @ 大湾区'},'makedot');
  assert.notEqual(localized.id,calendar.id);
  assert.ok(sameCompetition(localized,calendar));
  const [joined,...rest]=mergeRecords([[localized],[calendar],[radar]],'2026-12-29');
  assert.equal(rest.length,0);
  assert.equal(joined.id,localized.id);
  assert.equal(joined.url,localized.url);
  assert.deepEqual(joined.aliases,[calendar.id]);
  assert.deepEqual(joined.eventLinks,[calendar.url]);
  assert.deepEqual(joined.alsoVia,['wqai','makedot']);
  assert.ok(joined.keywords.includes(calendar.title));
  assert.ok(joined.keywords.includes(radar.title));
  const [reverse]=mergeRecords([[calendar],[localized]],'2026-12-29');
  assert.equal(reverse.id,calendar.id);
  assert.deepEqual(reverse.aliases,[localized.id]);
});

test('Luma localization does not override conflicting or missing schedules, locations or other query parameters',()=>{
  const seed={...localized,deadline:'2027-01-21',mode:'online'};
  for(const variant of [
    {start:'2028-01-23',end:'2028-01-31'},{start:'2027-01-22'},{end:'2027-02-01'},
    {deadline:'2027-01-19'},{end:''},{start:''},{region:'上海'},{isArchive:true},
    {title:'另一组比赛',url:luma.url+'?track=2'}, {title:'另一组比赛',url:'https://luma.com/other'},
  ]){
    const other=normalizeRecord({...luma,mode:'online',...variant},'wqai');
    assert.equal(sameCompetition(seed,other),false,JSON.stringify(variant));
    assert.equal(mergeRecords([[seed],[other]],'2026-12-29').length,2,JSON.stringify(variant));
  }
  const links=['https://example.org/ym7gxt0e','https://luma.com.example.org/ym7gxt0e'];
  for(const link of links){
    const first=normalizeRecord({...luma,url:link},'first');
    const second=normalizeRecord({...luma,title:'另一组比赛',url:link+'?locale=zh'},'second');
    assert.equal(mergeRecords([[first],[second]],'2026-12-29').length,2);
  }
});
