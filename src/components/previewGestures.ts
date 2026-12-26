type Point = {x:number; y:number};
type Pose = Point & {scale:number};
const rest: Pose = {x:0, y:0, scale:1};
const distance = (a:Point, b:Point) => Math.hypot(a.x-b.x, a.y-b.y);
const center = (a:Point, b:Point) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
const clamp = (n:number, low:number, high:number) => Math.min(high, Math.max(low, n));

// Keep the point originally between the fingers under the moving midpoint.
export function zoomAt(start:Pose, anchor:Point, now:Point, scale:number):Pose {
 const ratio = scale / start.scale;
 return {scale, x:now.x + (start.x-anchor.x)*ratio, y:now.y + (start.y-anchor.y)*ratio};
}

export function boundImage(pose:Pose, stage:Point, image:Point, elastic:boolean):Pose {
 const limit = (value:number, min:number, max:number, slack:number) => {
  const edge = clamp(value, min, max);
  return elastic ? edge + slack*Math.tanh((value-edge)*.28/slack) : edge;
 };
 const scale = limit(pose.scale, 1, 4, .18);
 const rangeX = Math.max(0, (image.x*scale-stage.x)/2);
 const rangeY = Math.max(0, (image.y*scale-stage.y)/2);
 return {scale, x:limit(pose.x,-rangeX,rangeX,32), y:limit(pose.y,-rangeY,rangeY,32)};
}

export function shouldDismiss(dy:number, velocity:number, height:number) {
 return dy > clamp(height*.24,88,150) || (dy>42 && velocity>.75);
}

