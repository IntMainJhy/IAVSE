import {lookup} from 'node:dns/promises';
import {get} from 'node:https';
import {BlockList,isIP} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {brotliDecompress,gunzip,inflate} from 'node:zlib';
import {parseDocument,DomUtils} from 'htmlparser2';
import {sourceUrl} from '../community.mjs';
import {HttpError,requireValue} from '../content.mjs';
import {validDay} from './model.mjs';
import {normalizeRecord} from './records.mjs';

const badLink='请填写公开赛事页面的 HTTPS 链接。';
const inaccessible='无法访问赛事页面，请核对链接或稍后重试。';
const unsupported='请提交可直接浏览的 HTML 赛事页面。';
const maxBytes=2*1024*1024;

function cleanRoute(url){
  let path;
  try{path=decodeURIComponent(url.pathname)}catch{throw new HttpError(400,badLink)}
  requireValue(!/[\\\x00-\x1f\x7f]/.test(path)&&
    !/(?:^|\/)(?:login|log-in|sign[-_]?in|auth|oauth2?|sso|callback|password|reset-password|token|authorize)(?:\/|$)/i.test(path),badLink);
  for(const key of [...url.searchParams.keys()]) {
    const name=key.replace(/[^a-z0-9]/gi,'');
    requireValue(!/(?:token|password|passwd|secret|apikey|signature|sessionid|credential|authorization)$/i.test(name)&&
      !/^(?:key|pwd|auth|jwt|bearer|session|subscription|accesskeyid|sig)$/i.test(name),badLink);
    if(/^(?:utm_|gclid$|fbclid$|msclkid$|spm$)/i.test(key))url.searchParams.delete(key);
  }
}

export function submissionUrl(input) {
  requireValue(typeof input==='string'&&input.length<=1500,badLink);
  const text=input.trim();
  requireValue(/^https:\/\//i.test(text)&&!/[\\\x00-\x20\x7f]/.test(text),badLink);
  const url=new URL(sourceUrl(text));
  const host=url.hostname;
  requireValue(host.length<=253&&host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))&&
    !/\.(?:arpa|home|lan|corp|private|example|localdomain|intranet|alt|\d+)$/.test(host),badLink);
  cleanRoute(url);
  // Preserve the route for hash-based SPAs, never an arbitrary fragment or credentials.
  if(/^#\/(?!\/)/.test(url.hash)){
    const route=new URL(url.hash.slice(1),url.origin);
    cleanRoute(route);
    url.hash=route.pathname+route.search;
  }else url.hash='';
  requireValue(url.href.length<=1500,badLink);
  return url.href;
}

// Only routable unicast addresses. IPv4-mapped and translation prefixes are
// outside the allowed IPv6 range. Never accept a mix of public and local answers.
const excluded=new BlockList(), v6=new BlockList();
for(const block of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '168.63.129.16/32','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
  '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3',
  '2001::/23','2001:db8::/32','2002::/16','3fff::/20']) {
  const [ip,prefix]=block.split('/');
  excluded.addSubnet(ip,Number(prefix),isIP(ip)===6?'ipv6':'ipv4');
}
v6.addSubnet('2000::',3,'ipv6');
function isPublic(address) {
  if(typeof address!=='string'||address.includes('%'))return false;
  if(isIP(address)===4)return !excluded.check(address);
  return isIP(address)===6&&v6.check(address,'ipv6')&&!excluded.check(address,'ipv6');
}

function response(request,options,signal) {
  return new Promise((resolve,reject)=>{
    request({...options,agent:false,signal,rejectUnauthorized:true},resolve).on('error',reject);
  });
}

class PageAccessError extends HttpError {
  constructor(status,message,code,details={}) {
    super(status,message);
    this.code=code;
    Object.assign(this,details);
  }
}

const decompressors=new Map([
  ['br',promisify(brotliDecompress)],['gzip',promisify(gunzip)],['deflate',promisify(inflate)]
]);
const tooBig='赛事页面过大，请改用赛事详情链接。';
function pageTooLarge(){
  return new PageAccessError(422,tooBig,'body_too_large');
}

