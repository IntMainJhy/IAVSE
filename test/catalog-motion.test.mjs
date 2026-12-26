import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {RBP_MOTION} from '../src/lib/rbp-motion.mjs';

function load(file, globals = {}) {
  const {outputText} = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022},
  });
  const exports = {};
  vm.runInNewContext(outputText, {exports, require: () => ({RBP_MOTION}), queueMicrotask, ...globals});
  return exports;
}

function fixture() {
  const animations = [];
  const motion = load('../src/lib/catalog-motion.ts', {
    window:{innerWidth:1366}, document:{}, KeyframeEffect:{prototype:{pseudoElement:null}},
  });
  const children = [0,1,2,3,4].map(index => ({
    dataset:new Set(), parentElement:null, classList:{contains:()=>false},
    getBoundingClientRect:()=>({left:index*100, width:90, top:0}),
    setAttribute(key){this.dataset.add(key);},
    removeAttribute(key){this.dataset.delete(key);},
    contains:()=>false,
    animate(frames, options){
      let end;
      const animation = {frames,options,effect:{getComputedTiming:()=>({progress:.4})},
        finished:new Promise(resolve=>{end=resolve;}),cancel(){this.stopped=true;end();}};
      animations.push(animation);
      return animation;
    },
  }));
  const group = {children,childElementCount:children.length,classList:{contains:()=>true}};
  for(const n of children)n.parentElement=group;
  return {animations,motion,group,children};
}

test('a second choice continues from the interrupted marker, never translating a label', async()=>{
  const {motion,children,animations}=fixture();
  const first=motion.followChoices([children[1]], [0]);
  first.stop();
  const next=motion.followChoices([children[2]], first.next);
  assert.equal(animations[0].stopped,true);
  assert.equal(animations[1].options.pseudoElement,'::before');
  assert.match(animations[1].frames[0].transform,/translateX\(-160px\)/);
  next.stop();
  await Promise.resolve();
  assert.ok(children.every(n=>!n.dataset.size));
});

test('initial, repeated and wrapped choices skip animation and never read layout at rest',()=>{
  const {motion,children,animations}=fixture();
  children[0].getBoundingClientRect=()=>assert.fail('unnecessary layout read');
  motion.followChoices([children[0]],[]);
  motion.followChoices([children[0]],[0]);
  assert.equal(animations.length,0);
  assert.equal(motion.selectionDelta({left:0,top:0,width:60},{left:8,top:43,width:90}),null);
});

test('only the first row animates, including the column count changes on narrow screens',()=>{
  const {motion,group,animations}=fixture();
  assert.deepEqual([390,768,1079,1080].map(w=>motion.catalogColumns(true,w)),[2,3,3,4]);
  assert.deepEqual([390,680,681,1120,1121].map(w=>motion.catalogColumns(false,w)),[1,1,2,2,3]);
  const stop=motion.showResults(group);
  assert.equal(animations.length,4);
  assert.ok(animations.every(a=>a.options.delay+a.options.duration<=250 && a.frames[0].opacity>.7));
  stop();
  assert.ok(animations.every(a=>a.stopped));
});

test('press feedback cancels on scrolling, a second pointer, and unmount without blocking input',()=>{
  class Element {
    pressed=false;
    matches(selector){return selector.includes('.skill-card-title');}
    closest(selector){return selector==='[inert]'?null:this;}
    setAttribute(){this.pressed=true;}
    removeAttribute(){this.pressed=false;}
  }
  const document=new EventTarget(), window=new EventTarget(), card=new Element();
  const {installPressFeedback}=load('../src/components/PublicFeedback.tsx',
    {Element,document,window,AbortController,performance,clearTimeout,setTimeout});
  const dispose=installPressFeedback();
  const send=(type,overrides={})=>{
    const e=Object.assign(new Event(type,{cancelable:true}),{isPrimary:true,button:0,pointerType:'touch',
      pointerId:1,clientX:23,clientY:34,...overrides});
    Object.defineProperty(e,'target',{value:card});
    assert.equal(document.dispatchEvent(e),true);
  };
  send('pointerdown',{pointerType:'mouse'});
  assert.equal(card.pressed,false);
  for(const [event,values] of [['pointermove',{clientY:45}],['scroll'],['pointercancel'],['pointerdown',{isPrimary:false}]]){
    send('pointerdown');
    assert.equal(card.pressed,true);
    send(event,values);
    assert.equal(card.pressed,false);
  }
  send('pointerdown');
  dispose();
  send('pointerdown');
  assert.equal(card.pressed,false);
});
