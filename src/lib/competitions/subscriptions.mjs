import {randomUUID} from 'node:crypto';
import {currentUser} from '../auth.mjs';
import {requireValue} from '../content.mjs';
import {db, limited, ownerAccountConfigured, transaction} from '../db.mjs';
import {readCompetitions} from './index.mjs';
import {daysUntilDeadline, matchesCompetition, matchesStatus, phaseOf, todayInChina} from './model.mjs';

const initialized=new WeakSet();
function ensureTable(d) {
  if(initialized.has(d))return;
  d.exec(`CREATE TABLE IF NOT EXISTS competition_subscriptions(
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, event_id TEXT NOT NULL, title TEXT NOT NULL,
    area TEXT NOT NULL, country TEXT NOT NULL, city TEXT NOT NULL, kind TEXT NOT NULL, mode TEXT NOT NULL,
    days INTEGER NOT NULL CHECK(days IN (1,3,7)), enabled INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL,
    UNIQUE(user_id,event_id,area,country,city,kind,mode)
  )`);
  initialized.add(d);
}

function list(d,userId) {
  const items=d.prepare(`SELECT id,event_id AS eventId,title,area,country,city,kind,mode,days,enabled
    FROM competition_subscriptions WHERE user_id=? ORDER BY updated DESC,rowid DESC`).all(userId);
  return {items:items.map(row=>({...row,enabled:!!row.enabled}))};
}

const fields=['eventId','area','country','city','kind','mode'];
function validate(input) {
  requireValue([1,3,7].includes(input.days),'请选择提前 1、3 或 7 天提醒');
  const {eventId='',area='',country='',city='',kind='',mode=''}=input;
  requireValue(['','cn','intl'].includes(area)&&
    ['','hackathon','national','platform','programming','innovation'].includes(kind)&&
    ['','online','offline','hybrid'].includes(mode),'订阅条件无效');
  requireValue(typeof country==='string'&&country.length<=55&&typeof city==='string'&&city.length<=80,'地区无效');
  requireValue(typeof eventId==='string'&&(!eventId||/^[a-f0-9]{20}$/.test(eventId)),'赛事编号无效');
  let event;
  if(eventId) {
    requireValue(!area&&!country&&!city&&!kind&&!mode,'单场提醒不能附加筛选条件');
    const {today,items}=readCompetitions();
    event=items.find(row=>row.id===eventId||row.aliases?.includes(eventId));
    requireValue(event,'赛事已下架',404);
    requireValue(phaseOf(event,today)!=='past'&&(!event.deadline||event.deadline>=today),'赛事已结束或报名已截止');
  } else if(country||city) {
    requireValue(readCompetitions().items.some(item=>matchesCompetition(item,{area,country,city})),'请选择有效的国家或城市');
  }
  return {eventId:event?.id||'',aliases:event?.aliases,area,country,city,kind,mode,title:event?.title||'',days:input.days};
}

export function subscriptionApi(req,method,body,_url) {
  const user=currentUser(req);
  requireValue(user,'请先登录',401);
  requireValue(user.status==='active','账号已受限',403);
  requireValue(method==='GET'||method==='POST','请求方式无效',405);
  const d=db();
  ensureTable(d);
  if(method==='GET')return list(d,user.id);
  requireValue(body&&typeof body==='object'&&!Array.isArray(body),'订阅请求无效');
  const {action,id}=body;
  requireValue(['save','toggle','delete'].includes(action),'订阅操作无效');
  const allowed=['action','id',...(action==='save'?[...fields,'days']:action==='toggle'?['enabled']:[])];
  requireValue(Object.keys(body).every(key=>allowed.includes(key)),'订阅字段无效');
  if(action!=='save'||id!==undefined)requireValue(typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id),'订阅编号无效');
  if(action==='toggle')requireValue(typeof body.enabled==='boolean','提醒状态无效');
  requireValue(!limited('competition-subscription:'+user.id,60,60000),'操作过于频繁，请稍后再试',429);
  const rule=action==='save'?validate(body):null;
  return transaction(d=>{
    const {items}=list(d,user.id);
    if(id)requireValue(items.some(row=>row.id===id),'订阅不存在',404);
    const stamp=new Date().toISOString();
    if(action==='delete') {
      d.prepare('DELETE FROM competition_subscriptions WHERE id=? AND user_id=?').run(id,user.id);
    } else if(action==='toggle') {
      d.prepare('UPDATE competition_subscriptions SET enabled=?,updated=? WHERE id=? AND user_id=?')
        .run(Number(body.enabled),stamp,id,user.id);
    } else {
      const duplicate=items.some(row=>row.id!==id&&(
        rule.aliases?.includes(row.eventId)||fields.every(key=>row[key]===rule[key])));
      requireValue(!duplicate,'该订阅已存在，请编辑已有订阅',409);
      const values=[rule.eventId,rule.title,rule.area,rule.country,rule.city,rule.kind,rule.mode,rule.days,stamp];
      if(id) {
        d.prepare(`UPDATE competition_subscriptions SET event_id=?,title=?,area=?,country=?,city=?,kind=?,mode=?,days=?,updated=?
          WHERE id=? AND user_id=?`).run(...values,id,user.id);
      } else {
        requireValue(items.length<100,'最多可保留 100 条订阅',422);
        d.prepare(`INSERT INTO competition_subscriptions(event_id,title,area,country,city,kind,mode,days,updated,id,user_id)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(...values,randomUUID(),user.id);
      }
    }
    return list(d,user.id);
  });
}

// A late subscription or a restarted worker can catch up through the organizer's
// listed deadline day. Never infer a cutoff from a start or end date.
export function sendDueReminders(items,now=new Date()) {
  const today=todayInChina(now);
  const due=items.filter(item=>matchesStatus(item,today,'week'))
    .map(item=>({item,left:daysUntilDeadline(item,today)}));
  if(!due.length)return 0;
  ensureTable(db());
  return transaction(d=>{
    const rules=d.prepare(`SELECT s.* FROM competition_subscriptions s LEFT JOIN community_users u ON u.id=s.user_id
      WHERE s.enabled=1 AND ((s.user_id='owner' AND ?=1) OR (s.user_id<>'owner' AND u.status='active'))`)
      .all(Number(!ownerAccountConfigured()));
    const insert=d.prepare(`INSERT OR IGNORE INTO community_notifications(id,user_id,title,message,href,created,event_key)
      VALUES(?,?,?,?,?,?,?)`);
    const notified=d.prepare('SELECT 1 FROM community_notifications WHERE event_key=?');
    const stamp=new Date(now).toISOString();
    let sent=0;
    for(const {item,left} of due) {
      const recipients=new Set();
      const aliases=item.aliases||[];
      for(const rule of rules) {
        if(left>rule.days)continue;
        if(rule.event_id?rule.event_id===item.id||aliases.includes(rule.event_id):matchesCompetition(item,rule))recipients.add(rule.user_id);
      }
      const cutoff=left?'将于 '+item.deadline+' 截止':'今日（'+item.deadline+'）截止';
      const message='「'+item.title+'」报名'+cutoff+'，具体时刻以赛事公告为准。';
      for(const userId of recipients) {
        // A reminder may already exist under a source id from before a merge.
        const key=id=>['competition-deadline',userId,id,item.deadline].join(':');
        if(aliases.some(id=>notified.get(key(id))))continue;
        sent+=insert.run(randomUUID(),userId,'竞赛报名截止提醒',message,'/competitions?event='+encodeURIComponent(item.id),stamp,key(item.id)).changes;
      }
    }
    return sent;
  });
}
