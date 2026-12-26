import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {RBP_MOTION, routeEntrances} from '../src/lib/rbp-motion.mjs';

const compile = file => ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText;
const routes = {};
vm.runInNewContext(compile('../src/lib/public-route-motion.ts'), {exports: routes});
const catalog = {};
vm.runInNewContext(compile('../src/lib/catalog-motion.ts'), {exports: catalog, require: () => ({RBP_MOTION})});
const component = compile('../src/components/PublicRouteMotion.tsx');

test('directory aliases belong to the same view through search, filtering and paging', () => {
  const view = href => {
    const url = new URL(href,'https://iavse.test/');
    return routes.publicView(url.pathname, url.searchParams);
  };
  for (const [a,b] of [
    ['/', '/resources?type=designs&visual=flat'],
    ['/resources?type=skills', '/skills?tool=codex&type=engineering&page=2'],
    ['/resources?type=docs', '/docs?category=manual'],
    ['/resources?type=resources', '/resources?category=library'],
    ['/community', '/community?feed=following'],
  ]) assert.equal(view(a), view(b));
  for (const href of ['/admin', '/blog/name', '/blogs/showcase/name', '/workspace/blog',
    '/resources/designs/site/preview?embed=1', '/skills?compose=1', '/docs?compose=1']) assert.equal(view(href), null);
  for (const [a,b] of [['/', '/community'], ['/community','/blogs'], ['/blogs','/about'],
    ['/resources?type=skills','/docs'], ['/docs','/resources?type=resources'],
    ['/resources?type=resources','/resources/legal-consultation'], ['/skills','/skills/one'],
    ['/community','/community/members']]) {
    assert.equal(routes.publicRouteDirection(view(a),view(b)), 1);
    assert.equal(routes.publicRouteDirection(view(b),view(a)), -1);
  }
});

function mount(width) {
  const animations = [], preference = Object.assign(new EventTarget(), {matches:false});
  const node = () => ({
    contains: () => false,
    animate(frames, options) {
      let finish;
      const finished = new Promise(resolve => {finish = resolve;});
      const a = {frames, options, finish, finished, cancel(){this.cancelled = true; finish();}};
      animations.push(a);
      return a;
    },
  });
  const heading = node(), cards = Array.from({length:12}, node);
  let ready = true, location, effect, cleanup, last, pending;
  const main = {querySelector: () => ready ? heading : null, querySelectorAll: () => cards};
  const document = Object.assign(new EventTarget(), {querySelector: () => main});
  const window = Object.assign(new EventTarget(), {innerWidth:width});
  window.top = window.self = window;
  const modules = {
    react: {
      useRef: value => last ??= {current:value},
      useLayoutEffect: fn => {effect = fn;},
    },
    'next/navigation': {usePathname: () => location.pathname, useSearchParams: () => location.searchParams},
    '@/lib/rbp-motion.mjs': {RBP_MOTION,routeEntrances},
    '@/lib/public-route-motion': routes,
    '@/lib/catalog-motion': catalog,
  };
  const exports = {};
  vm.runInNewContext(component, {
    exports, require:name => modules[name], window, document, matchMedia: () => preference,
    AbortController, setTimeout, clearTimeout,
    MutationObserver: class {
      constructor(play){pending = play;}
      observe(){}
      disconnect(){pending = null;}
    },
  });
  const navigate = href => {
    cleanup?.();
    location = new URL(href, 'https://iavse.test/');
    exports.PublicRouteMotion();
    cleanup = effect();
  };
  navigate('/');
  return {navigate, animations, preference, heading, window, document,
    suspend(){ready = false;}, resume(){ready = true;pending?.();}, unmount(){cleanup?.();}};
}

for (const width of [390,1366]) test('only committed content moves and cancellation yields the next view at '+width+'px',async () => {
  const s = mount(width);
  assert.equal(s.animations.length,0);
  s.navigate('/resources?type=skills');
  assert.equal(s.animations.length, width === 390 ? 2 : 4);
  const first = s.animations.at(0);
  assert.ok(first.frames[0].opacity >= .9 && parseInt(first.frames[0].translate) > 0);
  assert.equal(first.options.duration, RBP_MOTION.functionalDuration);
  assert.ok(routeEntrances.has(s.heading));
  s.navigate('/docs');
  assert.ok(first.cancelled);
  const count = s.animations.length;
  s.navigate('/docs?category=guides');
  assert.equal(s.animations.length,count);
  s.navigate('/skills');
  assert.ok(parseInt(s.animations.at(-1).frames[0].translate) < 0);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(routeEntrances.has(s.heading), 'stale animation completions cannot clear the current owner');
  s.window.dispatchEvent(new Event('popstate'));
  assert.ok(s.animations.every(a => a.cancelled));
  s.navigate('/about');
  s.preference.matches = true;
  s.preference.dispatchEvent(new Event('change'));
  assert.ok(s.animations.at(-1).cancelled);
  const reduced = s.animations.length;
  s.navigate('/blogs');
  assert.equal(s.animations.length,reduced);
  s.unmount();
});

test('streamed content can arrive once, and hidden or interrupted routes stay readable', async () => {
  const s = mount(390);
  s.suspend(); s.navigate('/community');
  assert.equal(s.animations.length,0);
  s.resume();
  assert.equal(s.animations.length,2);
  for (const animation of s.animations) animation.finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(!routeEntrances.has(s.heading));
  s.suspend(); s.navigate('/community/members');
  s.document.dispatchEvent(new Event('pointerdown'));
  s.resume();
  s.document.hidden = true;
  s.navigate('/about');
  assert.equal(s.animations.length,2);
  s.unmount();
});
