import {DomUtils, parseDocument} from 'htmlparser2';
import {todayInChina, validDay} from './model.mjs';

const names = new Intl.DisplayNames('zh-CN', {type:'region', fallback:'none'});
function country(code) {
  if (typeof code !== 'string' || !/^[A-Z]{2}$/.test(code)) return '';
  return ['HK','MO','TW'].includes(code) ? '中国' : names.of(code) || '';
}

// A date alone is already the organizer's calendar day. Convert instants only
// when the feed also supplies the organizer's time zone.
function localDate(value, zone) {
  if (typeof value !== 'string' || !validDay(value.slice(0,10))) return '';
  if (validDay(value)) return value;
  if (value[10] !== 'T' || !Number.isFinite(Date.parse(value))) return '';
  if (!zone) return value.slice(0,10);
  try {
    return new Intl.DateTimeFormat('sv-SE', {timeZone:zone}).format(new Date(value));
  } catch { return ''; }
}

// https://hackalendar.com/api — retain the event link, not the description or images.
async function hackalendar(get) {
  const {data} = JSON.parse(await get('https://hackalendar.com/api/events'));
  const modes = {in_person:'offline', online:'online', hybrid:'hybrid'};
  return data.filter(e=>e?.name && /^https:\/\/hackalendar\.com\/e\/[\w-]+\/?$/.test(e.url))
    .map(e=>({
      title:e.name, url:e.url, kind:'hackathon', mode:modes[e.mode] || 'unknown',
      country:country(e.countryCode), region:e.cityLabel || '',
      start:localDate(e.startAt,e.timezone), end:localDate(e.endAt,e.timezone),
      deadline:localDate(e.registrationDeadline,e.timezone),
      summary:e.organizer ? '由 '+e.organizer+' 举办的黑客松。' : 'Hackalendar 收录的黑客松活动。'
    })).filter(e=>e.start);
}

// https://hackathons.hackclub.com/data/ requires this exact linked source name.
async function hackClub(get) {
  const events = JSON.parse(await get('https://hackathons.hackclub.com/api/events/upcoming/'));
  return events.filter(e=>e?.name && /^https:\/\//.test(e.website)).map(e=>({
    title:e.name, url:e.website, kind:'hackathon',
    mode:e.hybrid ? 'hybrid' : e.virtual ? 'online' : e.virtual===false ? 'offline' : 'unknown',
    country:country(e.countryCode), region:e.city || e.state || '',
    start:localDate(e.start), end:localDate(e.end), deadline:'',
    summary:'面向中学生的黑客松。日期按 Hack Club 公布的 UTC 时间列出。'
  })).filter(e=>e.start);
}

// AIEventNow publishes a subscription calendar. Its /llms.txt asks citations
// to point to the individual /e/ pages. Use descriptions for filtering only.
export function calendarDate(value, end=false) {
  const parts = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(value);
  if (!parts) return '';
  const [,year,month,day,h,m,s,utc] = parts;
  const date = [year,month,day].join('-');
  if (!validDay(date)) return '';
  // An all-day DTEND is exclusive in iCalendar.
  if (!h) return end ? new Date(Date.parse(date)-86400000).toISOString().slice(0,10) : date;
  const stamp = Date.parse(date+'T'+[h,m,s].join(':')+(utc || '+08:00'));
  if (!Number.isFinite(stamp)) return '';
  return new Date(stamp+8*3600000).toISOString().slice(0,16);
}

