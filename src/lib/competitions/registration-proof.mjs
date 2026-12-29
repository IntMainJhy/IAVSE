import {DomUtils,parseDocument} from 'htmlparser2';
import {validDay} from './model.mjs';

const clean=value=>typeof value==='string'?value.normalize('NFKC').replace(/[\s\u200b]+/g,' ').trim():'';
const compact=value=>clean(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const oneDay=86400000;
const separator=/[｜|·:：（(]|\s[–—-]\s/;
const directoryTitle=/^(?:往届赛事|历届赛事|赛事列表|活动列表|赛事汇总|竞赛\s*\/\s*活动|event calendar|all events|event list|past events|winners?|results?)(?:\s*[｜|·–—-]|$)/i;
const resultTitle=/回顾|收官|获奖名单|獲獎名單|入选名单|入選名單|结果公示|結果公佈|\b(?:recap|winners|competition results)\b/i;
const blocks=new Set('address article blockquote br dd details div dl dt h1 h2 h3 h4 h5 h6 li p section summary table td th tr ul'.split(' '));
const ignored=new Set(['script','style','noscript','template','nav','footer','svg','aside']);
const months='jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const monthNumber=value=>'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(value.toLowerCase().slice(0,3))+1;
const afterMonth=new RegExp('^('+months+')\\.? (\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,? (20\\d{2})(?!\\d))?','i');
const beforeMonth=new RegExp('^(\\d{1,2})(?:st|nd|rd|th)? ('+months+')\\.?(?:,? (20\\d{2})(?!\\d))?','i');
const fullDate=/^(20\d{2})\s*[年.\/-]\s*(\d{1,2})\s*[月.\/-]\s*(\d{1,2})(?!\d)(?:\s*[日号])?/;
const shortDate=/^(\d{1,2})\s*[月.\/-]\s*(\d{1,2})(?![\d:])(?:\s*[日号])?/;
const clock=/^(?:,?\s+(?:at\s+)?(?:\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}\s*[ap]\.?m\.?)(?:\s*[ap]\.?m\.?)?)/i;
const weekday=/^(?:(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)[,.]? |(?:星期|周)[一二三四五六日天] )/i;

function stamp(year,month,day){
  const value=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
  return validDay(value)?value:'';
}
function inferYear(month,day,reference){
  if(!validDay(reference))return '';
  const year=Number(reference.slice(0,4));
  const matches=[year-1,year,year+1].map(y=>stamp(y,month,day)).filter(value=>
    value&&Math.abs(Date.parse(value)-Date.parse(reference))<=93*oneDay);
  return matches.length===1?matches[0]:'';
}
function readDate(input,reference,allowShort=false){
  const skip=weekday.exec(input)?.[0].length||0;
  const value=input.slice(skip);
  const iso=fullDate.exec(value);
  const md=afterMonth.exec(value);
  const dm=beforeMonth.exec(value);
  const asian=allowShort?shortDate.exec(value):null;
  const match=iso||md||dm||asian;
  if(!match)return null;
  const year=iso?.[1]||md?.[3]||dm?.[3];
  const month=iso?.[2]||(md&&monthNumber(md[1]))||(dm&&monthNumber(dm[2]))||asian?.[1];
  const day=iso?.[3]||md?.[2]||dm?.[1]||asian?.[2];
  const valueDay=year?stamp(year,month,day):allowShort?inferYear(month,day,reference):'';
  const length=skip+match[0].length+(clock.exec(value.slice(match[0].length))?.[0].length||0);
  return valueDay?{day:valueDay,length,explicit:!!year}:null;
}
function dateRange(value,reference){
  const first=readDate(value,reference,true);
  if(!first)return null;
  const divider=/^\s*(?:[-–—~～]|至|到|to|through)\s*/i.exec(value.slice(first.length));
  if(!divider)return null;
  const offset=first.length+divider[0].length;
  const second=readDate(value.slice(offset),first.day,true);
  if(!second||second.day<first.day||Date.parse(second.day)-Date.parse(first.day)>366*oneDay)return null;
  return {day:second.day,length:offset+second.length};
}

function collectPage(html,url,event){
  const tree=parseDocument(html);
  const select=(name,limit=80)=>DomUtils.getElementsByTagName(name,tree,true,limit);
  const field=node=>clean(DomUtils.textContent(node));
  const attrs=new Map(select('meta').map(node=>[node.attribs.property||node.attribs.name,node.attribs.content]));
  const events=[];
  for(const script of select('script',120)){
    if(!/^application\/ld\+json$/i.test(script.attribs.type)||field(script).length>240000)continue;
    try{
      const entries=[JSON.parse(DomUtils.textContent(script))];
      for(let i=0;i<entries.length&&i<120;i++){
        const entry=entries[i];
        if(!entry||typeof entry!=='object')continue;
        if(Array.isArray(entry)){entries.push(...entry.slice(0,60));continue;}
        if([entry['@type']].flat().some(v=>typeof v==='string'&&/(?:^|\/)[\w]*Event$|Hackathon$|Competition$/i.test(v)))events.push(entry);
        else for(const key of ['@graph','mainEntity'])if(entry[key])entries.push(entry[key]);
      }
    }catch{/* Ignore broken structured data. */}
  }
  const titles=[...select('h1',5).map(field),attrs.get('og:title'),...select('title',1).map(field),...events.map(event=>event.name)]
    .map(clean).filter(Boolean);
  const chunks=[];
  const pending=[[select('main',1)[0]||select('body',1)[0]||tree,false]];
  while(pending.length){
    const [node,exiting]=pending.pop();
    if(exiting){chunks.push('\n');continue;}
    const attr=node.attribs;
    if(ignored.has(node.name)||attr&&('hidden' in attr||attr['aria-hidden']==='true'||/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr.style)))continue;
    if(node.type==='text'){chunks.push(node.data);continue;}
    if(blocks.has(node.name)){chunks.push('\n');pending.push([node,true]);}
    if(node.children)for(let i=node.children.length-1;i>=0;i--)pending.push([node.children[i],false]);
  }
  const timeline=timelineLabels(select);
  const announcement=announcementBody(select,event,url,field);
  return {body:chunks.join(' ').slice(0,160000),events,titles,timeline,announcement,links:pageLinks(select('a',500),url,field)};
}

