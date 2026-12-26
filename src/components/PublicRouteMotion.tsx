'use client';

import {useLayoutEffect, useRef} from 'react';
import {usePathname, useSearchParams} from 'next/navigation';
import {publicRouteDirection, publicRouteTargets, publicView} from '@/lib/public-route-motion';
import {catalogColumns, reducedMotion} from '@/lib/catalog-motion';
import {RBP_MOTION, routeEntrances} from '@/lib/rbp-motion.mjs';

/** The persistent shell observes committed views. Native links own loading,
 * history, focus and scroll, with no exit animation to wait for. */
export function PublicRouteMotion() {
  const path = usePathname(), params = useSearchParams();
  const view = publicView(path, params);
  const previous = useRef(view);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = view;
    if (!view || !from || from === view || document.hidden || window.top !== window.self) return;
    const preference = matchMedia(reducedMotion);
    if (preference.matches) return;

    const direction = publicRouteDirection(from, view);
    const [title, following] = publicRouteTargets(view);
    const scope = '.rbp-surface[data-rbp-route="' + (path.split('/')[1] || 'home') + '"] #main';
    const active = new Map<HTMLElement, Animation>();
    const listeners = new AbortController();
    let observer: MutationObserver | undefined, timeout: ReturnType<typeof setTimeout> | undefined;
    const disconnect = () => {
      observer?.disconnect();
      clearTimeout(timeout);
    };
    const stop = () => {
      disconnect();
      listeners.abort();
      for (const [node, animation] of active) {
        routeEntrances.delete(node);
        animation.cancel();
      }
      active.clear();
    };
    const play = () => {
      if (listeners.signal.aborted) return false;
      const root = document.querySelector<HTMLElement>(scope);
      const heading = root?.querySelector<HTMLElement>(title);
      if (!root || !heading) return false;
      disconnect();
      const compact = window.innerWidth < 768;
      const animate = (node: HTMLElement, distance: number) => {
        if (!node.animate || node.contains(document.activeElement)) return;
        const animation = node.animate([
          {translate: direction * distance + 'px 0', opacity: .9},
          {translate: '0 0', opacity: 1},
        ], {id: 'iavse-route-arrival', duration: RBP_MOTION.functionalDuration, easing: RBP_MOTION.cssEase});
        routeEntrances.add(node);
        active.set(node, animation);
      };
      animate(heading, compact ? 10 : 16);
      if (following) {
        const limit = view.startsWith('/') ? (view === '/downloads' && !compact ? 2 : 1)
          : catalogColumns(view === 'designs', window.innerWidth);
        const items = root.querySelectorAll<HTMLElement>(following);
        for (let i = 0; i < Math.min(limit, items.length); i++) animate(items[i], compact ? 7 : 10);
      }
      Promise.allSettled(Array.from(active.values(), animation => animation.finished)).then(stop);
      return true;
    };
    const {signal} = listeners;
    preference.addEventListener('change', stop, {signal});
    document.addEventListener('visibilitychange', stop, {signal});
    document.addEventListener('pointerdown', stop, {signal, passive: true, capture: true});
    document.addEventListener('focusin', event => {
      for (const node of active.keys()) if (node.contains(event.target as Node)) stop();
    }, {signal});
    window.addEventListener('pagehide', stop, {signal});
    window.addEventListener('popstate', stop, {signal});
    if (!play()) {
      // Community data can arrive after the route commits. Never replay an
      // entrance on a later search or after a long load.
      observer = new MutationObserver(play);
      observer.observe(document.querySelector(scope) || document.body, {childList: true, subtree: true});
      timeout = setTimeout(stop, 500);
    }
    return stop;
  }, [path, params, view]);

  return null;
}
