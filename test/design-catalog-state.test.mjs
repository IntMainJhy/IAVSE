import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG_FILTER_DEFAULTS,readCatalogFilters,catalogQuery,readCatalogFavorites,catalogPreviewItems} from '../src/lib/design-catalog-state.mjs';
import {filterCatalog} from '../src/lib/design-taxonomy.mjs';
import templates from '../src/lib/template-library.json' with {type:'json'};

test('filter previews only show a matching prefix of the same ordered publication', () => {
 const initial = {revision:'a', filters:CATALOG_FILTER_DEFAULTS, items:templates.slice(0, 24)};
 const favorites = [templates[0].slug, templates.at(-1).slug];
 for (const change of [{collection:'design-system'}, {collection:'project'}, {q:'Astro'}, {favorites:'1'}, {visual:'minimal'}]) {
  const filters = {...initial.filters, ...change};
  const preview = catalogPreviewItems(initial, 'a', filters, favorites);
  assert.deepEqual(preview, filterCatalog(templates, filters, favorites).slice(0, preview.length));
 }
 const target = {...initial.filters, collection:'design-system'};
 const prefix = catalogPreviewItems(initial, 'a', target, favorites);
 assert.equal(prefix.length, 4);
 assert.deepEqual(catalogPreviewItems(initial, 'b', target, favorites), []);
 assert.deepEqual(catalogPreviewItems(initial, 'a', {...target, sort:'name'}, favorites), []);
 assert.deepEqual(catalogPreviewItems({...initial, filters:target}, 'a', initial.filters, favorites), []);
});

test('template URLs expose only current controls and discard obsolete groups and pagination',()=>{
 assert.deepEqual(readCatalogFilters(new URLSearchParams()),CATALOG_FILTER_DEFAULTS);
 for(const collection of ['studio','licensed','vibeui','stylekit','components','interactions','missing']){
  const input=new URLSearchParams({collection,page:'8',view:'components',styleType:'visual',tag:'retro',industry:'AI'});
  assert.deepEqual(readCatalogFilters(input),CATALOG_FILTER_DEFAULTS);
  assert.equal(catalogQuery(readCatalogFilters(input)).toString(),'type=designs');
 }
 for(const collection of ['project','page','design-system']){
  const selected={...CATALOG_FILTER_DEFAULTS,collection,q:'a & b',scenario:'marketing',industry:'finance',visual:'minimal',favorites:'1',sort:'name'};
  const query=catalogQuery({...selected,page:'8',styleType:'layout'},8);
  assert.equal(query.get('type'),'designs');assert.equal(query.has('page'),false);assert.equal(query.has('styleType'),false);
  assert.deepEqual(readCatalogFilters(query),selected);
 }
 assert.deepEqual(readCatalogFilters(new URLSearchParams('scenario=missing&industry=missing&visual=missing&favorites=yes&sort=missing')),CATALOG_FILTER_DEFAULTS);
 assert.equal(catalogQuery({collection:'invalid',scenario:'invalid'}).toString(),'type=designs');
});

test('favorite storage safely retains only unique actual template slugs',()=>{
 assert.deepEqual(readCatalogFavorites('["project-alpha","stale","project-alpha",null,42,"template-beta"]',['project-alpha','template-beta']),['project-alpha','template-beta']);
 for(const value of ['broken json','{}','null',null,42])assert.deepEqual(readCatalogFavorites(value,['project-alpha']),[]);
 const memory=['project-alpha'];assert.deepEqual(readCatalogFavorites(memory,['project-alpha']),memory);assert.notEqual(readCatalogFavorites(memory,['project-alpha']),memory);
});