const aliasIdentity=value=>compact(value).replace(/hongkong/g,'hk');

function announcementBody(select,event,url,field){
  const knownHosts=new Set();
  for(const link of [event.url,event.entry])if(link&&URL.canParse(link))knownHosts.add(new URL(link).hostname.replace(/^www\./,''));
  if(!knownHosts.size)return '';
  const headline=aliasIdentity(event.title);
  if(headline.length<8)return '';
  const intro=/^(?:applications?|registrations?|sign-ups?) (?:are )?(?:now )?open (?:for|to)|^(?:报名已开始|现已开放报名|开始报名|现开放报名)/i;
  for(const p of select('p',260)){
    const label=field(p);
    if(label.length>130||!intro.test(label)||!aliasIdentity(label).includes(headline))continue;
    const siblings=[];
    let next=p;
    for(let offset=0;offset<5;offset++){
      next=DomUtils.nextElementSibling(next);
      if(!next||!['p','div','ul'].includes(next.name))break;
      if(field(next).length>240)break;
      siblings.push(next);
    }
    if(!siblings.some(node=>DomUtils.getElementsByTagName('a',node,true,5).some(anchor=>{
      const href=anchor.attribs.href;
      return href&&URL.canParse(href,url)&&knownHosts.has(new URL(href,url).hostname.replace(/^www\./,''));
    })))continue;
    const labelAndBody=[label,...siblings.map(field)].join('\n');
    if(/报名截止|報名截止|\b(?:applications?|registrations?) deadline\b/i.test(labelAndBody))return labelAndBody;
  }
  return '';
}

