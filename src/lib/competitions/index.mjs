import {db} from '../db.mjs';
import {chinaSources} from './china.mjs';
import {globalSources} from './global.mjs';
import china from './china-seed.json' with {type:'json'};
import globalEvents from './global-seed.json' with {type:'json'};
import {combineSource,mergeRecords, normalizeRecord} from './records.mjs';
import {todayInChina} from './model.mjs';
import {ensureTable,refreshHours,createFeedReader,syncFeeds} from './sync.mjs';

export const sources=[...chinaSources,...globalSources];
const seeds=[...china,...globalEvents].map(record=>normalizeRecord(record,record.sourceId)).filter(Boolean);
const feeds=createFeedReader([
  'aieventnow.com','hackalendar.com','hackathons.hackclub.com','codeforces.com','atcoder.jp',
  'rss.csdn.net','www.mcm.edu.cn','iccpc.cn','www.ccf.org.cn','ac.nowcoder.com',
]);
export function syncCompetitions(options={}) {
  return syncFeeds(db(),sources,feeds,options);
}

export function readCompetitions() {
  const connection=db();
  ensureTable(connection);
  const cache=new Map(connection.prepare('SELECT * FROM competition_cache').all().map(row=>[row.source,row]));
  const today=todayInChina();
  const batches=[];
  const directory=sources.map(({id,name,url,load})=>{
    const row=cache.get(id);
    const current=combineSource(row?.updated?JSON.parse(row.records):[],seeds.filter(item=>item.sourceId===id),today);
    batches.push(current);
    return {id,name,url,auto:!!load,updated:row?.updated||0,failed:row?.failed===1,count:current.length};
  });
  return {today,hours:process.env.COMPETITION_SYNC==='off'?0:refreshHours(),sources:directory,items:mergeRecords(batches,today)};
}

export function startCompetitionClock(){
  async function refresh(){
    try {
      const results=await syncCompetitions();
      if(results.length)console.info('[competitions]',JSON.stringify(results));
    }catch{console.warn('[competitions] Unable to update the competition cache')}
  }
  // Avoid delaying server readiness. Source claims in SQLite also cover restarts and sibling workers.
  setTimeout(refresh,8000).unref();
  setInterval(refresh,15*60000).unref();
}
