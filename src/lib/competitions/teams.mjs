import {randomUUID} from 'node:crypto';
import {currentUser, localRequest, publishingQualified, serviceRequest} from '../auth.mjs';
import {accountWithPolicy} from '../community.mjs';
import {policyBundle} from '../community-policies.mjs';
import {requireValue} from '../content.mjs';
import {db, getConfig, limited, now, recordAudit, transaction} from '../db.mjs';
import {moderationSettings, screenContent} from '../moderation.mjs';
import {canRecruit} from './model.mjs';
import {readCompetitions} from './index.mjs';

const initialized=new WeakSet();
function ensureTables(d){
  if(initialized.has(d))return;
  d.exec(`
    CREATE TABLE IF NOT EXISTS competition_teams (
      id TEXT PRIMARY KEY, competition_id TEXT NOT NULL, competition_title TEXT NOT NULL,
      captain TEXT NOT NULL REFERENCES community_users(id), name TEXT NOT NULL,
      description TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity BETWEEN 2 AND 12),
      created TEXT NOT NULL, closed TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS team_recruiting ON competition_teams(captain,competition_id) WHERE closed IS NULL;
    CREATE INDEX IF NOT EXISTS team_event ON competition_teams(competition_id,created DESC);
    CREATE TABLE IF NOT EXISTS competition_applications (
      id TEXT PRIMARY KEY, team TEXT NOT NULL REFERENCES competition_teams(id),
      applicant TEXT NOT NULL REFERENCES community_users(id), note TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','accepted','rejected','withdrawn','left','closed')),
      updated TEXT NOT NULL, UNIQUE(team,applicant)
    );
    CREATE INDEX IF NOT EXISTS team_requests ON competition_applications(team,status,updated);
    CREATE INDEX IF NOT EXISTS team_applicant ON competition_applications(applicant,status);
    CREATE TABLE IF NOT EXISTS competition_team_messages (
      id INTEGER PRIMARY KEY, team TEXT NOT NULL REFERENCES competition_teams(id),
      author TEXT NOT NULL REFERENCES community_users(id), body TEXT NOT NULL, created TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS team_conversation ON competition_team_messages(team,id DESC);
  `);
  initialized.add(d);
}

function access(req,user){
  if(!user)return 'guest';
  if(!publishingQualified(user,req)||user.role!=='owner'&&accountWithPolicy(req,user).needsPolicyAcceptance)return 'account';
  if(getConfig('community').paused||!policyBundle(req).ready||moderationSettings().mode==='manual')return 'paused';
  return 'ready';
}

function checkedText(raw,max){
  requireValue(typeof raw==='string'&&raw.length<=max,'请检查文字长度');
  const text=raw.normalize('NFKC').trim();
  requireValue(text.length>=2&&text.length<=max,'请检查文字长度');
  // This board has no manual review queue. Never send unapproved text to another user.
  requireValue(!/[<>@\p{Cf}]|[\u0000-\u0009\u000b-\u001f\u007f]|(?:javascript|data|file|mailto):|www\.|(?:\d[\s-]*){10}/iu.test(text)
    &&screenContent(text).decision==='approved','请使用纯文字，不要填写联系方式、链接或需人工审核的内容',422);
  return text;
}

function idOf(raw){
  requireValue(typeof raw==='string'&&/^[a-f0-9-]{36}$/.test(raw),'无效的组队编号');
  return raw;
}

function notify(d,recipient,team,title,message){
  d.prepare('INSERT INTO community_notifications(id,user_id,title,message,href,created) VALUES(?,?,?,?,?,?)')
    .run(randomUUID(),recipient,title,'「'+team.name+'」'+message,'/competitions?view=teams&event='+encodeURIComponent(team.competition_id),now());
}

function eventIds(item){
  return [item.id,...(item.aliases||[])];
}
function availableEvents(){
  const {items,today}=readCompetitions();
  return new Map(items.filter(item=>canRecruit(item,today)).flatMap(item=>eventIds(item).map(id=>[id,item])));
}

