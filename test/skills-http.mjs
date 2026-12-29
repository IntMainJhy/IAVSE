import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {curatedSkills,skillAiTools,filterSkills} from '../src/lib/skill-catalog.mjs';
import {getSkillDetail} from '../src/lib/skill-details.mjs';
import {translate} from '../src/lib/i18n.mjs';
import {parseDocument,DomUtils} from 'htmlparser2';

const base=(process.env.TEST_PUBLIC_URL||'http://localhost:3008').replace(/\/$/,'');
// Parallel preview checks share the same one-minute page request budget.
let retriedLimit=false;
async function readPage(url,locale,expectedStatus=200){
 const options=locale?{headers:{cookie:'site-locale='+locale}}:undefined;
 let response=await fetch(url,options);
 const seconds=Number(response.headers.get('retry-after'));
 if(!retriedLimit&&response.status===429&&seconds>0&&seconds<=60){
  retriedLimit=true;
  await response.body?.cancel();
  console.warn(`HTTP 429 at ${url}, waiting ${seconds}s before one retry`);
  await wait(seconds*1000);
  response=await fetch(url,options);
 }
 assert.equal(response.status,expectedStatus,`${locale||'default'} ${url} returned HTTP ${response.status}`);
 return response.text();
}
function assertDirectorySearch(html,action,fields){
 const page=parseDocument(html);
 const tabs=DomUtils.getElementsByTagName('nav',page).filter(nav=>nav.attribs.class==='resource-hub-tabs');
 assert.equal(tabs.length,1,'resource hub aliases and direct paths show a single tab bar');
 const forms=DomUtils.getElementsByTagName('form',page).filter(form=>form.attribs.role==='search'&&form.attribs.action===action);
 assert.equal(forms.length,1,'the visible search submits to '+action);
 const inputs=DomUtils.getElementsByTagName('input',forms[0]);
 assert.ok(inputs.some(input=>input.attribs.type==='search'&&input.attribs.name==='q'&&input.attribs['aria-label']));
 assert.deepEqual(Object.fromEntries(inputs.filter(input=>input.attribs.name).map(input=>[input.attribs.name,input.attribs.value])),fields,'a new search preserves the filters and resets pagination');
}
let pages=0;
for(const locale of ['zh','en','ja'])for(const skill of curatedSkills){
 const html=await readPage(base+'/skills/'+skill.id,locale);
 assert.ok(html.includes('<title>'+skill.name+' · Skill · IAVSE</title>'));
 for(const id of ['features','scenarios','examples','prompts','tools','installation'])assert.ok(html.includes('id="'+id+'"'),skill.id+': '+id);
 assert.ok(html.includes(translate(locale,getSkillDetail(skill.id).features[0])),skill.id+': '+locale);
 assert.ok(html.includes('/skills/'+skill.id+'"'),skill.id+': canonical');
 assert.ok(html.includes('skill-command-toolbar'),skill.id+': copy controls');
 assert.equal((html.match(/class="skill-command skill-prompt"/g)||[]).length,2,skill.id+': prompt copy controls');
 const usage=getSkillDetail(skill.id);
 assert.ok(html.includes(translate(locale,usage.example.title)),skill.id+': localized example');
 for(const prompt of usage.prompts)assert.ok(html.includes(translate(locale,prompt.text)),skill.id+': localized prompt');
 pages++;
}
const filtered=await readPage(base+'/skills?type=design&q=UI&tool=codex','en');
assertDirectorySearch(filtered,'/skills',{type:'design',tool:'codex',q:'UI'});
assert.ok(filtered.includes('/skills/ui-ux-pro-max?type=design&amp;q=UI&amp;tool=codex'));
const detail=await readPage(base+'/skills/ui-ux-pro-max?type=design&q=UI&tool=codex','en');
assert.ok(detail.includes('href="/skills?type=design&amp;q=UI&amp;tool=codex"'));
let toolLists=0;
for(const locale of ['zh','en','ja'])for(const tool of skillAiTools){
 const html=await readPage(base+'/skills?tool='+tool.id,locale);
 const entries=DomUtils.getElementsByTagName('li',parseDocument(html)).filter(node=>(node.attribs.class||'').split(' ').includes('skill-tool-card'));
 assert.equal(entries.length,filterSkills({tool:tool.id}).length,locale+': '+tool.id);
 for(const entry of entries){
  const heading=DomUtils.getElementsByTagName('h2',entry)[0],links=DomUtils.getElementsByTagName('a',entry);
  assert.ok(heading&&DomUtils.getElementsByTagName('a',heading).some(link=>link.attribs.href.startsWith('/skills/')),'each result retains its real detail destination');
  assert.ok(links.some(link=>link.attribs.href.startsWith('https://github.com/')&&DomUtils.textContent(link).includes('/')),'source attribution stays visible');
  assert.ok(!DomUtils.getOuterHTML(entry).includes('/api/covers?'),'text-first directory does not request decorative cover images');
 }
 for(const entry of entries)assert.ok(DomUtils.getElementsByTagName('span',entry).some(node=>node.attribs['data-selected']==='true'&&DomUtils.textContent(node)===tool.label),tool.id+': selected badge');
 assert.ok(html.includes(translate(locale,'按 AI 工具筛选')));
 assert.ok(html.includes('href="/skills?tool='+tool.id+'"'));
 assert.ok(!/<select[^>]*name="tool"/.test(html),'AI tools are visible links, not a collapsed select');
 const toolNav=[...html.matchAll(/<nav class="([^"]*)" aria-label="([^"]+)">([\s\S]*?)<\/nav>/g)].find(match=>match[1].includes('skill-filter-options')&&match[2]===translate(locale,'按 AI 工具筛选'))?.[3];
 assert.ok(toolNav,'visible AI tool choices');
 assert.equal((toolNav.match(/<a /g)||[]).length,skillAiTools.length+1,'all tool choices remain visible');
 assert.ok(html.includes('/skills?type=design&amp;tool='+tool.id),tool.id+': category link');
 toolLists++;
}
let catalogPages=0;
for(const locale of ['zh','en','ja'])for(const kind of ['docs','resources']){
 const html=await readPage(base+'/'+kind+'?'+(kind==='resources'?'type=resources&':'')+'q=IAVSE',locale);
 assertDirectorySearch(html,'/'+kind,kind==='resources'?{type:'resources',q:'IAVSE'}:{q:'IAVSE'});
 assert.ok(!/<select[^>]*name="category"/.test(html),'categories are not collapsed');
 const nav=html.split('<nav class="catalog-filter-options" aria-label="'+translate(locale,'分类')+'">')[1]?.split('</nav>')[0];
 assert.ok(nav&&nav.includes(translate(locale,'全部分类')),'visible catalog categories');
 const links=[...nav.matchAll(/href="([^"]+)"/g)].map(match=>new URL(match[1].replaceAll('&amp;','&'),base));
 assert.ok(links.every(url=>url.searchParams.get('q')==='IAVSE'),'category changes preserve search');
 const choice=links.find(url=>url.searchParams.has('category'));
 if(choice){
  const selected=await readPage(choice,locale);
  assertDirectorySearch(selected,'/'+kind,Object.fromEntries(choice.searchParams));
  const selectedLinks=DomUtils.getElementsByTagName('a',parseDocument(selected)).filter(link=>link.attribs['aria-current']==='page'&&link.attribs.href?.includes('category='));
  assert.ok(selectedLinks.some(link=>{const url=new URL(link.attribs.href,base);return url.searchParams.get('category')===choice.searchParams.get('category')&&url.searchParams.get('q')==='IAVSE';}),locale+' '+kind+': selected category and query remain in the visible filter link: '+selectedLinks.map(link=>link.attribs.href).join(', '));
 }
 catalogPages++;
}
const overview=await readPage(base+'/resources','zh');
assert.ok(overview.includes('id="design-directory"'),'resource hub opens with the shared design directory');
const connectSearch=await readPage(base+'/resources?type=docs&q=Connect','zh');
assert.ok(connectSearch.includes('href="/docs/connect"'),'documents tab search includes Connect guide');
assert.ok(overview.includes('href="/resources?type=skills"'),'overview links to the Skill directory');
const allSearch=await readPage(base+'/resources?type=skills&q=UI','zh');
assertDirectorySearch(allSearch,'/skills',{q:'UI'});
assert.ok(allSearch.includes('href="/resources?type=skills&amp;q=UI"'),'resource tabs preserve the search term');
assert.ok(allSearch.includes('href="/skills/ui-ux-pro-max?q=UI"'),'resource Skill search finds curated skills');
assert.ok(allSearch.includes('nextlevelbuilder/ui-ux-pro-max-skill'),'third-party skills retain their source attribution');
const empty=await readPage(base+'/skills?type=knowledge&tool=cursor&q=no-such-skill-in-this-catalog','en');
assert.ok(empty.includes(translate('en','目录中没有匹配的 Skill')));
assert.ok(empty.includes('href="/skills"'));
const sitemap=await readPage(base+'/sitemap.xml');
for(const skill of curatedSkills)assert.ok(sitemap.includes('/skills/'+skill.id+'</loc>'));
await readPage(base+'/skills/no-such-skill',undefined,404);
console.log(JSON.stringify({detailPages:pages,toolLists,catalogPages,locales:3,filtersPreserved:true,visibleChoices:true,sitemap:true,notFound:true}));
