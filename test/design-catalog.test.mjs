import test from 'node:test';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import entries from '../src/lib/template-library.json' with {type:'json'};
import {templatePreviewUrl} from '../src/lib/template-preview.mjs';
import {catalogPresentationEntries,filterCatalog} from '../src/lib/design-taxonomy.mjs';

test('reset catalog contains independent GitHub projects and separately named design references',()=>{
 assert.equal(entries.length,78);
 assert.equal(new Set(entries.map(entry=>entry.slug)).size,entries.length);
 assert.deepEqual(['project','page','design-system'].map(collection=>filterCatalog(entries,{collection}).length),[24,0,54]);
 assert.equal(catalogPresentationEntries(entries).length,entries.length);
 for(const entry of entries){
  assert.equal(entry.license.status,'verified');assert.equal(entry.license.name.startsWith('MIT'),true);
  assert.ok(entry.template.repository.startsWith('https://github.com/'));
  assert.ok(entry.creator.name&&entry.creator.url&&entry.provenance.evidenceUrl);
  assert.ok(entry.source.url.startsWith(entry.template.repository));
  assert.ok(!entry.studio,'no rewritten or generated page metadata remains');
 }
 assert.ok(!existsSync(new URL('../src/lib/design-imports',import.meta.url)));
 assert.ok(!entries.some(entry=>entry.slug==='template-cara'));
 assert.ok(!entries.some(entry=>entry.slug.startsWith('website-')||entry.slug.includes('uiuxpro-')));
 const publicFolders=readdirSync(new URL('../public/design-artifacts',import.meta.url));
 assert.equal(publicFolders.length,54);assert.ok(publicFolders.every(name=>name.startsWith('vibeui-')&&!name.includes('uiuxpro-')));
});

test('retained VoltAgent copies preserve licenses and real light/dark documents without generated interactions',()=>{
 const mit=readFileSync(new URL('../docs/licenses/VoltAgent-awesome-design-md-MIT.txt',import.meta.url),'utf8').trim();
 for(const entry of entries.filter(entry=>entry.template.kind==='design-system')){
  assert.ok(entry.specification.includes(mit),entry.slug);
  assert.equal(entry.previewVariants.length,2);
  for(const variant of entry.previewVariants){
   const html=readFileSync(new URL('../public'+variant.url,import.meta.url),'utf8');
   assert.match(html,/Copyright \(c\) 2026 VoltAgent/);
   assert.doesNotMatch(html,/<script\b|study-feedback|study-reset|study-section/i);
   assert.ok(html.length>5000);
  }
 }
});

test('preview selection allows only reviewed local documents and exact external project URLs',()=>{
 const study=entries.find(entry=>entry.slug==='voltagent-claude');
 assert.equal(templatePreviewUrl(study,1),study.previewVariants[1].url);
 for(const value of [-1,NaN,10000,'https://evil.example'])assert.equal(templatePreviewUrl(study,value),study.previewUrl);
 assert.ok(!entries.some(entry=>entry.template.repository.startsWith('https://github.com/AnxForever/')));
 assert.ok(!existsSync(new URL('../src/app/template-sites',import.meta.url)));
 const project=entries.find(entry=>entry.slug==='template-fuwari');assert.equal(templatePreviewUrl(project),'https://fuwari.vercel.app');
 for(const url of ['javascript:alert(1)','//evil.example/','/template-sites/../admin','https://evil.example/','https://fuwari.vercel.app.evil.example/','https://user:pass@fuwari.vercel.app/'])assert.equal(templatePreviewUrl({...project,previewUrl:url}),null);
 assert.equal(templatePreviewUrl(entries.find(entry=>entry.slug==='template-astrowind')),null);
 for(const entry of entries)assert.match(entry.image,/^\/template-covers\/[a-z0-9-]+\.webp\?v=[a-f0-9]{16}$/);
});

test('new GitHub projects retain verified licenses, component guidance and direct complete previews',()=>{
 const additions=['tabler','hextra','just-docs','clean-blog','freelancer','landwind','bigspring','resume'].map(id=>entries.find(entry=>entry.slug==='template-'+id));
 for(const entry of additions){
  assert.ok(entry);assert.equal(entry.previewPolicy,'embed');assert.equal(entry.license.name,'MIT');assert.equal(templatePreviewUrl(entry),entry.template.upstreamDemoUrl);
  assert.match(entry.specification,/组件提示词/);assert.match(entry.specification,/核对版本：[a-f0-9]{40}/);assert.ok(entry.prompt.length>200);
 }
 const audit=JSON.parse(readFileSync(new URL('../docs/github-template-expansion-2026-11-08.json',import.meta.url),'utf8'));
 assert.equal(audit.projects.length,8);assert.ok(audit.projects.every(project=>project.browserEmbeddingVerified&&project.demo.xFrameOptions!=='DENY'));
 assert.ok(audit.excluded.some(project=>project.repository.includes('gatsby-starter-portfolio-cara')));
});

test('complete examples ship their own runnable source, cover, offline download and license',()=>{
 const demos=filterCatalog(entries,{q:'完整示例'});
 assert.equal(demos.length,6);
 const license=readFileSync(new URL('../LICENSE',import.meta.url),'utf8').trim();
 for(const entry of demos){
  const path='/examples/'+entry.slug.slice('template-'.length)+'/index.html';
  assert.equal(templatePreviewUrl(entry),path);
  assert.equal(entry.websiteUrl,path.slice(0,-'/index.html'.length));
  assert.equal(entry.template.downloadUrl,path);
  assert.equal(entry.template.sourcePath,'public'+path);
  const html=readFileSync(new URL('../public'+path,import.meta.url),'utf8');
  assert.ok(html.includes(license),path);
  assert.match(html,/<script>/);
  assert.match(html,/<svg\b/);
  assert.ok(!html.includes('@@'),path+' contains unresolved assets');
  assert.ok(!/\son(?:click|change|input|submit)\s*=/i.test(html),path+' has a handler blocked by the preview sandbox');
  const scripts=[...html.matchAll(/<script>([\s\S]+?)<\/script>/g)];
  assert.ok(scripts.length>0,path);
  for(const [,source] of scripts)new Script(source,{filename:path});
  assert.ok(html.includes('hashchange'),path+' needs to respond to back and forward navigation');
  for(const [,encoded] of html.matchAll(/data:image\/webp;base64,([\w+/=]+)/g)){
   const bytes=Buffer.from(encoded,'base64');
   assert.equal(bytes.toString('ascii',8,12),'WEBP',path);
   assert.equal(bytes.readUInt32LE(4)+8,bytes.length,path+' incomplete image');
  }
  assert.doesNotMatch(html,/<(?:script|img|iframe)\b[^>]*\ssrc\s*=|<link\b[^>]*href\s*=|\bfetch\s*\(/i);
  for (const url of ['/examples/other/index.html','/examples/../admin/index.html',path+'?url=other','/examples/example.html']) {
   assert.equal(templatePreviewUrl({...entry,previewUrl:url}),null);
  }
 }
});