// Match the community's public identity filter. A local test account can never
// publish a team, an application or a profile on a public deployment.
function activeUser(req,alias='u'){
  return `${alias}.status='active' AND (${alias}.role='owner' OR ${alias}.verification IN ('verified','accepted'${localRequest(req)?",'local_test'":''}))`;
}
function memberCount(d,team){
  // A temporarily restricted account keeps its seat, so restoring it cannot overfill a team.
  return 1+d.prepare(`SELECT count(*) n FROM competition_applications a JOIN community_users u ON u.id=a.applicant
    WHERE a.team=? AND a.status='accepted' AND u.status<>'closed'`).get(team).n;
}

function list(d,req,user,url,events){
  const competitionId=url.searchParams.get('competitionId')||'',mine=url.searchParams.get('mine')==='1';
  requireValue(!competitionId||/^[a-f0-9]{20}$/.test(competitionId),'赛事编号无效');
  requireValue(!mine||user,'请先登录',401);
  if(!serviceRequest(req))return {items:[],page:1,pages:1,total:0,gate:'paused'};
  const viewer=user?.id||'',gate=access(req,user);
  const query=`FROM competition_teams t JOIN community_users c ON c.id=t.captain
    LEFT JOIN competition_applications a ON a.team=t.id AND a.applicant=?
    WHERE (?='' OR t.competition_id IN (SELECT value FROM json_each(?))) AND (
      (t.captain=? OR a.status IN ('pending','accepted'))
      ${mine?'':`OR (t.closed IS NULL AND t.competition_id IN (SELECT value FROM json_each(?))
                    AND ${activeUser(req,'c')})`}
    )`;
  const filter=events.get(competitionId);
  const params=[viewer,competitionId,JSON.stringify(filter?eventIds(filter):[competitionId]),viewer];
  if(!mine)params.push(JSON.stringify([...events.keys()]));
  const total=d.prepare('SELECT COUNT(*) n '+query).get(...params).n;
  const pages=Math.max(1,Math.ceil(total/12));
  const page=Math.min(pages,Math.max(1,Math.floor(Number(url.searchParams.get('page')))||1));
  const rows=d.prepare(`SELECT t.*,c.nickname,c.status,c.verification,c.role,a.status AS application ${query}
    ORDER BY (t.captain=? OR coalesce(a.status IN ('pending','accepted'),0)) DESC,t.created DESC,t.id LIMIT 12 OFFSET ?`)
    .all(...params,viewer,(page-1)*12);
  const items=rows.map(row=>{
    const captain=row.captain===viewer;
    const role=captain?'captain':row.application==='accepted'?'member':row.application==='pending'?'pending':row.application==='rejected'?'rejected':'visitor';
    const event=events.get(row.competition_id),visible=publishingQualified(row,req);
    const count=memberCount(d,row.id);
    const status=row.closed||!visible?'closed':!event?'expired':count>=row.capacity?'full':'open';
    const item={id:row.id,competitionId:event?.id||row.competition_id,competitionTitle:event?.title||row.competition_title,
      name:visible?row.name:'',description:visible?row.description:'',captain:visible?row.nickname:'',
      count,capacity:row.capacity,status,role};
    if((captain||role==='member')&&publishingQualified(user,req)){
      const people=d.prepare(`SELECT a.id,a.status,a.note,u.nickname FROM competition_applications a
        JOIN community_users u ON a.applicant=u.id WHERE a.team=? AND (a.status='accepted' OR (a.status='pending' AND ?))
        AND ${activeUser(req)} ORDER BY a.updated`).all(row.id,Number(captain));
      item.members=people.filter(p=>p.status==='accepted').map(p=>p.nickname);
      if(captain)item.requests=people.filter(p=>p.status==='pending').map(p=>({id:p.id,name:p.nickname,note:p.note}));
      item.messages=d.prepare(`SELECT m.id,u.nickname AS name,m.body,m.created FROM competition_team_messages m
        JOIN community_users u ON u.id=m.author WHERE m.team=? AND ${activeUser(req)}
        ORDER BY m.id DESC LIMIT 20`).all(row.id);
    }
    return item;
  });
  return {items,page,pages,total,gate};
}

