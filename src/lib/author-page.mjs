import templates from './template-library.json' with {type:'json'};
import {db} from './db.mjs';
import {currentUser} from './auth.mjs';
import {publicSiteOwnerSummary,publicSpace} from './spaces.mjs';
import {localizeProfile,localizeContent} from './content-locales.mjs';

// Navigation only. Saving and publishing are always authorized by the spaces API.
export function canEditAuthorTimeline(req){
 const user=currentUser(req);
 return user?.status==='active'&&(user.siteOwner===true||
  user.id==='owner'&&!db().prepare("SELECT 1 FROM config WHERE key IN ('siteOwnerAccount','ownerAccount')").get());
}

// An administrator, a featured blog and the public author can be different people.
// Never substitute another space when the bound author withdraws a publication.
function authorSpace(req){
 const summary=publicSiteOwnerSummary(req);
 let handle=summary?.handle;
 if(!handle){
  // Only an existing, published legacy board may be used on unbound installations.
  // Skip the automatic starter profile created by visiting the blog directory.
  handle=db().prepare(`SELECT s.handle FROM spaces s JOIN space_reviews r ON r.id=s.public_release AND r.space=s.id
   WHERE s.owner='owner' AND s.legacy=1 AND s.revision>1 AND s.visibility='public' AND s.discoverable=1
   AND r.kind='board' AND r.status='approved' AND json_extract(r.data,'$.discoverable')=1
   AND NOT EXISTS (SELECT 1 FROM config WHERE key IN ('siteOwnerAccount','ownerAccount'))`).get()?.handle;
 }
 if(!handle)return null;
 try{
  const space=publicSpace(req,handle);
  if(space.layout.indexable===false||space.handle!==handle)return null;
  return (summary?space.siteOwner:space.owner==='owner')?space:null;
 }catch(error){
  if(error.status===404)return null;
  throw error;
 }
}

// Deliberately omit account IDs, contact fields, résumé data, bodies, draft
// timestamps and the original translation maps even for a signed-in owner.
export function publicAuthor(req,locale='zh'){
 const space=authorSpace(req);
 if(!space)return null;
 const profile=localizeProfile(space.profile,locale),url='/blog/'+encodeURIComponent(space.handle);
 const documents=type=>space.content.filter(item=>item.type===type).slice(0,6).map(item=>{
  const {title,summary}=localizeContent(item,locale);
  return {title,summary,href:url+'/'+type+'/'+encodeURIComponent(item.slug)};
 });
 const experiences=profile.experiences.filter(item=>item.visible!==false&&item.title)
  .sort((a,b)=>a.order-b.order)
  .map(({title,description,start,end})=>({title,description,start,end}));
 return {
  name:profile.name, intro:profile.intro, avatarId:profile.avatarId, url, siteOwner:space.siteOwner,
  experiences, projects:documents('projects'), articles:documents('articles'),
 };
}

const exampleNames={
 'trail-notes':['Trail Notes','Hiking planner','山歩きの手帖','ハイキング計画'],
 'object-store':['Object Store','Home furnishings','暮らしの道具店','家具と雑貨'],
 'chapter-shelf':['Prologue','Literary quarterly','序章','文芸季刊誌'],
 'tide-board':['Tide','Project workspace','潮汐','プロジェクト管理'],
 'guide-gallery':['Light Archive','Digital art gallery','光の美術館','デジタルアートと予約'],
 'kiln-school':['Kiln Studio','Pottery classes','窯の火','陶芸教室'],
};

// Only the original local examples. The catalog also contains third-party work.
export function authorExamples(locale='zh'){
 return templates.flatMap(entry=>{
  const id=entry.slug.replace(/^template-/,''),names=exampleNames[id];
  if(!names||entry.creator?.name!=='IAVSE'||entry.websiteUrl!=='/examples/'+id||entry.previewUrl!==entry.websiteUrl+'/index.html')return [];
  const [title,category]=locale==='en'?names:locale==='ja'?names.slice(2):entry.title.split(' · ');
  return [{title,category,image:entry.image,href:'/resources/designs/'+entry.slug,website:entry.websiteUrl}];
 });
}