// The subscription includes occasional overseas events. Don't label every
// Chinese-language location as a domestic city.
const chinaCities = new Set('北京 上海 广州 深圳 杭州 香港 澳门 台北 重庆 成都 武汉 南京 苏州 长沙 西安 东莞 厦门 珠海 大连 合肥 青岛 天津 福州 济南 宁波 无锡 昆明 郑州 佛山 沈阳 南昌 南宁 哈尔滨 长春 海口 三亚 大理 大理白族自治州'.split(' '));
const abroad = new Map([['吉隆坡','马来西亚'],['新加坡','新加坡'],['东京','日本'],['首尔','韩国'],['曼谷','泰国']]);
async function aiEvents(get) {
  const ics = await get('https://aieventnow.com/events.ics');
  const rows=[];
  let event;
  for (const line of ics.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)) {
    if (line==='BEGIN:VEVENT') event=Object.create(null);
    if (!event) continue;
    if (line!=='END:VEVENT') {
      const field=/^(SUMMARY|LOCATION|DTSTART|DTEND|URL|DESCRIPTION|STATUS)(?:;VALUE=DATE|;TZID=Asia\/Shanghai)?:(.*)$/.exec(line);
      if (field) event[field[1]]=field[2].replace(/\\([,;\\])/g,'$1');
      continue;
    }
    const {SUMMARY:title,LOCATION:place='',URL:url,DESCRIPTION:info='',STATUS,DTSTART,DTEND}=event;
    event=null;
    if (!title || STATUS==='CANCELLED' || !/^https:\/\/aieventnow\.com\/e\/[\w-]+\/?$/.test(url)) continue;
    if (!/黑客松|黑客马拉松|hackathon/i.test(title) &&
        !/(?:举办|主办|组织)的.{0,32}(?:黑客松|hackathon)/i.test(info)) continue;
    if (/预告|观众招募|分享会|晚会|颁奖|night party/i.test(title)) continue;
    const from=calendarDate(DTSTART), to=calendarDate(DTEND,true);
    if (!from || (DTEND && (!to || to<from))) continue;
    const start=from.slice(0,10), end=to.slice(0,10);
    const online=/^(线上|在线|online)$/i.test(place), region=online ? '' : place.split('·')[0].trim();
    const mode=online ? 'online' : region ? 'offline' : 'unknown';
    const time=from.includes('T') ? '北京时间 '+from.slice(11)+' 开始。' : '';
    // Include short organizer names in search, without mirroring the feed description.
    const hosts=info.match(/^([^，。！？\n]{2,60}?)(?:联合)?(?:主办|举办|组织)的.{0,32}(?:黑客松|hackathon)/i)?.[1];
    rows.push({title,url,kind:'hackathon',mode,region,start,end,deadline:'',
      country:chinaCities.has(region) ? '中国' : abroad.get(region) || '',
      summary:(online ? '线上黑客松。' : region ? region+'线下黑客松。' : '黑客松活动。')+time+(hosts?'主办方为'+hosts+'。':'')});
  }
  return rows;
}

function programming(title,url,stamp,seconds) {
  if (!title || !Number.isFinite(stamp) || !Number.isSafeInteger(seconds) || seconds<=0) return null;
  const finish=stamp+seconds*1000;
  if (stamp<0 || finish>=Date.UTC(2100,0,1)) return null;
  const time=new Date(stamp+8*3600000).toISOString().slice(11,16);
  return {title,url,kind:'programming',country:'',region:'',mode:'online',
    start:todayInChina(stamp),end:todayInChina(finish),deadline:'',
    summary:'北京时间 '+time+' 开赛，赛程 '+seconds/60+' 分钟。'};
}

async function codeforces(get) {
  const {status,result}=JSON.parse(await get('https://codeforces.com/api/contest.list?gym=false'));
  if (status!=='OK' || !Array.isArray(result)) throw Error('Codeforces 赛程不可用');
  return result.filter(e=>['BEFORE','CODING'].includes(e?.phase) &&
    Number.isSafeInteger(e.id) && e.id>0 && Number.isSafeInteger(e.startTimeSeconds))
    .map(e=>programming(e.name,'https://codeforces.com/contest/'+e.id,
      e.startTimeSeconds*1000,e.durationSeconds)).filter(Boolean);
}

async function atcoder(get) {
  const page=parseDocument(await get('https://atcoder.jp/contests?lang=en'));
  const rows=[];
  for (const id of ['contest-table-action','contest-table-upcoming']) {
    const table=DomUtils.getElementById(id,page);
    if (!table) continue;
    for (const tr of DomUtils.getElementsByTagName('tr',table)) {
      const cells=DomUtils.getElementsByTagName('td',tr);
      const time=DomUtils.getElementsByTagName('time',tr)[0];
      const link=DomUtils.getElementsByTagName('a',tr).find(a=>/^\/contests\/[\w-]+$/.test(a.attribs.href));
      if (!time || !link || !cells[2]) continue;
      const duration=/^(\d+):([0-5]\d)$/.exec(DomUtils.textContent(cells[2]).trim());
      const date=DomUtils.textContent(time).trim().replace(' ','T').replace(/([+-]\d\d)(\d\d)$/,'$1:$2');
      if (!duration || !validDay(date.slice(0,10)) || !/[+-]\d\d:\d\d$/.test(date)) continue;
      const item=programming(DomUtils.textContent(link).trim(),'https://atcoder.jp'+link.attribs.href,
        Date.parse(date),Number(duration[1])*3600+Number(duration[2])*60);
      if (item) rows.push(item);
    }
  }
  return rows;
}

export const globalSources=[
  {id:'aieventnow', name:'AIEventNow 国内 AI 活动追踪', url:'https://aieventnow.com/type/hackathon/', load:aiEvents},
  {id:'luma', name:'Luma 主办方活动页', url:'https://luma.com/'},
  {id:'hackclub', name:'Hack Club Hackathons', url:'https://hackathons.hackclub.com/', load:hackClub},
  {id:'hackalendar', name:'Hackalendar 黑客松日历', url:'https://hackalendar.com/', load:hackalendar},
  {id:'codeforces', name:'Codeforces 编程竞赛', url:'https://codeforces.com/contests', load:codeforces},
  {id:'atcoder', name:'AtCoder 编程竞赛', url:'https://atcoder.jp/contests?lang=en', load:atcoder}
];
