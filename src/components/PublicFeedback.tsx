'use client';

import {useEffect, useLayoutEffect, useRef} from 'react';
import {usePathname, useSearchParams} from 'next/navigation';
import {followChoices, reducedMotion, selectedIndex, showResults} from '@/lib/catalog-motion';
import {publicView} from '@/lib/public-route-motion';

const controls = [
  '.resource-tab-link', '.iavse-mobile-dock__tab', '.iavse-header__link', '.platform-primary',
  '.catalog-filters nav>a', '.facet-expand', '.collection-share', '.skill-card-bottom a',
  '.design-gallery-favorite', '.directory-toolkit-toggle', '.directory-search-submit', '.dir-action',
  '.directory-facet-options button', '.directory-quick-filters button', '.dir-reset',
  '.community-title-row :is(a,button)', '.blog-directory-create', '.about-actions a',
].join(',');

function pressTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return null;
  const control = target.closest<HTMLElement>('button,a');
  if (!control || control.matches(':disabled,[aria-disabled=true]') || control.closest('[inert]')) return null;
  if (control.matches('.skill-card-title a,a.collection-file')) return control.closest<HTMLElement>('.collection-file');
  if (control.matches('.design-preview-trigger,.design-original-link')) return control.closest<HTMLElement>('.design-gallery-card');
  return control.matches(controls) ? control : null;
}

export function installPressFeedback() {
  const listeners = new AbortController();
  const options = {capture: true, passive: true, signal: listeners.signal};
  let press: {node: HTMLElement; id: number; x: number; y: number; time: number} | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    if (!press) return;
    clearTimeout(timer);
    press.node.removeAttribute('data-iavse-pressed');
    press = undefined;
  };
  const down = (event: PointerEvent) => {
    clear();
    if (!event.isPrimary || event.button !== 0 || event.pointerType === 'mouse') return;
    const node = pressTarget(event.target);
    if (!node || !node.closest('.public-content-site,.iavse-platform-shell,.iavse-mobile-dock,.about-page')) return;
    press = {node, id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now()};
    node.setAttribute('data-iavse-pressed', '');
  };
  const move = (event: PointerEvent) => {
    if (press && press.id === event.pointerId &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 9) clear();
  };
  const up = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    // Very short taps still paint. Never delay click, navigate or capture a pointer.
    const remaining = 75 - (performance.now() - press.time);
    if (remaining > 0) timer = setTimeout(clear, remaining);
    else clear();
  };
  document.addEventListener('pointerdown', down, options);
  document.addEventListener('pointermove', move, options);
  document.addEventListener('pointerup', up, options);
  for (const event of ['pointercancel', 'contextmenu', 'scroll', 'visibilitychange'])
    document.addEventListener(event, clear, options);
  window.addEventListener('blur', clear, options);
  window.addEventListener('pagehide', clear, options);
  return () => {listeners.abort(); clear();};
}

// The shell persists across directory aliases. Use the committed selection,
// including Back/Forward, without intercepting links or predicting responses.
export function PublicFeedback() {
  const path = usePathname(), params = useSearchParams();
  const view = publicView(path, params);
  const last = useRef<{view: string; tab: number; facets: number[]} | null>(null);
  useEffect(() => {
    const dispose = installPressFeedback();
    const preference = matchMedia(reducedMotion);
    const stop = () => {
      if (!preference.matches) return;
      for (const animation of document.getAnimations()) {
        if (animation.id === 'iavse-results' || animation.id === 'iavse-selection') animation.cancel();
      }
    };
    preference.addEventListener('change', stop);
    return () => {preference.removeEventListener('change', stop); dispose();};
  }, []);
  useLayoutEffect(() => {
    const before = last.current;
    const tab = document.querySelector<HTMLElement>('.resource-tab-link[aria-current]');
    if (!view || !tab) {last.current = null; return;}
    const facets = Array.from(document.querySelectorAll<HTMLElement>('.catalog-filters nav>a[aria-current]'));
    const current = {view, tab: selectedIndex(tab), facets: facets.map(selectedIndex)};
    last.current = current;
    if (!before || document.hidden || matchMedia(reducedMotion).matches) return;
    if (view !== before.view) return followChoices([tab], [before.tab]).stop;
    if (!facets.some((_, i) => current.facets[i] !== before.facets[i])) return;
    const choice = followChoices(facets, before.facets);
    const stop = showResults(document.querySelector('.catalog-library-page :is(.skill-tool-grid,.catalog-shelf)'));
    return () => {choice.stop(); stop?.();};
  }, [path, params, view]);
  return null;
}
