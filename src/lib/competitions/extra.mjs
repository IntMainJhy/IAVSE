import {calendarDate} from './global.mjs';
import {dayAfter, todayInChina, validDay} from './model.mjs';

const feeds = {
  rainng:'https://algcontest.rainng.com/contests',
  domestic:'https://xn--ubtw9y6z8b.com/api/card-events.json',
  bay:'https://wqai.ltd/kb/races.json',
  international:'https://findevents.here/api/public/calendar.ics?kind=hackathon'
};
export const extraHosts = Object.values(feeds).map(url => new URL(url).hostname);

// https://www.rainng.com/alg-contest-info/ permits reuse with this attribution.
// Codeforces, AtCoder and Nowcoder already have direct adapters.
async function rainng(get) {
  const rows = [];
  for (const e of JSON.parse(await get(feeds.rainng))) {
    if (!['Register','Running'].includes(e?.status) || !e.name) continue;
    const luogu = e.oj === 'LuoGu' && /^https:\/\/www\.luogu\.com\.cn\/contest\/\d+$/.test(e.link);
    const leetcode = e.oj === 'LeetCode' && /^https:\/\/leetcode\.com\/contest\/(bi)?weekly-contest-(\d+)\/?$/.exec(e.link);
    if (!luogu && !leetcode) continue;
    const {startTimeStamp:from, endTimeStamp:to} = e;
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to <= from ||
        from * 1000 < Date.UTC(2000,0,1) || to * 1000 >= Date.UTC(2100,0,1)) continue;
    const time = new Date(from * 1000 + 8 * 3600000).toISOString().slice(11,16);
    rows.push({
      title:luogu ? e.name : '力扣第 ' + leetcode[2] + ' 场' + (leetcode[1] ? '双周赛' : '周赛'),
      url:e.link, kind:'programming', country:luogu ? '中国' : '', region:'', mode:'online',
      start:todayInChina(from * 1000), end:todayInChina(to * 1000), deadline:'',
      summary:(luogu ? '洛谷' : 'LeetCode') + '，北京时间 ' + time + ' 开赛。数据来源http://algcontest.rainng.com/'
    });
  }
  return rows;
}

const hackathon = /黑客松|黑客马拉松|创科马拉松|hackathon|wakeathon|techathon|game jam/i;
const archiveFrom = () => todayInChina(Date.now() - 30 * 86400000);
// Link to the organizer for cross-source URL deduplication. Never fetch this URL.
function eventUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return '';
  return value.replace(/^https:\/\/lu\.ma\//,'https://luma.com/');
}

function chinaDay(value) {
  if (validDay(value)) return value;
  if (typeof value !== 'string' || !validDay(value.slice(0,10)) ||
      !/^.{10}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(value)) return '';
  if (!/(Z|[+-]\d\d:\d\d)$/.test(value)) return value.slice(0,10);
  return Number.isFinite(Date.parse(value)) ? todayInChina(Date.parse(value)) : '';
}

function registrationDay(e) {
  const typed = e.deadline_kind === 'registration';
  const value = e.registration_deadline || (typed && e.register_verified === true && e.deadline);
  if (typeof value !== 'string') return '';
  // A written 24:00 belongs to the stated day. For a normalized midnight
  // instant require corroboration from the feed's registration calendar day.
  if (validDay(value.slice(0,10)) && /^.{10}T24:00(?::00(?:\.0+)?)?(?:\+08:00)?$/.test(value)) return value.slice(0,10);
  const day = chinaDay(value);
  if (typed && validDay(e.deadline) && dayAfter(e.deadline) === day && value.includes('T')) {
    const stamp = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + '+08:00');
    if ((stamp + 8 * 3600000) % 86400000 === 0) return e.deadline;
  }
  return day;
}

function signupLink(e) {
  // A registration URL may instead be a form, a short link or a copy of
  // the listing. Only pass through direct event pages on known platforms.
  if (e.register_kind !== 'signup' || e.register_verified === false || e.register_url === e.url) return {};
  const entry = e.register_url;
  return typeof entry === 'string' &&
    /^https:\/\/(?:modelscope\.cn\/events\/\d+|tianchi\.aliyun\.com\/competition\/entrance\/\d+(?:\/introduction)?)\/?$/.test(entry)
    ? {entry} : {};
}

