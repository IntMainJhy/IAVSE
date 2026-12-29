import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAnnouncementSearch,createOfficialVerifier} from '../src/lib/competitions/official-deadline.mjs';

const start='https://official.example.org/contests/2027/';
const rules='https://official.example.org/contests/2027/rules';
const deadline='2027-02-06';
const event={title:'2027 高校 AI 黑客松',url:start,start:'2027-02-10',end:'2027-02-11'};
const proof=url=>({deadline,url,evidence:'报名截止 2027-02-06'});

test('follows a same-edition rules link and uses the official page as evidence',async()=>{
  const read=async (url,visit)=>visit({html:'',url});
  const inspect=(_html,url,_event,options)=>{
    if (url===rules) {
      assert.equal(options.related,true);
      return {authority:'related',proof:proof(url)};
    }
    return {authority:'event',links:[{url:rules,kind:'schedule'}]};
  };
  const result=await createOfficialVerifier({read,inspect,known:()=>[]})(start,event);
  assert.equal(result.status,'verified');
  assert.deepEqual(result.proof,proof(rules));
  assert.equal(result.accessible,2);
});

test('a directory can point to the organizer, but its own date never qualifies',async()=>{
  const aggregate='https://findevents.here/events/2027';
  const read=async (url,visit)=>visit({html:'',url});
  const inspect=(_html,url)=>url===aggregate?
    {proof:proof(url),authority:'event',links:[{url:rules,kind:'organizer'}]}:
    {reason:'no_deadline',authority:'event',links:[]};
  const result=await createOfficialVerifier({read,inspect,known:()=>[]})(aggregate,{...event,url:aggregate});
  assert.equal(result.status,'unverified');
  assert.deepEqual(result.reasons,['directory_only','no_deadline']);
  assert.equal(result.accessible,2);
  assert.equal(result.proof,undefined);
});

test('uses a known independent announcement after a platform refuses access',async()=>{
  const platform='https://hack123.devpost.com/';
  const calls=[];
  const read=async(url,visit)=>{
    calls.push(url);
    if (url===platform) throw Object.assign(new Error('Forbidden'),{code:'challenge',upstreamStatus:403});
    return visit({html:'',url});
  };
  const inspect=(_html,url)=>({authority:'event',proof:proof(url),links:[]});
  const result=await createOfficialVerifier({read,inspect,known:()=>[rules]})(platform,{...event,url:platform});
  assert.deepEqual(calls,[platform,rules]);
  assert.equal(result.status,'verified');
  assert.equal(result.failures[0].code,'challenge');
});

test('search proposes URLs on the known organizer host and cannot return evidence',async()=>{
  const calls=[];
  const read=async (url,visit)=>{calls.push(url);return visit({html:'',url});};
  const inspect=(_html,url)=>({authority:'event',reason:'no_deadline',links:[],...(url===rules?{proof:proof(url)}:{})});
  const search=async()=>['https://fake.example.net/contest',rules];
  const verified=await createOfficialVerifier({read,inspect,known:()=>[],search})(start,event);
  assert.equal(verified.proof.url,rules);
  assert.deepEqual(calls,[start,rules]);
});

test('optional public search sends only the title and host, then reads only URL fields',async()=>{
  let requested=false;
  const search=createAnnouncementSearch({key:'test-key',request:async (url,options)=>{
    requested=true;
    assert.equal(url.hostname,'api.search.brave.com');
    assert.match(url.searchParams.get('q'),/^site:official\.example\.org/);
    assert.equal(options.redirect,'error');
    return Response.json({web:{results:[{url:rules,description:'unverified date'}]}});
  }});
  assert.deepEqual(await search(event,['official.example.org']),[rules]);
  assert.ok(requested);
});
