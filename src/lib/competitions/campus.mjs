import {DomUtils,parseDocument} from 'htmlparser2';
import {todayInChina,validDay} from './model.mjs';

// Restrict both the board and follow-up requests to the school's public
// notice paths. We don't visit links in an article, forms or attachments.
const campuses = [
  {id:'dlut',school:'大连理工大学',name:'大连理工大学软件学院',url:'https://ss.dlut.edu.cn/rcpy/cxsj/hdtz.htm',
    article:/^\/info\/1371\/\d+\.htm$/},
  {id:'cpu-campus',school:'中国药科大学',name:'中国药科大学学科竞赛',url:'https://vr.cpu.edu.cn/xkjs/list.htm',
    article:/^\/[\da-f]{2}\/[\da-f]{2}\/c940a\d+\/page\.htm$/},
  {id:'nuc',school:'中北大学',name:'中北大学创新创业学院',url:'https://cxcy.nuc.edu.cn/jstz.htm',
    article:/^\/info\/1040\/\d+\.htm$/},
  {id:'hsu',school:'黄山学院',name:'黄山学院创新创业教育学院',url:'https://cxcy.hsu.edu.cn/tzgg/list.htm',
    article:/^\/[\da-f]{2}\/[\da-f]{2}\/c3744a\d+\/page\.htm$/}
];
export const campusHosts = campuses.map(c => new URL(c.url).hostname);

const text = node => node ? DomUtils.textContent(node).replace(/[\s\u200b]+/g,' ').trim() : '';
const byClass = (node,name) => DomUtils.findOne(el => el.attribs.class?.split(/\s+/).includes(name),node.children);

function notices(campus,page) {
  const links = DomUtils.getElementsByTagName('a',parseDocument(page));
  const origin = new URL(campus.url).origin;
  const candidates = new Map();
  let count = 0;
  const cutoff = todayInChina(Date.now() - 90 * 86400000);
  for (const link of links) {
    const href = link.attribs.href;
    if (!href || !URL.canParse(href,campus.url)) continue;
    const url = new URL(href,campus.url);
    if (url.origin !== origin || url.username || url.password || url.search || url.hash || !campus.article.test(url.pathname)) continue;
    const heading = DomUtils.getElementsByTagName('h2',link)[0] || byClass(link,'news_title');
    const title = text(heading || link);
    if (!title) continue;
    // The publication date only limits requests. It isn't an event date.
    const row = link.parent.name === 'li' ? link.parent : link;
    const stamp = text(byClass(row,'news_date') || byClass(row,'date') || row);
    const m = /(20\d\d)[.-](\d\d)[.-]?(\d\d)/.exec(stamp);
    if (!m || !validDay(m.slice(1).join('-'))) continue;
    count++;
    if (m.slice(1).join('-') < cutoff || /(?:\.\.\.|…)$/.test(title) || !/竞赛|大赛|比赛|挑战赛|选拔赛/.test(title) ||
        !/报名|参赛|举办|组织|开展|重点科创竞赛/.test(title) ||
        /培训|宣讲|数据采集|公示|获奖|喜报|成绩|评选|评审|结果|总结|年会/.test(title)) continue;
    candidates.set(url.href,title);
  }
  if (!count) throw Error('Missing campus notice board');
  return [...candidates].slice(0,4);
}

function day(year,month,date) {
  const value = [year,month.padStart(2,'0'),date.padStart(2,'0')].join('-');
  return validDay(value) ? value : '';
}

// Only a labelled registration deadline or the end of a full registration
// window qualifies. Payment, file upload and judging may occur weeks later.
function registration(text) {
  const deadlines = new Set();
  const dates = /报名(?:截[止至](?:日期|时间)?(?:至|为)?[:：]?|时间(?:为|[:：])?(?:即日起|(?:20\d\d年)?\d{1,2}月(?:\d{1,2}日)?)[至—–~-])(20\d\d)年(\d{1,2})月(\d{1,2})日/g;
  for (const match of text.matchAll(dates)) {
    const date = day(match[1],match[2],match[3]);
    if (date) deadlines.add(date);
  }
  return deadlines.size === 1 ? [...deadlines][0] : '';
}

function schedule(body,title) {
  const text = body.replace(/\s/g,'');
  const deadline = registration(text);
  const period = /(?:比赛时间[:：]|竞赛时间[:：]|竞赛将于|比赛将于)(?:北京时间)?(20\d\d)年(\d{1,2})月(\d{1,2})日(?:早上|上午|下午|晚上)?(?:\d{1,2}点|\d{1,2}[:：]\d\d)?[至—–~-](?:(20\d\d)年)?(?:(\d{1,2})月)?(\d{1,2})日/.exec(text);
  if (period) {
    const start = day(period[1],period[2],period[3]);
    const end = day(period[4] || period[1],period[5] || period[2],period[6]);
    if (start && end >= start) return {start,end,deadline};
  }
  const initial = /初赛定于(20\d\d)年(\d{1,2})月(\d{1,2})日/.exec(text);
  const start = initial && title.includes('初赛') ? day(initial[1],initial[2],initial[3]) : '';
  return {start,end:'',deadline};
}

async function loadCampus(campus,get) {
  const list = notices(campus,await get(campus.url));
  const rows = [];
  const cutoff = todayInChina(Date.now() - 30 * 86400000);
  for (const [url,heading] of list) {
    const page = parseDocument(await get(url));
    const content = byClass(page,'v_news_content') || byClass(page,'wp_articlecontent');
    if (!content) throw Error('Missing campus notice text');
    DomUtils.findAll(el => ['script','style','noscript'].includes(el.name) || 'hidden' in el.attribs,
      content.children).forEach(el => DomUtils.removeElement(el));
    const dates = schedule(text(content),heading);
    if ((dates.end || dates.start || dates.deadline) < cutoff || (dates.end && dates.deadline > dates.end)) continue;
    const title = heading.replace(/^关于(?:组织参加|开展|组织|举办)?/,'').replace(/(?:的|参赛|报名)?通知$/,'')
      .replace(/^20\d\d年重点科创竞赛(?:通知)?（[^）]+）——/,'');
    rows.push({
      title:title.includes(campus.school) ? title : campus.school + ' · ' + title,
      kind:/程序设计|编程/.test(title) ? 'programming' : /创新创业|创意/.test(title) ? 'innovation' : 'national',
      url,country:'中国',region:'',mode:'unknown',...dates,
      summary:'报名安排按' + campus.school + '公告列出。参赛资格及材料要求见原文，其他院校以本校通知为准。'
    });
  }
  return rows;
}

export const campusSources = campuses.map(campus => ({
  id:campus.id,name:campus.name,url:campus.url,allowEmpty:true,load:get => loadCampus(campus,get)
}));
