import {reviewedBanner} from './highlights.mjs';
import {DomUtils} from 'htmlparser2';
import sharp from 'sharp';
import {createPageReader,createPosterReader,pageInfo,submissionUrl} from './extract.mjs';
import {organizerFor,publicDirectory} from './organizer-pages.mjs';

const clean=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const unrelated=/logo|favicon|icon\b|qrcode|qr[-_]code|avatar|certificate|default[-_]?share|sprite|sponsor|二维码|证书|头像|校徽/i;
const promotional=/banner|poster|cover|hero|海报|宣传图|主视觉/i;

// Only accept art attributed to this event. School notices, for example, often
// contain just a department masthead and a registration QR code.
export function posterCandidates({html,url},item){
  if(publicDirectory(new URL(url).hostname))return [];
  const {doc,meta,titles,list,events,event}=pageInfo(html,url,true);
  const title=clean(item.title);
  if(list||events.length>1||title.length<4||!titles.some(s=>clean(s).includes(title)))return [];
  if(event.startDate&&item.start&&String(event.startDate).slice(0,10)!==item.start)return [];
  const choices=new Map();
  function add(src,score){
    if(typeof src!=='string'||!src.trim()||src.length>1500||unrelated.test(src))return;
    try{
      const absolute=submissionUrl(new URL(src,url).href);
      choices.set(absolute,Math.max(score,choices.get(absolute)||0));
    }catch{/* Discard invalid links independently of other candidates. */}
  }
  if(clean(event.name)===title){
    for(const image of [event.image].flat())add(image?.url||image?.contentUrl||image,4);
  }
  for(const key of ['og:image:secure_url','og:image','twitter:image','twitter:image:src']){
    if(!unrelated.test(meta.get(key.split(':')[0]+':image:alt')||''))add(meta.get(key),2);
  }
  const images=DomUtils.findAll(n=>n.name==='img'||n.attribs.role==='img'||n.attribs.style?.includes('background-image'),doc.children);
  for(const {attribs:a} of images.slice(0,100)){
    const label=a.alt||a['aria-label']||a.title||'';
    const src=a['data-src']||a.src||a.style?.match(/background-image:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/i)?.[1];
    const desc=[label,a.class,a.id,src].join(' ');
    if(!src||unrelated.test(desc)||Number(a.width)<300||Number(a.height)<140)continue;
    if(clean(label).includes(title))add(src,5);
    else if(promotional.test(desc))add(src,3);
  }
  return [...choices].sort((a,b)=>b[1]-a[1]).slice(0,2).map(([url])=>url);
}

export async function posterPreview(bytes,artOnly=false){
  const image=sharp(bytes,{limitInputPixels:20000000,failOn:'warning'}).timeout({seconds:4});
  const {format,width,height,pages}=await image.metadata();
  if(!['jpeg','png','webp','heif'].includes(format)||pages>1||width<360||height<180)return null;
  if(artOnly){
    if(width!==3840||height!==700)return null;
    image.extract({left:2690,top:0,width:1150,height:700});
  }else if(width/height<0.55||width/height>4)return null;
  const output=await image.autoOrient().resize({width:960,height:800,fit:'inside',withoutEnlargement:true})
    .webp({quality:86}).toBuffer();
  return output.length<=400000?output:null;
}

export async function findPoster(item,{
  readPage=createPageReader({timeout:5500}),readImage=createPosterReader({timeout:6500})
}={}){
  const reviewed=reviewedBanner(item);
  if(reviewed)return posterPreview(await readImage(reviewed),true);
  const pages=new Set([...(organizerFor(item)?.pages||[]),item.url,item.deadlineUrl,item.entry].filter(Boolean));
  const seen=new Set();
  for(const url of [...pages].filter(s=>URL.canParse(s)&&!publicDirectory(new URL(s).hostname)).slice(0,2)){
    let images;
    try{images=await readPage(url,page=>posterCandidates(page,item))}
    catch{continue}
    for(const src of images){
      if(seen.has(src))continue;
      seen.add(src);
      try{
        const preview=await posterPreview(await readImage(src));
        if(preview)return preview;
      }catch{/* Unavailable artwork must never block navigation or text. */}
      if(seen.size>=2)return null;
    }
  }
  return null;
}

// Coalesce simultaneous views. Keep only small, re-encoded thumbnails, never
// upstream HTML, tracking URLs or full-size third-party assets.
export function createPosterCache(load=findPoster){
  const entries=new Map();
  return function poster(item){
    const key=JSON.stringify([item.id,item.url,item.title,item.start,item.deadlineUrl]);
    const cached=entries.get(key);
    if(cached&&cached.until>Date.now())return cached.result;
    if(entries.size>=24)entries.delete(entries.keys().next().value);
    const entry={until:Infinity};
    entry.result=Promise.resolve().then(()=>load(item)).catch(()=>null).then(bytes=>{
      entry.until=Date.now()+(bytes?12*3600000:15*60000);
      return bytes;
    });
    entries.set(key,entry);
    return entry.result;
  };
}
