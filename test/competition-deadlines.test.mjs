import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {applyCheckedDeadlines,syncDeadlines} from '../src/lib/competitions/deadlines.mjs';

const hour=3600000;
const at=Date.parse('2027-01-01T06:00:00Z');
const contest={
  url:'https://organizer.example.org/2027/race',title:'中国高校 AI 挑战赛 2027',start:'2027-01-10',end:'2027-01-15',
  kind:'hackathon',country:'中国',region:'成都',deadline:''
};
const proof={url:contest.url+'/rules',deadline:'2027-01-08',evidence:'报名截止 2027年1月8日'};

test('confirmed evidence fills a blank and never overwrites a current feed date or another edition',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const ineligible=[
    {...contest,deadline:'2027-01-06'}, {...contest,isArchive:true},
    {...contest,url:'https://www.atomgit.com/race/123'}
  ];
  const result=await syncDeadlines(db,[contest,...ineligible],async url=>{
    assert.equal(url,contest.url);
    return proof;
  },{at});
  assert.deepEqual(result,{checked:1,found:1,unavailable:0});
  assert.equal(applyCheckedDeadlines(db,[contest],at)[0].deadlineUrl,proof.url);
  assert.equal(applyCheckedDeadlines(db,[contest],at)[0].deadlineChecked,'2027-01-01');
  assert.equal(applyCheckedDeadlines(db,[{...contest,title:'2028 年新赛季'}],at)[0].deadline,'');
  assert.equal(applyCheckedDeadlines(db,[{...contest,deadline:'2027-01-07'}],at)[0].deadline,'2027-01-07');
  assert.equal(applyCheckedDeadlines(db,[contest],at+4*24*hour)[0].deadline,'');
  assert.equal(applyCheckedDeadlines(db,[contest],at+22*24*hour)[0].deadline,proof.deadline);
});

test('directory dates and rejected evidence cannot inflate the verified count or public labels',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const result=await syncDeadlines(db,[contest],async()=>({
    status:'verified',proof:{...proof,url:'https://hackathon.alphafamily.uk/'}
  }),{at});
  assert.equal(result.found,0);
  assert.deepEqual(result.results,{invalid_proof:1});
  assert.equal(applyCheckedDeadlines(db,[contest],at)[0].deadlineChecked,undefined);
});

test('failed refresh preserves recent evidence, same scheduler slot does not refetch, missing evidence clears cached date',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  await syncDeadlines(db,[contest],async()=>proof,{at});
  assert.equal((await syncDeadlines(db,[contest],async()=>assert.fail('second worker'),{at:at+1000})).checked,0);
  const failed=await syncDeadlines(db,[contest],async()=>{throw Error('unavailable')},{at:at+24*hour});
  assert.equal(failed.unavailable,1);
  assert.equal(applyCheckedDeadlines(db,[contest],at+25*hour)[0].deadline,proof.deadline);
  assert.equal((await syncDeadlines(db,[contest],async()=>null,{at:at+25*hour})).checked,0);
  await syncDeadlines(db,[contest],async()=>null,{at:at+31*hour});
  assert.equal(applyCheckedDeadlines(db,[contest],at+31*hour)[0].deadline,'');
});