/** Mounted only while the native dialog is open. The iframe keeps its own gestures. */
export function bindPreviewGestures(node:HTMLDialogElement, screen:HTMLElement, close:()=>void, reduced:MediaQueryList) {
 const header = node.querySelector('header')!;
 const media = screen.querySelector<HTMLElement>('.design-media');
 const toggle = screen.querySelector<HTMLButtonElement>('.preview-zoom-toggle');
 const pointers = new Map<number,Point>();
 let mode:'pull'|'pinch'|'pan'|'idle' = 'idle';
 let pose = rest, initial = rest, anchor:Point = rest, midpoint:Point = rest;
 let viewport:Point = rest, image:Point = rest;
 let span = 1, height = 0, dy = 0, speed = 0, previousY = 0, previousTime = 0;
 let tap: (Point & {time:number}) | undefined;
 let began = 0, moved = false, fromHeader = false;
 const point = (e:PointerEvent) => ({x:e.clientX, y:e.clientY});
 function currentMatrix(element:HTMLElement) {
  const transform=getComputedStyle(element).transform;
  return new DOMMatrixReadOnly(transform==='none' ? undefined : transform);
 }
 const local = (p:Point) => ({x:p.x-midpoint.x, y:p.y-midpoint.y});

 function measure() {
  const box = screen.getBoundingClientRect();
  midpoint = {x:box.left+box.width/2, y:box.top+box.height/2};
  viewport = {x:box.width, y:box.height};
  const img = media?.querySelector('img');
  const ratio = img?.naturalHeight ? img.naturalWidth/img.naturalHeight : box.width/box.height;
  image = {x:Math.min(box.width, box.height*ratio), y:Math.min(box.height, box.width/ratio)};
  height = node.offsetHeight;
 }
 function paint(next:Pose, animate=false) {
  if (!media) return;
  pose = next;
  media.toggleAttribute('data-settling', animate);
  media.style.transform = next.scale===1 && !next.x && !next.y ? '' :
   `translate3d(${next.x}px,${next.y}px,0) scale(${next.scale})`;
  screen.toggleAttribute('data-zoomed',next.scale>1.01);
 }
 function toggleZoom(at:Point) {
  if (node.dataset.previewMotion || !media) return;
  measure();
  paint(pose.scale>1 ? rest : boundImage(zoomAt(rest,at,at,2),viewport,image,false),true);
 }
 const toggleCenter = () => toggleZoom(rest);

 function pull(offset:number, animate=false) {
  dy = offset;
  node.toggleAttribute('data-pulling', !animate && offset>0);
  node.toggleAttribute('data-returning', animate);
  node.style.transform = offset ? `translateY(${offset}px)` : '';
  node.style.setProperty('--pull-shade',String(1-.7*Math.min(1,offset/Math.max(150,height*.45))));
 }
 function clear() {
  pointers.clear();
  mode='idle';
  tap=undefined;
  pull(0);
  paint(rest);
 }
 function down(e:PointerEvent) {
  if (e.pointerType==='mouse' || node.dataset.previewMotion || pointers.size>=2) return;
  const target = e.target as Element;
  if (target.closest('a,button')) return;
  const onHeader = header.contains(target);
  if (!onHeader && (!media || !screen.contains(target))) return;
  if (pointers.size && (fromHeader || onHeader)) return;
  node.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,point(e));
  if (pointers.size===1) {
   fromHeader = onHeader;
   began = previousTime = e.timeStamp;
   speed=0;
   previousY=e.clientY;
   moved=false;
   // Interrupt a spring at its visible position, not at its eventual target.
   if (node.hasAttribute('data-returning')) pull(Math.max(0,currentMatrix(node).m42));
   if (media?.hasAttribute('data-settling')) {
    const m = currentMatrix(media);
    paint({x:m.m41,y:m.m42,scale:m.a});
   }
   measure();
   anchor = point(e);
   initial = pose;
   mode = !onHeader && pose.scale>1.01 ? 'pan' : 'pull';
   if (mode==='pull') anchor.y -= dy;
  } else {
   tap=undefined;
   moved=true;
   if (dy) { pull(0); measure() }
   const [a,b]=pointers.values();
   anchor=local(center(a,b));
   span=Math.max(1,distance(a,b));
   initial=pose;
   mode='pinch';
  }
 }
 function move(e:PointerEvent) {
  if (!pointers.has(e.pointerId)) return;
  const p = point(e);
  pointers.set(e.pointerId,p);
  if (mode==='pinch') {
   const [a,b]=pointers.values();
   const scale=initial.scale*distance(a,b)/span;
   paint(boundImage(zoomAt(initial,anchor,local(center(a,b)),scale),viewport,image,true));
   return;
  }
  if (!moved && distance(p,anchor)<5) return;
  moved=true;
  if (mode==='pan') {
   paint(boundImage({...initial,x:initial.x+p.x-anchor.x,y:initial.y+p.y-anchor.y},viewport,image,true));
  } else if (mode==='pull') {
   const travel=p.y-anchor.y;
   if (!dy && Math.abs(p.x-anchor.x)>Math.abs(travel)) return;
   const elapsed=e.timeStamp-previousTime;
   if (elapsed>0) speed = .65*(p.y-previousY)/elapsed + .35*speed;
   previousTime=e.timeStamp;
   previousY=p.y;
   pull(Math.max(0,travel));
  }
 }
 function end(e:PointerEvent) {
  if (!pointers.delete(e.pointerId)) return;
  const canceled=e.type!=='pointerup';
  if (canceled) pointers.clear();
  if (pointers.size) {
   // The last finger after a pinch can pan, never accidentally dismiss.
   anchor=[...pointers.values()][0];
   initial=pose;
   mode='pan';
   return;
  }
  const action=mode;
  mode='idle';
  if (!canceled && action==='pull' && shouldDismiss(dy,e.timeStamp-previousTime<75?speed:0,height)) {
   close();
   return;
  }
  if (dy) pull(0,true);
  if (action==='pan' || action==='pinch') paint(pose.scale<1.04?rest:boundImage(pose,viewport,image,false),true);
  if (!canceled && !fromHeader && !moved && e.timeStamp-began<250) {
   const here=point(e);
   if (tap && e.timeStamp-tap.time<300 && distance(here,tap)<30) {
    toggleZoom(local(here));
    tap=undefined;
   } else tap={...here,time:e.timeStamp};
  } else tap=undefined;
 }

 const controller=new AbortController();
 const options={signal:controller.signal};
 node.addEventListener('pointerdown',down,options);
 node.addEventListener('pointermove',move,options);
 for(const name of ['pointerup','pointercancel','lostpointercapture'] as const) node.addEventListener(name,end,options);
 toggle?.addEventListener('click',toggleCenter,options);
 window.addEventListener('resize',clear,options);
 document.addEventListener('visibilitychange',clear,options);
 reduced.addEventListener('change',clear,options);
 return {
  prepareClose(){
   const from = dy || node.hasAttribute('data-returning') ? getComputedStyle(node).transform : '';
   pointers.clear();
   pull(0);
   paint(rest,true);
   return from;
  },
  dispose(){controller.abort(); clear()}
 };
}