function create(d,user,input,events){
  const event=events.get(input.competitionId);
  requireValue(event,'赛事已截止或暂不可组队',409);
  const {capacity}=input,min=event.teamMin??2,max=event.teamMax??12;
  requireValue(Number.isInteger(capacity)&&capacity>=min&&capacity<=max,'队伍须为 '+min+'–'+max+' 人');
  const name=checkedText(input.name,36),description=checkedText(input.description,400);
  requireValue(!name.includes('\n')&&screenContent(name+' '+description).decision==='approved','请检查队名和招募说明',422);
  requireValue(!d.prepare('SELECT 1 FROM competition_teams WHERE captain=? AND competition_id IN (SELECT value FROM json_each(?)) AND closed IS NULL').get(user.id,JSON.stringify(eventIds(event))),
    '你已在这场赛事中发起组队',409);
  requireValue(!limited('team-create:'+user.id,5,86400000,d),'每天最多发起 5 次组队',429);
  const id=randomUUID();
  d.prepare(`INSERT INTO competition_teams(id,competition_id,competition_title,captain,name,description,capacity,created)
    VALUES(?,?,?,?,?,?,?,?)`).run(id,event.id,event.title,user.id,name,description,capacity,now());
  recordAudit(user,'competition_team_create',id,{competitionId:event.id});
  return {id};
}

function finishPending(d,team,message){
  const recipients=d.prepare("SELECT applicant FROM competition_applications WHERE team=? AND status='pending'").all(team.id);
  d.prepare("UPDATE competition_applications SET status='closed',note='',updated=? WHERE team=? AND status='pending'").run(now(),team.id);
  for(const {applicant} of recipients)notify(d,applicant,team,'组队申请已结束',message);
}

function message(d,team,user,input,req){
  const members=d.prepare(`SELECT a.applicant FROM competition_applications a JOIN community_users u ON a.applicant=u.id
    WHERE a.team=? AND a.status='accepted' AND ${activeUser(req)}`).all(team.id);
  const recipients=[team.captain,...members.map(row=>row.applicant)];
  requireValue(recipients.includes(user.id),'仅队员可留言',403);
  requireValue(publishingQualified(d.prepare('SELECT role,status,verification FROM community_users WHERE id=?').get(team.captain),req),'队伍不可用',404);
  const body=checkedText(input.body,400);
  requireValue(!limited('team-message:'+user.id,30,86400000,d),'每天最多发送 30 条队内留言',429);
  d.prepare('INSERT INTO competition_team_messages(team,author,body,created) VALUES(?,?,?,?)').run(team.id,user.id,body,now());
  for(const member of recipients){
    if(member===user.id||limited('team-alert:'+team.id+':'+member,1,60000,d))continue;
    notify(d,member,team,'收到队内留言','有新留言，请在组队大厅查看。');
  }
}

