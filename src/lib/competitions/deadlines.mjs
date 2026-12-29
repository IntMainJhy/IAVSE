import {createHash} from 'node:crypto';
import {scheduleOrder, todayInChina, validDay} from './model.mjs';
import {publicDirectory,correctedListing,organizerFor} from './organizer-pages.mjs';

const hour = 3600000;
const reviewInterval = 24 * hour;
const checkedUntil = 3 * reviewInterval;
const visitLimit = 32;
const collectionLock = 12 * 60000;

function publicEventPage(link,{allowDirectory=false}={}) {
  if (!link || !URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^www\./, '');
  if ((!allowDirectory && publicDirectory(host)) || /(^|\.)(?:atomgit|gitcode)\.com$/.test(host) ||
      /\.(?:pdf|docx?|xlsx?|zip|png|jpe?g)$/i.test(url.pathname)) return null;
  return url;
}

function candidate(item) {
  if (item.deadline) return null;
  const page = publicEventPage(item.entry) || publicEventPage(correctedListing(item).url,{allowDirectory:true});
  if (!page) return null;
  // Reused URLs can point to a new edition. Keep the proof attached to its title and event window.
  const key = createHash('sha256').update(JSON.stringify([page.href,item.title,item.start,item.end,item.region])).digest('hex');
  return {key,page,item,hasOrganizer:!!organizerFor(item)};
}

const initialized = new WeakSet();
function ensureDeadlineTables(db) {
  if (initialized.has(db)) return;
  db.exec(`CREATE TABLE IF NOT EXISTS competition_deadline_checks (
    key TEXT PRIMARY KEY, attempted INTEGER NOT NULL, retry_at INTEGER NOT NULL,
    checked INTEGER, deadline TEXT, evidence TEXT, url TEXT
  );
  CREATE TABLE IF NOT EXISTS competition_deadline_clock (
    id INTEGER PRIMARY KEY CHECK(id=1), attempted INTEGER NOT NULL
  )`);
  initialized.add(db);
}

function suitableDeadline(value, item) {
  return validDay(value) && (!item.end || value <= item.end) &&
    (!item.start || Date.parse(item.start) - Date.parse(value) <= 366 * 86400000);
}

export function applyCheckedDeadlines(db, items, at = Date.now()) {
  ensureDeadlineTables(db);
  const today = todayInChina(at);
  const checks = db.prepare('SELECT key, deadline, url, checked FROM competition_deadline_checks WHERE deadline IS NOT NULL');
  const verified = new Map(checks.all().map(row => [row.key,row]));
  if (!verified.size) return items;
  return items.map(item => {
    const check = verified.get(candidate(item)?.key);
    const archived = item.isArchive || (item.end && item.end < today);
    if (!check || (!archived && check.checked < at - checkedUntil) || !suitableDeadline(check.deadline,item) || !publicEventPage(check.url)) return item;
    return {...item,deadline:check.deadline,deadlineUrl:check.url,deadlineChecked:todayInChina(check.checked)};
  }).sort((a,b) => scheduleOrder(a,today).localeCompare(scheduleOrder(b,today)) ||
    Number(!!b.deadline && b.deadline >= today) - Number(!!a.deadline && a.deadline >= today) ||
    a.title.localeCompare(b.title,'zh'));
}

