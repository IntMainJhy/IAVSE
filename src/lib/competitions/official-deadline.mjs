import {createPageReader,submissionUrl} from './extract.mjs';
import {inspectRegistrationProof} from './registration-proof.mjs';
import organizerPages from './organizer-pages.json' with {type:'json'};

// These sites can lead to an organizer's page. Their dates are only hints.
const directoryHosts = new Set([
  'aieventnow.com','hackalendar.com','findevents.here','hackathon.thenight-watch.com','hack123.henryht.sh',
  'xn--ubtw9y6z8b.com','wqai.ltd','gtmhackathons.com','hackathonmaxxing.com',
  'nemoyuzx-byte.github.io','lianpu.com','makedot.aicreatehome.com','hackertrip.cn','hackertrip.space'
]);

const byEventUrl = new Map(organizerPages.map(row => [linkKey(row.listed),row]));
function knownOrganizerPages(item) {
  const row = byEventUrl.get(linkKey(item.url));
  return row?.title === item.title ? row.pages : [];
}
const publicDirectory = host => directoryHosts.has(host.replace(/^www\./,''));

export function officialTarget(value) {
  try {
    const url = new URL(submissionUrl(value));
    if (/(^|\.)(?:atomgit|gitcode)\.com$/i.test(url.hostname) ||
        /\.(?:pdf|docx?|xlsx?|zip|png|jpe?g)$/i.test(url.pathname)) return '';
    return url.href;
  } catch {
    return '';
  }
}

function linkKey(url) {
  const value = new URL(url);
  value.pathname = value.pathname.replace(/\/+$/,'') || '/';
  return value.href;
}

const isSaferToStop = reason => /conflict|rolling|non_calendar_registration|withdrawn|cancelled|postponed/.test(reason || '');
const ranking = {registration:0,schedule:1,organizer:2};
const stopForHost = new Set(['access_denied','challenge','rate_limited','method_denied']);
const maxPages = 4;

/**
 * Look for authoritative evidence on the listing, a linked announcement or an
 * official registration page. Search can propose pages on known organizer hosts.
 * Search snippets and resource calendars can never supply the date.
 */
