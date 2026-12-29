import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOfficialVerifier} from '../src/lib/competitions/official-deadline.mjs';
import {correctedListing} from '../src/lib/competitions/organizer-pages.mjs';

test('a shared calendar may point to an organizer only for the matching title and start date',async()=>{
  const url='https://hackathon.alphafamily.uk/';
  const official='https://luma.com/28i962gj';
  const event={url,title:'Huiyou: AI × Spatial Interaction Hardware Hackathon',start:'2027-01-09',end:'2027-01-09'};
  const visited=[];
  const verify=createOfficialVerifier({read:async address=>{
    visited.push(address);
    const html=address===url
      ? '<title>黑客松雷达 · 国内赛程时间轴 2026</title><p>报名截止：12月11日</p>'
      : '<title>Grok Bot Chengdu Hackathon ✖️ Seeedstudio成都柴火 · Luma</title>'+
        '<p>12 月 13 日：报名截止</p><p>12 月 14 日：初筛</p><p>2027 年 1 月 9 日：线下黑客松</p>';
    return {url:address,html};
  }});
  const {proof}=await verify(url,event);
  assert.equal(proof?.url,official);
  assert.equal(proof?.deadline,'2026-12-13');
  assert.deepEqual(visited,[official]);
  for(const change of [{title:'另一场活动'},{start:'2028-01-09',end:'2028-01-09'},{start:''}]){
    visited.length=0;
    assert.equal((await verify(url,{...event,...change})).proof,undefined);
    assert.deepEqual(visited,[url]);
  }
});

test('a reviewed replacement skips the wrong edition for both visitors and the verifier',async()=>{
  const url='https://ai-smart-city-hackathon-2026.devpost.com/';
  const item={id:'stable',url,title:'Edge AI for Smart Cities Hackathon',start:'2027-01-09',end:'2027-01-09'};
  const corrected=correctedListing(item);
  assert.equal(new URL(corrected.url).hostname,'isl.kaust.edu.sa');
  assert.equal(corrected.id,item.id);
  assert.equal(correctedListing({...item,start:'2028-01-09'}).url,url);
  assert.equal(correctedListing({...item,title:'Other'}).url,url);
  const visited=[];
  const verify=createOfficialVerifier({read:async address=>{
    visited.push(address);
    return {url:address,html:'<title>Edge AI for Smart Cities Hackathon</title><p>January 9, 2027</p><p>Registration deadline Dec 15, 2026</p><p>Submission cutoff Jan 10, 2027</p>'};
  }});
  assert.equal((await verify(url,item)).proof?.deadline,'2026-12-15');
  assert.deepEqual(visited,[corrected.url]);
});
