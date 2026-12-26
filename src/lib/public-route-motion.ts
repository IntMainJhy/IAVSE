const catalogs = ['designs', 'skills', 'docs', 'resources', 'legal'];

/** Match ResourceHub, including its short aliases. Facets, sort and pagination
 * update a view in place, even if the first choice changes its pathname. */
export function publicView(path: string, query: {get(key: string): string | null}): string | null {
  if (query.get('compose') === '1') return null;
  if (path === '/' || path === '/resources') {
    const type = query.get('type');
    if (type === 'docs' || type === 'skills' || type === 'resources' || type === 'designs') return type;
    return query.get('category') ? 'resources' : 'designs';
  }
  if (path === '/skills' || path === '/docs') return path.slice(1);
  if (path === '/resources/legal-consultation') return 'legal';
  if (path === '/author' || path === '/competitions' || path === '/about' || path === '/blogs' || path === '/downloads') return path;
  if (/^\/community(?:\/|$)/.test(path)) return path;
  if (/^\/(?:resources|skills|docs)\/.+/.test(path) && !/\/preview\/?$/.test(path)) return path;
  return null;
}

// The header and the mobile dock have the same reading order. Within Resources
// follow the tab order, and reverse the motion on returning from a detail.
function section(view: string) {
  if (view === '/about') return 5;
  if (view === '/author') return 4;
  if (view === '/competitions') return .5;
  if (view === '/blogs') return 2;
  if (view.startsWith('/community')) return 1;
  return 0;
}
export function publicRouteDirection(from: string, to: string) {
  const delta = section(to) - section(from);
  if (delta) return Math.sign(delta);
  const previous = catalogs.indexOf(from), next = catalogs.indexOf(to);
  if (next >= 0 && (previous < 0 || previous > next)) return -1;
  return from.startsWith(to + '/') ? -1 : 1;
}

// Use short, independent receivers. Never move the navigation, filter bars,
// whole grids, reading columns, fixed controls, illustrations or gallery world.
export function publicRouteTargets(view: string) {
  switch (view) {
    case 'designs': return ['.directory-title', '.design-grid > .design-gallery-card'];
    case 'skills': return ['.collection-heading', '.skill-tool-grid > .skill-tool-card'];
    case 'docs':
    case 'resources': return ['.collection-heading', '.catalog-shelf > .catalog-resource-card'];
    case 'legal': return ['.legal-profile-copy', '.legal-portrait'];
    case '/author': return ['.author-intro', '.author-project'];
    case '/competitions': return ['.contest-heading', '.contest-result'];
    case '/about': return ['.about-intro > div', '.about-resources'];
    case '/blogs': return ['.blog-directory-heading', '.blog-discovery-caption'];
    case '/downloads': return ['.product-section-heading', '.product-download-option'];
    case '/community': return ['.community-title-row', '.community-feed-empty, .feed-post'];
    case '/community/members': return ['.community-member-heading', '.community-member-card'];
    default:
      if (view.startsWith('/community/')) return ['.community-post-heading, .community-profile-page h1'];
      if (view.startsWith('/resources/designs/')) return ['.design-detail-heading', '.template-preview-notes'];
      return ['.doc-reading-main > article > header, .learning-heading, .organic-detail-heading'];
  }
}
