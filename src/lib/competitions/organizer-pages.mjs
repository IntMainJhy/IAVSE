import organizerPages from './organizer-pages.json' with {type:'json'};

// Aggregators can lead to the organizer, but never establish a deadline.
const directoryHosts = new Set([
  'aieventnow.com','hackalendar.com','findevents.here','hackathon.thenight-watch.com','hack123.henryht.sh',
  'xn--ubtw9y6z8b.com','wqai.ltd','gtmhackathons.com','hackathonmaxxing.com',
  'nemoyuzx-byte.github.io','lianpu.com','makedot.aicreatehome.com','hackertrip.cn','hackertrip.space',
  'hackathon.alphafamily.uk'
]);
export const publicDirectory = host => directoryHosts.has(host.replace(/^www\./,''));

export function linkKey(url) {
  const value = new URL(url);
  value.pathname = value.pathname.replace(/\/+$/,'') || '/';
  return value.href;
}

const byEventUrl = new Map(organizerPages.map(row => [linkKey(row.listed),row]));
export function organizerFor(item) {
  if (!URL.canParse(item.url)) return;
  const row = byEventUrl.get(linkKey(item.url));
  if (!row || row.title !== item.title || (row.start && row.start !== item.start)) return;
  return row;
}

// An upstream link may point to a directory or an unrelated edition. Correct
// only explicitly reviewed matches and retain the original id for bookmarks.
export function correctedListing(item) {
  const row = organizerFor(item);
  return row?.replaceListing && row.start ? {...item,url:row.pages[0]} : item;
}
