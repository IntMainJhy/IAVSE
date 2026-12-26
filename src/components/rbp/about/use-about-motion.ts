'use client';

import {useSyncExternalStore} from 'react';

const readReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const serverReducedMotion = () => true;
function subscribeReducedMotion(onChange: () => void) {
 const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
 preference.addEventListener('change', onChange);
 return () => preference.removeEventListener('change', onChange);
}

// Both scenes render a static, complete first frame on the server.
export function useAboutReducedMotion() {
 return useSyncExternalStore(subscribeReducedMotion, readReducedMotion, serverReducedMotion);
}
