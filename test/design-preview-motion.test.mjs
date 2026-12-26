import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../src/components/usePreviewMotion.ts', import.meta.url), 'utf8'), {
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;

function preview({reduced = false, loaded = true} = {}) {
 const listeners = new Map(), animations = [], exports = {};
 const events = {
  addEventListener:(name, callback)=>listeners.set(name, callback),
  removeEventListener:(name, callback)=>{if (listeners.get(name) === callback) listeners.delete(name)}
 };
 const rect = (left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
 const image = {naturalWidth:loaded?1200:0, naturalHeight:800, currentSrc:'/cover.webp', getBoundingClientRect:()=>media.box};
 const media = {
  box:rect(30,600,150,90), isConnected:true, querySelector:()=>image,
  getBoundingClientRect:()=>media.box,
  setAttribute(){this.lifted=true}, removeAttribute(){this.lifted=false}
 };
 const trigger = {parentElement:{querySelector:()=>media}, isConnected:true, focus(opts){this.focusOptions=opts}};
 const stage = {style:{setProperty(){}},getBoundingClientRect:()=>rect(15,300,360,240)};
 const dialog = {
  dataset:{}, isConnected:true, getBoundingClientRect:()=>rect(10,240,370,400), querySelector:()=>null,
  showModal(){this.open=true}, close(){this.open=false},
  animate(frames){const animation={frames,cancel(){this.canceled=true}};animations.push(animation);return animation}
 };
 let cleanup;
 vm.runInNewContext(source, {
  exports, window:events, document:events, matchMedia:()=>({...events,matches:reduced}),
  innerWidth:390, innerHeight:844, getComputedStyle:()=>dialog.style ?? {}, queueMicrotask,
  require:()=>({useRef:current=>({current}),useLayoutEffect:fn=>{cleanup=fn()}})
 });
 const dismiss = exports.usePreviewMotion({current:dialog},{current:stage},trigger);
 return {dialog,trigger,media,animations,listeners,dismiss,cleanup};
}

test('the poster starts inside its actual crop and lands at the current position of the same phone card',()=>{
 const f = preview(), first = f.animations[0];
 assert.equal(f.media.lifted,true);
 // A 360×240 poster starts at 150×100, with the bottom 10px cropped.
 const [dx,dy,scale] = first.frames[0].transform.match(/-?[\d.]+/g).map(Number);
 assert.equal(10+dx+5*scale,30);
 assert.equal(240+dy+60*scale,600);
 assert.equal(scale*360,150);
 first.onfinish();
 assert.equal(f.dialog.open,true);
 f.media.box.left+=185;
 f.dismiss();
 assert.equal(f.dialog.open,true);
 const last=f.animations.at(-1);
 assert.equal(last.frames[1].transform,first.frames[0].transform.replace(String(dx),String(dx+185)));
 last.onfinish();
 assert.equal(f.dialog.open,false);
 assert.equal(f.media.lifted,false);
});

test('early dismiss continues from the current pose, ignores stale finishes and restores focus without scrolling',async()=>{
 const f = preview();
 f.dialog.style={transform:'matrix(0.7,0,0,0.7,4,8)',clipPath:'inset(10px round 8px)'};
 f.dismiss();f.dismiss();
 const [entry,exit]=f.animations;
 assert.equal(f.animations.length,2);
 assert.equal(entry.canceled,true);
 assert.equal(exit.frames[0].transform,f.dialog.style.transform);
 assert.equal(exit.frames[0].clipPath,f.dialog.style.clipPath);
 entry.onfinish();
 assert.equal(f.dialog.open,true);
 assert.equal(f.dialog.dataset.previewMotion,'closing');
 exit.onfinish();
 f.dialog.isConnected=false;
 f.cleanup();
 await Promise.resolve();
 assert.equal(f.listeners.size,0);
 assert.equal(f.trigger.focusOptions.preventScroll,true);
});

test('missing covers, reduced motion and offscreen triggers never block dismissal',()=>{
 for (const options of [{reduced:true},{loaded:false}]) {
  const f=preview(options);
  assert.equal(f.dialog.open,true);
  f.dismiss();
  assert.equal(f.animations.length,0);
  assert.equal(f.dialog.open,false);
 }
 const f=preview();
 f.media.box.top=1000;
 f.dismiss();
 assert.equal(f.animations[0].canceled,true);
 assert.equal(f.animations.length,1);
 assert.equal(f.dialog.open,false);
});

test('resize settles an entrance, and a visibility change during dismissal releases the native modal',()=>{
 const f=preview();
 f.listeners.get('resize')();
 assert.equal(f.dialog.open,true);
 assert.equal(f.animations[0].canceled,true);
 assert.equal(f.dialog.dataset.previewMotion,undefined);
 f.dismiss();
 f.listeners.get('visibilitychange')();
 assert.equal(f.dialog.open,false);
 assert.equal(f.animations.at(-1).canceled,true);
 assert.equal(f.media.lifted,false);
});
