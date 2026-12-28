import {DomUtils,parseDocument} from 'htmlparser2';
import {todayInChina,validDay} from './model.mjs';

const modelscope='https://modelscope.cn/events';
const makeDot='https://makedot.aicreatehome.com/aicompradar/';
const hackathon=/黑客松|雾客松|创客马拉松|hackathon|wakeathon|techathon|game jam/i;
const competition=/大赛|挑战赛|公开赛|竞赛|联赛|创新赛|开发赛|锦标赛|比赛|贡献赛|算法赛|编程赛|训练赛/;
const content=n=>DomUtils.textContent(n).replace(/\s+/g,' ').trim();
const cityNames='北京 上海 广州 深圳 杭州 南京 成都 武汉 长沙 合肥 重庆 厦门 大连 福州 西安 沈阳 青岛 珠海 苏州 天津'.split(' ');

// ModelScope renders event cards in the public directory, mixed with
// workshops, courses, surveys and calls for nominations. Do not depend on
// generated class names or use the page's private application state.
async function loadModelScope(get){
  const doc=parseDocument(await get(modelscope));
  const today=todayInChina(),rows=new Map();
  for(const anchor of DomUtils.getElementsByTagName('a',doc)){
    const id=/^\/events\/(\d+)(?:[/?]|$)/.exec(anchor.attribs.href)?.[1];
    if(!id)continue;
    const fields=DomUtils.getElementsByTagName('div',anchor)
      .filter(n=>n.children.length===1&&n.children[0].type==='text').map(content);
    const title=fields[0],index=fields.indexOf('报名截止');
    if(!title||index<1||!fields.includes('立即报名')||!(hackathon.test(title)||competition.test(title)))continue;
    const deadline=/^(20\d\d-\d\d-\d\d)(?: (?:[01]\d|2[0-3]):[0-5]\d)?$/.exec(fields[index-1])?.[1];
    if(!validDay(deadline)||deadline<today)continue;
    const region=cityNames.find(city=>title.includes(city+'站'))||'';
    const mode=/线上\s*[+＋]\s*线下/.test(title)?'hybrid':title.includes('线上')?'online':title.includes('线下')?'offline':'unknown';
    const row={title:title.replace(/(?:正式)?(?:开启招募|开始报名|开放报名)[！!]?$/,''),
      url:modelscope+'/'+id,country:'中国',region,mode,deadline,kind:hackathon.test(title)?'hackathon':'platform',
      summary:'魔搭社区公开赛事。报名日期来自魔搭赛事页，参赛要求和赛程见比赛介绍。'};
    // The organizer's home page lists Shanghai, Jan 19–21, 2027. Only this
    // edition shares an identity with the organizer listing in Find Events.
    if(id==='466'&&/VentureD黑客松2027上海站/i.test(title.replace(/\s/g,''))){
      Object.assign(row,{url:'https://venturedhackathon.com/',entry:row.url,
        start:'2027-01-19',end:'2027-01-21',mode:'offline',region:'上海'});
    }
    rows.set(id,row);
  }
  return [...rows.values()];
}

const formats=new Map([['线上','online'],['线下','offline'],['线上+线下','hybrid'],['混合','hybrid']]);
const cleanDay=v=>validDay(v)?v:'';
function scheduleText(summary){
  if(typeof summary!=='string')return '';
  return summary.replace(/(20\d\d)\s*[.年\/-]\s*(\d{1,2})\s*[.月\/-]\s*(\d{1,2})日?/g,
    (_,year,month,date)=>[year,month.padStart(2,'0'),date.padStart(2,'0')].join('-')).replace(/\s/g,'');
}

// This public calendar also puts submission dates in registration_deadline.
// Accept only dates independently labelled as registration in its schedule.
function signup(day,schedule){
  if(!validDay(day)||/不一致|有冲突|不设前置报名|无需报名|提交即报名|暂定/.test(schedule))return '';
  const label='报名(?:与作品提交|和作品提交|与初赛|和选题)?截止(?:时间)?';
  const before=new RegExp(label+'[：:为]?'+day);
  const after=new RegExp(day+'(?:\\d{1,2}:\\d{2}(?::\\d{2})?)?'+label);
  const range=new RegExp('报名(?:时间)?[：:]?20\\d{2}-\\d{2}-\\d{2}(?:\\d{1,2}:\\d{2})?(?:开放，|至|—|~)'+day+'(?:\\d{1,2}:\\d{2})?截止');
  return before.test(schedule)||after.test(schedule)||range.test(schedule)?day:'';
}