function contestDetails(organizer, team, fallback) {
  const org = typeof organizer === 'string' ? organizer.replace(/\s+/g,' ').trim().slice(0,120) : '';
  const text = typeof team === 'string' ? team.normalize('NFKC') : '';
  const range = /(?<!\d)(\d{1,2})\s*[-~–—至]\s*(\d{1,2})\s*人/.exec(text);
  const fixed = /(?:每队|每组)\s*(\d{1,2})\s*人(?!以上|以下|以内|至)/.exec(text);
  const min = Number(range?.[1] || fixed?.[1]), max = Number(range?.[2] || fixed?.[1]);
  const details = {};
  if (min >= 2 && min <= max && max <= 12) {
    details.teamMin = min;
    details.teamMax = max;
  }
  const size = details.teamMin ? '每队 ' + (min === max ? min : min + '–' + max) + ' 人。' : '';
  details.summary = (org ? org + '。' : '') + size + fallback;
  return details;
}

// 黑客松.com publishes a machine-readable card feed. Its generic deadline
// may also mean project submission, rolling admission or a call for projects.
async function domestic(get) {
  const {events} = JSON.parse(await get(feeds.domestic));
  const rows = [];
  for (const e of events) {
    if (e?.country !== 'cn' || e.confidence !== 'high' || !['recruiting','ongoing'].includes(e.lifecycle)) continue;
    const title = e.name;
    // A form alone doesn't establish who receives the registration.
    const url = /^https:\/\/www\.feishu\.cn\/share\/base\/form\//.test(e.url) && /^hk-[\w-]+$/.test(e.id)
      ? 'https://xn--ubtw9y6z8b.com/e/' + e.id : eventUrl(e.url);
    if (!title || !url || (!hackathon.test(title) && !/大赛|竞赛|挑战赛|锦标赛|联赛|比赛/.test(title))) continue;
    const start = chinaDay(e.start), end = chinaDay(e.end);
    const deadline = registrationDay(e);
    if ((!start && !deadline) || (end && (start > end || deadline > end))) continue;
    rows.push({
      title, url, kind:hackathon.test(title) ? 'hackathon' : 'platform',
      country:'中国', region:e.city || '', mode:e.mode || 'unknown', start, end, deadline,
      ...signupLink(e),
      ...contestDetails(e.organizer, e.eligibility?.team, '参赛条件和具体时间见主办方公告。')
    });
  }
  return rows;
}

// The Bay Area calendar also lists overseas and cross-regional events.
// Only label a race domestic when its city is in the Greater Bay Area.
const bayRegion = /^(?:广东省?)?(香港|澳门|广州|深圳|珠海|佛山|惠州|东莞|中山|江门|肇庆)/;
function registrationDates(e) {
  // The index mixes submission deadlines with registration deadlines, and
  // sometimes puts the beginning of registration in the start field.
  // Require a full registration range in an intro. A lone cutoff in the
  // intro sometimes refers to team formation or a proposal deadline.
  const dates = value => String(value || '').replace(/\s/g,'')
    .replace(/报名截止(?:时间|日期)?[：:]?/g,'报名截止')
    .replace(/(20\d\d)[年.-](\d{1,2})[月.-](\d{1,2})日?/g,
      (_,y,m,d) => [y,m.padStart(2,'0'),d.padStart(2,'0')].join('-'));
  const text = dates(e.note);
  const ranges = [...(text + '。' + dates(e.intro)).matchAll(/报名(?:期|时间)?(?:为|[：:])?(20\d\d-\d\d-\d\d)[至~—–-](20\d\d-\d\d-\d\d)/g)]
    .filter(m => validDay(m[1]) && validDay(m[2]) && m[1] <= m[2]);
  const signup = ranges.some(m => m[1] === e.start) || text.includes(e.start + '启动报名');
  const deadline = validDay(e.deadline) && (ranges.some(m => m[2] === e.deadline) ||
    text.includes(e.deadline + '截止报名') || text.includes('报名截止' + e.deadline));
  const matching=ranges.filter(m=>m[2]===e.deadline);
  const registrationStart=matching.length===1?matching[0][1]:'';
  return {start:!signup && validDay(e.start) ? e.start : '', deadline:deadline ? e.deadline : '', registrationStart};
}

