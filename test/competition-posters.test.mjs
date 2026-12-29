import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import sharp from 'sharp';
import {posterCandidates,posterPreview,createPosterCache,findPoster} from '../src/lib/competitions/posters.mjs';
import {createPosterReader} from '../src/lib/competitions/extract.mjs';

const item={id:'test',title:'Marine Robotics 2027',start:'2027-03-01',url:'https://events.example.org/final/'};
const html='<title>Marine Robotics 2027 | Institute</title>';
const picks=body=>posterCandidates({html:html+body,url:item.url},item);
const raster=(width=800,height=450)=>sharp({create:{width,height,channels:3,background:'blue'}}).png().toBuffer();

test('event-specific hero takes priority over a social card, including CSS backgrounds and CDN URLs',()=>{
  assert.deepEqual(picks(`<meta property="og:image" content="/social.jpg">
    <div role="img" aria-label="Marine Robotics 2027" style="background-image:url('https://img.example.org/x.png')"></div>
    <img src="sponsor-logo.jpg" alt="Marine Robotics 2027">
    <img src="qr-code.jpg" class="poster">`),['https://img.example.org/x.png','https://events.example.org/social.jpg']);
  assert.deepEqual(picks('<main><img width="780" height="439" src="/events/16x9_cover.jpg"></main>'),['https://events.example.org/events/16x9_cover.jpg']);
  assert.deepEqual(picks('<script type="application/ld+json">{"@type":"Event","name":"Marine Robotics 2027","image":{"url":"share.png"}}</script>'),
    ['https://events.example.org/final/share.png']);
});

test('unrelated editions, directories, credentials, icons and unlabelled attachments are not posters',()=>{
  const meta='<meta property="og:image" content="/old.jpg">';
  assert.deepEqual(posterCandidates({html:'<h1>Marine Robotics 2026</h1>'+meta,url:item.url},item),[]);
  assert.deepEqual(posterCandidates({html:html+meta,url:'https://findevents.here/list'},item),[]);
  assert.deepEqual(picks('<script type="application/ld+json">{"@type":"Event","name":"Marine Robotics 2027","startDate":"2026-03-01"}</script>'+meta),[]);
  assert.deepEqual(picks(`<img src="/school.jpg" width="266"><img src="banner-logo.png"><img src="/random.jpg">
    <img src="https://localhost/cover.png"><img src="http://events.example.org/banner.jpg">
    <meta name="twitter:image" content="https://a:b@events.example.org/poster.jpg">`),[]);
});

test('image transport pins public peers, rechecks redirects and enforces raster type and size',async()=>{
  const calls=[];
  const reader=options=>createPosterReader({
    resolve:async host=>[{address:host==='private.example.org'?'127.0.0.1':'8.8.8.8'}],
    request:(opts,cb)=>{
      calls.push([opts.hostname,opts.servername]);
      const res=Object.assign(Readable.from([Buffer.from('bytes')]),options);
      queueMicrotask(()=>cb(res));return new EventEmitter();
    }
  })(item.url);
  await assert.rejects(reader({statusCode:302,headers:{location:'https://private.example.org/cover'}}),{code:'blocked_address'});
  assert.deepEqual(calls,[['8.8.8.8','events.example.org']]);
  await assert.rejects(reader({statusCode:200,headers:{'content-type':'image/svg+xml'}}),{code:'unsupported_content'});
  await assert.rejects(reader({statusCode:200,headers:{'content-type':'image/png','content-length':'9999999'}}),{code:'body_too_large'});
});

test('a broken image falls back to another verified candidate or to illustration',async()=>{
  const readPage=(url,visit)=>visit({url,html:html+'<img src="cover.png"><meta property="og:image" content="/share.jpg">'});
  const preview=await findPoster(item,{readPage,readImage:src=>src.endsWith('.png')?Buffer.from('bad image'):raster(1680,945)});
  const info=await sharp(preview).metadata();
  assert.deepEqual([info.format,info.width,info.height],['webp',960,540]);
  assert.equal(await findPoster(item,{readPage,readImage:()=>raster(80,80)}),null);
  assert.equal(await posterPreview(await raster(900,400),true),null);
  assert.equal(await findPoster(item,{readPage:async()=>{throw Error('timeout')}}),null);
});

test('concurrent readers share a request and negative results are tied to one event edition',async()=>{
  let calls=0;
  const get=createPosterCache(async()=>{calls++;throw Error('offline')});
  assert.deepEqual(await Promise.all([get(item),get(item)]),[null,null]);
  await get(item);
  assert.equal(calls,1);
  await get({...item,start:'2028-03-10'});
  assert.equal(calls,2);
});
