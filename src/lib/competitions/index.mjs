import {db,transaction} from '../db.mjs';
import {approvedSubmissions,submissionSource} from './submission-store.mjs';
import {chinaSources} from './china.mjs';
import {globalSources} from './global.mjs';
import {applyCheckedDeadlines,syncDeadlines} from './deadlines.mjs';
import {chinaHackathonSources,chinaHackathonHosts} from './china-hackathons.mjs';
import {campusSources,campusHosts} from './campus.mjs';
import {domesticSources,domesticHosts} from './domestic.mjs';
import {hackathonSources,hackathonHosts} from './hackathons.mjs';
import {extraSources,extraHosts} from './extra.mjs';
import extraSeeds from './extra-seed.json' with {type:'json'};
import china from './china-seed.json' with {type:'json'};
import globalEvents from './global-seed.json' with {type:'json'};
import {combineSource,mergeRecords, normalizeRecord} from './records.mjs';
import {todayInChina} from './model.mjs';
import {correctedListing} from './organizer-pages.mjs';
import {ensureTable,refreshHours,createFeedReader,syncFeeds} from './sync.mjs';

export const sources=[...chinaSources,...globalSources,...extraSources,...domesticSources,...hackathonSources,...campusSources,...chinaHackathonSources];
const seeds=[...china,...globalEvents,...extraSeeds].map(record=>normalizeRecord(record,record.sourceId)).filter(Boolean);
const feeds=createFeedReader([
  ...chinaHackathonHosts,...campusHosts,...domesticHosts,...hackathonHosts,...extraHosts,'aieventnow.com','hackalendar.com','hackathons.hackclub.com','codeforces.com','atcoder.jp',
  'rss.csdn.net','www.mcm.edu.cn','iccpc.cn','www.ccf.org.cn','ac.nowcoder.com',
]);
export async function syncCompetitions(options={}) {
  const results=await syncFeeds(db(),sources,feeds,options);
  if(results.some(r=>!r.error)){
    transaction(connection=>{
      const save=connection.prepare('INSERT OR IGNORE INTO competition_aliases(alias,stable_id) VALUES(?,?)');
      for(const row of readCompetitions().items){
        if(!row.aliases?.length)continue;
        for(const id of [row.id,...row.aliases])save.run(id,row.id);
      }
    });
  }
  return results;
}

// An upstream calendar can drop events long before their deadlines. If another
// feed still carries the event, keep its original id so existing team links work.
export function resolveAliases(connection,items){
  const saved=new Map(connection.prepare('SELECT alias,stable_id FROM competition_aliases').all()
    .map(row=>[row.alias,row.stable_id]));
  const active=new Set(items.map(row=>row.id));
  for(const item of items){
    const ids=[item.id,...(item.aliases||[])];
    const stable=ids.map(id=>saved.get(id)).find(Boolean);
    if(!stable || stable===item.id || active.has(stable))continue;
    active.add(stable);
    item.aliases=ids.filter(id=>id!==stable);
    item.id=stable;
  }
  return items;
}

export function readCompetitions({officialDeadlines=true}={}) {
  const connection=db();
  ensureTable(connection);
  const cache=new Map(connection.prepare('SELECT * FROM competition_cache').all().map(row=>[row.source,row]));
  const today=todayInChina();
  const batches=[];
  const directory=sources.map(({id,name,url,load})=>{
    const row=cache.get(id);
    const current=combineSource(row?.updated?JSON.parse(row.records):[],seeds.filter(item=>item.sourceId===id),today);
    batches.push(current);
    return {id,name,url,auto:!!load,updated:row?.updated||0,failed:row?.failed===1,count:0};
  });
  const submissions=approvedSubmissions(connection);
  if(submissions.length){
    directory.push({...submissionSource,auto:false,updated:0,failed:false,count:0});
    batches.push(submissions);
  }
  const merged=resolveAliases(connection,mergeRecords(batches,today));
  const items=officialDeadlines?applyCheckedDeadlines(connection,merged).map(correctedListing):merged;
  for(const source of directory)source.count=items.filter(row=>row.sourceId===source.id||row.alsoVia?.includes(source.id)).length;
  return {today,hours:process.env.COMPETITION_SYNC==='off'?0:refreshHours(),sources:directory,items};
}

export async function checkOfficialDeadlines(){
  if(process.env.COMPETITION_SYNC==='off'||process.env.COMPETITION_DEADLINE_CHECK==='off')return null;
  const {createOfficialVerifier,createAnnouncementSearch}=await import('./official-deadline.mjs');
  const inspect=createOfficialVerifier({search:createAnnouncementSearch()});
  return syncDeadlines(db(),readCompetitions({officialDeadlines:false}).items,inspect);
}

export async function checkReminders(now=new Date()){
  const {sendDueReminders}=await import('./subscriptions.mjs');
  return sendDueReminders(readCompetitions().items,now);
}

export function startCompetitionClock(){
  async function refresh(){
    try {
      const results=process.env.COMPETITION_SYNC==='off'?[]:await syncCompetitions();
      if(results.length)console.info('[competitions]',JSON.stringify(results));
    }catch{console.warn('[competitions] Unable to update the competition cache')}
    try {
      const checked=await checkOfficialDeadlines();
      if(checked?.checked)console.info('[competition-deadlines]',JSON.stringify(checked));
    }catch{console.warn('[competitions] Unable to refresh official registration deadlines')}
    // A skipped refresh or an unavailable upstream must not suppress due notifications.
    try {
      const sent=await checkReminders();
      if(sent)console.info('[competitions] reminders sent',sent);
    }catch{console.warn('[competitions] Unable to check deadlines')}
  }
  // Avoid delaying server readiness. Source claims in SQLite also cover restarts and sibling workers.
  setTimeout(refresh,8000).unref();
  setInterval(refresh,15*60000).unref();
}