const linkLabels={
  organizer:/^(?:赛事官网(?:及报名入口)?|比赛官网|主办方(?:网站|官网)|官方网站|official (?:website|event page)|organizer(?: website)?)$/i,
  schedule:/^(?:赛事?日程|比赛日程|活动日程|赛程(?:安排)?|比赛时间|赛程时间|重要日期|关键日期|regulation[s]?|rules|timeline|(?:program |event |competition )?schedule|important dates|key dates)$/i,
  registration:/^(?:立即报名|去报名|前往(?:主办方)?报名(?:页)?|报名参赛|报名(?:页|入口|链接|比赛|通道|信息)?|参赛报名|我要报名|参加报名|选手报名|在线报名|報名(?:表|網站|連結)?|register(?: here| now| for free)?|apply(?: here| now)?|join(?: the hackathon)?|registration(?: form| link| page)?)(?:\b.*)?$/i,
};
function pageLinks(anchors,url,field){
  const links=[];
  const seen=new Set([url]);
  for(const node of anchors){
    const label=field(node).slice(0,95);
    const kind=Object.keys(linkLabels).find(name=>linkLabels[name].test(label));
    const href=node.attribs.href;
    if(!kind||!href||href.startsWith('#')||!URL.canParse(href,url))continue;
    const target=new URL(href,url);
    if(target.protocol!=='https:'||target.username||target.password||target.port)continue;
    target.hash='';
    if(seen.has(target.href)||target.href.length>1500)continue;
    seen.add(target.href);
    links.push({kind,url:target.href,label});
  }
  return links.slice(0,10);
}
const schedulingLabel=/\bregistrations? (?:period|window) and submissions? (?:period|window)\b|(?:报名|報名|注册|註冊)(?:与作品提交|和作品提交|及作品提交|及组队|与组队|和组队)?(?:起止时间|时间|時間|日期|阶段|階段|期间|期間|期限)?\s*(?:截止|截至|结束|結束|最后期限)?(?:时间|時間|日期|日)?|截止(?:报名|報名)|(?:參加|参加|応募|申込)(?:締切|し込み締切)|\b(?:registrations?|applications?|sign[ -]?ups?|call for teams)(?:\s+(?:deadline|closes?|closure|end(?:s)?|period|window|dates?|(?:stay[s]? )?open|is open))?\b|\b(?:apply|register|sign up) by\b/gi;
const closingLabel=/截止|截至|结束|結束|締切|deadline|closes?|closure|ends?| by$/i;
const wrongAudience=/作品|提交|投稿|收件|志愿者|志願者|观众|觀眾|早鸟|早鳥|候补|候補|领取|门票|导师|导览|上届|上屆|往届|往屆|历年|歷年|往年|去年|历史|歷史|撤回|退款|withdraw|past |prior |previous |last year|early bird|volunteer|mentor|visitor|spectator|workshop|submissions?|wait\s?list|tickets?/i;
const rolling=/滚动(?:开放|报名|申请)|滾動(?:開放|報名|申請)|长期开放|随到随报|[额額][满滿](?:即|截止|为止|為止)|招满为止|rolling (?:admission|application|registration|basis)|until (?:full|capacity)|first come[, -]+first served/i;
const preDate=/^[\s:：,，]*(?:(?:为|為|是|于|於|将于|將於|on|is|from|by|until|through|即日起至|即日起到|自|从|至)\s*)?/i;

function timelineLabels(select){
  const groups=[];
  const seen=new Set();
  for(const tag of ['li','tr','dl','div']){
    for(const node of select(tag,1500)){
      const children=node.children.filter(child=>child.type==='tag');
      if(children.length!==2||children.some(child=>child.name==='a'||'hidden' in child.attribs||child.attribs['aria-hidden']==='true'))continue;
      const values=children.map(child=>clean(DomUtils.textContent(child)));
      if(values.some(value=>value.length>120||!value))continue;
      const [first,second]=values;
      for(const [label,value] of [[first,second],[second,first]]){
        const match=[...label.matchAll(schedulingLabel)][0];
        if(!match||clean(match[0])!==label||!closingLabel.test(label)||wrongAudience.test(label))continue;
        const key=label+' '+value;
        if(!seen.has(key)){groups.push({label,value});seen.add(key);}
      }
    }
  }
  return groups.slice(0,60);
}

function isolatedDate(value,reference){
  const read=readDate(value,reference,true);
  return read&&/^\s*[,，]?\s*(?:[A-Z]{2,5}|[A-Z][a-z]{2,14}|UTC[+−-]\d{1,2})?\s*[.]?$/u.test(value.slice(read.length))?read:null;
}

