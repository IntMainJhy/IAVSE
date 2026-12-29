import {phaseOf, validDay} from './model.mjs';

// Only advertise entries with a known application deadline. The event's start,
// a feed update and the start of registration are three separate dates.
export function competitionHighlights(items,today){
  const weekAgo=new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10);
  const recent=day=>validDay(day)&&day>=weekAgo&&day<=today;
  const rank=item=>recent(item.registrationStart)?0:recent(item.listedDay)?1:2;
  const date=item=>rank(item)===0?item.registrationStart:rank(item)===1?item.listedDay:item.deadline;
  const candidates=items.filter(item=>phaseOf(item,today)==='deadline'&&validDay(item.deadline)&&
    (!item.registrationStart||item.registrationStart<=today))
    .sort((a,b)=>rank(a)-rank(b)||(rank(a)===2?date(a).localeCompare(date(b)):date(b).localeCompare(date(a)))||
      a.deadline.localeCompare(b.deadline));
  const picks=[],kinds=new Set();
  // For events on the same day, give another category a turn first.
  while(picks.length<5&&candidates.length){
    const first=candidates[0];
    const alternate=candidates.findIndex(item=>rank(item)===rank(first)&&date(item)===date(first)&&!kinds.has(item.kind));
    const [item]=candidates.splice(Math.max(0,alternate),1);
    kinds.add(item.kind);
    picks.push({item,reason:['registration','listed','upcoming'][rank(item)]});
  }
  return picks;
}