async function bay(get) {
  const rows = [];
  const cutoff = archiveFrom();
  for (const e of JSON.parse(await get(feeds.bay))) {
    if (e?.kind !== 'race' || !e.title || !['open','in_progress'].includes(e.status) || /历届档案/.test(e.note)) continue;
    const region = String(e.city || '').replace(/^中国/,'').match(bayRegion)?.[1] ||
      (/^广东省?$/.test(e.city) ? '广东' : '');
    const online = /^(线上|在线|online)$/i.test(e.city) && !/线下|混合|线上\s*[+＋]/.test(e.place);
    const url = eventUrl(e.link);
    if ((!region && !online) || !url) continue;
    const {start,deadline,registrationStart} = registrationDates(e);
    const end = validDay(e.end) ? e.end : '';
    // An open submission period can establish recency without supplying a signup deadline.
    const recent = end || (e.status === 'open' && validDay(e.deadline) && e.deadline) || deadline || start;
    if (recent < cutoff || (!start && !deadline) || (end && (start > end || deadline > end))) continue;
    rows.push({
      title:e.title, url, kind:hackathon.test(e.title) ? 'hackathon' : 'innovation',
      country:region ? '中国' : '', region, mode:online ? 'online' : 'unknown', start, end, deadline, registrationStart,
      ...contestDetails(e.org, e.team, '报名、作品提交和评审安排见主办方公告。')
    });
  }
  return rows;
}

const countries = new Map([['USA','美国'],['Taiwan','中国'],['Hong Kong','中国'],['Macao','中国']]);
const cities = new Map([['Shanghai','上海'],['Hangzhou','杭州'],['Wuhan','武汉'],['Chengdu','成都'],
  ['Beijing','北京'],['Shenzhen','深圳'],['Guangzhou','广州'],['Taiwan','台湾'],['Hong Kong','香港'],['Macao','澳门']]);
const en = new Intl.DisplayNames('en',{type:'region'}), zh = new Intl.DisplayNames('zh-CN',{type:'region'});
for (const code of 'CN KR IN TT GB PL IT ES DE ID MX ZA US UG ET EE ZM AR BD TH CZ CA BR AU FR AT CO SG PH NL IE CH VN JP'.split(' ')) {
  countries.set(en.of(code),zh.of(code));
}

// https://findevents.here/zh/subscribe publishes a dedicated hackathon
// calendar. A missing LOCATION can also mean hybrid. It is not proof of online participation.
async function international(get) {
  const ics = (await get(feeds.international)).replace(/\r?\n[ \t]/g,'');
  if (!/^X-WR-CALNAME:Find Events · Hackathons\r?$/m.test(ics) || !ics.trimEnd().endsWith('END:VCALENDAR')) {
    throw Error('Invalid Find Events calendar');
  }
  const rows = new Map(), cutoff = archiveFrom();
  for (const block of ics.split('BEGIN:VEVENT').slice(1)) {
    const event = Object.create(null);
    for (const line of block.split(/\r?\n/)) {
      if (line === 'END:VEVENT') break;
      const m = /^(SUMMARY|URL|LOCATION|STATUS|DTSTART|DTEND)(?:;VALUE=DATE)?:(.*)$/.exec(line);
      if (m) event[m[1]] = m[2].replace(/\\([,;\\])/g,'$1');
    }
    const {SUMMARY:title, LOCATION:place = '', DTSTART, DTEND} = event;
    const url = eventUrl(event.URL);
    if (!url || !title || event.STATUS === 'CANCELLED') continue;
    const from = calendarDate(DTSTART), to = calendarDate(DTEND,true);
    if (!from || !to || to < from || to < cutoff) continue;
    const parts = place.split(', '), country = countries.get(parts.at(-1)) || '';
    const online = /^online$/i.test(place);
    const city = online ? '' : country ? parts.slice(0,-1).join(', ') : place;
    const region = country === '中国' ? cities.get(city || place) || city : city;
    const start = from.slice(0,10), end = to.slice(0,10);
    if (rows.has(url) && rows.get(url).start >= start) continue;
    rows.set(url,{
      title, url, kind:'hackathon', country, region, mode:online ? 'online' : 'unknown',
      start, end, deadline:'',
      summary:'Find Events 收录的黑客松。报名方式及参赛地点见主办方页面。'
    });
  }
  return [...rows.values()];
}

export const extraSources = [
  {id:'rainng', name:'雨凝算法竞赛（洛谷 / 力扣）', url:'https://www.rainng.com/alg-contest-info/', load:rainng},
  {id:'hackathon-cn', name:'黑客松.com 国内赛事', url:'https://xn--ubtw9y6z8b.com/', load:domestic},
  {id:'wqai', name:'湾区 AI 日历', url:'https://wqai.ltd/calendar/race/index.html', load:bay},
  {id:'findevents', name:'Find Events 黑客松', url:'https://findevents.here/zh/hackathons', load:international}
];