function change(d,req,user,input,events){
  const {action}=input;
  requireValue(['create','apply','withdraw','accept','reject','leave','close','message'].includes(action),'组队操作无效');
  const fields=action==='create'?['competitionId','name','capacity','description']:
    ['teamId',...({apply:['note'],message:['body'],accept:['applicationId'],reject:['applicationId']}[action]||[])];
  requireValue(Object.keys(input).every(key=>key==='action'||fields.includes(key)),'组队字段无效');
  if(!['withdraw','leave','close'].includes(action)){
    const gate=access(req,user);
    requireValue(gate==='ready',gate==='paused'?'暂时无法发布新的组队内容':'请先确认社区规则和账号发布权限',403);
    // Legacy administrator sessions use the same managed identity as community posts.
    if(user.id==='owner')d.prepare(`INSERT OR IGNORE INTO community_users
      (id,username,password,nickname,role,status,verification,created,updated)
      VALUES('owner',?,'!managed-owner!',?,'owner','active','local_test',?,?)`)
      .run('owner-identity-'+randomUUID(),getConfig('profile').name,now(),now());
  }
  if(action==='create')return create(d,user,input,events);
  const team=d.prepare('SELECT * FROM competition_teams WHERE id=?').get(idOf(input.teamId));
  requireValue(team,'队伍不存在',404);
  const captain=team.captain===user.id;
  if(['accept','reject','close'].includes(action))requireValue(captain,'仅队长可以操作',403);

  if(action==='message'){
    message(d,team,user,input,req);
  }else if(action==='leave'||action==='withdraw'){
    const leaving=action==='leave';
    const result=d.prepare("UPDATE competition_applications SET status=?,note='',updated=? WHERE team=? AND applicant=? AND status=?")
      .run(leaving?'left':'withdrawn',now(),team.id,user.id,leaving?'accepted':'pending');
    requireValue(result.changes,'申请状态已更新',409);
    if(leaving)notify(d,team.captain,team,'有成员退出队伍','有成员退出，请查看最新队伍名单。');
  }else if(action==='close'){
    requireValue(!team.closed,'招募已经关闭',409);
    d.prepare('UPDATE competition_teams SET closed=? WHERE id=?').run(now(),team.id);
    finishPending(d,team,'已关闭招募，请查看其他队伍。');
  }else{
    requireValue(!team.closed&&events.has(team.competition_id),'招募已经结束',409);
    requireValue(publishingQualified(d.prepare('SELECT role,status,verification FROM community_users WHERE id=?').get(team.captain),req),'队伍不可用',404);
    const count=memberCount(d,team.id);
    requireValue(count<team.capacity,'队伍已满',409);
    if(action==='apply'){
      requireValue(!captain,'不能申请自己的队伍',409);
      const note=checkedText(input.note,240);
      const pending=d.prepare("SELECT count(*) n FROM competition_applications WHERE team=? AND status='pending'").get(team.id).n;
      requireValue(pending<30,'等待审批的申请过多，请稍后再试',409);
      // A fresh id prevents an old browser tab accepting a withdrawn and resubmitted application.
      const result=d.prepare(`INSERT INTO competition_applications(id,team,applicant,note,status,updated)
        VALUES(?,?,?,?,'pending',?) ON CONFLICT(team,applicant) DO UPDATE SET id=excluded.id,note=excluded.note,
        status='pending',updated=excluded.updated WHERE status IN ('withdrawn','left','closed')`)
        .run(randomUUID(),team.id,user.id,note,now());
      requireValue(result.changes,'已处理或已申请此队伍',409);
      requireValue(!limited('team-apply:'+user.id,20,86400000,d),'每天最多申请 20 次',429);
      notify(d,team.captain,team,'收到新的组队申请','有新申请，请查看并处理。');
    }else{
      const application=d.prepare("SELECT * FROM competition_applications WHERE team=? AND id=? AND status='pending'")
        .get(team.id,idOf(input.applicationId));
      requireValue(application,'申请状态已更新',409);
      const accepted=action==='accept';
      if(accepted)requireValue(publishingQualified(d.prepare('SELECT role,status,verification FROM community_users WHERE id=?').get(application.applicant),req),
        '申请人暂不可入队',409);
      d.prepare("UPDATE competition_applications SET status=?,note='',updated=? WHERE id=?")
        .run(accepted?'accepted':'rejected',now(),application.id);
      notify(d,application.applicant,team,accepted?'组队申请已通过':'组队申请未通过',accepted?'欢迎加入，请查看队伍名单。':'本次申请未通过，可以继续寻找队伍。');
      if(accepted&&count+1===team.capacity)finishPending(d,team,'已满员，请查看其他队伍。');
    }
  }
  recordAudit(user,'competition_team_'+action,team.id);
  return {id:team.id};
}

export function teamApi(req,method,body,url){
  requireValue(method==='GET'||method==='POST','请求方法无效',405);
  const d=db();
  ensureTables(d);
  if(method==='GET')return list(d,req,currentUser(req),url,availableEvents());
  requireValue(body&&typeof body==='object'&&!Array.isArray(body),'请求格式无效');
  return transaction(connection=>{
    const user=currentUser(req);
    requireValue(user,'请先登录',401);
    return change(connection,req,user,body,availableEvents());
  });
}
