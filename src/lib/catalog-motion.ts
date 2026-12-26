import {RBP_MOTION} from './rbp-motion.mjs';

export const reducedMotion = '(prefers-reduced-motion: reduce)';

// Use the actual positions in the committed row. Counts, translated labels,
// horizontal scrolling and text zoom can all change the widths between choices.
export function selectionDelta(from: DOMRect, to: DOMRect) {
  if (!from.width || !to.width || Math.abs(to.top - from.top) > 6) return null;
  const x = from.left - to.left;
  if (Math.abs(x) < 1 || Math.abs(x) > 480) return null;
  return {x, scale: from.width / to.width};
}

const active = new WeakMap<HTMLElement, Animation>();
const interrupted = new WeakMap<HTMLElement, {x: number; scale: number}>();

function track(node: HTMLElement, animation: Animation, done?: () => void) {
  active.get(node)?.cancel();
  active.set(node, animation);
  const finish = () => {
    if (active.get(node) !== animation) return;
    active.delete(node);
    done?.();
  };
  animation.finished.then(finish, finish);
  return () => animation.cancel();
}

export function moveChoice(node: HTMLElement, previous: number) {
  const row = node.parentElement;
  if (!row || previous < 0 || !node.animate || typeof KeyframeEffect === 'undefined' ||
      !('pseudoElement' in KeyframeEffect.prototype)) return;
  const old = row.children[previous] as HTMLElement | undefined;
  if (!old || node === old) return;
  const first = old.getBoundingClientRect();
  const delta = selectionDelta(first, node.getBoundingClientRect());
  if (!delta) return;
  // A rapid follow-up starts where the ink was when the old effect stopped.
  const rest = interrupted.get(old);
  if (rest) {
    delta.x += rest.x;
    delta.scale *= rest.scale;
  }
  const tab = node.classList.contains('resource-tab-link');
  // Only move the ink behind the selected label. The links, focus outlines
  // and hit targets retain their layout throughout the animation.
  if (!tab) node.setAttribute('data-choice-glide', '');
  const animation = node.animate([
    {transform: 'translateX(' + delta.x + 'px) scaleX(' + delta.scale + ')'},
    {transform: 'none'},
  ], {
    pseudoElement: tab ? '::after' : '::before', id: 'iavse-selection',
    duration: 215, easing: RBP_MOTION.cssEase,
  });
  const stop = track(node, animation, () => node.removeAttribute('data-choice-glide'));
  return () => {
    const progress = animation.effect?.getComputedTiming().progress;
    if (progress != null && progress < 1) {
      interrupted.set(node, {x: delta.x * (1 - progress), scale: 1 + (delta.scale - 1) * (1 - progress)});
      queueMicrotask(() => interrupted.delete(node));
    }
    stop();
  };
}

export function catalogColumns(designs: boolean, width: number) {
  return designs ? (width < 768 ? 2 : width < 1080 ? 3 : 4)
    : (width <= 680 ? 1 : width <= 1120 ? 2 : 3);
}

// A single brief arrival for the first row, never for appended pages or
// preloaded covers. The grid stays interactive at its final size.
export function showResults(grid: Element | null) {
  if (!grid || !grid.childElementCount) return;
  const designs = grid.classList.contains('design-grid');
  const columns = catalogColumns(designs, window.innerWidth);
  const stops: Array<() => void> = [];
  for (let i = 0; i < Math.min(columns, grid.childElementCount); i++) {
    const card = grid.children[i] as HTMLElement;
    if (!card.animate || card.contains(document.activeElement)) continue;
    const animation = card.animate([
      {translate: '0 6px', opacity: .74},
      {translate: '0 0', opacity: 1},
    ], {id: 'iavse-results', duration: 195, delay: i * 17, fill: 'backwards', easing: RBP_MOTION.cssEase});
    stops.push(track(card, animation));
  }
  return () => stops.forEach(stop => stop());
}

export function selectedIndex(node: Element) {
  return Array.prototype.indexOf.call(node.parentElement!.children, node) as number;
}

export function followChoices(choices: HTMLElement[], previous: number[]) {
  const next = choices.map(selectedIndex);
  const stops = choices.map((choice, i) => previous[i] === undefined || previous[i] === next[i]
    ? undefined : moveChoice(choice, previous[i]));
  return {next, stop: () => stops.forEach(stop => stop?.())};
}
