import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {test} from 'node:test';
import {brotliCompressSync,gzipSync} from 'node:zlib';
import {createPageReader} from '../src/lib/competitions/extract.mjs';

const address='https://events.example.org/spring/';
const publicPeers=[{address:'93.184.215.14'},{address:'93.184.215.15'}];
const resolve=async()=>publicPeers;
const ok='<h1>公开赛事</h1>';
const incoming=(body=ok,headers={},statusCode=200)=>Object.assign(Readable.from([Buffer.from(body)]),{
  headers:{'content-type':'text/html',...headers},statusCode
});
const connectionError=()=>Object.assign(new Error('connection reset'),{code:'ECONNRESET'});
const request=handler=>(options,callback)=>{
  const req=new EventEmitter();
  queueMicrotask(()=>{
    const result=handler(options);
    if(result instanceof Error)req.emit('error',result);
    else callback(result);
  });
  return req;
};

test('reports access restrictions without retrying or using a different peer',async()=>{
  for(const [status,headers,code] of [
    [403,{'cf-mitigated':'challenge'},'challenge'],
    [403,{},'access_denied'],
    [405,{},'method_denied'],
    [429,{'retry-after':'60'},'rate_limited']
  ]){
    let calls=0;
    const read=createPageReader({resolve,request:request(()=>{
      calls++;
      return incoming('',headers,status);
    })});
    await assert.rejects(read(address,({html})=>html),error=>
      error.status===502&&error.code===code&&error.upstreamStatus===status&&
      (status!==429||error.retryAfter===60000));
    assert.equal(calls,1);
  }
});

test('falls back to another checked public peer after connection failure and reuses it on redirects',async()=>{
  const attempts=[];
  const read=createPageReader({resolve,request:request(options=>{
    attempts.push(options);
    if(attempts.length===1)return connectionError();
    if(attempts.length===2)return incoming('',{location:'/spring'},308);
    return incoming();
  })});
  assert.equal(await read(address,({html})=>html),ok);
  assert.deepEqual(attempts.map(options=>options.hostname),[
    publicPeers[0].address,publicPeers[1].address,publicPeers[1].address
  ]);
  assert.ok(attempts.every(options=>options.servername==='events.example.org'&&options.rejectUnauthorized));
});

test('deduplicates DNS within same-host redirects and retries a transient CDN failure once on the same peer',async()=>{
  let resolutions=0;
  const attempts=[];
  const read=createPageReader({
    resolve:async()=>{resolutions++;return publicPeers},
    request:request(options=>{
      attempts.push([options.hostname,options.path]);
      if(attempts.length===1)return incoming('',{location:'/spring'},308);
      if(attempts.length===2)return incoming('',{},522);
      return incoming();
    })
  });
  assert.equal((await read(address,page=>page)).url,'https://events.example.org/spring');
  assert.equal(resolutions,1);
  assert.deepEqual(attempts,[
    [publicPeers[0].address,'/spring/'],
    [publicPeers[0].address,'/spring'],
    [publicPeers[0].address,'/spring']
  ]);
});

test('reports a public non-HTML document separately from an unreadable page',async()=>{
  const read=createPageReader({resolve,request:request(()=>incoming('%PDF',{'content-type':'application/pdf'}))});
  await assert.rejects(read(address,page=>page),error=>
    error.code==='unsupported_content'&&error.contentType==='application/pdf'&&error.upstreamStatus===200);
});

test('decodes compressed and Chinese legacy text with bounded input and output',async()=>{
  const legacy=Buffer.from('<meta charset=gb2312><p>','ascii');
  const text=Buffer.concat([legacy,Buffer.from('b1a8c3fbbdd8d6b9','hex'),Buffer.from('</p>')]);
  for(const [encoding,compress] of [['gzip',gzipSync],['br',brotliCompressSync]]){
    const read=createPageReader({resolve,request:request(()=>incoming(compress(text),{'content-encoding':encoding}))});
    assert.equal((await read(address,page=>page)).html,'<meta charset=gb2312><p>报名截止</p>');
  }
  const read=createPageReader({resolve,request:request(()=>{
    const body=gzipSync(Buffer.alloc(2*1024*1024+1,0x61));
    return incoming(body,{'content-encoding':'gzip'});
  })});
  await assert.rejects(read(address,page=>page),error=>error.code==='body_too_large');
});
