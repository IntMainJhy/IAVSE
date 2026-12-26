'use client';

import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {moveCanvasSection} from '@/lib/blog-canvas.mjs';
import {useLocale} from './LocaleProvider';
import '@/app/author/experience-editor.css';

type Experience={
 id:string;title:string;description:string;start:string;end:string;order:number;visible:boolean;
};
type Data=Record<string,any>;

// This panel only edits the canvas draft. Its existing save/publish controls
// own revision checks, authorization, policy acceptance and visibility.
export function AuthorExperienceEditor({profile,language,listed,onChange}:{
 profile:Data;language:string;listed:boolean;onChange:(patch:Data)=>void;
}){
 const {locale}=useLocale();
 const say=(zh:string,en:string,ja:string)=>locale==='en'?en:locale==='ja'?ja:zh;
 const panel=useRef<HTMLDetailsElement>(null),titleField=useRef<HTMLInputElement>(null);
 const [selection,select]=useState('');
 const entries:Experience[]=[...(profile.experiences||[])].sort((a,b)=>a.order-b.order);
 const index=Math.max(0,entries.findIndex(item=>item.id===selection)),item=entries[index];
 const translation=profile.translations?.[language]?.experiences?.[item?.id];
 useEffect(()=>{
  if(panel.current&&window.location.hash==='#author-experiences'){
   panel.current.open=true;
   panel.current.querySelector('summary')?.focus({preventScroll:true});
  }
 },[]);
 function replace(items:Experience[]){
  onChange({experiences:items.map((entry,order)=>({...entry,order}))});
 }
 function add(){
  const id=crypto.randomUUID();
  replace([{id,title:'',start:'',end:'',description:'',order:0,visible:true},...entries]);
  select(id);
  requestAnimationFrame(()=>titleField.current?.focus());
 }
 function remove(){
  if(!confirm(say('删除这条经历及其翻译？','Delete this entry and its translations?','この経歴と翻訳を削除しますか？')))return;
  const remaining=entries.filter((_,i)=>i!==index);
  replace(remaining);
  select(remaining[Math.min(index,remaining.length-1)]?.id||'');
 }
 function move(delta:number){
  replace(moveCanvasSection(entries,index,index+delta));
  select(item.id);
 }
 function edit(field:'title'|'description'|'start'|'end'|'visible',value:string|boolean){
  if(language&&(field==='title'||field==='description')){
   const translations=profile.translations,version=translations?.[language];
   onChange({translations:{...translations,[language]:{...version,experiences:{
    ...version?.experiences,[item.id]:{...translation,[field]:value},
   }}}});
  }else replace(entries.map((entry,i)=>i===index?{...entry,[field]:value}:entry));
 }

 return <details ref={panel} id="author-experiences" className="author-editor">
  <summary>{say('站长主页 · 我的经历','Creator page · Milestones','運営者ページの経歴')}</summary>
  <p>{say('发布后，勾选的经历会按顺序显示在','Published entries marked as visible appear in this order on ','公開すると、チェックを入れた経歴がこの順で')}
   <Link href="/author" prefetch={false} target="_blank" rel="noopener noreferrer">{say('站长主页','the creator page','運営者ページ')}</Link>{say('。','.','に表示されます。')}
  </p>
  {!listed&&<p role="status">{say('博客未允许公开发现或索引，站长主页暂不展示个人资料。','This blog is unlisted or not indexable. The creator page will omit this profile.','ブログが非掲載またはインデックス対象外のため、プロフィールは表示されません。')}</p>}
  {language?<p>{say('切回「原文」即可新增、排序或删除经历。','Switch to Original to add, reorder or delete entries.','追加、並べ替え、削除は「原文」で行えます。')}</p>:
   <button type="button" onClick={add} disabled={entries.length>=100}>{say('新增经历','Add milestone','経歴を追加')}</button>}
  {item&&<>
   <label>{say('选择经历','Choose a milestone','経歴を選択')}
    <select value={item.id} onChange={e=>select(e.target.value)}>
     {entries.map((entry,i)=><option key={entry.id} value={entry.id}>{i+1}. {entry.title||say('未命名','Untitled','無題')}</option>)}
    </select>
   </label>
   {!language&&<>
    <div className="author-editor-actions">
     <button type="button" disabled={index===0} onClick={()=>move(-1)}>{say('上移','Move up','上へ')}</button>
     <button type="button" disabled={index===entries.length-1} onClick={()=>move(1)}>{say('下移','Move down','下へ')}</button>
     <button type="button" onClick={remove}>{say('删除','Delete','削除')}</button>
    </div>
    <label className="be-checkbox"><input type="checkbox" checked={item.visible!==false} onChange={e=>edit('visible',e.target.checked)}/>{say('公开这条经历','Show publicly','この経歴を公開する')}</label>
   </>}
   <label>{say('经历标题','Title','タイトル')}
    <input ref={titleField} maxLength={200} placeholder={language?item.title:''}
     value={language?translation?.title||'':item.title} onChange={e=>edit('title',e.target.value)}/>
   </label>
   {!language&&!item.title?.trim()&&<p role="status">{say('未填写标题的经历不会出现在站长主页。','Add a title to show this milestone on the creator page.','タイトルのない経歴は運営者ページに表示されません。')}</p>}
   {!language&&<div className="author-editor-dates">
    <label>{say('开始时间','Start','開始')}<input placeholder="YYYY-MM" maxLength={10} value={item.start||''} onChange={e=>edit('start',e.target.value)}/></label>
    <label>{say('结束时间','End','終了')}<input placeholder={say('至今','Present','現在')} maxLength={10} value={item.end||''} onChange={e=>edit('end',e.target.value)}/></label>
   </div>}
   <label>{say('经历描述','Description','説明')}
    <textarea rows={3} maxLength={5000} placeholder={language?item.description:''}
     value={language?translation?.description||'':item.description} onChange={e=>edit('description',e.target.value)}/>
   </label>
  </>}
 </details>;
}
