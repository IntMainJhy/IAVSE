import test from 'node:test';
import assert from 'node:assert/strict';
import {extraSources, extraHosts} from '../src/lib/competitions/extra.mjs';
import seeds from '../src/lib/competitions/extra-seed.json' with {type:'json'};
import {createFeedReader} from '../src/lib/competitions/sync.mjs';
import {normalizeRecord} from '../src/lib/competitions/records.mjs';

async function parse(id, fixture) {
  const source = extraSources.find(s => s.id === id);
  const get = createFeedReader(extraHosts, async url => {
    assert.equal(url.protocol,'https:');
    return new Response(typeof fixture === 'string' ? fixture : JSON.stringify(fixture));
  });
  return source.load(get);
}

test('Rainng adds Luogu and LeetCode without re-importing existing judges or inferring registration dates', async () => {
  const from = Date.parse('2027-01-02T14:30:00Z') / 1000;
  const e = {oj:'LeetCode', name:'Biweekly Contest 199', link:'https://leetcode.com/contest/biweekly-contest-199',
    status:'Register', startTimeStamp:from, endTimeStamp:from+5400};
  const rows = await parse('rainng', [e, {...e,oj:'LuoGu',status:'Running',name:'跨年赛',link:'https://www.luogu.com.cn/contest/12'},
    {...e,oj:'AtCoder',link:'https://atcoder.jp/contests/abc123'}, {...e,link:'https://example.org/contest/weekly-contest-999'},
    {...e,status:'Finished'}, {...e,endTimeStamp:from}, {...e,startTimeStamp:null}]);
  assert.equal(rows.length,2);
  assert.equal(rows[0].title,'力扣第 199 场双周赛');
  assert.equal(rows[1].country,'中国');
  for (const row of rows) {
    assert.deepEqual([row.start,row.end,row.deadline],['2027-01-02','2027-01-03','']);
    assert.match(row.summary,/22:30.*数据来源http:\/\/algcontest\.rainng\.com\//);
  }
});

test('Domestic cards exclude promotions and unverified deadlines', async () => {
  const card = {country:'cn',name:'智能体挑战赛',url:'https://contest.example/ai',lifecycle:'recruiting',
    confidence:'high',mode:'online',start:'2027-01-10T18:00:00Z',end:'2027-01-15T23:59',
    deadline:'2027-01-14',deadline_kind:'submission',register_verified:true};
  const rows = await parse('hackathon-cn',{events:[card,
    {...card,url:'https://contest.example/2',name:'AI 黑客松',registration_deadline:'2027-01-05'},
    {...card,url:'https://contest.example/3',deadline_kind:'registration',register_verified:null},
    {...card,url:'https://contest.example/4',deadline_kind:'registration'},
    {...card,country:'overseas'}, {...card,confidence:'medium'},
    {...card,name:'AI 交流会'}, {...card,lifecycle:'ended'}, {...card,url:'http://unsafe.example/'},
    {...card,end:'2027-01-08'}, {...card,start:'2027-02-29'}]});
  assert.deepEqual(rows.map(row => row.deadline),['','2027-01-05','','2027-01-14']);
  assert.deepEqual([rows[0].start,rows[0].end,rows[1].kind],['2027-01-11','2027-01-15','hackathon']);
});

test('Only a corroborated registration midnight is attributed to the previous calendar day', async () => {
  const card = {country:'cn',name:'线上创意大赛',url:'https://contest.example/',lifecycle:'recruiting',
    confidence:'high',start:'2028-01-03',end:'2028-01-09',deadline_kind:'registration',deadline:'2027-12-31',
    registration_deadline:'2028-01-01T00:00+08:00'};
  const rows = await parse('hackathon-cn',{events:[
    card, {...card,registration_deadline:'2027-12-31T16:00:00Z'},
    {...card,registration_deadline:'2027-12-31T24:00+08:00'},
    {...card,registration_deadline:'2028-01-01T00:01+08:00'},
    {...card,deadline_kind:'submission'}, {...card,deadline:null}, {...card,registration_deadline:'2028-01-01'}
  ]});
  assert.deepEqual(rows.map(r => r.deadline),[
    '2027-12-31','2027-12-31','2027-12-31','2028-01-01','2028-01-01','2028-01-01','2028-01-01'
  ]);
});

test('Signup links are direct HTTPS platform URLs and teams use explicit, bounded sizes', async () => {
  const card = {country:'cn',name:'机器人大赛',organizer:'机器人社区',url:'https://contest.example/robot',
    lifecycle:'recruiting',confidence:'high',start:'2028-01-03',register_kind:'signup',
    register_url:'https://modelscope.cn/events/123',eligibility:{team:'3–5 人/队 · 预计 200–250 队'}};
  const rows = await parse('hackathon-cn',{events:[
    card, {...card,register_url:'https://tianchi.aliyun.com/competition/entrance/123',eligibility:{team:'每队 4 人'}},
    {...card,register_url:'http://modelscope.cn/events/123',eligibility:{team:'1-4 人'}},
    {...card,register_url:'https://modelscope.cn/events/123?redirect=other',eligibility:{team:'3–13 人'}},
    {...card,register_url:'https://modelscope.cn.example.org/events/123',eligibility:{team:'20–25 人'}},
    {...card,register_verified:false,eligibility:{team:'每队上限 6 人'}},
    {...card,register_kind:'official_info',eligibility:{team:'6 至 2 人'}}
  ]});
  assert.equal(rows[0].entry,card.register_url);
  assert.match(rows[0].summary,/机器人社区.*3–5 人/);
  assert.deepEqual([rows[0].teamMin,rows[0].teamMax],[3,5]);
  assert.equal(rows[1].entry,'https://tianchi.aliyun.com/competition/entrance/123');
  assert.deepEqual([rows[1].teamMin,rows[1].teamMax],[4,4]);
  assert.ok(rows.slice(2).every(e => !e.entry && !e.teamMin && !e.teamMax));
});

test('Bay Area schedule notes distinguish registration periods from contest dates and submissions', async () => {
  const race = {kind:'race',title:'湾区 AI 应用赛',status:'open',link:'https://example.org/race',city:'中国香港',
    start:'2090-01-01',deadline:'2090-01-12',note:'报名 2090.01.01-2090.01.12；评审另行通知。'};
  const rows = await parse('wqai',[race,
    {...race,city:'广东深圳',note:'投稿截止 2090-01-12',intro:'2090年1月12日截止报名',link:'https://example.org/2'},
    {...race,city:'广州',note:'报名截止时间：2090 年 1 月 12 日',link:'https://example.org/3'},
    {...race,status:'closed'}, {...race,city:'新加坡'}, {...race,kind:'meetup'}, {...race,note:'历届档案'}]);
  assert.deepEqual(rows.map(row => [row.region,row.start,row.deadline]),[
    ['香港','','2090-01-12'],['深圳','2090-01-01',''],['广州','2090-01-01','2090-01-12']
  ]);
  assert.deepEqual(rows.map(row=>row.registrationStart),['2090-01-01','','']);
});

test('Online races have no inferred home country and can describe team sizes and organizers', async () => {
  const race = {kind:'race',title:'AI 黑客松',city:'线上',status:'open',link:'https://example.org/online',
    org:'开发者社区',team:'2 至 12 人组队',place:'线上（不限地域）',start:'2090-01-20',end:'2090-01-22',
    intro:'报名期为 2090 年 1 月 1 日至 2090 年 1 月 18 日。',deadline:'2090-01-18'};
  const rows = await parse('wqai',[race, {...race,place:'线上 + 深圳线下决赛'}, {...race,city:'线上预赛'},
    {...race,city:'',place:'待定'}, {...race,note:'历届档案'}]);
  assert.equal(rows.length,1);
  const [row] = rows;
  assert.deepEqual([row.mode,row.country,row.region,row.kind],['online','','','hackathon']);
  assert.deepEqual([row.teamMin,row.teamMax,row.deadline,row.start],[2,12,'2090-01-18','2090-01-20']);
  assert.match(row.summary,/开发者社区/);
});

test('Find Events reads only the hackathon calendar, unfolds text and handles exclusive end dates and duplicates', async () => {
  const block = ['BEGIN:VEVENT','SUMMARY:Robot','  Hackathon','LOCATION:Shanghai\\, China',
    'DTSTART;VALUE=DATE:20900110','DTEND;VALUE=DATE:20900113','URL:https://lu.ma/robot','END:VEVENT'].join('\r\n');
  const timed = ['BEGIN:VEVENT','SUMMARY:AI','DTSTART:20900110T173000Z','DTEND:20900110T190000Z',
    'URL:https://example.org/ai','END:VEVENT'].join('\r\n');
  const ics = ['BEGIN:VCALENDAR','X-WR-CALNAME:Find Events · Hackathons',block,block.replace('lu.ma','luma.com'),
    timed, timed.replace('SUMMARY:AI','STATUS:CANCELLED').replace('/ai','/other'),
    block.replaceAll('2090','2001').replace('/robot','/archive'), 'END:VCALENDAR'].join('\r\n');
  const rows = await parse('findevents',ics);
  assert.equal(rows.length,2);
  assert.deepEqual([rows[0].title,rows[0].country,rows[0].region,rows[0].url],['Robot Hackathon','中国','上海','https://luma.com/robot']);
  assert.deepEqual([rows[0].start,rows[0].end,rows[0].deadline],['2090-01-10','2090-01-12','']);
  assert.deepEqual([rows[1].start,rows[1].end,rows[1].mode],['2090-01-11','2090-01-11','unknown']);
  await assert.rejects(parse('findevents',ics.replace('Hackathons','Conferences')));
});

test('Extra seeds have verified sources, distinct HTTPS links and at least one date', () => {
  assert.deepEqual(new Set(seeds.map(e => e.sourceId)),new Set(extraSources.map(s => s.id)));
  const rows = seeds.map(e => normalizeRecord(e,e.sourceId));
  assert.ok(rows.every(e => e && (e.start || e.deadline)));
  assert.equal(new Set(rows.map(e => e.id)).size,rows.length);
});