async function readBody(res,limit,expected,binary=false) {
  try {
    const type=res.headers['content-type']||'';
    const encoding=String(res.headers['content-encoding']||'identity').trim().toLowerCase();
    if(!expected.test(type)){
      throw new PageAccessError(422,unsupported,'unsupported_content',{
        contentType:type.split(';')[0].trim().slice(0,80),upstreamStatus:res.statusCode
      });
    }
    if(encoding!=='identity'&&!decompressors.has(encoding))throw new PageAccessError(422,unsupported,'invalid_encoding');
    if(Number(res.headers['content-length'])>limit)throw pageTooLarge();
    let size=0;
    const chunks=[];
    for await(const chunk of res){
      size+=chunk.length;
      if(size>limit)throw pageTooLarge();
      chunks.push(chunk);
    }
    let bytes=Buffer.concat(chunks);
    const decompress=decompressors.get(encoding);
    if(decompress){
      try{
        bytes=await decompress(bytes,{maxOutputLength:limit});
      }catch(error){
        if(error.code==='ERR_BUFFER_TOO_LARGE')throw pageTooLarge();
        throw new PageAccessError(422,unsupported,'invalid_encoding');
      }
    }
    if(binary)return bytes;
    const declared=type.match(/charset\s*=\s*["']?([a-zA-Z0-9_-]+)/i)?.[1];
    const head=bytes.subarray(0,2048).toString('latin1');
    const charset=declared||head.match(/<meta\b[^>]*\bcharset\s*=\s*["']?([a-zA-Z0-9_-]+)/i)?.[1]||'utf-8';
    try{
      return new TextDecoder(/^(gb2312|gbk)$/i.test(charset)?'gb18030':charset).decode(bytes);
    }catch{
      throw new PageAccessError(422,'赛事页面使用了无法识别的字符编码。','invalid_encoding');
    }
  }finally{res.destroy()}
}
async function cloudflare(host,request,signal,type=1){
  // Only the public hostname is shared with this explicitly selected resolver.
  const res=await response(request,{
    hostname:'cloudflare-dns.com',path:'/dns-query?name='+encodeURIComponent(host)+'&type='+(type===1?'A':'AAAA'),
    headers:{accept:'application/dns-json','accept-encoding':'identity'}
  },signal);
  if(res.statusCode!==200){
    res.destroy();
    throw new PageAccessError(502,inaccessible,'dns_failed',{upstreamStatus:res.statusCode});
  }
  const text=await readBody(res,65536,/^application\/(?:dns-)?json(?:;|$)/i);
  const answer=JSON.parse(text);
  if(answer.Status!==0)throw new PageAccessError(502,inaccessible,'dns_failed');
  const rows=(Array.isArray(answer.Answer)?answer.Answer:[]).filter(row=>row.type===type);
  if(!rows.length&&type===1)return cloudflare(host,request,signal,28);
  if(!rows.every(row=>isIP(row.data)===(type===1?4:6)))throw new PageAccessError(400,badLink,'blocked_address');
  return rows.map(row=>({address:row.data}));
}

function httpAccessError(res) {
  const upstreamStatus=res.statusCode;
  const details={upstreamStatus};
  let code='http_status';
  if(res.headers['cf-mitigated']==='challenge')code='challenge';
  else if(upstreamStatus===401||upstreamStatus===403||upstreamStatus===451)code='access_denied';
  else if(upstreamStatus===405)code='method_denied';
  else if(upstreamStatus===404||upstreamStatus===410)code='not_found';
  else if(upstreamStatus===429)code='rate_limited';
  else if(upstreamStatus>=500)code='upstream_unavailable';
  const after=res.headers['retry-after'];
  if(typeof after==='string'){
    const ms=/^\d+$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now();
    if(Number.isFinite(ms)&&ms>0)details.retryAfter=ms;
  }
  return new PageAccessError(502,inaccessible,code,details);
}

const transientConnection=new Set(['ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','ETIMEDOUT','EPIPE']);
const transientResponse=new Set([502,504,520,521,522,523,524]);

export function createPageReader(options){
  return createReader(options,false);
}

// Posters must pass the same public DNS, pinned TLS and redirect checks as event pages.
export function createPosterReader(options){
  const read=createReader(options,true);
  return url=>read(url,bytes=>bytes);
}

function createReader({resolve=lookup,request=get,timeout=15000}={},poster) {
  const accept=poster?'image/webp, image/png, image/jpeg, image/avif':'text/html, application/xhtml+xml';
  return async (input,visit)=>{
    const expires=Date.now()+timeout;
    const signal=AbortSignal.timeout(timeout);
    const abort=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    let retriedUpstream=false;

    async function addresses(host,pinned){
      if(pinned.has(host))return pinned.get(host);
      let answers;
      try{
        answers=await Promise.race([abort,process.env.COMPETITION_DNS==='cloudflare'?
          cloudflare(host,request,signal):resolve(host,{all:true})]);
      }catch(error){
        if(signal.aborted||error instanceof PageAccessError&&error.status===400)throw error;
        throw new PageAccessError(502,inaccessible,'dns_failed',{
          upstreamStatus:error.upstreamStatus
        });
      }
      if(!answers.length)throw new PageAccessError(502,inaccessible,'dns_failed');
      if(!answers.every(row=>isPublic(row.address)))throw new PageAccessError(400,badLink,'blocked_address');
      const all=[...new Set(answers.map(row=>row.address))];
      const first=all.find(address=>isIP(address)===4)||all[0];
      const prioritized=[first,...all.filter(address=>address!==first)];
      pinned.set(host,prioritized);
      return prioritized;
    }

    async function fetchPage(url,pinned){
      const candidates=await addresses(url.hostname,pinned);
      for(const [index,address] of candidates.slice(0,2).entries()){
        // HTTP denials are final. A different resolved peer is used only if
        // the first verified public connection could not be established.
        const remaining=expires-Date.now();
        const mayFailOver=index===0&&candidates.length>1&&remaining>3000;
        const attempt=mayFailOver?new AbortController():null;
        const timer=attempt&&setTimeout(()=>attempt.abort(),Math.min(7500,Math.floor(remaining*0.65)));
        timer?.unref();
        const requestSignal=attempt?AbortSignal.any([signal,attempt.signal]):signal;
        const options={
          hostname:address,servername:url.hostname,path:url.pathname+url.search,
          headers:{host:url.hostname,accept,'accept-encoding':'gzip, br, deflate','user-agent':'IAVSE-Competition/1.0'}
        };
        let res;
        try{
          res=await response(request,options,requestSignal);
        }catch(error){
          if(signal.aborted)throw error;
          if(mayFailOver&&(requestSignal.aborted||transientConnection.has(error.code)))continue;
          throw new PageAccessError(502,inaccessible,'connection_failed');
        }finally{
          if(timer)clearTimeout(timer);
        }
        if(index>0){
          pinned.set(url.hostname,[address,...candidates.filter(peer=>peer!==address)]);
        }
        if(transientResponse.has(res.statusCode)&&!retriedUpstream&&!res.headers['retry-after']&&
            !res.headers['cf-mitigated']&&expires-Date.now()>2500){
          retriedUpstream=true;
          res.destroy();
          await delay(250,undefined,{signal});
          return response(request,options,signal);
        }
        return res;
      }
      throw new PageAccessError(502,inaccessible,'connection_failed');
    }

    async function read(link,origin=''){
      let current=submissionUrl(link);
      // Reuse addresses along a same-host redirect chain. A separate document
      // requested by a caller starts with its own public address validation.
      const pinned=new Map();
      for(let redirects=0;redirects<=3;redirects++) {
        const url=new URL(current);
        requireValue(!origin||url.origin===origin,badLink);
        const res=await fetchPage(url,pinned);
        if([301,302,303,307,308].includes(res.statusCode)){
          res.destroy();
          const next=res.headers.location;
          if(typeof next!=='string'||next.length>1500||!URL.canParse(next,current)){
            throw new PageAccessError(502,inaccessible,'invalid_redirect',{upstreamStatus:res.statusCode});
          }
          current=submissionUrl(new URL(next,current).href);
          continue;
        }
        if(res.statusCode!==200){
          const error=httpAccessError(res);
          res.destroy();
          throw error;
        }
        if(poster)return readBody(res,6*1024*1024,/^image\/(?:png|jpeg|webp|avif)\s*(?:;|$)/i,true);
        const html=await readBody(res,maxBytes,/^(?:text\/html|application\/xhtml\+xml)\s*(?:;|$)/i);
        return {html,url:current};
      }
      throw new PageAccessError(502,'页面跳转次数过多，请直接提交赛事详情链接。','redirect_limit');
    }
    try {
      const page=await read(input);
      return await visit(page,link=>read(link,new URL(page.url).origin));
    }catch(error){
      if(signal.aborted)throw new PageAccessError(504,'访问赛事页面超时，请稍后重试。','timeout');
      if(error instanceof HttpError&&error.status===400&&!error.code){
        throw new PageAccessError(400,error.message,'invalid_url');
      }
      if(error instanceof HttpError)throw error;
      throw new PageAccessError(502,inaccessible,'connection_failed');
    }
  };
}
export function createCompetitionExtractor(options) {
  const read=createPageReader(options);
  return input=>read(input,({html,url})=>parseCompetitionPage(html,url));
}
export const extractCompetition=createCompetitionExtractor();

const clean=value=>typeof value==='string'?value.replace(/\s+/g,' ').trim():'';
const plain=value=>clean(DomUtils.textContent(parseDocument(clean(value).slice(0,2000))));
const date=value=>validDay(clean(value).slice(0,10))?clean(value).slice(0,10):'';
const makeDay=(year,month,day)=>date([year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-'));

// Keep the organizer's civil dates. An unqualified second endpoint may roll
// into January, but a missing first year is never guessed from the current date.
function period(text){
  const first=/^(20\d\d)\s*[年./-]\s*(\d\d?)\s*[月./-]\s*(\d\d?)(?!\d)\s*[日号]?/.exec(text);
  if(!first)return [];
  const start=makeDay(first[1],first[2],first[3]);
  if(!start)return [];
  const rest=text.slice(first[0].length);
  const last=/^\s*(?:T?\d{1,2}:\d\d(?::\d\d)?(?:Z|[+-]\d\d:?\d\d)?)?\s*(?:至|到|to|[-–—~～])\s*(?:(20\d\d)\s*[年./-]\s*)?(?:(\d\d?)\s*[月./-]\s*)?(\d\d?)(?![\d:])/i.exec(rest);
  if(!last)return [start];
  const month=last[2]||first[2];
  const year=last[1]||Number(first[1])+Number(Number(month)<Number(first[2]));
  const end=makeDay(year,month,last[3]);
  return [start,end>=start?end:''];
}

function dates(text) {
  let start='',end='',deadline='';
  const labels=/(报名(?:时间|日期)?截止|截止报名|注册截止|registration (?:closes|deadline)|apply by|报名(?:时间|日期|阶段|周期|起止时间)?|registration(?: period)?|(?:比赛|竞赛|开赛|赛事|活动|举办)(?:时间|日期|阶段|周期)?|赛期|赛程安排|(?:event|competition|contest) (?:dates?|duration|period)|開催期間) ?(?:时间|日期)? ?(?:为|是|从|自|on)? ?[:：]? ?(?=20\d\d)/gi;
  for(const match of text.matchAll(labels)){
    const [from,to]=period(text.slice(match.index+match[0].length,match.index+match[0].length+96));
    if(!from)continue;
    if(/截止|closes|deadline|apply by/i.test(match[1]))deadline=deadline||to||from;
    else if(/报名|registration/i.test(match[1]))deadline=deadline||to||'';
    else if(!start){start=from;end=to||''}
  }
  if(!deadline){
    const before=text.match(/20\d\d\s*[年./-]\s*\d{1,2}\s*[月./-]\s*\d{1,2}\s*日?\s*(?:\d{1,2}:\d\d\s*)?(?:报名截止|截止报名)/);
    if(before)deadline=period(before[0])[0]||'';
  }
  return {start,end,deadline};
}

function structured(scripts){
  const events=[];
  for(const script of scripts){
    const raw=DomUtils.textContent(script);
    if(raw.length>256000)continue;
    let parsed;
    try{parsed=JSON.parse(raw)}catch{continue}
    const queue=[parsed];
    for(let i=0;i<queue.length&&i<300;i++){
      const item=queue[i];
      if(!item||typeof item!=='object')continue;
      if([item['@type']].flat().some(type=>typeof type==='string'&&/(?:Event|Hackathon|Competition)$/i.test(type))){
        events.push(item);
        if(events.length>1)return events;
      }
      for(const key of ['@graph','mainEntity','itemListElement','item'])if(item[key])queue.push(item[key]);
      if(Array.isArray(item))queue.push(...item.slice(0,100));
    }
  }
  return events;
}

function locationInfo(event,meta,text) {
  const locations=[event.location].flat().filter(Boolean);
  const place=locations.find(entry=>entry.address)||locations[0];
  const address=place?.address;
  const inText=text.match(/(?:比赛地点|赛事地点|活动地点|举办地(?:点)?|地点|所在城市|location)\s*[:：]?\s*([^\n,，;；。]{1,70})/i)?.[1];
  const location=clean(address)||clean(place)||clean(inText);
  let country=clean(address?.addressCountry?.name)||clean(address?.addressCountry)||meta.get('place:location:country_name')||'';
  if(/^[a-z]{2}$/i.test(country))country=new Intl.DisplayNames('zh-CN',{type:'region',fallback:'none'}).of(country.toUpperCase())||'';
  if(/^China$/i.test(country))country='中国';
  let region=clean(address?.addressLocality)||clean(address?.addressRegion)||meta.get('place:location:locality')||location;
  const city=/^(?:中国\s*)?(?:[\u4e00-\u9fff]{2,8}省)?([\u4e00-\u9fff]{2,7}?)市/.exec(region)?.[1]||
    /^(?:中国\s*)?(北京|上海|武汉|杭州|广州|深圳|成都|重庆|西安|南京|天津|苏州|长沙|青岛|香港|澳门|台北)/.exec(region)?.[1];
  if(city){country=country||'中国';region=city}
  if(/^(?:线上|在线|网络|online|virtual|remote|待定)/i.test(region))region='';
  const channel=clean(event.eventAttendanceMode);
  const virtual=locations.some(entry=>entry['@type']==='VirtualLocation');
  const physical=locations.some(entry=>entry['@type']==='Place')||!!region;
  const hybrid=/MixedEvent|hybrid|线上\s*(?:\+|和|及|与|、)?\s*线下/i;
  const mode=hybrid.test(channel)?'hybrid':/OnlineEvent/i.test(channel)?'online':/OfflineEvent/i.test(channel)?'offline':
    virtual&&physical||hybrid.test(text)?'hybrid':virtual||/线上(?:比赛|赛|黑客松|举办)|(?:比赛|活动|形式|地点)\s*[:：]?\s*(?:线上|在线)|\bonline\b/i.test(text)?'online':
    physical||/线下(?:比赛|赛|黑客松|举办)|\bin.person\b/i.test(text)?'offline':'unknown';
  return {country,region,mode};
}

export function pageInfo(html,input,strict=false) {
  const url=submissionUrl(input);
  requireValue(html.length<=maxBytes&&(html.match(/</g)||[]).length<=60000,unsupported,422);
  const doc=parseDocument(html);
  const tags=name=>DomUtils.getElementsByTagName(name,doc,true,100);
  const meta=new Map();
  for(const {attribs:a} of tags('meta')){
    const key=clean(a.property||a.name||a.itemprop).toLowerCase();
    if(key&&a.content)meta.set(key,clean(a.content));
  }
  const events=structured(tags('script').filter(node=>/^application\/ld\+json/i.test(node.attribs.type)));
  const event=events[0]||{};
  const scheduleLink=strict?keyDatesLink(tags('a'),url):'';
  const articles=strict?tags('article'):[];
  // Detail pages often use one article per track. Only multiple independently
  // dated article cards are evidence of a list.
  const list=articles.length>1&&articles.filter(node=>
    /20\d\d\s*[-./年]\s*\d/.test(DomUtils.textContent(node))).length>1;
  for(const name of ['script','style','noscript','template','nav','footer','svg'])for(const el of tags(name))DomUtils.removeElement(el);
  const textOf=name=>{const node=tags(name)[0];return node?clean(DomUtils.textContent(node)):''};
  const titles=[clean(event.name),meta.get('og:title'),textOf('h1'),meta.get('twitter:title'),textOf('title')].filter(Boolean).map(s=>s.slice(0,175));
  const title=titles[0]||'';
  const summary=plain(event.description||meta.get('og:description')||meta.get('description')||meta.get('twitter:description'));
  // Separate visual blocks without joining unrelated labels to dates or locations.
  const chunks=[];
  const stack=[tags('main')[0]||tags('body')[0]||doc];
  while(stack.length){
    const node=stack.pop();
    if(strict&&node.attribs&&('hidden' in node.attribs||node.attribs['aria-hidden']==='true'||
      /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(node.attribs.style)||node.name==='aside'))continue;
    if(['script','style','noscript','template','nav','footer','svg'].includes(node.name))continue;
    if(node.type==='text')chunks.push(node.data);
    if(/^(?:p|br|div|li|dt|dd|tr|th|td|section|h[1-6])$/.test(node.name))chunks.push('\n');
    if(node.children)for(let i=node.children.length-1;i>=0;i--)stack.push(node.children[i]);
  }
  const body=chunks.join(' ').slice(0,100000);
  const text=[title,body,summary].join('\n').normalize('NFKC');
  return {url,meta,event,events,titles,title,summary,body,text,scheduleLink,list,doc};
}

export function parseCompetitionPage(html,input) {
  const {url,meta,event,title,summary,text}=pageInfo(html,input);
  const schedule=dates(clean(text));
  const start=date(event.startDate)||date(meta.get('event:start_time'))||date(meta.get('startdate'))||schedule.start;
  const end=date(event.endDate)||date(meta.get('event:end_time'))||date(meta.get('enddate'))||schedule.end;
  const deadline=date(event.registrationDeadline)||date(meta.get('registrationdeadline'))||schedule.deadline;
  const description=title+' '+summary;
  const kind=/黑客松|hackathon|hack day|ハッカソン/i.test(description)?'hackathon':
    /算法|编程|程序设计|programming|codeforces|atcoder/i.test(description)?'programming':
    /创新|创业|innovation|startup/i.test(description)?'innovation':
    /全国|国家级|中国大学生/.test(description)?'national':'platform';
  requireValue(!/^(?:just a moment|access denied|登录|安全验证|验证码|403|404|sign in)/i.test(title),'该页面需要登录或验证，请提供可直接访问的赛事链接。',422);
  if(!title||!(event.name||start||deadline||/黑客松|竞赛|比赛|挑战赛|大赛|赛事|hackathon|contest|competition|challenge|ハッカソン/i.test(description))){
    throw Object.assign(new HttpError(422,'未能从页面中识别赛事信息，请核对链接或手动补充。'),{pageUrl:url});
  }
  const item=normalizeRecord({title,summary,url,kind,start,end:end>=start?end:'',deadline,...locationInfo(event,meta,text)},'submission');
  requireValue(item,'无法识别有效的赛事信息。',422);
  return Object.fromEntries(['title','url','kind','mode','country','region','start','end','deadline','summary'].map(key=>[key,item[key]]));
}

// Automated reminders need stronger proof than a draft going to a human reviewer.
// Only visible registration text on a single edition's page qualifies.
function keyDatesLink(anchors,url){
  const links=new Set();
  for(const node of anchors){
    if(!/^(?:赛程(?:安排)?|賽程(?:安排)?|重要日期|活动日程|活動日程|比赛日程|赛事日程|关键日期|日程安排|key dates|important dates|(?:event |competition )?schedule|timeline)$/i.test(clean(DomUtils.textContent(node))))continue;
    const href=node.attribs.href;
    if(!href||href.startsWith('#')||!URL.canParse(href,url))continue;
    const page=new URL(href,url);
    if(page.origin!==new URL(url).origin)continue;
    try{
      const key=submissionUrl(page.href);
      if(key!==url)links.add(key);
    }catch{/* Ignore invalid links, never request them. */}
  }
  return links.size===1?[...links][0]:'';
}

const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const monthNumber=value=>months.indexOf(value.toLowerCase().slice(0,3))+1;
const month='(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const monthFirst=new RegExp('^'+month+' (\\d{1,2})(?:st|nd|rd|th)?,? (20\\d\\d)(?!\\d)','i');
const dayFirst=new RegExp('^(\\d{1,2})(?:st|nd|rd|th)? '+month+',? (20\\d\\d)(?!\\d)','i');
const clock=/^(?:[ T](?:at )?\d{1,2}:\d\d(?::\d\d)?(?: ?[ap]m)?)/i;
function literalDate(text){
  const iso=/^(20\d\d) ?[年./-] ?(\d{1,2}) ?[月./-] ?(\d{1,2})(?!\d)(?: ?[日号])?/.exec(text);
  const md=monthFirst.exec(text);
  const dm=dayFirst.exec(text);
  const match=iso||md||dm;
  if(!match)return null;
  const day=iso?makeDay(iso[1],iso[2],iso[3]):md?makeDay(md[3],monthNumber(md[1]),md[2]):makeDay(dm[3],monthNumber(dm[2]),dm[1]);
  const time=clock.exec(text.slice(match[0].length))?.[0]||'';
  return day?{day,length:match[0].length+time.length}:null;
}

function registrationDate(text,closing){
  const first=literalDate(text);
  if(!first)return null;
  const between=/^ ?(?:至|到|through|to|[-–—~～]) ?/i.exec(text.slice(first.length));
  if(!between)return closing?first:null;
  const offset=first.length+between[0].length;
  const tail=text.slice(offset);
  let last=literalDate(tail);
  if(!last){
    const short=/^(?:(\d{1,2}) ?[月./-] ?)?(\d{1,2})(?![\d:])(?: ?日)?/.exec(tail);
    if(!short)return null;
    const [year,month]=first.day.split('-').map(Number);
    const next=Number(short[1]||month);
    const day=makeDay(year+Number(next<month),next,short[2]);
    last={day,length:short[0].length+(clock.exec(tail.slice(short[0].length))?.[0].length||0)};
  }
  return last.day>=first.day?{day:last.day,length:offset+last.length}:null;
}

const signups=/(?:报名|報名|注册|註冊)(?:时间|時間|日期|阶段|階段|期间|期間|期限|起止时间)?(?:截止|截至|结束|結束)?(?:时间|時間|日期|日)?|截止(?:报名|報名)|\b(?:registrations?|applications?|sign[ -]?ups?)(?: (?:deadline|closes?|end(?:s)?|period|window|dates?|open(?:s)?))?\b|\b(?:apply|register|sign up) by\b/gi;
const closingLabel=/截止|截至|结束|結束|deadline|close|ends?| by$/i;
const wrongTarget=/提交|作品|投稿|收件|志愿者|志願者|观众|觀眾|早鸟|早鳥|候补|教练|上届|上屆|往届|往屆|去年|历年|歷年|往年|历史|歷史|withdraw|past |prior |previous |last year|early bird|volunteer|mentor|spectator|workshop|submissions?|waitlist/i;
function registrationProof(body){
  if(/滚动(?:开放|报名|申请)|滾動(?:開放|報名|申請)|长期开放|随到随报|[额額][满滿]|招满为止|rolling (?:admission|application|registration|basis)|until (?:full|capacity)|first come[, -]+first served/i.test(body))return false;
  const lines=body.split(/[\n。；;]+/).map(clean).filter(Boolean);
  const facts=new Map();
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    for(const match of line.matchAll(signups)){
      const before=line.slice(Math.max(0,match.index-55),match.index);
      if(wrongTarget.test(before))continue;
      const sample=(line.slice(match.index,match.index+120)+' '+(lines[i+1]||'').slice(0,100)).slice(0,120);
      const tail=sample.slice(match[0].length);
      const prefix=/^ ?[:：]? ?(?:(?:为|為|是|于|於|将于|將於|on|is|from|by|until|through|即日起至|即日起到|自|从|至) ?)?/i.exec(tail)[0];
      const offset=match[0].length+prefix.length;
      const closing=closingLabel.test(match[0])||/至|即日起到|by|until|through/i.test(prefix);
      const stamp=registrationDate(sample.slice(offset),closing);
      if(stamp){
        const stop=offset+stamp.length;
        const after=line.slice(match.index+stop);
        if(/^(?: ?(?:公布|发布|公佈|公告|开放|開放|开始|開始|投稿|作品|提交|is announced|opens?))/i.test(after))continue;
        facts.set(stamp.day,sample.slice(0,stop));
      }else if(closing){
        const previous=before.trim()||lines[i-1]||'';
        const reverse=literalDate(previous);
        if(reverse&&previous.length===reverse.length)facts.set(reverse.day,previous+' '+match[0]);
      }
    }
  }
  if(facts.size>1)return false;
  if(!facts.size)return null;
  const [[deadline,evidence]]=facts;
  return {deadline,evidence};
}

const identity=text=>clean(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  .replace(/(?:线上|线下|online|offline)?(?:黑客松|hackathon)$/,'');
const unrelated=/归档|歷史|历史|往届|往屆|历届|歷屆|赛事列表|活动一览|活動一覽|活动列表|赛事汇总|回顾|回顧|获奖|獲獎|入选名单|入選名單|结果公示|結果公布|比赛结果|\b(?:past events|archive[sd]?|event list|winners?|results?|recap|calendar)\b/i;
function inspectDeadline({html,url},event){
  const page=pageInfo(html,url,true);
  const key=identity(event?.title);
  if(key.length<3||event.isArchive||page.list||page.events.length>1||page.titles.some(s=>unrelated.test(s))||unrelated.test(new URL(url).pathname))return {};
  const year=(event.start||event.end||'').slice(0,4);
  const matching=page.titles.filter(title=>[title,...title.split(/[｜|·]| [—-] /)].some(part=>{
    const actual=identity(part);
    return actual===key||actual===key+year||actual===year+key||
      actual.replace(/^第[一二三四五六七八九十百\d]+[届屆]/,'')===key;
  }));
  if(!matching.length)return {};
  const labels=dates(clean(page.body.normalize('NFKC')));
  const starts=[date(page.event.startDate),date(page.meta.get('event:start_time')),labels.start].filter(Boolean);
  const ends=[date(page.event.endDate),date(page.meta.get('event:end_time')),labels.end].filter(Boolean);
  if(event.start&&starts.some(day=>day!==event.start)||event.end&&ends.some(day=>day!==event.end))return {};
  const proof=registrationProof(page.body);
  if(proof===false)return {};
  if(!proof)return {link:page.scheduleLink};
  const heading=page.titles.filter(title=>identity(title).includes(key)).join(' ');
  const years=heading.match(/20\d\d/g)||[];
  if(year&&years.length&&!years.includes(year))return {};
  const dated=event.start&&starts.includes(event.start);
  const edition=clean(event.title).match(/第[一二三四五六七八九十百\d]+[届屆]|#\d+/)?.[0];
  const exact=key.length>=5&&matching.some(title=>identity(title)===key);
  const nearby=event.start&&exact&&Math.abs(Date.parse(event.start)-Date.parse(proof.deadline))<=45*86400000;
  if(!dated&&!nearby&&!(year&&years.includes(year))&&!(edition&&heading.includes(edition)))return {};
  const reference=event.start||event.end||starts[0];
  if(!validDay(reference)||proof.deadline>(event.end||reference)||Date.parse(reference)-Date.parse(proof.deadline)>366*86400000)return {};
  return {proof:{...proof,url:page.url}};
}

export function parseRegistrationDeadline(html,url,event){
  return inspectDeadline({html,url},event).proof||null;
}
export function createDeadlineExtractor(options){
  const read=createPageReader(options);
  return (url,event)=>read(url,async(page,follow)=>{
    const result=inspectDeadline(page,event);
    if(result.proof||!result.link)return result.proof||null;
    const child=await follow(result.link);
    return parseRegistrationDeadline(child.html,child.url,event);
  });
}
const readRegistration=createDeadlineExtractor();
export async function extractRegistrationDeadline(url,event){
  return readRegistration(url,event);
}
