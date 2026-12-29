// Civil dates from organizers stay as written. We compare them to the calendar day in China.
export function todayInChina(now = Date.now()) {
  return new Date(Number(now) + 8 * 3600000).toISOString().slice(0, 10);
}
export function validDay(value) {
  return typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
export function dayAfter(value) {
  return new Date(Date.parse(value) + 86400000).toISOString().slice(0,10);
}
export function phaseOf(item, today) {
  if (item.isArchive || (item.end && item.end < today)) return 'past';
  if (item.deadline && item.deadline >= today) return 'deadline';
  if (item.start && item.start > today) return item.deadline ? 'closed' : 'soon';
  if (item.start && item.end && item.start <= today) return 'live';
  if (item.deadline) return 'closed';
  return 'check';
}
// Registration and the event itself can overlap. A single display badge cannot
// tell us whether an event belongs in both the ongoing and deadline filters.
export function daysUntilDeadline(item, today) {
  if (!validDay(item.deadline) || phaseOf(item,today) !== 'deadline') return null;
  return (Date.parse(item.deadline)-Date.parse(today))/86400000;
}
export function matchesStatus(item,today,status) {
  if (!status) return true;
  const phase=phaseOf(item,today);
  if (phase==='past') return status==='past';
  switch (status) {
    case 'week': {
      const left=daysUntilDeadline(item,today);
      return left!==null && left<=7;
    }
    case 'soon': return !!item.start && item.start>today;
    case 'live': return !!item.start && !!item.end && item.start<=today;
    case 'closed': return !!item.deadline && item.deadline<today;
    case 'pending': return !item.deadline;
    case 'verified': return !!item.deadline && !!item.deadlineUrl;
    default: return status===phase;
  }
}
export function isDeadlineFilter(status) {
  return ['week','deadline','closed','verified'].includes(status);
}
export function eventDays(item, status='') {
  if (isDeadlineFilter(status)) return item.deadline ? [item.deadline] : [];
  // A multi-month contest shouldn't fill unrelated dates in the calendar.
  return [...new Set([item.start, item.deadline, item.end].filter(Boolean))];
}
// The date block and its caption must refer to the same milestone. Prefer the
// next one inside the selected window, or the most recent if all have passed.
export function calendarMilestone(item, today, status='', day='') {
  const dates=eventDays(item,status).filter(d=>d.startsWith(day)).sort();
  const date=dates.find(d=>d>=today) || dates.at(-1);
  if (!date) return null;
  const type=date===item.deadline?'deadline':date===item.start?'start':'end';
  return {date,type};
}
export function scheduleOrder(item, today) {
  const date = eventDays(item).filter(d => d >= today).sort()[0];
  if (date) return '0' + date;
  return '1' + (99999999 - Number((item.end || item.start || item.deadline || '').replaceAll('-', '')));
}
const escapeText = value => value.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
function fold(s) {
  let result='', bytes=0;
  const encoder = new TextEncoder();
  for (const char of s) {
    const size=encoder.encode(char).length;
    if (bytes+size > 75) { result+='\r\n '; bytes=1; }
    result+=char;
    bytes+=size;
  }
  return result;
}
export function makeCalendar(item, prefix='', now=new Date()) {
  const events=[];
  for (const [label,start,end] of [['event',item.start,item.end||item.start],['deadline',item.deadline,item.deadline]]) {
    if (!start) continue;
    events.push('BEGIN:VEVENT','UID:'+item.id+'-'+label+'@iavse',
      'DTSTAMP:'+now.toISOString().split('.')[0].replace(/[-:]/g,'')+'Z',
      'DTSTART;VALUE=DATE:'+start.replaceAll('-',''),
      'DTEND;VALUE=DATE:'+dayAfter(end).replaceAll('-',''),
      'TRANSP:TRANSPARENT','SUMMARY:'+escapeText((label==='deadline'?prefix:'')+item.title),
      'URL:'+item.url,'DESCRIPTION:'+escapeText(item.url),'END:VEVENT');
  }
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//IAVSE//Competitions//ZH',...events,'END:VCALENDAR',''].map(fold).join('\r\n');
}

export function regionOf(item) {
  return item.country==='中国'?'cn':item.country?'intl':'';
}
export function canRecruit(item,today) {
  return !item.isArchive && (!item.end || item.end>=today) && (item.deadline||item.end||item.start)>=today;
}
export function matchesKind(item,kind) {
  return !kind || item.kind===kind ||
    (kind==='national' && item.sourceId==='lanqiao') ||
    (kind==='platform' && ['nowcoder','codeforces','atcoder','rainng'].includes(item.sourceId));
}
// Use the same overlapping categories for the calendar, saved filters and notifications.
export function matchesCompetition(item,{area='',country='',city='',kind='',mode=''}) {
  return (!area || area===regionOf(item)) && (!country || country===item.country) &&
    (!city || city===item.region) && (!mode || mode===item.mode) && matchesKind(item,kind);
}
