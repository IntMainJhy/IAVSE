import {DomUtils, parseDocument} from 'htmlparser2';
import {validDay} from './model.mjs';
import seeds from './china-seed.json' with {type:'json'};

const nowcoder = 'https://ac.nowcoder.com/acm/contest/vip-index';
const ccpc = 'https://iccpc.cn/schedule';
const codeChina = 'https://blog.csdn.net/csdn_codechina';
const domestic = {country:'中国', region:'', mode:'unknown', start:'', end:'', deadline:''};

const text = node => node ? DomUtils.textContent(node).replace(/\s+/g, ' ').trim() : '';
const links = node => DomUtils.getElementsByTagName('a', node.children);
const byClass = (node, name) => DomUtils.findAll(
  el => el.attribs.class?.split(/\s+/).includes(name), node.children
);

const field = (node, name) => text(node.children.find(child => child.name === name));
const contestKey = title => title.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
const curated = seeds.filter(row => row.sourceId === 'atomgit');
const curatedNames = new Set(curated.map(row => contestKey(row.title)));
const contestId = /https:\/\/(?:competitions\.atomgit|competition\.gitcode)\.com\/competition\/(\d+)/i;
const curatedIds = new Set(curated.map(row => row.url.match(contestId)?.[1]).filter(Boolean));

// Only the public RSS published by AtomGit 代码君 on CSDN. Never request
// the articles themselves or the restricted AtomGit competition listing.
async function loadCodeChina(get) {
  const xml = await get('https://rss.csdn.net/csdn_codechina/rss/map');
  const doc = parseDocument(xml, {xmlMode:true});
  const rss = doc.children.find(el => el.name === 'rss' && el.attribs.version === '2.0');
  const channel = rss?.children.find(el => el.name === 'channel');
  if (!channel || field(channel, 'link') !== codeChina || !/<\/channel>\s*<\/rss>\s*$/.test(xml)) {
    throw Error('Invalid AtomGit channel');
  }
  const events = new Map();
  const eventName = /挑战赛|大赛|竞赛|开发赛|编程赛|黑客松|黑客马拉松|hackathon/i;
  let validPosts = 0;
  for (const item of channel.children.filter(el => el.name === 'item')) {
    const url = field(item, 'link'), headline = field(item, 'title');
    if (!headline || !/^https:\/\/blog\.csdn\.net\/csdn_codechina\/article\/details\/\d+$/.test(url)) continue;
    validPosts++;
    const subject = headline.split(/[|｜]/).find(s => eventName.test(s));
    if (!subject || /即将收官|即将落幕|备赛指南|赛前培训|宣讲会/.test(headline)) continue;
    const isArchive = /收官|落幕|圆满结束|获奖名单|颁奖|获奖公示|结果公布/.test(headline);
    if (!isArchive && !/报名|启动|开赛|开启|招募|征集|参赛/.test(headline)) continue;
    const title = subject.replace(/(?:报名)?(?:正式|圆满|顺利)?(?:收官|落幕|结束|启动|开赛|开放报名|开启报名|报名中|开启|获奖名单|颁奖|获奖公示|结果公布).*$/, '')
      .replace(/[，！：、\s]+$/, '').trim();
    if (!eventName.test(title)) continue;
    const key = contestKey(title);
    const linkedId = field(item, 'description').match(contestId)?.[1];
    if (curatedNames.has(key) || curatedIds.has(linkedId) || events.has(key)) continue;
    // The feed is newest first. pubDate is for the article, never the contest.
    events.set(key, {
      ...domestic, title, url, kind:/黑客松|黑客马拉松|hackathon/i.test(title) ? 'hackathon' : 'platform',
      isArchive, summary:isArchive ? 'AtomGit 代码君发布的赛事回顾。' : 'AtomGit 代码君发布的赛事公告，报名条件和赛程见原文。'
    });
  }
  if (!validPosts) throw Error('Missing AtomGit posts');
  return [...events.values()];
}

// Only collect the public event facts and link back to the original listing.
function timeRange(node, label) {
  const value = text(node);
  if (!value.startsWith(label)) return [];
  const dates = value.match(/20\d{2}-\d{2}-\d{2}/g);
  return dates?.length === 2 && dates.every(validDay) && dates[0] <= dates[1] ? dates : [];
}