function readProof(page,reference){
  const visible=page.body.normalize('NFKC');
  const lines=visible.split(/[\n。；;!?]+/).map(clean).filter(Boolean);
  const found=new Map();
  let variable=false;
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    for(const label of line.matchAll(schedulingLabel)){
      const before=line.slice(Math.max(0,label.index-76),label.index);
      if(wrongAudience.test(before.split(/[.，,]/).at(-1)))continue;
      const raw=line.slice(label.index+label[0].length).trim();
      if(rolling.test(raw)||(!raw&&rolling.test(lines[i+1]||''))){variable=true;continue;}
      const phrase=raw||lines[i+1]||'';
      const prefix=preDate.exec(phrase)[0];
      const tail=phrase.slice(prefix.length);
      const closing=closingLabel.test(label[0])||/至|到|by|until|through/i.test(prefix);
      const date=closing?readDate(tail,reference,true):dateRange(tail,reference);
      const priorClause=before.split(/[,，。；;]/).at(-1).trim();
      // A schedule row such as "Dec 13: applications close" owns its date.
      // The next row may begin with a different date for screening or judging.
      const inlineDate=!raw&&closing?isolatedDate(priorClause.replace(/\s*:$/,''),reference):null;
      if(inlineDate){
        found.set(inlineDate.day,priorClause+' '+clean(label[0]));
        continue;
      }
      const preceding=!raw&&closing?isolatedDate(lines[i-1]||'',reference):null;
      // A timeline can place each date before its label. When both adjacent
      // lines look like dates, the enclosing card or separate prose must
      // establish which date belongs to this label.
      if(date&&preceding&&date.day!==preceding.day)continue;
      if(date){
        const after=tail.slice(date.length);
        if(!raw&&/^\s*:\s*\S/.test(after))continue;
        if(/^\s*(?:公布|发布|公佈|公告|开放|開放|开始|開始|投稿|作品|提交|is announced|opens?)/i.test(after))continue;
        found.set(date.day,clean(label[0]+' '+prefix+tail.slice(0,date.length)));
      }else if(closing){
        const prior=priorClause||lines[i-1]||'';
        const reverse=isolatedDate(prior,reference);
        if(reverse)found.set(reverse.day,prior+' '+clean(label[0]));
      }
    }
    // A project-only deadline is ineligible unless the organizer explicitly
    // says that registration closes at the same time.
    const same=/\b(?:registrations?|applications?|sign[ -]?ups?) close(?:s)? (?:then too|at the same time)\b/i.exec(line);
    if(same){
      const prior=line.slice(0,same.index);
      const candidates=[];
      for(let j=0;j<prior.length;j++){
        if(j&&/[\p{L}\p{N}]/u.test(prior[j-1]))continue;
        const value=readDate(prior.slice(j),reference,true);
        if(value)candidates.push({value,j});
      }
      if(new Set(candidates.map(({value})=>value.day)).size===1){
        const [{value,j}]=candidates;
        found.set(value.day,clean(line.slice(j,same.index+same[0].length)));
      }
    }
  }
  for(const {label,value} of page.timeline){
    const date=isolatedDate(value,reference);
    if(date&&!found.has(date.day))found.set(date.day,label+' '+value);
  }
  if(!variable&&rolling.test(visible)&&!found.size)variable=true;
  for(const event of page.events){
    for(const name of ['registrationDeadline','applicationDeadline','registrationEndDate']){
      const value=clean(event[name]);
      const date=readDate(value,reference);
      if(date&&!found.has(date.day))found.set(date.day,name+' '+value);
    }
  }
  if(found.size>1)return {reason:'conflicting_deadline_dates'};
  if(variable)return {reason:'non_calendar_registration'};
  if(found.size===0)return {reason:'missing_registration_deadline'};
  const [[deadline,evidence]]=found;
  return {deadline,evidence:evidence.slice(0,130)};
}

function near(a,b,days=1){
  return validDay(a)&&validDay(b)&&Math.abs(Date.parse(a)-Date.parse(b))<=days*oneDay;
}
const hostHasMultipleEvents=new Set([
  'modelscope','devpost','tianchi','eventbrite','unstop','waytoagi','hackclub',
  'aliyun','saikr','hackster','hackerearth','luma'
]);

function matchesTitle(titles,title,url){
  const expected=compact(title);
  if(expected.length<5)return '';
  const names=[title,...title.split(separator)].map(compact).filter(name=>name.length>=8);
  const withoutPromotion=clean(title).replace(/[（(][^）)]*(?:奖金|订单池|奖池|包食宿)[^）)]*[）)]$/u,'');
  const core=compact(withoutPromotion.replace(/^(?:首届|首屆)/,''));
  const signupDocument=/(?:参赛协议|參賽協議|参赛规则|參賽規則|报名须知|報名須知)$/;
  for(const heading of titles){
    if(signupDocument.test(heading)&&core.length>=12&&
      compact(heading.replace(signupDocument,'').replace(/^(?:首届|首屆)/,''))===core)return 'exact';
    const parts=[heading,...heading.split(separator)].map(compact).filter(Boolean);
    if(parts.some(part=>part===expected))return 'exact';
    if(parts.some(part=>names.includes(part)))return 'alias';
    if(parts.some(part=>part.length>=10&&expected.startsWith(part)&&/hackathon|hacks|黑客松|挑战赛|競賽|大赛|竞赛/i.test(part)))return 'alias';
  }
  // A domain-specific host label or abbreviation is useful only with
  // independent evidence of the edition.
  const host=new URL(url).hostname.replace(/^www\./,'').split('.')[0];
  if(host.length>=5&&!hostHasMultipleEvents.has(host)&&expected.includes(compact(host))&&
    titles.some(heading=>compact(heading).includes(compact(host))&&/hackathon|hack|黑客松|大赛|竞赛/i.test(heading)))return 'brand';
  const labels=title.match(/[A-Z][A-Z0-9-]{2,}(?:[ -]+\d+)?/g)||[];
  if(labels.some(token=>token.trim().length>=5&&!/^(?:GLOBAL|HACKATHON|AICOMP|CHINA|AI HACK)$/i.test(token)&&titles.some(h=>compact(h).includes(compact(token)))))return 'brand';
  return '';
}