export function createOfficialVerifier({
  read = createPageReader({timeout:9000}),
  inspect = inspectRegistrationProof,
  known = knownOrganizerPages,
  search
} = {}) {
  return async (url, item) => {
    const visited = new Set();
    const blocked = new Set();
    const trustedHosts = new Set();
    const queue = [];
    let accessible = 0;
    const failures = [];
    const reasons = [];
    function enqueue(value, {related=false, high=false, via='listing'} = {}) {
      const target = officialTarget(value);
      if (!target) return;
      const host = new URL(target).hostname;
      const key = linkKey(target);
      if (visited.has(key) || blocked.has(host) || queue.some(page => page.key === key)) return;
      if (!publicDirectory(host)) trustedHosts.add(host.replace(/^www\./,''));
      const row = {target,key,host,related,via};
      if (high) queue.unshift(row);
      else queue.push(row);
    }

    enqueue(url);
    enqueue(item.url);
    enqueue(item.entry);
    const organizerLinks=known(item).slice(0,3);
    for (const target of organizerLinks) enqueue(target,{via:'organizer',related:true});
    for (const target of (item.eventLinks || []).slice(0,4)) enqueue(target,{via:'other_source'});

    let searched = false;
    for (let visits=0; visits<maxPages;) {
      if (!queue.length) {
        if (!search || searched || !trustedHosts.size) break;
        searched = true;
        // The same public pipeline must fetch and inspect any search result.
        try {
          for (const value of await search(item,[...trustedHosts])) {
            const target = officialTarget(value);
            if (target && trustedHosts.has(new URL(target).hostname.replace(/^www\./,''))) enqueue(target,{via:'site_search'});
          }
        } catch { /* The resolver can proceed without optional search. */ }
        if (!queue.length) break;
      }
      const next = queue.shift();
      if (blocked.has(next.host) || visited.has(next.key)) continue;
      visited.add(next.key);
      visits++;
      let page;
      try {
        page = await read(next.target, value => value);
      } catch (error) {
        const code = error.code || String(error.status || 'request_failed');
        if (stopForHost.has(code)) blocked.add(next.host);
        failures.push({url:next.target,code,...(error.upstreamStatus?{status:error.upstreamStatus}:{}),
          ...(error.retryAfter?{retryAfter:error.retryAfter}:{})});
        continue;
      }
      const resolved = officialTarget(page.url);
      if (!resolved) continue;
      accessible++;
      visited.add(linkKey(resolved));
      const registration = next.via==='organizer' ? byEventUrl.get(linkKey(item.url)) : null;
      const alias = registration?.title === item.title ? registration.aliases?.[resolved] : '';
      const subject = alias ? {...item,title:alias} : item;
      const parsed = inspect(page.html,resolved,subject,{related:next.related});
      const host = new URL(resolved).hostname;
      const isDirectory = publicDirectory(host) || /(^|\.)waytoagi\.com$/.test(host) &&
        organizerLinks.some(link=>!/(^|\.)waytoagi\.com$/.test(new URL(link).hostname)) &&
        /本活动使用主办方自有渠道报名|唯一正式参赛报名入口/.test(page.html);
      if (parsed.reason) reasons.push(parsed.reason);
      if (parsed.proof && !isDirectory) {
        return {status:'verified',proof:parsed.proof,via:next.via,accessible,failures,reasons};
      }
      if (isSaferToStop(parsed.reason) && !isDirectory) {
        return {status:'unverified',accessible,failures,reasons};
      }
      if (parsed.authority === 'unknown') continue;
      // A verified event page may link to a separately hosted submission or
      // registration form. Link labels locate pages, and the parser verifies context.
      const links = parsed.links.slice().sort((a,b) => ranking[a.kind] - ranking[b.kind]);
      for (const link of links.slice(0,3).reverse()) {
        const parent = new URL(resolved);
        const detail = officialTarget(link.url);
        if (!detail) continue;
        const sameSite = new URL(detail).origin === parent.origin;
        const related = !isDirectory && sameSite && link.kind !== 'organizer';
        if (isDirectory && sameSite) continue;
        enqueue(detail,{related,high:true,via:'linked'});
      }
    }
    return {status:accessible?'unverified':'unavailable',accessible,failures,reasons};
  };
}

export function createAnnouncementSearch({
  key=process.env.COMPETITION_BRAVE_SEARCH_KEY,
  request=fetch
} = {}) {
  if (!key) return undefined;
  let remaining = 8;
  let paused = false;
  return async (item,hosts) => {
    if (!remaining || paused) return [];
    const site = hosts.find(host => !/(?:^|\.)devpost\.com$|(?:^|\.)dorahacks\.io$|(?:^|\.)leetcode\.com$|(?:^|\.)luma\.com$/.test(host));
    const title = item.title.replace(/[^\p{L}\p{N} .-]/gu,' ').trim().slice(0,110);
    if (!site || !title) return [];
    remaining--;
    const address = new URL('https://api.search.brave.com/res/v1/web/search');
    const term = /[\p{Script=Han}]/u.test(title) ? '报名 赛程' : 'registration deadline';
    address.searchParams.set('q', 'site:'+site+' "'+title+'" '+term);
    address.searchParams.set('count','4');
    const response = await request(address,{
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500),
      headers:{'X-Subscription-Token':key,Accept:'application/json'}
    });
    if (!response.ok || !response.body) {
      if ([401,403,429].includes(response.status)) paused=true;
      await response.body?.cancel();
      return [];
    }
    const reader=response.body.getReader();
    const decoder=new TextDecoder();
    let data='', size=0;
    try {
      for (;;) {
        const {value,done}=await reader.read();
        if (done) break;
        size+=value.byteLength;
        if (size>128*1024) return [];
        data+=decoder.decode(value,{stream:true});
      }
    } finally {
      await reader.cancel();
    }
    const results=JSON.parse(data+decoder.decode()).web?.results;
    return Array.isArray(results)
      ? results.flatMap(row=>typeof row?.url==='string'?[row.url]:[]).slice(0,4) : [];
  };
}