export async function syncDeadlines(db, items, inspect, {at=Date.now()} = {}) {
  const summary = {checked:0, found:0, unavailable:0};
  ensureDeadlineTables(db);
  // All public processes share the same request budget. A crashed job expires before the next scheduled tick.
  const slot = db.prepare(`INSERT INTO competition_deadline_clock VALUES(1,?)
    ON CONFLICT(id) DO UPDATE SET attempted=excluded.attempted WHERE attempted<=?`);
  if (!slot.run(at, at - collectionLock).changes) return summary;
  db.prepare('DELETE FROM competition_deadline_checks WHERE attempted < ?').run(at - 60 * reviewInterval);

  const today = todayInChina(at);
  const saved = new Map(db.prepare('SELECT key, retry_at FROM competition_deadline_checks').all().map(r => [r.key,r.retry_at]));
  const current = item => !item.isArchive && (!item.end || item.end >= today) &&
    (!!item.end || !item.start || Date.parse(item.start) >= Date.parse(today) - 14 * 86400000);
  const queue = items.filter(current).map(candidate).filter(row => row && (saved.get(row.key) ?? 0) <= at);
  const priority = item => (item.country === '中国' ? 4 : 0) +
    (['hackathon','national','platform'].includes(item.kind) ? 2 : 0) +
    (item.start && item.start >= today ? 1 : 0);
  queue.sort((a,b) => Number(b.hasOrganizer)-Number(a.hasOrganizer) || priority(b.item) - priority(a.item));

  const claim = db.prepare(`INSERT INTO competition_deadline_checks(key,attempted,retry_at) VALUES(?,?,?)
    ON CONFLICT(key) DO UPDATE SET attempted=excluded.attempted,retry_at=excluded.retry_at WHERE retry_at<=?`);
  const save = db.prepare(`UPDATE competition_deadline_checks
    SET checked=?,deadline=?,evidence=?,url=?,retry_at=? WHERE key=? AND attempted=?`);
  const retry = db.prepare('UPDATE competition_deadline_checks SET retry_at=? WHERE key=? AND attempted=?');
  // Complete at most one request per host at a time to avoid bursts against organizers.
  const activeHosts = new Set();
  const active = new Set();
  async function check({key,page,item}) {
    if (!claim.run(key,at,at+collectionLock,at).changes) return;
    summary.checked++;
    try {
      const outcome = await inspect(page.href,item);
      const result = outcome?.status ? outcome.proof : outcome;
      const proof = result && publicEventPage(result.url) && suitableDeadline(result.deadline,item) &&
        typeof result.evidence === 'string' && result.evidence.trim();
      if (outcome?.status) {
        summary.results ||= {};
        const reason = outcome.status === 'unavailable' ? outcome.failures[0]?.code || 'unavailable'
          : outcome.status === 'unverified' ? outcome.reasons[0] || 'no_deadline' : proof ? 'verified' : 'invalid_proof';
        summary.results[reason] = (summary.results[reason] || 0) + 1;
      }
      if (proof) {
        save.run(at,result.deadline,proof.slice(0,150),result.url,at+reviewInterval,key,at);
        summary.found++;
      } else if (outcome?.status==='unavailable' || outcome?.failures?.length && !outcome.reasons?.some(reason=>/conflict|rolling|cancelled|postponed/.test(reason))) {
        summary.unavailable++;
        const slowRetry = outcome.failures.some(failure=>['challenge','access_denied','method_denied'].includes(failure.code));
        const retryAfter = Math.max(0,...outcome.failures.map(failure=>failure.retryAfter||0));
        const wait = Math.min(7*reviewInterval,Math.max(retryAfter,slowRetry?3*reviewInterval:6*hour));
        retry.run(at+wait,key,at);
      } else {
        // The organizer may have removed or withdrawn the date.
        save.run(at,null,null,null,at+4*reviewInterval,key,at);
      }
    } catch {
      summary.unavailable++;
      retry.run(at+6*hour,key,at);
    }
  }

  const stopAt = Date.now() + 8*60000;
  const hasBudget = () => visited < visitLimit && Date.now() < stopAt;
  let visited = 0;
  while ((hasBudget() && queue.length) || active.size) {
    while (hasBudget() && active.size < 4) {
      const next = queue.findIndex(row => !activeHosts.has(row.page.hostname));
      if (next < 0) break;
      const [row] = queue.splice(next,1);
      visited++;
      activeHosts.add(row.page.hostname);
      const task = check(row).finally(() => {
        active.delete(task);
        activeHosts.delete(row.page.hostname);
      });
      active.add(task);
    }
    if (active.size) await Promise.race(active);
  }
  return summary;
}