const dateMarker=new RegExp('20\\d\\d|\\b\\d{1,2}(?:st|nd|rd|th)? (?=(?:'+months+')\\b)|\\b(?:'+months+')\\b|\\d{1,2}\\s*(?=月)|\\b\\d{1,2}\\.\\d{1,2}\\b','gi');
function dateAnchors(page,event){
  const reference=event.start||event.end;
  if(!validDay(reference))return {anchored:false};
  const end=event.end||reference;
  const structured=page.events.map(e=>clean(e.startDate).slice(0,10)).filter(validDay);
  if(event.start&&structured.length&&!structured.some(day=>near(day,reference)))return {anchored:false,wrongEdition:true};
  const text=clean(page.titles.join(' ')+' '+page.body);
  let anchored=structured.some(day=>near(day,reference));
  for(const match of text.matchAll(dateMarker)){
    const day=readDate(text.slice(match.index),reference,true)?.day;
    // Require an explicit season unless the shorter dates appear beside an
    // organizer heading with the calendar year.
    if(day&&(near(day,reference)||near(day,end)))anchored=true;
  }
  return {anchored,yearInHeading:page.titles.some(title=>title.includes(reference.slice(0,4)))};
}

export function inspectRegistrationProof(html,url,event,{related=false}={}){
  const notMatched=(reason,links=[])=>({reason,authority:'unknown',links});
  if(typeof html!=='string'||html.length>4*1024*1024||(html.match(/</g)||[]).length>90000||!URL.canParse(url)||!event?.title||event.isArchive)return notMatched('unsupported_page');
  const page=collectPage(html,url,event);
  // Independent authority verification is performed by the caller. A partner
  // announcement may describe a related event too. Keep only the distinct
  // signup section that itself links to the target organizer's domain.
  if(related&&page.announcement){
    const reference=event.start||event.end;
    const scoped=readProof({body:page.announcement,timeline:[],events:[]},reference);
    if(near(reference,scoped.deadline,90)&&scoped.deadline<=(event.end||reference)){
      return {authority:'related',reason:'verified',links:[],proof:{...scoped,url}};
    }
  }
  if(page.events.length>1||page.titles.every(title=>directoryTitle.test(title))||page.titles.some(title=>resultTitle.test(title)))return notMatched('generic_directory');
  const identity=matchesTitle(page.titles,event.title,url);
  const {anchored,wrongEdition,yearInHeading}=dateAnchors(page,event);
  const reference=event.start||event.end;
  const headingYears=page.titles.flatMap(title=>title.match(/20\d\d/g)||[]);
  if(wrongEdition||validDay(reference)&&headingYears.length&&!headingYears.some(year=>year===reference.slice(0,4))&&!anchored)return notMatched('edition_conflict');
  if(!identity&&!(related&&anchored&&/registration|申请|报名|報名|register|apply|schedule|赛程|timelines?|important dates|key dates/i.test(page.titles.join(' '))))return notMatched('unmatched_event');
  const details={authority:identity?'event':'related',links:page.links};
  const result=readProof(page,reference);
  if(!result.deadline)return {...details,reason:result.reason};
  const {deadline,evidence}=result;
  const edition=clean(event.title).match(/(?:第[一二三四五六七八九十百\d]+[届屆]|\b20\d\d\b)/)?.[0];
  const editionInHeading=edition&&page.titles.some(h=>h.includes(edition));
  const exactNearby=identity==='exact'&&near(reference,deadline,45);
  if(!anchored&&!yearInHeading&&!editionInHeading&&!exactNearby)return {...details,reason:'unconfirmed_edition'};
  if(!validDay(reference)||Date.parse(reference)-Date.parse(deadline)>366*oneDay||
    deadline>(event.end||reference)){
    return {...details,reason:'deadline_outside_event_window'};
  }
  return {...details,reason:'verified',proof:{deadline,evidence,url}};
}