function officialPage(raw){
  if(typeof raw!=='string'||!/^https:\/\/[\w.-]+\.[a-z]{2,}(?:\/[^\s]*)?$/i.test(raw))return '';
  return raw.replace(/^https:\/\/www\.modelscope\.cn\/events\//,modelscope+'/')
    .replace(/^(https:\/\/tianchi\.aliyun\.com\/competition\/entrance\/\d+)\/(?:introduction|information)\/?$/,'$1')
    .replace(/^https:\/\/datawhalechina\.github\.io\/zero-to-sglang\//,'https://zero-to-sglang.datawhale.cc/')
    .replace(/^https:\/\/lu\.ma\//,'https://luma.com/');
}

async function loadMakeDot(get){
  const html=await get(makeDot);
  // Parse only the JSON array assigned in the published page. No script
  // evaluation and no requests to URLs supplied by the directory.
  const source=/<script[^>]*>\s*window\.__EVENTS__\s*=\s*(\[[\s\S]*?\])\s*;?\s*<\/script>/i.exec(html);
  if(!source)throw Error('Missing AI competition calendar');
  const events=JSON.parse(source[1]),today=todayInChina(),rows=[];
  for(const e of events){
    if(e?.region!=='中国大陆'||typeof e.name!=='string'||!e.name.trim()||/已结束|已截止|取消/.test(e.status))continue;
    // The page retains older snapshots and labels some elapsed events as open.
    if((validDay(e.registration_deadline)&&e.registration_deadline<today)||/未见独立报名官网|未找到官方|时间冲突|不一致/.test(e.summary))continue;
    const title=e.name.trim(),url=officialPage(e.official_url);
    if(!url||!Array.isArray(e.category)||!(competition.test(title)||hackathon.test(title)||e.category.includes('AI黑客松')))continue;
    // The same Chongqing edition is already listed. Public sources disagree
    // about the application cutoff, so do not override its existing schedule.
    if(url==='https://hackertrip.cn/hackathon/ht-2027')continue;
    const schedule=scheduleText(e.summary),end=cleanDay(e.event_end);
    const deadline=signup(e.registration_deadline,schedule);
    let start=cleanDay(e.event_start);
    // A calendar entry can include the preparation period. Narrow to a
    // labelled competition window only when its end matches the feed.
    const period=/比赛期[：:]?(20\d\d-\d\d-\d\d)[至—–~-](20\d\d-\d\d-\d\d)/.exec(schedule);
    if(period&&start&&period[2]===end&&validDay(period[1])&&start<period[1]&&period[1]<=end)start=period[1];
    if((e.event_start&&!start)||(e.event_end&&!end)||(end&&(end<today||start>end||deadline>end)))continue;
    if((deadline&&deadline<today)||!(end||deadline||start>=today))continue;
    const organizer=typeof e.organizer==='string'?e.organizer.trim().slice(0,75):'';
    rows.push({title,url,start,end,deadline,country:'中国',region:e.city||'',mode:formats.get(e.format)||'unknown',
      kind:hackathon.test(title)?'hackathon':/创新创业|创业大赛/.test(title)?'innovation':'platform',
      summary:(organizer?organizer+' 主办。':'')+(/日期待官宣/.test(schedule)?'日期暂定。':'')+
        'MakeDot AI 赛事雷达收录，时间与参赛资格请以主办方公告为准。'});
  }
  return rows;
}

export const chinaHackathonSources=[
  {id:'modelscope',name:'魔搭社区竞赛',url:modelscope,load:loadModelScope},
  {id:'makedot',name:'MakeDot AI 赛事雷达',url:makeDot,load:loadMakeDot}
];
export const chinaHackathonHosts=chinaHackathonSources.map(({url})=>new URL(url).hostname);
