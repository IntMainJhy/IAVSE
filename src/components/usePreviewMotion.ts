import {bindPreviewGestures} from './previewGestures';
import {useLayoutEffect, useRef, type RefObject} from 'react';

function coverBounds(media: HTMLElement | null) {
 const image = media?.querySelector('img');
 if (!media?.isConnected || !image?.naturalWidth || !image.naturalHeight) return;
 const crop = media.getBoundingClientRect();
 if (!crop.width || !crop.height || crop.bottom <= 0 || crop.top >= innerHeight || crop.right <= 0 || crop.left >= innerWidth) return;
 // The folder lifts on hover, and its top-aligned image zooms inside the crop.
 const box = image.getBoundingClientRect();
 if (!box.width || !box.height) return;
 const ratio = image.naturalWidth / image.naturalHeight;
 const width = Math.max(box.width, box.height * ratio);
 return {crop, ratio, width, left: box.left + (box.width - width) / 2, top: box.top, src: image.currentSrc};
}

type Cover = NonNullable<ReturnType<typeof coverBounds>>;

// Match the contained poster to the card with one uniform scale. Reveal the
// extra image area and the controls by opening the crop, even on tall phones.
function foldedFrame(cover: Cover, panel: DOMRect, stage: DOMRect) {
 const {crop, ratio, width, left, top} = cover;
 const fit = Math.min(stage.width, stage.height * ratio);
 const scale = width / fit;
 const x = left - (stage.left - panel.left + (stage.width - fit) / 2) * scale;
 const y = top - (stage.top - panel.top + (stage.height - fit / ratio) / 2) * scale;
 const inset = [crop.top - y, x + panel.width * scale - crop.right,
  y + panel.height * scale - crop.bottom, crop.left - x].map(n => n / scale + 'px').join(' ');
 return {
  transform: `translate(${x - panel.left}px, ${y - panel.top}px) scale(${scale})`,
  clipPath: `inset(${inset} round ${9 / scale}px)`
 };
}

export function usePreviewMotion(dialog: RefObject<HTMLDialogElement | null>, stage: RefObject<HTMLDivElement | null>, trigger?: HTMLElement | null) {
 const dismiss = useRef<() => void>(() => {});
 useLayoutEffect(() => {
  const node = dialog.current, screen = stage.current;
  if (!node || !screen) return;
  const media = trigger?.parentElement?.querySelector<HTMLElement>('.design-media') ?? null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canMove = () => !reduced.matches && !document.hidden && typeof node.animate === 'function';
  const origin = coverBounds(media);
  const animateEntry = origin && canMove();
  if (animateEntry) node.dataset.previewMotion = 'starting';
  if (!node.open) node.showModal();
  node.querySelector<HTMLButtonElement>('header button')?.focus({preventScroll:true});
  let motion: Animation | undefined;
  let closing = false;
  const rest = {transform:'none', clipPath:'inset(0 round var(--preview-radius))'};
  const settle = () => {
   motion?.cancel();
   motion = undefined;
   delete node.dataset.previewMotion;
   if (closing) {
    media?.removeAttribute('data-preview-source');
    node.close();
   }
  };

  const move = (cover: Cover, current = rest) => {
   const target = screen.getBoundingClientRect();
   if (!target.width || !target.height) return settle();
   const folded = foldedFrame(cover, node.getBoundingClientRect(), target);
   node.dataset.previewMotion = closing ? 'closing' : 'opening';
   media?.setAttribute('data-preview-source', '');
   motion = node.animate(closing ? [current, folded] : [folded, rest], {
    duration: closing ? 240 : 400,
    easing: closing ? 'cubic-bezier(.4,0,.2,1)' : 'cubic-bezier(.22,.85,.26,1)',
    fill: 'both'
   });
   const active = motion;
   active.onfinish = () => { if (active === motion) settle() };
  };
  if (origin) {
   screen.style.setProperty('--preview-cover', 'url(' + JSON.stringify(origin.src) + ')');
   if (animateEntry) move(origin);
  }

  const gestures = bindPreviewGestures(node, screen, () => dismiss.current(), reduced);
  dismiss.current = () => {
   if (closing || !node.open) return;
   closing = true;
   const from = gestures.prepareClose();
   const destination = origin && canMove() && coverBounds(media);
   if (!destination) return settle();
   // Read the live pose before canceling an interrupted entrance. Re-measure
   // the untransformed dialog and the actual card at the current viewport size.
   if (!motion) return move(destination, from ? {...rest, transform:from} : rest);
   const {transform, clipPath} = getComputedStyle(node);
   motion.cancel();
   move(destination, {transform, clipPath});
  };

  window.addEventListener('resize', settle);
  reduced.addEventListener('change', settle);
  document.addEventListener('visibilitychange', settle);
  return () => {
   gestures.dispose();
   motion?.cancel();
   motion = undefined;
   window.removeEventListener('resize', settle);
   reduced.removeEventListener('change', settle);
   document.removeEventListener('visibilitychange', settle);
   media?.removeAttribute('data-preview-source');
   queueMicrotask(() => {
    if (!node.isConnected && trigger?.isConnected) trigger.focus({preventScroll:true});
   });
  };
 }, [dialog, stage, trigger]);
 return () => dismiss.current();
}
