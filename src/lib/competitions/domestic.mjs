import {DomUtils,parseDocument} from 'htmlparser2';
import {todayInChina,validDay} from './model.mjs';

const ddl = 'https://nemoyuzx-byte.github.io/contest-ddl/';
const aicomp = 'https://www.aicomp.cn/';
const nscscc = 'https://www.nscscc.com/';
export const domesticHosts = [ddl,aicomp,nscscc].map(url => new URL(url).hostname);
const base = {country:'中国',region:'',mode:'unknown',start:'',end:'',deadline:''};
const text = node => node ? DomUtils.textContent(node).replace(/\s+/g,' ').trim() : '';

// https://github.com/nemoyuzx-byte/contest-ddl documents the static API.
// Only use event facts. Do not request upstream listings, descriptions or files.
function civilDay(value) {
  if (validDay(value)) return value;
  if (typeof value !== 'string' || !validDay(value.slice(0,10)) ||
      !/^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\+08:00$/.test(value.slice(10))) return '';
  return value.slice(0,10);
}

async function contestDdl(get) {
  const data = JSON.parse(await get(ddl + 'data/competitions.json'));
  if (data.timezone !== 'Asia/Shanghai' || !Array.isArray(data.items)) throw Error('Invalid Contest DDL feed');
  const rows = [];
  for (const e of data.items) {
    if (e?.event_type !== 'competition' || e.region !== 'china' || e.stale || e.archived ||
        !['registration_open','registration_closed','ongoing','upcoming'].includes(e.status) ||
        !/^https:\/\//.test(e.official_url) || typeof e.name !== 'string') continue;
    const title = e.name.replace(/^【[^】]*(?:截止|报名|开考|倒计时)[^】]*】\s*/,'').trim();
    // This feed also marks exams, promotional offers and school check-ins
    // as competitions. Only retain actual contest and track announcements.
    if (!/大赛|竞赛|挑战赛|联赛|锦标赛|比赛|赛项|赛道|黑客松|hackathon/i.test(title) ||
        /结果公布|获奖公示|获奖名单|校内登记|考点预报名|资料包|备赛培训|评审安排/.test(title)) continue;
    // submission_deadline and primary_deadline are not registration dates.
    const deadline = civilDay(e.registration_deadline), start = civilDay(e.competition_start), end = civilDay(e.competition_end);
    if ((!deadline && !start) || (end && (start > end || deadline > end))) continue;
    const organizer = typeof e.organizer === 'string' ? e.organizer.trim().slice(0,100) : '';
    rows.push({...base,title,url:e.official_url,kind:/黑客松|hackathon/i.test(title)?'hackathon':
      /程序设计|算法编程/.test(title)?'programming':/全国|中国大学生/.test(title)?'national':'platform',
      start,end,deadline,registrationStart:civilDay(e.registration_start),
      summary:(organizer ? organizer + '。' : '') + '赛程来自 Contest DDL，具体场次和报名要求见赛事公告。'});
  }
  return rows;
}

const field = (node,name) => text(node.children.find(e => e.name === name));
function rssItems(xml,origin) {
  const page = parseDocument(xml,{xmlMode:true});
  const channel = DomUtils.getElementsByTagName('channel',page)[0];
  if (!channel || field(channel,'link').replace(/\/?$/,'/') !== origin ||
      !/<\/channel>\s*<\/rss>\s*$/.test(xml)) throw Error('Invalid competition RSS');
  return channel.children.filter(e => e.name === 'item');
}

function date(year,month,day) {
  const value = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  return validDay(value) ? value : '';
}

function noticeSchedule(content) {
  const body = text(parseDocument(content)).replace(/\s/g,'');
  const registration = /报名截止(?:日期|时间)?[：:为](20\d\d)年(\d{1,2})月(\d{1,2})日/.exec(body);
  const deadline = registration ? date(registration[1],registration[2],registration[3]) : '';
  const match = /(?:比赛时间[：:]|决定于)(?:(20\d\d)年)?(\d{1,2})月(\d{1,2})(?:日?[至—–-](?:([0-9]{1,2})月)?(\d{1,2}))?日/.exec(body);
  if (!match) return {deadline};
  const [,year,month,from,endMonth,to] = match;
  // A shortened range must have its first day independently dated in the
  // timetable. Never infer a year from the RSS publication date.
  const full = year || body.match(new RegExp('(20\\d\\d)年' + month + '月' + from + '日'))?.[1];
  const start = date(full,month,from), end = date(full,endMonth || month,to || from);
  return start && end >= start ? {start,end,deadline} : {deadline};
}

// The national and track channels overlap. Use the original notice URL once.
async function aiNotices(get) {
  const notices = await Promise.all([1,3].map(async n =>
    rssItems(await get(aicomp + 'notice/notice-' + n + '/feed'),aicomp)));
  const events = new Map();
  const cutoff = todayInChina(Date.now() - 30 * 86400000);
  for (const item of notices.flat()) {
    const url = field(item,'link');
    if (!/^https:\/\/www\.aicomp\.cn\/notice\/(?:notice-\d+\/)?\d+\.html$/.test(url)) continue;
    const heading = field(item,'title');
    const title = /^关于(?:举办|开展)(.+(?:大赛|挑战赛|竞赛).*?)的通知$/.exec(heading)?.[1];
    if (!title || /培训|会议|说明会|获奖|颁奖|公示|研讨会/.test(title)) continue;
    const dates = noticeSchedule(field(item,'content:encoded'));
    const posted = Date.parse(field(item,'pubDate'));
    if ((dates.end || dates.deadline || (Number.isFinite(posted) ? todayInChina(posted) : '')) < cutoff) continue;
    events.set(url,{...base,...dates,title,url,kind:'innovation',mode:/线上赛/.test(title) ? 'online' : 'unknown',
      summary:/决赛/.test(title) ? '全球校园人工智能算法精英大赛决赛通知。限晋级选手参加，场次与报到安排见通知。'
        : '全球校园人工智能算法精英大赛办赛通知，报名条件与具体赛程见组委会公告。'});
  }
  return [...events.values()];
}

// The CPU design competition publishes a public WordPress RSS channel.
// Keep a registration notice archived as soon as final results are posted.
async function cpuDesign(get) {
  const xml = await get(nscscc + '?feed=rss2');
  const events = new Map(), finished = new Set();
  for (const item of rssItems(xml,nscscc)) {
    const heading = field(item,'title'), url = field(item,'link');
    if (!/^https:\/\/www\.nscscc\.com\/\?p=\d+$/.test(url) || !/龙芯杯|NSCSCC/i.test(heading)) continue;
    const year = heading.match(/20\d\d/)?.[0];
    if (!year) continue;
    if (/决赛获奖名单|决赛获奖公告/.test(heading)) finished.add(year);
    if (!/开始报名|报名启动|报名通知|开放报名/.test(heading)) continue;
    events.set(year,{...base,title:year + ' 年全国大学生计算机系统能力大赛 CPU 设计赛（龙芯杯）',
      url,kind:'national',summary:'NSCSCC 组委会发布的报名通知。组别、参赛资格和赛程见当届章程。'});
  }
  return [...events].map(([year,event]) => ({...event,isArchive:finished.has(year)}));
}

export const domesticSources = [
  {id:'contest-ddl',name:'Contest DDL 高校工科竞赛',url:ddl,load:contestDdl},
  {id:'aicomp',name:'全球校园人工智能算法精英大赛',url:aicomp,load:aiNotices,allowEmpty:true},
  {id:'nscscc',name:'NSCSCC 龙芯杯',url:nscscc,load:cpuDesign,allowEmpty:true}
];
