import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectRegistrationProof as check} from '../src/lib/competitions/registration-proof.mjs';

const url='https://organizer.example.com/annual-hackathon';
const edition={title:'New Year AI Hackathon 2027',start:'2027-01-20',end:'2027-01-22',url};
const page=(body,title=edition.title)=>'<title>'+title+'</title><main><h1>'+title+'</h1>'+body+'</main>';
const deadline=(body,event,options)=>check(page(body,event?.title),url,event||edition,options).proof?.deadline;

test('reads an explicit date, a signup range and fields specific to registration',()=>{
  assert.equal(deadline('<p>Registrations close on Thursday 7 January 2027 at 23:59, Rome time.</p><p>Submissions close 21 January 2027.</p>'),'2027-01-07');
  assert.equal(deadline('<dl><dt>Call for teams</dt><dd>Tue 1 Dec 2026 to Tue 5 Jan 2027</dd></dl>'),'2027-01-05');
  assert.equal(deadline('<p>Registration period and submission period: Dec 28, 2026 through Jan 5, 2027</p>'),'2027-01-05');
  assert.equal(deadline('<script type="application/ld+json">{"@type":"Event","name":"New Year AI Hackathon 2027","startDate":"2027-01-20","registrationDeadline":"2027-01-05"}</script>'),'2027-01-05');
});

test('binds a timeline date to the same item when the label follows it',()=>{
  const body='<ul><li><time>07 JAN 2027</time><strong>Registrations Close</strong></li>'+
    '<li><time>10 JAN 2027</time><strong>Finalists Announced</strong></li></ul>';
  assert.equal(deadline(body),'2027-01-07');
  assert.equal(deadline('<p>07 JAN 2027</p><p>Registrations Close</p><p>10 JAN 2027</p>'),undefined);
});

test('uses the confirmed edition to resolve a yearless cutoff across New Year',()=>{
  const event={...edition,title:'星图黑客松',start:'2027-01-06',end:'2027-01-07'};
  const html=page('<div>活动时间 2027年1月6日</div><p>12.18 23:59 报名截止后锁定队伍</p>',event.title);
  assert.equal(check(html,url,event).proof?.deadline,'2026-12-18');
  assert.equal(check(html,url,{...event,start:'2027-09-05',end:'2027-09-07'}).proof,undefined);
});

test('a dated registration row cannot take the next screening, kickoff or submission date',()=>{
  for(const [signup,other] of [
    ['<strong>12 月 13 日：</strong> 报名截止','12 月 14 日：初筛'],
    ['Dec 13: applications close','Dec 14: Project submission'],
    ['Dec 13 : Registration deadline','Jan 20: Kickoff']
  ]){
    const dates='<li>'+other+'</li></ul>';
    const schedule='<ul><li>'+signup+'</li>'+dates;
    assert.equal(deadline(schedule),'2026-12-13');
    assert.equal(deadline(schedule+'<p>报名截止：12 月 13 日 24:00</p>'),'2026-12-13');
    assert.equal(deadline(schedule+'<p>报名截止：12 月 12 日 24:00</p>'),undefined);
    assert.equal(deadline('<ul><li>报名截止</li>'+dates),undefined);
  }
});

test('matches a shortened organizer title and the same season before using its application date',()=>{
  const event={...edition,title:'Pictet Hackathon 2027: Pictet × Tenity Agentic AI in Finance Hackathon',start:'2027-03-11',end:'2027-03-12'};
  const html=page('<h2>Program Timeline</h2><p>Application Deadline</p><p>7 January 2027</p><div>Hackathon / 11 – 12 March 2027</div>','Pictet Hackathon');
  assert.equal(check(html,url,event).proof?.deadline,'2027-01-07');
  assert.equal(check(html.replace('12 March','12 February'),url,event).proof,undefined);
});

test('keeps submission-only, waitlist, rolling, conflicting and wrong-edition dates blank',()=>{
  for(const body of [
    '<p>Submission deadline 10 January 2027</p><p>Registration opens 1 January 2027</p>',
    '<p>Volunteer registration closes 7 January 2027</p>',
    '<p>Early bird registration closes 7 January 2027</p>',
    '<p>报名额满即截止</p>',
    '<p>Registrations close 7 January 2027</p><p>Registrations close 9 January 2027</p>',
    '<script type="application/ld+json">{"@type":"Event","name":"New Year AI Hackathon 2027","startDate":"2028-01-20","registrationDeadline":"2027-01-05"}</script>',
    '<script type="application/ld+json">{"@type":"Event","name":"New Year AI Hackathon 2027","startDate":"2027-01-20","endDate":"2027-01-22","offers":{"validThrough":"2027-01-05"}}</script>',
    '<p>Registrations close 27 January 2027</p>'
  ])assert.equal(deadline(body),undefined,body);
  assert.equal(deadline('<p>Submit by 7 January 2027. Registration closes then too.</p>'),'2027-01-07');
});

test('an authenticated-authority referral can select an isolated organizer-linked signup section',()=>{
  const event={...edition,url:'https://www.hktechathon.com/zh-hk',title:'Hong Kong Techathon+',start:'2027-01-28',end:''};
  const main='<p>Campus mixer: apply by 7 October 2026</p><p><strong>Applications are now open for the 11th Edition HK Techathon+</strong></p>'+
    '<p>Application deadline: January 11, 2027 at 23:59</p><p>Programme info: <a href="https://www.hktechathon.com/en/site/index">HK Techathon+</a></p>';
  const html=page(main,'HK Techathon+ Campus Mixer at HKU');
  assert.equal(check(html,url,event).proof,undefined);
  assert.equal(check(html,url,event,{related:true}).proof?.deadline,'2027-01-11');
  assert.equal(check(html.replace('www.hktechathon.com','mirror.example.net'),url,event,{related:true}).proof,undefined);
});

test('lists HTTPS organizer, registration and schedule links for the traversal policy',()=>{
  const html=page('<a href="/2027/rules">赛程安排</a><a href="/register/team">前往主办方报名页</a><a href="/official">赛事官网及报名入口</a><a href="http://example.com/insecure">去报名</a>');
  assert.deepEqual(check(html,url,edition).links.map(link=>link.kind),['schedule','registration','organizer']);
});

test('matches the exact contest in signed-up rules and reads its time before the closing label',()=>{
  const event={...edition,title:'首届“官鸥黑客松”巅峰赛暨 OPC 年度盛典（500万订单池｜14.2万奖金）',
    start:'2026-12-27',end:'2026-12-29'};
  const html=page('<p>队伍负责人及协议确认，2026 年 12 月 18 日 23:59 报名截止后正式锁定团队成员名单。</p>',
    '官鸥黑客松巅峰赛暨 OPC 年度盛典参赛协议');
  assert.equal(check(html,url,event).proof?.deadline,'2026-12-18');
  assert.equal(check(html.replace('报名截止','作品提交截止'),url,event).proof,undefined);
});
