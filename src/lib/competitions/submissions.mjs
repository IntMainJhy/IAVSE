import {randomUUID} from 'node:crypto';
import {currentUser,serviceRequest,clientIp} from '../auth.mjs';
import {db,transaction,hash,limited,now,recordAudit,getConfig} from '../db.mjs';
import {requireValue} from '../content.mjs';
import {extractCompetition,submissionUrl} from './extract.mjs';
import {normalizeRecord,sameCompetition} from './records.mjs';
import {readCompetitions} from './index.mjs';
import {ensureSubmissions,submissionSource} from './submission-store.mjs';

const sourceId=submissionSource.id;
const queryStatus=['pending','approved','rejected','removed'];
function linkKey(input) {
  const url=new URL(input);
  for(const key of [...url.searchParams.keys()])if(/^(utm_|gclid$|fbclid$)/i.test(key))url.searchParams.delete(key);
  url.searchParams.sort();
  if(!url.hash.startsWith('#/'))url.hash='';
  return url.origin+url.pathname.replace(/\/+$/,'')+url.search+url.hash;
}
function duplicate(d,urls,event=null,skip='',directory=readCompetitions().items){
  const keys=new Set(urls.map(linkKey));
  // An aggregate may expose a different primary URL from the one the visitor shared.
  const ids=new Set(urls.map(url=>hash(url).slice(0,20)));
  const matches=other=>keys.has(linkKey(other.url)) || (other.entry&&keys.has(linkKey(other.entry))) ||
    ids.has(other.id) || other.aliases?.some(id=>ids.has(id)) ||
    (event && sameCompetition(event,other));
  const found=directory.find(matches);
  if(found)return {status:'listed',eventId:found.id,title:found.title};
  const active=d.prepare("SELECT id,original,target,event,status FROM competition_submissions WHERE status IN ('pending','approved') AND id<>?");
  for(const row of active.iterate(skip)){
    const other=JSON.parse(row.event);
    if(keys.has(row.original)||keys.has(row.target)||matches(other)){
      if(row.status==='pending')return {status:'queued'};
      const current=directory.find(item=>item.id===other.id||item.aliases?.includes(other.id));
      return {status:'listed',eventId:current?.id||other.id,title:other.title};
    }
  }
  return null;
}

function receipt(row){
  const {id,status,reason,created,reviewed}=row;
  const {id:eventId,title,url,start,end,deadline,kind,mode,country,region}=JSON.parse(row.event);
  return {id,status,reason,created,reviewed,eventId,title,url,start,end,deadline,kind,mode,country,region,
    incomplete:!!row.incomplete};
}

// No account is needed to suggest a public link. Nothing submitted here is published automatically.
export async function submissionApi(req,method,input,extract=extractCompetition){
  requireValue(serviceRequest(req),'当前入口未开放赛事投稿',403);
  const user=currentUser(req);
  requireValue(!user||user.status==='active','账号已受限',403);
  const d=db();
  ensureSubmissions(d);
  if(method==='GET'){
    const items=user?d.prepare('SELECT * FROM competition_submissions WHERE owner=? ORDER BY created DESC LIMIT 20').all(user.id).map(receipt):[];
    return {items,signedIn:!!user};
  }
  requireValue(!getConfig('community').paused,'投稿已暂停',403);
  requireValue(Object.keys(input).length===1&&typeof input.url==='string','只需提交一个公开赛事链接');
  const original=submissionUrl(input.url);
  const ip=clientIp(req);
  const bucket=user?'account:'+user.id:'guest:'+ip;
  const uncategorized=!user&&['unknown','untrusted'].includes(ip);
  requireValue(!limited('contest-post:'+hash(bucket),uncategorized?30:10,600000),'提交频繁，请稍后再试',429);
  const known=duplicate(d,[original]);
  if(known)return known;
  requireValue(!limited('contest-fetch:global',60,60000),'投稿较多，请稍后再试',429);

  // No lock spans DNS or network I/O. Only successfully checked public HTML pages may
  // fall back to manual completion when client-side rendering hides the event details.
  let raw,incomplete=false;
  try{raw=await extract(original)}
  catch(error){
    if(error.status!==422||!error.pageUrl)throw error;
    incomplete=true;
    raw={url:submissionUrl(error.pageUrl),title:new URL(error.pageUrl).hostname,kind:'innovation',mode:'unknown'};
  }
  const event=normalizeRecord(raw,sourceId);
  requireValue(event,'未识别出有效赛事，请使用主办方详情页',422);
  return transaction(connection=>{
    // Two visitors can submit different links to the same event during extraction.
    const existing=duplicate(connection,[original,event.url],event);
    if(existing)return existing;
    const id=randomUUID();
    connection.prepare(`INSERT INTO competition_submissions
      (id,owner,original,target,event,incomplete,created,status) VALUES(?,?,?,?,?,?,?,'pending')`)
      .run(id,user?.id||null,linkKey(original),linkKey(event.url),JSON.stringify(event),Number(incomplete),now());
    return receipt(connection.prepare('SELECT * FROM competition_submissions WHERE id=?').get(id));
  });
}