async function loadNowcoder(get) {
  const doc = parseDocument(await get(nowcoder));
  const records = [];
  for (const card of byClass(doc, 'platform-item-cont')) {
    const link = links(card).find(a => /^\/acm\/contest\/\d+$/.test(a.attribs.href));
    const title = text(link);
    const [start, end] = timeRange(byClass(card, 'match-time-icon')[0], '比赛时间');
    const [, deadline = ''] = timeRange(byClass(card, 'time-icon')[0], '报名时间');
    if (!title || !start) continue;
    records.push({
      ...domestic, title, url:new URL(link.attribs.href, nowcoder).href, kind:'programming',
      mode:/^牛客|^\d{4}牛客|网络赛|线上赛/.test(title) ? 'online' : 'unknown',
      start, end, deadline, summary:'赛程来源于牛客网（www.nowcoder.com）。具体场次、报名资格与赛制见比赛页。'
    });
  }
  return records;
}

async function loadCcpc(get) {
  // Public Chinese schedule, without the registration API or the preview system.
  const {items} = JSON.parse(await get('https://iccpc.cn/content/zh-CN/schedule/index.json'));
  const rows = items.filter(item =>
    ['national', 'national_invitational'].includes(item?.level) &&
    typeof item.id === 'string' && /^[a-z0-9_-]+$/i.test(item.id) &&
    typeof item.title === 'string' && /CCPC|中国大学生程序设计竞赛/i.test(item.title) &&
    /^20\d{2}$/.test(item.season_key)
  );
  const latest = Math.max(...rows.map(row => Number(row.season_key)));
  // The list's date_start can precede the actual competition by weeks. Use only
  // independently verified competition dates from the corresponding invitation.
  return rows.filter(row => Number(row.season_key) >= latest - 1).map(row => ({
    ...domestic, title:row.title.trim().replace(/^第\s*(\d+)\s*届\s*CCPC总决赛$/i, '第$1届中国大学生程序设计竞赛（CCPC）总决赛'),
    url:ccpc + '/' + row.id, kind:'national',
    region:row.region_label || '', mode:/网络赛|线上赛/.test(row.title) ? 'online' : 'unknown',
    summary:'中国大学生程序设计竞赛全国赛事，参赛名额与赛程见组委会发布的邀请函。'
  }));
}

// Only registration announcements qualify. The dates of news posts are not
// competition dates. Do not request individual posts or download attachments.
function announcementSource({id, name, url, path, headline, summary}) {
  return {id, name, url, async load(get) {
    const records = new Map();
    for (const link of links(parseDocument(await get(url)))) {
      const title = text(link).replace(/\s/g, '').match(headline)?.[1];
      if (!title || !path.test(link.attribs.href)) continue;
      const detail = new URL(link.attribs.href, url).href;
      records.set(detail, {...domestic, title, url:detail, kind:'national', summary});
    }
    // Both boards put the most recent announcements first.
    return [...records.values()].slice(0, 2);
  }};
}

export const chinaSources = [
  // AtomGit restricts automated collection. Keep this curated until an authorized
  // competition feed is available. https://docs.atomgit.com/docs/help/home/protocol/terms-of-service/
  {id:'atomgit', name:'AtomGit / GitCode 大赛', url:'https://competitions.atomgit.com/competition', load:null},
  {id:'atomgit-news', name:'AtomGit 代码君赛事公告', url:codeChina, load:loadCodeChina, allowEmpty:true},
  {id:'nowcoder', name:'牛客竞赛', url:nowcoder, load:loadNowcoder},
  {id:'ccpc', name:'中国大学生程序设计竞赛', url:ccpc, load:loadCcpc},
  announcementSource({
    id:'cumcm', name:'全国大学生数学建模竞赛',
    url:'https://www.mcm.edu.cn/html_cn/block/20ead73cbcf5a1c24b91947f98d7aac2.html',
    path:/^\/html_cn\/node\/[a-f0-9]+\.html$/i,
    headline:/^“?(20\d{2}年?(?:高教社杯)?全国大学生数学建模竞赛)”?(?:报名)?(?:第一次通知|通知)$/,
    summary:'高校学生组队完成数学建模与论文撰写，报名由各校组织。校内截止时间可能早于全国截止时间。'
  }),
  announcementSource({
    id:'cacc', name:'中国计算机学会 CACC', url:'https://www.ccf.org.cn/Media_list/cacc/',
    path:/^\/Media_list\/cacc\/20\d\d-\d\d-\d\d\/\d+\.shtml$/,
    headline:/^(?:关于)?(第[一二三四五六七八九十百\d]+届(?:CCF算法能力大赛|CACC)(?:区域赛|全国总决赛|总决赛)?)(?:报名的通知|报名通知|报名开启|开启报名)$/,
    summary:'中国计算机学会举办的算法能力大赛，具体报名要求和考点安排见当届通知。'
  }),
  {id:'lanqiao', name:'蓝桥杯大赛', url:'https://dasai.lanqiao.cn/', load:null}
];
