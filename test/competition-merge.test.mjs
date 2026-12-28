import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mergeRecords,normalizeRecord} from '../src/lib/competitions/records.mjs';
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