const limits={title:175,summary:260,country:55,region:80,start:10,end:10,deadline:10,kind:16,mode:16};
function editedEvent(previous,input){
  requireValue(input&&typeof input==='object'&&!Array.isArray(input),'请核实赛事信息');
  const fields={};
  for(const [key,value] of Object.entries(input)){
    requireValue(Object.hasOwn(limits,key)&&typeof value==='string'&&value.length<=limits[key],'赛事字段无效');
    fields[key]=value.trim();
  }
  // The reviewed link is immutable. Changing it would bypass extraction and URL checks.
  const event=normalizeRecord({...previous,...fields},sourceId);
  requireValue(event&&event.title!==new URL(event.url).hostname,'请补全赛事名称并核对日期、分类和形式');
  requireValue(event.start||event.deadline,'请核实开赛日或报名截止日，不能使用投稿截止日代替');
  requireValue(!event.end||!event.deadline||event.deadline<=event.end,'报名截止日期不能晚于赛事结束日期');
  return event;
}

export function reviewQueue(params){
  const d=db();
  ensureSubmissions(d);
  const status=params.get('status')||'pending';
  requireValue(queryStatus.includes(status),'审核状态无效');
  const counts=Object.fromEntries(d.prepare('SELECT status,COUNT(*) AS n FROM competition_submissions GROUP BY status').all().map(r=>[r.status,r.n]));
  const pages=Math.max(1,Math.ceil((counts[status]||0)/12));
  const page=Math.max(1,Math.min(pages,Math.floor(Number(params.get('page')))||1));
  const rows=d.prepare(`SELECT * FROM competition_submissions WHERE status=? ORDER BY created DESC,rowid DESC LIMIT 12 OFFSET ?`)
    .all(status,(page-1)*12);
  const directory=rows.length&&status==='pending'?readCompetitions().items:[];
  const items=rows.map(row=>{
    const event=JSON.parse(row.event);
    const conflict=status==='pending'?duplicate(d,[row.original,event.url],event,row.id,directory):null;
    return {...receipt(row),summary:event.summary,version:row.version,conflict};
  });
  return {counts,items,page,pages,status};
}

// The route runs the existing owner-only admin check before calling either review function.
export function reviewSubmission(actor,input){
  const {action,id,version}=input;
  requireValue(typeof id==='string'&&Number.isInteger(version)&&['approve','reject','remove'].includes(action),'审核参数无效');
  const allowed=['action','id','version',action==='approve'?'fields':'reason'];
  requireValue(Object.keys(input).every(key=>allowed.includes(key)),'审核字段无效');
  ensureSubmissions(db());
  return transaction(d=>{
    const row=d.prepare('SELECT * FROM competition_submissions WHERE id=?').get(id);
    requireValue(row,'投稿不存在',404);
    requireValue(row.version===version&&row.status===(action==='remove'?'approved':'pending'),'审核状态已变化，请刷新列表',409);
    const status={approve:'approved',reject:'rejected',remove:'removed'}[action];
    const reason=typeof input.reason==='string'?input.reason.trim():'';
    let event=JSON.parse(row.event);
    if(action==='approve'){
      event=editedEvent(event,input.fields);
      const existing=duplicate(d,[row.original,event.url],event,id);
      requireValue(!existing,'该赛事已收录或存在重复投稿，请核实后处理',409);
    }else{
      requireValue(reason.length>=2&&reason.length<=160,'请填写 2–160 字的处理原因');
    }
    const at=now();
    d.prepare(`UPDATE competition_submissions SET status=?,version=version+1,event=?,incomplete=?,reason=?,reviewed=? WHERE id=?`)
      .run(status,JSON.stringify(event),action==='approve'?0:row.incomplete,reason,at,id);
    recordAudit(actor,'site_competition_'+action,id,{eventId:event.id,version:version+1});
    if(row.owner){
      const label={approve:'赛事已收录',reject:'赛事投稿未通过',remove:'投稿赛事已下架'}[action];
      d.prepare(`INSERT INTO community_notifications(id,user_id,title,message,href,created) VALUES(?,?,?,?,?,?)`)
        .run(randomUUID(),row.owner,label,'「'+event.title+'」'+(reason?' · '+reason:'已加入竞赛日历。'),
          action==='approve'?'/competitions?event='+event.id:'/competitions?view=submit',at);
    }
    return {status,eventId:event.id};
  });
}
