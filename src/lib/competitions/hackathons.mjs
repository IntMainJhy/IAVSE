import {todayInChina,validDay} from './model.mjs';

const feeds={
  find:'https://hackathon.thenight-watch.com/llms-full.txt',
  gtm:'https://gtmhackathons.com/api/events',
  china:'https://www.hackathonmaxxing.com/china.json',
  singapore:'https://www.hackathonmaxxing.com/singapore.json?kind=hackathon'
};
export const hackathonHosts=[...new Set(Object.values(feeds).map(u=>new URL(u).hostname))];

const domesticCities=new Set('北京 上海 深圳 杭州 广州 成都 台中 香港 澳门 台北 苏州 南京 福州 盐城 张家港 衢州 佛山 青岛 大理 昆明 重庆 武汉 珠海 天津 合肥 西安 长沙 厦门 宁波 东莞 南昌 济南 无锡 郑州 沈阳 大连'.split(' '));
const formats=new Map([['线上','online'],['线下','offline'],['线上+线下','hybrid']]);
const hackathon=/黑客松|创客马拉松|hackathon|buildathon|hack day|techathon|game jam|\w+hacks\b/i;
function publicPage(value){
  if(typeof value!=='string'||!/^https:\/\/[\w.-]+\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(value))return '';
  return value.replace(/^https:\/\/lu\.ma\//,'https://luma.com/');
}

// Use only the public sample linked from /llms.txt. The rest of this calendar
// requires a login. Neither the gated HTML nor any URL in the feed is fetched.
async function findHackathon(get){
  const text=(await get(feeds.find)).replaceAll('\r','');
  const section=text.split(/^## 即将开始或进行中\s*$/m)[1]?.split(/^## /m)[0];
  if(!text.startsWith('# FindHackathon')||section===undefined)throw Error('Invalid FindHackathon digest');
  const rows=[],today=todayInChina();
  for(const block of section.split(/^### /m).slice(1)){
    const title=block.split('\n',1)[0].trim();
    const fields=Object.fromEntries([...block.matchAll(/^- ([^:\n]+): ([^\n]+)$/gm)].map(m=>[m[1],m[2].trim()]));
    const url=publicPage(fields['官方页面']);
    const range=/（(20\d\d-\d\d-\d\d)(?: 至 (20\d\d-\d\d-\d\d))?）$/.exec(fields['时间']);
    if(!title||!url||!range||!/^https:\/\/hackathon\.thenight-watch\.com\/h\/[\w-]+$/.test(fields['页面']))continue;
    const start=range[1],end=range[2]||start;
    if(!validDay(start)||!validDay(end)||start>end||end<today)continue;
    const [format,region='']=(fields['形式']||'').split(' · ');
    const mode=formats.get(format);
    if(!mode||!domesticCities.has(region)&&mode!=='online')continue;
    // This digest sometimes labels an online submission cutoff as registration,
    // and online extensions may lag. Only retain pre-event in-person registration.
    const date=fields['报名截止'];
    const deadline=mode!=='online'&&validDay(date)&&date<start?date:'';
    if(deadline&&deadline<today)continue;
    rows.push({title,url,start,end,deadline,mode,region,country:domesticCities.has(region)?'中国':'',
      kind:hackathon.test(title)?'hackathon':'platform',
      summary:(fields['主办方']?fields['主办方'].slice(0,80)+' 主办。':'')+'FindHackathon 收录，报名与提交安排见主办方页面。'});
  }
  return rows;
}

function instant(value){
  if(typeof value!=='string'||!validDay(value.slice(0,10))||
    !/^.{10}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z$/.test(value))return NaN;
  return Date.parse(value);
}

// GTM publishes UTC instants. The event window is distinct from the type of
// deadline, which is often specifically "submission", even for an open event.
async function gtm(get){
  const {events}=JSON.parse(await get(feeds.gtm));
  if(!Array.isArray(events))throw Error('Invalid GTM events');
  const rows=[],today=todayInChina();
  for(const event of events){
    if(event?.status!=='approved'||event.is_example!==false||event.format!=='online')continue;
    const url=publicPage(event.url),from=instant(event.start_date),to=instant(event.end_date);
    if(!url||!event.name||!(from<=to))continue;
    const start=todayInChina(from),end=todayInChina(to);
    if(end<today)continue;
    const cutoff=instant(event.deadline);
    const deadline=['application','registration_and_submission'].includes(event.deadline_type)&&cutoff<=to?todayInChina(cutoff):'';
    const host=typeof event.organizer==='string'?event.organizer.trim().slice(0,80):'';
    const students=/^students only\b/i.test(event.eligibility||'');
    rows.push({title:event.name,url,kind:'hackathon',mode:'online',start,end,deadline,
      summary:(host?host+' 主办。':'')+(students?'限学生参加。':'')+
        'GTM Hackathons 收录，日期已换算为北京时间。参赛资格与赛题见主办方页面。'});
  }
  return rows;
}

// Attribution terms at /dev: keep the visible source link and use page_url
// for each event. Both these local calendars use UTC+8.
async function regional(get){
  const calendars=await Promise.all([get(feeds.china),get(feeds.singapore)]);
  const today=todayInChina(),rows=[];
  for(const text of calendars){
    const {events}=JSON.parse(text);
    if(!Array.isArray(events))throw Error('Invalid hackathonmaxxing feed');
    for(const e of events){
      if(e?.kind!=='hackathon'||e.mode!=='in-person'||!['upcoming','ongoing'].includes(e.status))continue;
      if(!hackathon.test(e.title)||/\b(?:finals|showcase|afterparty|demo day|meetup|workshop)\b/i.test(e.title))continue;
      if(!/^https:\/\/www\.hackathonmaxxing\.com\/event\/[\w-]+$/.test(e.page_url))continue;
      const country=e.country==='Singapore'?'新加坡':e.country==='China'?'中国':'';
      const from=instant(e.start),to=instant(e.end);
      if(!country||!(from<=to))continue;
      const start=todayInChina(from),end=todayInChina(to);
      if(end<today)continue;
      const region=country==='新加坡'?'':String(e.location||'').split(',')[0].trim();
      const cutoff=instant(e.reg_deadline);
      rows.push({title:e.title,url:e.page_url,kind:'hackathon',mode:'offline',country,region,start,end,
        deadline:cutoff<from?todayInChina(cutoff):'',
        summary:'Event data by hackathonmaxxing.com · 线下黑客松，报名安排与参赛资格见活动页。'});
    }
  }
  return rows;
}

export const hackathonSources=[
  {id:'findhackathon',name:'FindHackathon 找黑客松',url:'https://hackathon.thenight-watch.com/hackathons',load:findHackathon},
  {id:'gtm-hackathons',name:'GTM Hackathons',url:'https://gtmhackathons.com/',load:gtm},
  {id:'hackathonmaxxing',name:'hackathonmaxxing.com 中国与新加坡',url:'https://www.hackathonmaxxing.com/',load:regional}
];
