const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../portfolio.js'), 'utf8');

class Element {
  constructor(text = '', dataset = {}) { this.textContent = text; this.dataset = dataset; this.attrs = {}; this.events = {}; this.value = ''; this.hidden = false; this.classList={values:new Set(),add(value){this.values.add(value);},remove(value){this.values.delete(value);},contains(value){return this.values.has(value);}}; }
  addEventListener(name, action) { this.events[name] = action; }
  setAttribute(name, value) { this.attrs[name] = value; }
  getAttribute(name) { return this.attrs[name]; }
  removeAttribute(name) { delete this.attrs[name]; }
  focus() { this.focused = true; }
  scrollIntoView(options) { this.scrollOptions = options; this.scrollCalls = (this.scrollCalls || 0) + 1; }
  getClientRects() { return this.hidden ? [] : [{width:100,height:44}]; }
  contains(target) {return this===target || (this.children||[]).some(child=>child.contains(target));}
}
function fixture(url = 'https://example.test/DustinPortfolio/', saved = null, storageBlocked = false, library = null, deferFrames = false) {
  const cards = library ? library.cards.map(card => new Element(card.text, card.dataset)) : [new Element('Protective Covers CATIA TPU', {category:'Boeing'}), new Element('Rocket Testing FEA', {category:'Academic'}), new Element('Carabiner FEA Ansys', {category:'Academic'}), new Element('Casting Tooling SolidWorks', {category:'PCC'})];
  const buttons = (library?.categories || ['All','Academic','Boeing','PCC']).map(value => new Element(value, {filter:value}));
  if (library) library.cards.forEach((card,index) => {
    if (card.childNodes) cards[index].childNodes=card.childNodes;
    if (card.href) {
      const link=new Element(card.title || card.text);link.setAttribute('href',card.href);
      cards[index].querySelector=selector=>selector==='h3 a'?link:null;
    }
  });
  const elements = {'#project-search':new Element(), '#project-focus':new Element(), '#project-count':new Element(), '#project-empty':new Element(), '#project-empty-message':new Element(), '#project-expand-search':new Element(), '#project-show-all':new Element(), '#project-reset':new Element(), '.project-toolbar':new Element(), '.filters':new Element()};
  const timers = new Map(), frames = []; let timerId = 0; let stored = saved; const events = {};
  elements['#project-library'] = new Element();
  elements['#project-library'].open = false;
  elements['#experience details']=new Element(); elements['#experience details'].open=false;
  elements['a[href="#experience"]']=new Element();
  const context = {
    document: {
      querySelector: selector => elements[selector] || null,
      querySelectorAll: selector => selector === 'a[href="#experience"]' ? [elements[selector]] : selector === '.project-card' ? cards : selector === '.filter' ? buttons : [],
      getElementById: () => null,
    },
    URL, URLSearchParams, location:new URL(url), history:{replaceState:(_, __, next) => { context.location = new URL(next); },pushState:(_, __, next) => {context.location = new URL(next);context.pushes=(context.pushes||0)+1;}},
    sessionStorage:{getItem:() => {if(storageBlocked) throw Error('blocked'); return stored ? JSON.stringify(stored) : null;},setItem:(_,value) => {if(storageBlocked) throw Error('blocked'); stored=JSON.parse(value);}},
    setTimeout: callback => { const id=++timerId;timers.set(id, callback);return id; }, clearTimeout:id => timers.delete(id),
    addEventListener:(name,action) => {events[name]=action;}, requestAnimationFrame:action => deferFrames ? frames.push(action) : action(),
  };
  vm.runInNewContext(source, context);
  return {cards,buttons,elements,context,events,
    flushFrame:()=>frames.splice(0).forEach(action=>action()),
    click:value => buttons.find(button=>button.dataset.filter===value).events.click(),
    focus:value => {elements['#project-focus'].value=value;elements['#project-focus'].events.change();},
    search:value => {elements['#project-search'].value=value;elements['#project-search'].events.input();[...timers.values()].forEach(action=>action());timers.clear();},
    shown:()=>cards.filter(card=>!card.hidden).map(card=>card.textContent),
    stored:()=>stored,
  };
}
let cases=0;
function test(name, action) { action();cases++;console.log('PASS '+name); }
test('default library is complete',()=>{const f=fixture();assert.equal(f.shown().length,4);assert.equal(f.elements['#project-count'].textContent,'4 Projects');assert.equal(f.elements['#project-reset'].hidden,true);});
test('fresh homepage keeps the full library collapsed',()=>assert.equal(fixture().elements['#project-library'].open,false));

test('experience opens only when deep-linked or activated',()=>{
  const f=fixture();
  assert.equal(f.elements['#experience details'].open,false);
  f.elements['a[href="#experience"]'].events.click({metaKey:true});
  assert.equal(f.elements['#experience details'].open,false);
  f.elements['a[href="#experience"]'].events.click({});
  assert.equal(f.elements['#experience details'].open,true);
  assert.equal(fixture('https://example.test/DustinPortfolio/#experience').elements['#experience details'].open,true);
});
test('direct project-library link reveals the library without a stored preference',()=>{const f=fixture('https://example.test/DustinPortfolio/#project-library');assert.equal(f.elements['#project-library'].open,true);assert.equal(f.shown().length,4);});
test('shared category and query links reveal the full library',()=>{
  for(const suffix of ['?category=Boeing#work','?q=Ansys#work']) assert.equal(fixture('https://example.test/DustinPortfolio/'+suffix).elements['#project-library'].open,true);
});

test('legacy filtered links position the library once without adding history or stealing focus',()=>{for(const suffix of ['?category=Boeing','?q=Ansys','?category=Academic&q=FEA#work']){const f=fixture('https://example.test/DustinPortfolio/'+suffix);assert.equal(f.context.location.hash,'#project-library');assert.equal(f.elements['#project-library'].scrollCalls,1);assert.equal(f.elements['#project-library'].scrollOptions.behavior,'instant');assert.equal(f.elements['#project-library'].focused,undefined);assert.equal(f.context.pushes,undefined);f.events.pageshow();assert.equal(f.elements['#project-library'].scrollCalls,1);}});
test('active shared filters preserve an explicit destination outside the library',()=>{for(const hash of ['#experience','#about','#contact','#top']){const f=fixture('https://example.test/DustinPortfolio/?q=FEA'+hash);assert.equal(f.context.location.hash,hash);assert.equal(f.elements['#project-library'].scrollCalls,undefined);assert.equal(f.shown().length,2);}});
test('plain or invalid-filter entries keep their original landing destination',()=>{for(const suffix of ['','?category=unknown#work','?category=All#work','?q=%20%20#work']){const f=fixture('https://example.test/DustinPortfolio/'+suffix);assert.notEqual(f.context.location.hash,'#project-library');assert.equal(f.elements['#project-library'].scrollCalls,undefined);}});
test('native library searches and categories generate direct result addresses without scrolling again',()=>{const f=fixture();f.search('FEA');assert.equal(f.context.location.hash,'#project-library');assert.equal(f.elements['#project-library'].scrollCalls,undefined);f.click('Academic');assert.equal(f.context.location.hash,'#project-library');assert.equal(f.context.location.searchParams.get('q'),'FEA');assert.equal(f.elements['#project-library'].scrollCalls,undefined);});
test('clearing and widening filters keep the share address at the library',()=>{const f=fixture();f.click('Boeing');f.search('FEA');f.elements['#project-expand-search'].events.click();assert.equal(f.context.location.hash,'#project-library');f.elements['#project-reset'].events.click();assert.equal(f.context.location.hash,'#project-library');assert.equal(f.context.location.search,'');});
test('legacy saved selections return to the library while a fresh unfiltered home stays unchanged',()=>{const f=fixture('https://example.test/DustinPortfolio/#work',{category:'Boeing',query:'TPU'});assert.equal(f.context.location.hash,'#project-library');assert.equal(f.elements['#project-library'].scrollCalls,1);assert.equal(fixture().context.location.hash,'');});
test('Back and Forward retain their fragment and scroll restoration authority',()=>{const f=fixture();f.search('FEA');f.context.location=new URL('https://example.test/DustinPortfolio/?category=Academic#work');f.events.popstate();assert.equal(f.context.location.hash,'#work');assert.equal(f.elements['#project-library'].scrollCalls,undefined);assert.equal(f.shown().length,2);});
test('initial library restoration settles before normal disclosure motion is enabled',()=>{const f=fixture('https://example.test/DustinPortfolio/?q=FEA#experience',null,false,null,true);const library=f.elements['#project-library'];assert.equal(library.classList.contains('is-initial-view'),true);f.flushFrame();assert.equal(library.classList.contains('is-initial-view'),true);f.flushFrame();assert.equal(library.classList.contains('is-initial-view'),false);assert.equal(f.context.location.hash,'#experience');assert.equal(library.scrollCalls,undefined);});
test('legacy result positioning occurs during initial setup, without overriding a newer destination',()=>{const f=fixture('https://example.test/DustinPortfolio/?q=FEA',null,false,null,true);assert.equal(f.elements['#project-library'].scrollCalls,undefined);f.context.location.hash='contact';f.flushFrame();f.flushFrame();assert.equal(f.elements['#project-library'].scrollCalls,undefined);assert.equal(f.context.location.hash,'#contact');});
test('returning from a case study reveals even an unfiltered library',()=>assert.equal(fixture('https://example.test/DustinPortfolio/#work',{category:'All',query:''}).elements['#project-library'].open,true));
test('category filtering and URL',()=>{const f=fixture();f.click('Boeing');assert.equal(f.shown().length,1);assert.equal(f.context.location.searchParams.get('category'),'Boeing');assert.equal(f.elements['#project-count'].textContent,'1 Project');});
test('case-insensitive skill search',()=>{const f=fixture();f.search('fEa');assert.equal(f.shown().length,2);assert.equal(f.context.location.searchParams.get('q'),'fEa');});
test('all search terms must match',()=>{const f=fixture();f.search('FEA Ansys');assert.deepEqual(f.shown(),['Carabiner FEA Ansys']);});
test('search combines with category',()=>{const f=fixture();f.click('Boeing');f.search('FEA');assert.equal(f.shown().length,0);assert.equal(f.elements['#project-empty'].hidden,false);});
test('empty search names the query and selected category as text',()=>{const f=fixture();f.click('Boeing');f.search('<missing>');assert.equal(f.elements['#project-empty-message'].textContent,'No matching projects for “<missing>” in Boeing. Try another keyword or clear the filters.');});
test('empty category search offers actual matches elsewhere',()=>{const f=fixture();f.click('Boeing');f.search('FEA');assert.equal(f.elements['#project-expand-search'].hidden,false);assert.equal(f.elements['#project-expand-search'].textContent,'Search All Projects (2 Matches)');});
test('widening search keeps the query and preserves unrelated URL parameters',()=>{const f=fixture('https://example.test/DustinPortfolio/?v=release#work');f.click('Boeing');f.search('FEA');f.elements['#project-expand-search'].events.click();assert.equal(f.shown().length,2);assert.equal(f.elements['#project-search'].value,'FEA');assert.equal(f.elements['#project-search'].focused,true);assert.equal(f.context.location.searchParams.has('category'),false);assert.equal(f.context.location.searchParams.get('q'),'FEA');assert.equal(f.context.location.searchParams.get('v'),'release');assert.equal(f.elements['#project-expand-search'].hidden,true);});
test('search widening is hidden when no other project matches',()=>{const f=fixture();f.click('PCC');f.search('missing');assert.equal(f.elements['#project-expand-search'].hidden,true);f.search('SolidWorks');assert.equal(f.elements['#project-expand-search'].hidden,true);});
test('one alternative match has a singular label',()=>{const f=fixture();f.click('Academic');f.search('TPU');assert.equal(f.elements['#project-expand-search'].textContent,'Search All Projects (1 Match)');});
test('clear restores all and focuses search',()=>{const f=fixture();f.click('PCC');f.search('missing');f.elements['#project-reset'].events.click();assert.equal(f.shown().length,4);assert.equal(f.elements['#project-search'].focused,true);assert.equal(f.context.location.search,'');});
test('Escape clears query but keeps category',()=>{const f=fixture();f.click('Academic');f.search('Ansys');f.elements['#project-search'].events.keydown({key:'Escape'});assert.equal(f.shown().length,2);assert.equal(f.context.location.searchParams.get('category'),'Academic');});
test('shared link restores category and search',()=>{const f=fixture('https://example.test/DustinPortfolio/?category=Academic&q=Ansys#work');assert.deepEqual(f.shown(),['Carabiner FEA Ansys']);});
test('return link restores session view and shareable URL',()=>{const f=fixture('https://example.test/DustinPortfolio/work.html#work',{category:'Boeing',query:'TPU'});assert.equal(f.shown().length,1);assert.equal(f.context.location.searchParams.get('q'),'TPU');});
test('fresh home ignores previous session filter',()=>{const f=fixture('https://example.test/DustinPortfolio/',{category:'PCC',query:'Tooling'});assert.equal(f.shown().length,4);});
test('invalid category is safe',()=>{const f=fixture('https://example.test/DustinPortfolio/?category=unknown#work');assert.equal(f.shown().length,4);});
test('blocked storage does not disable search',()=>{const f=fixture(undefined,null,true);f.search('FEA');assert.equal(f.shown().length,2);});
test('other query parameters are preserved',()=>{const f=fixture('https://example.test/DustinPortfolio/?v=release#work');f.click('PCC');assert.equal(f.context.location.searchParams.get('v'),'release');});
test('long shared queries are bounded',()=>{const f=fixture('https://example.test/DustinPortfolio/?q='+ 'x'.repeat(250));assert.equal(f.elements['#project-search'].value.length,120);});
test('corrupt saved query cannot break the page',()=>{const f=fixture('https://example.test/DustinPortfolio/#work',{category:'Academic',query:123});assert.equal(f.shown().length,2);});
test('array-shaped saved preferences are ignored',()=>{const f=fixture('https://example.test/DustinPortfolio/#work',['Boeing']);assert.equal(f.shown().length,4);});
test('keywords index full engineering terms',()=>{const f=fixture();f.cards[2].dataset.keywords='finite element analysis';vm.runInNewContext(source,f.context);f.search('finite element');assert.deepEqual(f.shown(),['Carabiner FEA Ansys']);});
test('unmatched Unicode queries do not show every card',()=>{const f=fixture();f.search('航空');assert.equal(f.shown().length,0);});
test('punctuation does not prevent keyword matches',()=>{const f=fixture();f.search('FEA/Ansys');assert.deepEqual(f.shown(),['Carabiner FEA Ansys']);});
test('category changes create a browser-history destination',()=>{const f=fixture();f.click('Boeing');assert.equal(f.context.pushes,1);f.click('Boeing');assert.equal(f.context.pushes,1);});
test('Back restores the category and query from the destination URL',()=>{const f=fixture();f.click('Boeing');f.context.location=new URL('https://example.test/DustinPortfolio/?category=Academic&q=Ansys#work');f.events.popstate();assert.deepEqual(f.shown(),['Carabiner FEA Ansys']);assert.equal(f.elements['#project-search'].value,'Ansys');assert.equal(f.buttons.find(button=>button.dataset.filter==='Academic').attrs['aria-pressed'],'true');});
test('Back to an unfiltered URL does not revive a saved filter',()=>{const f=fixture();f.click('Boeing');f.context.location=new URL('https://example.test/DustinPortfolio/#work');f.events.popstate();assert.equal(f.shown().length,4);assert.equal(f.elements['#project-search'].value,'');assert.equal(f.stored().category,'All');});
test('typed searches are saved immediately before navigating away',()=>{const f=fixture();f.elements['#project-search'].value='Ansys';f.elements['#project-search'].events.input();assert.deepEqual(f.shown(),['Carabiner FEA Ansys']);assert.equal(f.stored().query,'Ansys');assert.equal(f.context.location.searchParams.get('q'),'Ansys');});
test('native search-field clear updates the visible projects',()=>{const f=fixture();f.search('Ansys');f.elements['#project-search'].value='';f.elements['#project-search'].events.search();assert.equal(f.shown().length,4);assert.equal(f.context.location.searchParams.has('q'),false);});
test('history-restored queries are bounded and categories validated',()=>{const f=fixture();f.context.location=new URL('https://example.test/DustinPortfolio/?category=unknown&q='+ 'x'.repeat(250));f.events.popstate();assert.equal(f.elements['#project-search'].value.length,120);assert.equal(f.stored().category,'All');});
const languageLibrary={cards:[{text:'Custom machining',dataset:{category:'Academic'}},{text:'C++ controller',dataset:{category:'Academic'}},{text:'C# application',dataset:{category:'Academic'}}],categories:['All','Academic']};
test('C++ is not reduced to the incidental letter C',()=>{const f=fixture(undefined,null,false,languageLibrary);f.search('C++');assert.deepEqual(f.shown(),['C++ controller']);});
test('C# remains a distinct programming-language query',()=>{const f=fixture(undefined,null,false,languageLibrary);f.search('c#');assert.deepEqual(f.shown(),['C# application']);});
test('one-letter queries do not match arbitrary words',()=>{const f=fixture();f.search('c');assert.equal(f.shown().length,0);});
test('adjacent DOM text blocks retain exact skill boundaries',()=>{const f=fixture(undefined,null,false,{categories:['All','Academic'],cards:[{text:'Siemens NX · Ansys · FEAView Project',dataset:{category:'Academic'},childNodes:[{childNodes:[{nodeType:3,textContent:'Siemens NX · Ansys · FEA'}]},{childNodes:[{nodeType:3,textContent:'View Project'}]}]}]});f.search('FEA');assert.equal(f.shown().length,1);f.search('NX');assert.equal(f.shown().length,1);f.search('Ansys');assert.equal(f.shown().length,1);});

const home = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const archive = fs.readFileSync(path.join(__dirname, '../work.html'), 'utf8');
const experience = fs.readFileSync(path.join(__dirname, '../experience.html'), 'utf8');
function caseNavigationFixture(saved = null, storageBlocked = false, page = 'protective-covers.html') {
  const links = [new Element(), new Element()];
  const content = new Element();
  const next = new Element('Next: Other Project →');
  next.setAttribute('href', 'rocket-structures.html');
  next.setAttribute('aria-label', 'Next Project: Other Project');
  const context = {
    document: {
      querySelector: selector => selector === '.case-content' ? content : selector === '.case-bottom a[aria-label^="Next Project:"]' ? next : null,
      querySelectorAll: selector => selector.startsWith('.back,') ? links : [],
    },
    URLSearchParams,
    location: new URL('https://example.test/DustinPortfolio/projects/' + page),
    sessionStorage: {getItem: () => {
      if (storageBlocked) throw Error('blocked');
      return saved === null ? null : JSON.stringify(saved);
    }},
  };
  vm.runInNewContext(source, context);
  return {links,next};
}
function caseReturnFixture(saved = null, storageBlocked = false) {
  const scoped = saved && !Array.isArray(saved) && !saved.matches
    ? {...saved,matches:[{href:'projects/protective-covers.html',title:'Protective Covers'}]} : saved;
  return caseNavigationFixture(scoped,storageBlocked).links.map(link => link.attrs.href);
}
test('case return links open the library directly for a fresh visitor', () => {
  assert.deepEqual(caseReturnFixture(), ['../work.html#project-library', '../work.html#project-library']);
});
test('case return links preserve the category and keyword as an explicit URL', () => {
  const destinations = caseReturnFixture({category:'Boeing', query:'  TPU  '});
  for (const destination of destinations) {
    const url = new URL(destination, 'https://example.test/projects/case.html');
    assert.equal(url.hash, '#project-library');
    assert.equal(url.searchParams.get('category'), 'Boeing');
    assert.equal(url.searchParams.get('q'), 'TPU');
  }
});
test('case return links encode punctuation instead of changing URL structure', () => {
  const destination = caseReturnFixture({category:'All', query:'GD&T #? C++'})[0];
  const url = new URL(destination, 'https://example.test/projects/case.html');
  assert.equal(url.searchParams.get('q'), 'GD&T #? C++');
  assert.equal(url.searchParams.has('category'), false);
  assert.equal(url.hash, '#project-library');
});
test('case return links discard unknown categories and bound long queries', () => {
  const destination = caseReturnFixture({category:'unknown', query:'x'.repeat(250)})[0];
  const url = new URL(destination, 'https://example.test/projects/case.html');
  assert.equal(url.searchParams.has('category'), false);
  assert.equal(url.searchParams.get('q').length, 120);
});
test('case return navigation survives blocked or corrupt storage', () => {
  for (const destination of [caseReturnFixture(null, true), caseReturnFixture(['Boeing']), caseReturnFixture({category:123,query:null})]) {
    assert.ok(destination.every(link => link === '../work.html#project-library'));
  }
});
const selectedBoeing = {category:'Boeing',query:'',matches:[
  {href:'projects/protective-covers.html',title:'Protective Covers'},
  {href:'projects/ergonomic-tools.html',title:'Ergonomic Attachments'},
]};
test('Next follows the saved matching project order',()=>{const f=caseNavigationFixture(selectedBoeing);assert.equal(f.next.attrs.href,'ergonomic-tools.html');assert.equal(f.next.attrs['aria-label'],'Next Matching Project: Ergonomic Attachments');assert.equal(f.next.textContent,'Next Result: Ergonomic Attachments →');});
test('the last matching case wraps to the first without a self link',()=>{const f=caseNavigationFixture(selectedBoeing,false,'ergonomic-tools.html');assert.equal(f.next.attrs.href,'protective-covers.html');});
test('keyword-only selections also retain their matching order',()=>{const f=caseNavigationFixture({category:'All',query:'FEA',matches:[{href:'projects/carabiner-fea.html',title:'Carabiner'},{href:'projects/gating-optimization.html',title:'Gating'}]},false,'carabiner-fea.html');assert.equal(f.next.attrs.href,'gating-optimization.html');});
test('single results and unrelated cases retain ordinary project navigation',()=>{for(const saved of [{...selectedBoeing,matches:selectedBoeing.matches.slice(0,1)},{...selectedBoeing,category:'All'},{...selectedBoeing,category:'unknown'}])assert.equal(caseNavigationFixture(saved).next.attrs['aria-label'],'Next Project: Other Project');assert.equal(caseNavigationFixture(selectedBoeing,false,'nasa-manufacturing.html').next.attrs['aria-label'],'Next Project: Other Project');});
test('saved selections reject external and malformed project paths',()=>{for(const href of ['https://example.invalid/steal.html','javascript:alert(1)','../index.html','projects/../index.html','projects/ergonomic-tools.html?q=redirect']){const saved={...selectedBoeing,matches:[selectedBoeing.matches[0],{href,title:'Invalid'}]};assert.equal(caseNavigationFixture(saved).next.attrs['aria-label'],'Next Project: Other Project');}});
test('duplicate saved entries cannot turn Next into the same case',()=>{const f=caseNavigationFixture({...selectedBoeing,matches:[selectedBoeing.matches[0],selectedBoeing.matches[0]]});assert.equal(f.next.attrs['aria-label'],'Next Project: Other Project');});
test('saved labels are bounded and inserted as plain text',()=>{const f=caseNavigationFixture({...selectedBoeing,matches:[selectedBoeing.matches[0],{href:'projects/ergonomic-tools.html',title:'<b>'+ 'x'.repeat(200)+'</b>'}]});assert.equal(f.next.textContent.length,'Next Result: '.length+160+' →'.length);assert.ok(f.next.textContent.startsWith('Next Result: <b>'));assert.equal(f.next.innerHTML,undefined);});
test('the front page features NASA and Boeing and links the dedicated archive and experience',()=>{
  assert.doesNotMatch(home,/class="project-card"|class="timeline"|id="selected-projects"/);
  assert.match(home,/href="work.html">All projects/);
  assert.match(home,/href="experience.html">Experience/);
  const feature=home.match(/<section class="shell front-selected"[\s\S]*?<\/section>/)[0];
  assert.deepEqual([...feature.matchAll(/href="(projects\/[^"]+)"/g)].map(m=>m[1]),['projects/nasa-manufacturing.html','projects/protective-covers.html']);
  assert.match(archive,/class="work-skip" href="#project-grid"/);
  assert.match(archive,/<span class="sr-only" role="status" data-work-status>/);
});
test('the dedicated experience page shows the timeline without a disclosure',()=>{
  assert.match(experience,/<h1>Experience &amp; education<\/h1>/);
  assert.match(experience,/<ol class="timeline"/);
  assert.doesNotMatch(experience,/<details/);
  for(const degree of ['B.S. Mechanical Engineering · Aerospace Engineering Option','M.S. Mechanical Engineering · Expected May 2028']) assert.equal(experience.split(degree).length-1,1);
});
test('personal interests have a quiet page link rather than a homepage section',()=>{
  assert.match(experience,/<footer[^>]*>[\s\S]*?href="outside-engineering.html"[\s\S]*?<\/footer>/);
  assert.ok(!home.includes('id="outside-engineering"'));
  const personal=fs.readFileSync(path.join(__dirname,'../outside-engineering.html'),'utf8');
  for(const topic of ['Basketball','Sports Statistics','Bouldering'])assert.ok(personal.includes(`<h2>${topic}</h2>`));
  assert.equal((personal.match(/href="index\.html">(?:← )?Back to portfolio/g)||[]).length,2);
  assert.ok(!personal.includes('Back to About'));
});

test('home offers lightweight responsive hero images and an experience résumé link',()=>{
  const hero=home.match(/<section class="cell-hero"[\s\S]*?<\/section>/)[0];
  for(const file of ['dustin-leung-headshot-240.webp','waam-cell-in-operation-540.webp']){
    assert.ok(hero.includes(file),file); assert.ok(fs.statSync(path.join(__dirname,'../images',file)).size < 50000,file);
  }
  assert.equal((hero.match(/srcset="/g)||[]).length,3);
  assert.match(hero,/<source media="\(max-width: 760px\)" srcset="images\/waam-cell-hero-mobile-540\.webp 540w, images\/waam-cell-hero-mobile\.webp 810w" sizes="100vw"/);
  assert.ok(fs.statSync(path.join(__dirname,'../images/waam-cell-hero-mobile.webp')).size < 70000);
  assert.match(experience,/<a href="documents\/dustin-leung-resume\.pdf"[^>]*>Resume \(PDF\)/);
  assert.equal((experience.match(/Resume \(PDF\)/g)||[]).length,1);
});
test('the homepage headline names the research and the byline identifies Dustin',()=>{
  const hero=home.match(/<section class="cell-hero"[\s\S]*?<\/section>/)[0];
  assert.ok(!hero.includes('Mechanical Engineering Portfolio'));assert.match(hero,/<h1[^>]*>Robotic metal printing<\/h1>/);assert.match(hero,/<strong>Dustin Leung<\/strong>/);
});
const decode = text => text.replace(/&amp;/g,'&').replace(/<[^>]*>/g,' ');
const realLibrary = {
  cards:[...archive.matchAll(/<article class="project-card"([^>]*)>([\s\S]*?)<\/article>/g)].map(([,attributes,content])=>{
    const link=content.match(/<h3><a href="([^"]+)">([\s\S]*?)<\/a>/);
    return {text:decode(content),href:link?.[1],title:decode(link?.[2] || ''),dataset:{category:attributes.match(/data-category="([^"]+)"/)[1],focus:attributes.match(/data-focus="([^"]*)"/)?.[1] || '',keywords:decode(attributes.match(/data-keywords="([^"]*)"/)?.[1] || '')}};
  }),
  categories:[...archive.matchAll(/data-filter="([^"]+)"/g)].map(match=>match[1]),
};
test('published library includes every case study',()=>{const f=fixture(undefined,null,false,realLibrary);const cases=fs.readdirSync(path.join(__dirname,'../projects')).filter(file=>file.endsWith('.html'));assert.equal(f.shown().length,cases.length);assert.equal(f.elements['#project-count'].textContent,`${cases.length} Projects`);});
test('school affiliation filters separate Michigan from Oregon State and honor legacy links',()=>{
  const targets=(category)=>{const f=fixture('https://example.test/DustinPortfolio/?category='+category+'#project-library',null,false,realLibrary);return f.stored().matches.map(x=>x.href);};
  const michigan=targets('Michigan'),oregon=targets('OregonState');
  assert.deepEqual(michigan,['projects/waam-thermal-planning.html','projects/ai-research-workflow.html','projects/point-cloud-quality-inspection.html','projects/transport-phenomena-modeling.html','projects/gym-onboarding-product-discovery.html']);
  assert.ok(oregon.includes('projects/rocket-structures.html'));
  assert.ok(oregon.every(href=>!michigan.includes(href)));
  assert.deepEqual(targets('Academic').sort(),[...michigan,...oregon].sort());
});
test('fall Michigan coursework is independently searchable',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('coursework');assert.equal(f.shown().length,3);assert.deepEqual(f.stored().matches.map(x=>x.href),["projects/point-cloud-quality-inspection.html","projects/transport-phenomena-modeling.html","projects/gym-onboarding-product-discovery.html"]);});
test('NASA category finds the separate monitoring and documentation projects',()=>{const f=fixture(undefined,null,false,realLibrary);f.click('NASA');assert.equal(f.shown().length,2);assert.ok(f.shown().some(x=>x.includes('Manufacturing Monitoring')));assert.ok(f.shown().some(x=>x.includes('Documentation Assistant')));});
test('the real library saves matching destinations in displayed order',()=>{const f=fixture(undefined,null,false,realLibrary);f.click('Boeing');assert.deepEqual(f.stored().matches.map(item=>item.href),['projects/protective-covers.html','projects/ergonomic-tools.html']);f.search('TPU');assert.deepEqual(f.stored().matches.map(item=>item.href),['projects/protective-covers.html']);});
test('clearing the selection removes its restricted navigation order',()=>{const f=fixture(undefined,null,false,realLibrary);f.click('Boeing');f.elements['#project-reset'].events.click();assert.equal(f.stored().matches,undefined);assert.equal(f.stored().category,'All');});
test('research keywords find the NASA case',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('sensing automation');assert.equal(f.shown().length,1);assert.match(f.shown()[0],/Real-Time In-Space Manufacturing Monitoring/);});
test('full FEA terms find structural and solidification studies',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('finite element');assert.equal(f.shown().length,2);assert.ok(f.shown().some(text=>/Pocket Carabiner/.test(text)));assert.ok(f.shown().some(text=>/Gating System/.test(text)));});
test('3D printing search finds both Boeing projects',()=>{const f=fixture(undefined,null,false,realLibrary);f.click('Boeing');f.search('3d printing');assert.equal(f.shown().length,2);});
test('common spellings of 3D printing return the same project destinations',()=>{
  const f=fixture(undefined,null,false,realLibrary);
  f.search('3d printing');const expected=f.stored().matches.map(x=>x.href);assert.equal(expected.length,2);
  for(const term of ['3-D printing','3 D printing','3–D printing','3‑D printing']){
    f.search(term);assert.deepEqual(f.stored().matches.map(x=>x.href),expected);
  }
});
test('a case outside the selected results returns to the unfiltered library',()=>{
  const links=caseNavigationFixture(selectedBoeing,false,'nasa-manufacturing.html').links;
  for(const link of links)assert.equal(link.attrs.href,'../work.html#project-library');
});
test('every library card has exactly one native link to its project',()=>{
  for (const [,card] of archive.matchAll(/<article class="project-card"[^>]*>([\s\S]*?)<\/article>/g)) {
    assert.equal((card.match(/<a\b/g)||[]).length,1);
    assert.match(card,/<h3><a href="projects\//);
    assert.doesNotMatch(card,/<span class="project-link"/);
  }
});
test('CAM does not match camera sensing',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('CAM');assert.equal(f.shown().length,1);assert.match(f.shown()[0],/Custom CNC Golf Putter/);});
test('AI finds the research workflow and NASA software projects without matching an aircraft tail',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('AI');assert.equal(f.shown().length,3);assert.ok(f.shown().every(text=>/Manufacturing Monitoring|Documentation Assistant|How I Use AI/.test(text)));});
test('language-model search finds the documentation assistant independently',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('language model');assert.equal(f.shown().length,1);assert.match(f.shown()[0],/Local Manufacturing Documentation Assistant/);});
test('plain-language heat and cooling searches find current WAAM research',()=>{
  for(const query of ['heat','heat buildup','temperature','cooling','welding']){
    const f=fixture(undefined,null,false,realLibrary);f.search(query);
    const expected=['projects/waam-thermal-planning.html',...(['heat','temperature'].includes(query)?['projects/transport-phenomena-modeling.html']:[])];
    assert.equal(f.shown().length,expected.length,query);
    assert.match(f.shown()[0],/Thermal-Aware Toolpath Planning/);
    assert.deepEqual(f.stored().matches.map(item=>item.href),expected);
  }
});
test('CAD search finds the actual part-modeling and tooling work',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('CAD');assert.equal(f.shown().length,9);assert.ok(f.shown().every(text=>!/Manufacturing Monitoring|Documentation Assistant/.test(text)));});
test('FEA search does not imply completed rocket material analysis',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('FEA');assert.equal(f.shown().length,2);assert.ok(f.shown().every(text=>!text.includes('Rocket Structures')));});
test('GD&T matches its actual metrology case',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('GD&T');assert.equal(f.shown().length,1);assert.match(f.shown()[0],/Legacy Component Reverse Engineering/);});
test('legacy reconstruction is indexed under PolyWorks, not Geomagic',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('PolyWorks');assert.ok(f.shown().some(x=>/Legacy Component Reverse Engineering/.test(x)));f.search('Geomagic');assert.ok(f.shown().every(x=>!/Legacy Component Reverse Engineering/.test(x)));});
test('untagged C++ projects are not invented by broad substring matching',()=>{const f=fixture(undefined,null,false,realLibrary);f.search('C++');assert.equal(f.shown().length,0);});

function navigationFixture(withResizeObserver = false, printOnly = false, initialSummary = false) {
  const nav = new Element(), navigation = new Element(), header = new Element(), toc = new Element(), heading = new Element('Inside This Project'), bottom = new Element();
  const links = ['overview','results','files'].map(name=>Object.assign(new Element(name),{hash:'#'+name,closest:()=>true}));
  const sections = Object.fromEntries(links.map((link,index)=>[link.hash.slice(1),Object.assign(new Element(),{getBoundingClientRect:()=>({top:[200,800,1800][index]-context.scrollY})})]));
  if (initialSummary) Object.assign(sections.results,{tagName:'SUMMARY',tabIndex:0,parentElement:{tagName:'DETAILS',open:false}});
  let printed=0;
  const classes = () => ({values:new Set(),add(value){this.values.add(value);}});
  for(const element of [nav,toc,bottom]) {element.classList=classes();element.children=[];element.append=function(value){this.children.push(value);};element.insertBefore=function(value){this.children.push(value);};}
  nav.querySelector=selector=>selector==='.navlinks'?navigation:null;
  header.querySelector=selector=>selector==='.nav'?nav:null;
  header.getBoundingClientRect=()=>({height:72,bottom:80});
  navigation.getBoundingClientRect=()=>({top:80});
  toc.querySelector=selector=>selector==='strong'?heading:null;
  toc.querySelectorAll=()=>links;
  const navLink=new Element('Projects');navigation.children=[navLink];
  navigation.querySelector=selector=>selector==='a'?navLink:null;
  nav.contains=target=>target===nav||navigation.contains(target)||nav.children.some(child=>child.contains(target));
  const properties={};const events={},documentEvents={};
  const context={
    document:{querySelector:selector=>({'.topbar':header,'.case-toc':printOnly?null:toc,'[data-print-case]':printOnly?new Element():null,'.case-bottom':bottom}[selector]||null),querySelectorAll:selector=>selector==='a[href^="#"]'?links:[],getElementById:id=>sections[id],addEventListener:(name,fn)=>{(documentEvents[name]||=[]).push(fn);},createElement:()=>{const element=new Element();element.children=[];element.append=function(child){this.children.push(child);};return element;},documentElement:{scrollHeight:2000,style:{setProperty:(name,value)=>{properties[name]=value;}}}},
    URLSearchParams,window:{print:()=>{printed++;}},location:{hash:initialSummary?'#results':'',pathname:'/DustinPortfolio/projects/ai-research-workflow.html'},innerWidth:390,innerHeight:600,scrollY:0,
    addEventListener:(name,action)=>{const previous=events[name];events[name]=previous?(...args)=>{previous(...args);action(...args);}:action;},requestAnimationFrame:action=>action(),
  };
  if(withResizeObserver){
    context.ResizeObserver=class {observe(){}};
    context.window.ResizeObserver=context.ResizeObserver;
  }
  vm.runInNewContext(source,context);
  return {nav,navigation,navLink,header,toc,bottom,links,sections,context,properties,events,menu:nav.children[0],toggle:toc.children[0],tocLinks:toc.children[1],printed:()=>printed,pointer:target=>(documentEvents.pointerdown||[]).forEach(fn=>fn({target}))};
}
test('phone menu has associated controls and starts collapsed',()=>{const f=navigationFixture();assert.equal(f.menu.getAttribute('aria-controls'),'primary-links');assert.equal(f.menu.getAttribute('aria-expanded'),'false');assert.equal(f.properties['--nav-clearance'],'104px');});
test('a wrapped compact header leaves room for the last navigation link',()=>{
  const f=navigationFixture();f.context.innerWidth=320;f.context.innerHeight=200;
  f.navigation.getBoundingClientRect=()=>({top:121});f.menu.events.click();
  assert.equal(f.properties['--nav-menu-room'],'55px');
});
test('viewport height changes refit an open menu even with a header observer',()=>{
  const f=navigationFixture(true);f.menu.events.click();f.context.innerHeight=200;f.events.resize();
  assert.equal(f.properties['--nav-menu-room'],'96px');
});
test('collapsed menus do not measure hidden navigation geometry',()=>{
  const f=navigationFixture();f.navigation.getBoundingClientRect=()=>{throw Error('hidden menu measured');};
  f.events.resize();assert.equal(f.menu.getAttribute('aria-expanded'),'false');
});
test('a contents link hidden by a compact breakpoint returns focus to its toggle',()=>{const f=navigationFixture();f.links[1].hidden=true;f.toc.events.focusout({target:f.links[1],relatedTarget:null});assert.equal(f.toggle.focused,true);});
test('a main-menu toggle hidden by a wide breakpoint moves focus to visible navigation',()=>{const f=navigationFixture();f.menu.hidden=true;f.nav.events.focusout({target:f.menu,relatedTarget:null});assert.equal(f.navLink.focused,true);});
test('a contents toggle hidden by a wide breakpoint moves focus into the visible contents',()=>{const f=navigationFixture();f.toggle.hidden=true;f.tocLinks.querySelector=()=>f.links[0];f.toc.events.focusout({target:f.toggle,relatedTarget:null});assert.equal(f.links[0].focused,true);});
test('responsive focus recovery does not override an ordinary destination',()=>{const f=navigationFixture();f.links[1].hidden=true;f.toc.events.focusout({target:f.links[1],relatedTarget:f.sections.results});assert.equal(f.toggle.focused,undefined);});
test('blurring a rendered control does not force focus back into navigation',()=>{const f=navigationFixture();f.toc.events.focusout({target:f.links[1],relatedTarget:null});assert.equal(f.toggle.focused,undefined);});
test('keyboard focus leaving the main menu collapses it without stealing focus',()=>{const f=navigationFixture();f.menu.events.click();f.nav.events.focusout({target:f.navLink,relatedTarget:f.sections.results});assert.equal(f.menu.getAttribute('aria-expanded'),'false');assert.equal(f.menu.focused,undefined);});
test('keyboard focus leaving project contents collapses the disclosure',()=>{const f=navigationFixture();f.toggle.events.click();f.toc.events.focusout({target:f.links[2],relatedTarget:f.sections.results});assert.equal(f.toggle.getAttribute('aria-expanded'),'false');assert.equal(f.toggle.focused,undefined);});
test('moving focus within a disclosure keeps its links available',()=>{const f=navigationFixture();f.menu.events.click();f.nav.events.focusout({target:f.menu,relatedTarget:f.navLink});assert.equal(f.menu.getAttribute('aria-expanded'),'true');f.toggle.events.click();f.toc.events.focusout({target:f.links[0],relatedTarget:f.links[1]});assert.equal(f.toggle.getAttribute('aria-expanded'),'true');});
test('phone menu toggles and Escape restores focus',()=>{const f=navigationFixture();f.menu.events.click();assert.equal(f.menu.getAttribute('aria-expanded'),'true');f.nav.events.keydown({key:'Escape'});assert.equal(f.menu.getAttribute('aria-expanded'),'false');assert.equal(f.menu.focused,true);});
test('navigation selection closes the menu',()=>{const f=navigationFixture();f.menu.events.click();f.navigation.events.click({target:f.links[0]});assert.equal(f.menu.getAttribute('aria-expanded'),'false');});
test('outside taps dismiss the phone menu without leaving focus hidden',()=>{const f=navigationFixture();f.menu.events.click();f.context.document.activeElement=f.navLink;f.pointer(new Element('outside'));assert.equal(f.menu.getAttribute('aria-expanded'),'false');assert.equal(f.menu.focused,true);});
test('pointer interaction inside the phone menu does not dismiss it',()=>{const f=navigationFixture();f.menu.events.click();f.pointer(f.navLink);assert.equal(f.menu.getAttribute('aria-expanded'),'true');});
test('outside taps dismiss compact project contents and restore hidden link focus',()=>{const f=navigationFixture();f.toggle.events.click();f.context.document.activeElement=f.links[1];f.pointer(new Element('outside'));assert.equal(f.toggle.getAttribute('aria-expanded'),'false');assert.equal(f.toggle.focused,true);});
test('wide-screen contents are not collapsed by outside interaction',()=>{const f=navigationFixture();f.context.innerWidth=1280;f.toggle.events.click();f.pointer(new Element('outside'));assert.equal(f.toggle.getAttribute('aria-expanded'),'true');});
test('project contents toggle and Escape restore focus',()=>{const f=navigationFixture();f.toggle.events.click();assert.equal(f.toggle.getAttribute('aria-expanded'),'true');f.toc.events.keydown({key:'Escape'});assert.equal(f.toggle.getAttribute('aria-expanded'),'false');assert.equal(f.toggle.focused,true);});
test('project section selection collapses phone contents',()=>{const f=navigationFixture();f.toggle.events.click();f.tocLinks.events.click({target:f.links[1]});assert.equal(f.toggle.getAttribute('aria-expanded'),'false');});
test('section navigation focuses the destination',()=>{const f=navigationFixture();f.links[1].events.click({});assert.equal(f.sections.results.tabIndex,-1);assert.equal(f.sections.results.focused,true);});
test('a linked disclosure summary stays in the ordinary Tab order',()=>{
  const f=navigationFixture();
  f.sections.results.tagName='SUMMARY';f.sections.results.tabIndex=0;
  f.sections.results.parentElement={tagName:'DETAILS',open:false};
  f.links[1].events.click({});
  assert.equal(f.sections.results.parentElement.open,true);
  assert.equal(f.sections.results.tabIndex,0);
  assert.equal(f.sections.results.focused,true);
});
test('a direct fragment opens its disclosure without removing its native focusability',()=>{
  const f=navigationFixture(false,false,true);
  assert.equal(f.sections.results.parentElement.open,true);
  assert.equal(f.sections.results.tabIndex,0);
});
test('modified clicks retain normal browser behavior',()=>{const f=navigationFixture();f.links[1].events.click({ctrlKey:true});assert.equal(f.sections.results.focused,undefined);});
test('active section follows scroll position',()=>{const f=navigationFixture();f.context.scrollY=1000;f.events.scroll();assert.equal(f.links[1].getAttribute('aria-current'),'location');assert.equal(f.links[0].getAttribute('aria-current'),undefined);});
test('compact contents track a heading visible below the sticky bar',()=>{const f=navigationFixture();f.context.scrollY=640;f.events.scroll();assert.equal(f.links[1].getAttribute('aria-current'),'location');f.context.innerWidth=1280;f.events.resize();assert.equal(f.links[0].getAttribute('aria-current'),'location');});
test('short-screen tracking does not reserve space for nonsticky contents',()=>{
  const f=navigationFixture();f.context.innerHeight=400;
  f.sections.results.getBoundingClientRect=()=>({top:150});f.events.scroll();
  assert.equal(f.links[0].getAttribute('aria-current'),'location');
  f.sections.results.getBoundingClientRect=()=>({top:100});f.events.scroll();
  assert.equal(f.links[1].getAttribute('aria-current'),'location');
});
test('restoring sticky contents keeps an in-view fragment heading below the toolbar',()=>{
  const f=navigationFixture();f.context.location.hash='#results';
  f.sections.results.closest=()=>true;f.sections.results.getBoundingClientRect=()=>({top:104,bottom:140});
  f.toc.getBoundingClientRect=()=>({top:88,bottom:158});
  f.context.innerHeight=200;f.events.resize();f.context.innerHeight=844;f.events.resize();
  assert.equal(f.sections.results.scrollCalls,1);
  assert.equal(f.sections.results.scrollOptions.behavior,'instant');
});
test('restoring sticky contents does not jump back to a fragment outside the reading area',()=>{
  const f=navigationFixture();f.context.location.hash='#results';
  f.sections.results.closest=()=>true;f.sections.results.getBoundingClientRect=()=>({top:-200,bottom:-164});
  f.toc.getBoundingClientRect=()=>({top:88,bottom:158});
  f.context.innerHeight=200;f.events.resize();f.context.innerHeight=844;f.events.resize();
  assert.equal(f.sections.results.scrollCalls,undefined);
});
test('last section is active at page bottom',()=>{const f=navigationFixture();f.context.scrollY=1400;f.events.scroll();assert.equal(f.links[2].getAttribute('aria-current'),'location');});
test('the last section is not marked current merely because the entire page fits',()=>{
  const f=navigationFixture();f.context.innerHeight=2200;f.events.resize();
  assert.equal(f.links[0].getAttribute('aria-current'),'location');
  assert.notEqual(f.links[2].getAttribute('aria-current'),'location');
  f.context.location.hash='#files';f.events.hashchange();
  assert.equal(f.links[2].getAttribute('aria-current'),'location');
});
test('short AI case can opt into print without adding a contents menu',()=>{
  const f=navigationFixture(false,true);
  assert.equal(f.toc.children.length,0);
  assert.equal(f.bottom.children[0].textContent,'Print / Save Case Study');
  f.bottom.children[0].events.click();assert.equal(f.printed(),1);
});
test('print control invokes the browser print workflow',()=>{const f=navigationFixture();f.bottom.children[0].events.click();assert.equal(f.printed(),1);});

function tableFixture({width=700,content=700,resizeObserver=true,description=null}={}) {
  const wrap=Object.assign(new Element(),{clientWidth:width,scrollWidth:content,tabIndex:0});
  const table=new Element(),events={},observed=[];let hint,update;
  wrap.querySelector=selector=>selector==='table'?table:null;
  wrap.before=value=>{hint=value;};
  wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Engineering Results');
  if(description)wrap.setAttribute('aria-describedby',description);
  class ResizeObserver {constructor(fn){update=fn;}observe(target){observed.push(target);}}
  const context={document:{querySelector:()=>null,querySelectorAll:selector=>selector==='.table-wrap'?[wrap]:[],createElement:()=>new Element()},window:resizeObserver?{ResizeObserver}:{},ResizeObserver,addEventListener:(name,fn)=>{events[name]=fn;}};
  vm.runInNewContext(source,context);
  return {wrap,table,observed,hint:()=>hint,resize:(width,content)=>{wrap.clientWidth=width;wrap.scrollWidth=content;(update||events.resize)();}};
}
test('fully visible tables do not add a noninteractive keyboard stop',()=>{const f=tableFixture();assert.equal(f.wrap.tabIndex,-1);assert.equal(f.hint().hidden,true);assert.equal(f.wrap.getAttribute('role'),'region');assert.equal(f.wrap.getAttribute('aria-label'),'Engineering Results');});
test('overflowing tables retain keyboard panning and its description',()=>{const f=tableFixture({width:320,content:700});assert.equal(f.wrap.tabIndex,0);assert.equal(f.hint().hidden,false);assert.equal(f.wrap.getAttribute('aria-describedby'),'table-scroll-hint-1');assert.deepEqual(f.observed,[f.wrap,f.table]);});
test('table keyboard access follows layout changes without moving focus',()=>{const f=tableFixture();f.wrap.focus();f.resize(320,700);assert.equal(f.wrap.tabIndex,0);assert.equal(f.wrap.focused,true);f.resize(700,700);assert.equal(f.wrap.tabIndex,-1);assert.equal(f.wrap.focused,true);assert.equal(f.wrap.getAttribute('aria-describedby'),undefined);});
test('table resize fallback preserves existing descriptions in both layouts',()=>{const f=tableFixture({resizeObserver:false,description:'source-note'});assert.equal(f.wrap.getAttribute('aria-describedby'),'source-note');f.resize(320,700);assert.equal(f.wrap.tabIndex,0);assert.equal(f.wrap.getAttribute('aria-describedby'),'source-note table-scroll-hint-1');f.resize(700,700);assert.equal(f.wrap.tabIndex,-1);assert.equal(f.wrap.getAttribute('aria-describedby'),'source-note');});



test('engineering-focus default leaves all projects available',()=>{const f=fixture(undefined,null,false,realLibrary);assert.equal(f.elements['#project-focus'].value,'All');assert.equal(f.shown().length,17);assert.equal(f.elements['#project-reset'].hidden,true);});
test('additive focus connects academic, NASA, and Boeing work',()=>{const f=fixture(undefined,null,false,realLibrary);f.focus('additive');assert.equal(f.shown().length,5);assert.ok(f.shown().some(x=>x.includes('Thermal-Aware')));assert.ok(f.shown().some(x=>x.includes('In-Space')));assert.ok(f.shown().some(x=>x.includes('Protective Covers')));assert.equal(f.context.location.searchParams.get('focus'),'additive');assert.equal(f.context.location.hash,'#project-library');assert.equal(f.stored().focus,'additive');assert.equal(f.stored().matches.length,5);});
test('focus and employer categories intersect',()=>{const f=fixture(undefined,null,false,realLibrary);f.focus('analysis');assert.equal(f.shown().length,8);f.click('Academic');assert.equal(f.shown().length,7);assert.ok(f.shown().every(x=>!x.includes('Gating System')));});
test('focus and exact keyword search combine without moving focus',()=>{const f=fixture(undefined,null,false,realLibrary);f.focus('analysis');f.search('MATLAB');assert.equal(f.shown().length,5);assert.equal(f.context.location.searchParams.get('focus'),'analysis');assert.equal(f.elements['#project-library'].scrollCalls,undefined);assert.equal(f.elements['#project-search'].focused,undefined);assert.equal(f.elements['#project-focus'].focused,undefined);});
test('focus-only shared URLs reveal and position the library',()=>{const f=fixture('https://example.test/DustinPortfolio/?focus=testing',null,false,realLibrary);assert.equal(f.shown().length,3);assert.equal(f.elements['#project-library'].open,true);assert.equal(f.elements['#project-focus'].value,'testing');assert.equal(f.context.location.hash,'#project-library');assert.equal(f.elements['#project-library'].scrollCalls,1);});
test('explicit section links keep their destination with focus filters',()=>{const f=fixture('https://example.test/DustinPortfolio/?focus=testing#research',null,false,realLibrary);assert.equal(f.context.location.hash,'#research');assert.equal(f.elements['#project-library'].scrollCalls,undefined);});
test('Back restores the focus control and corresponding cards',()=>{const f=fixture(undefined,null,false,realLibrary);f.focus('analysis');f.context.location=new URL('https://example.test/DustinPortfolio/?focus=design#project-library');f.events.popstate();assert.equal(f.elements['#project-focus'].value,'design');assert.equal(f.shown().length,8);});
test('clear filters resets focus, category, keyword and the URL',()=>{const f=fixture('https://example.test/DustinPortfolio/?focus=testing&category=Academic&q=PA6#project-library',null,false,realLibrary);assert.equal(f.shown().length,1);f.elements['#project-reset'].events.click();assert.equal(f.shown().length,17);assert.equal(f.elements['#project-focus'].value,'All');assert.equal(f.context.location.search,'');assert.equal(f.elements['#project-search'].focused,true);});
test('widening an empty keyword search clears both focus and employer restrictions',()=>{const f=fixture(undefined,null,false,realLibrary);f.focus('testing');f.search('TPU');assert.equal(f.shown().length,0);assert.match(f.elements['#project-empty-message'].textContent,/Testing & Inspection/);assert.equal(f.elements['#project-expand-search'].hidden,false);f.elements['#project-expand-search'].events.click();assert.equal(f.shown().length,1);assert.equal(f.elements['#project-search'].value,'TPU');assert.equal(f.elements['#project-focus'].value,'All');assert.equal(f.context.location.searchParams.has('focus'),false);});
test('case return links retain the engineering-focus filter',()=>{const links=caseReturnFixture({category:'All',focus:'analysis',query:''});for(const href of links){const url=new URL(href,'https://example.test/projects/case.html');assert.equal(url.searchParams.get('focus'),'analysis');assert.equal(url.hash,'#project-library');}});
test('focus-only selections retain Next Result order',()=>{const f=caseNavigationFixture({...selectedBoeing,category:'All',focus:'additive'});assert.equal(f.next.attrs.href,'ergonomic-tools.html');assert.equal(f.next.attrs['aria-label'],'Next Matching Project: Ergonomic Attachments');});
test('unknown focus values cannot create a stale filter or contextual next link',()=>{const f=fixture('https://example.test/DustinPortfolio/?focus=unknown',null,false,realLibrary);assert.equal(f.shown().length,17);assert.equal(f.elements['#project-focus'].value,'All');assert.equal(f.context.location.searchParams.has('focus'),false);const c=caseNavigationFixture({...selectedBoeing,category:'All',focus:'unknown'});assert.equal(c.next.attrs['aria-label'],'Next Project: Other Project');});
test('every published card has valid, nonduplicated engineering-focus memberships',()=>{const allowed=new Set(['additive','design','analysis','testing','software']);for(const card of realLibrary.cards){const values=card.dataset.focus.split(/\s+/);assert.ok(values.length>0);assert.equal(new Set(values).size,values.length);assert.ok(values.every(x=>allowed.has(x)));}});



test('no-match recovery clears every restriction and returns focus to search',()=>{const f=fixture('https://example.test/DustinPortfolio/?category=PCC&focus=testing&q=unmatched&v=release#project-library');assert.equal(f.elements['#project-show-all'].hidden,false);assert.equal(f.elements['#project-expand-search'].hidden,true);f.elements['#project-show-all'].events.click();assert.equal(f.shown().length,4);assert.equal(f.elements['#project-search'].value,'');assert.equal(f.elements['#project-focus'].value,'All');assert.equal(f.elements['#project-search'].focused,true);assert.equal(f.context.location.search,'?v=release');assert.equal(f.context.location.hash,'#project-library');assert.equal(f.elements['#project-show-all'].hidden,true);assert.equal(f.stored().matches,undefined);});
test('empty-state recovery offers one action and retains useful keyword widening',()=>{const f=fixture();assert.equal(f.elements['#project-show-all'].hidden,true);f.click('PCC');f.search('FEA');assert.equal(f.elements['#project-show-all'].hidden,true);assert.equal(f.elements['#project-expand-search'].hidden,false);f.search('unmatched');assert.equal(f.elements['#project-show-all'].hidden,false);assert.equal(f.elements['#project-expand-search'].hidden,true);});
test('empty category-and-focus intersection can recover without a keyword',()=>{const f=fixture('https://example.test/DustinPortfolio/?category=NASA&focus=testing#project-library',null,false,realLibrary);assert.equal(f.shown().length,0);assert.equal(f.elements['#project-show-all'].hidden,false);f.elements['#project-show-all'].events.click();assert.equal(f.shown().length,17);});
console.log(`${cases} portfolio regression tests passed.`);

test('Selected Work keeps all cases, leading with the major internships below the Michigan feature',()=>{
  const rail=archive.match(/id="selected-projects"[^>]*>([\s\S]*?)<\/section>/)[1];
  const gallery=[...rail.matchAll(/href="(projects\/[^"]+\.html)"/g)].map(m=>m[1]);
  assert.equal(gallery.length,17);
  assert.equal(new Set(gallery).size,17);
  assert.deepEqual(gallery.slice(0,4),['projects/waam-thermal-planning.html','projects/nasa-manufacturing.html','projects/protective-covers.html','projects/gating-optimization.html']);
  assert.deepEqual([...gallery].sort(),realLibrary.cards.map(card=>card.href).sort());
  assert.match(archive,/id="selected-projects" role="region" aria-label="Scrollable project gallery" tabindex="0"/);
});
function workRailFixture({paused=false,reduced=false}={}) {
  const rail=new Element(), controls=new Element(), prev=new Element(), next=new Element(), position=new Element(), status=new Element();
  const frames=[], timers=[];
  rail.clientWidth=210;
  rail.scrollWidth=430;
  rail.scrollLeft=0;
  rail.getBoundingClientRect=()=>({left:0,right:210});
  rail.children=[0,110,220,330].map(x=>({getBoundingClientRect:()=>({left:x-rail.scrollLeft,right:x+100-rail.scrollLeft,width:100})}));
  rail.firstElementChild=rail.children[0];
  const scrolled=[];
  rail.scrollTo=options=>{scrolled.push(options);rail.scrollLeft=options.left;rail.events.scroll();};
  controls.querySelector=selector=>({'[data-work-prev]':prev,'[data-work-next]':next,'.work-rail-position':position,'[data-work-status]':status}[selector]);
  const doc={querySelector:selector=>({'#selected-projects':rail,'.work-rail-tools':controls}[selector]),documentElement:{classList:{contains:()=>false}}};
  const script=fs.readFileSync(path.join(__dirname,'../work-rail.js'),'utf8');
  vm.runInNewContext(script,{document:doc,sessionStorage:{getItem:()=>String(paused)},matchMedia:()=>({matches:reduced}),
    addEventListener(){},requestAnimationFrame(f){frames.push(f);return frames.length;},
    setTimeout(f){timers.push(f);return timers.length-1;},clearTimeout(i){timers[i]=null;}});
  return {rail,prev,next,position,status,scrolled,flush:()=>{while(frames.length) frames.shift()();},finish:()=>timers.forEach(f=>f?.())};
}
test('rail arrows advance one card, expose the end controls and never autoplay',()=>{
  const f=workRailFixture();
  assert.equal(f.scrolled.length,0);
  assert.equal(f.prev.getAttribute('aria-disabled'),'true');
  assert.equal(f.position.textContent,'1–2 / 4');
  f.next.events.click();f.flush();assert.equal(f.scrolled.at(-1).left,110);
  f.next.events.click();f.flush();assert.equal(f.scrolled.at(-1).left,220);
  assert.equal(f.position.textContent,'3–4 / 4');assert.equal(f.next.getAttribute('aria-disabled'),'true');
  f.next.events.click();assert.equal(f.scrolled.length,2);
  f.prev.events.click();f.flush();assert.equal(f.scrolled.at(-1).left,110);
});
test('rail honors reduced motion, page pause and local keyboard navigation',()=>{
  for(const options of [{paused:true},{reduced:true}]){
    const f=workRailFixture(options);let intercepted=0;
    const key=(target,key)=>f.rail.events.keydown({target,key,preventDefault(){intercepted++;}});
    key(f.rail,'End');f.flush();assert.equal(f.scrolled[0].behavior,'instant');
    assert.equal(f.scrolled[0].left,220);
    key(f.rail,'Home');f.flush();assert.equal(f.scrolled[1].left,0);
    key({},'ArrowRight');assert.equal(intercepted,2);
  }
});

test('rapid gallery moves announce only the final card range',()=>{
  const f=workRailFixture();
  assert.equal(f.status.textContent,'');
  f.next.events.click();f.flush();
  f.next.events.click();f.flush();
  assert.equal(f.status.textContent,'');
  f.finish();
  assert.equal(f.status.textContent,'Projects 3 to 4 of 4');
});

test('Michigan abbreviations find all Michigan projects',()=>{
  for(const query of ['U-M','U of M','UMich']){
    const f=fixture(undefined,null,false,realLibrary);
    f.search(query);
    assert.deepEqual(f.shown().length,5,query);
    assert.ok(f.shown().every(x=>/Thermal-Aware|AI in Engineering Research|Point Cloud Classification|Thermal-Fluid|Product Discovery/.test(x)),query);
  }
});
test('punctuation-only input does not persist a meaningless filter',()=>{
  const f=fixture(undefined,null,false,realLibrary);
  f.search('!!!');
  assert.equal(f.shown().length,17);
  assert.equal(f.context.location.searchParams.has('q'),false);
  assert.equal(f.stored().query,'');
});
test('the experience timeline headings follow its h1 and the PDF opens normally',()=>{
  assert.equal((experience.match(/<h2>/g)||[]).length,6);
  assert.doesNotMatch(experience,/<h3>|type="application\/pdf" download/);
});
for(const [name,html] of [['Projects',archive],['Experience and education',experience]]){
  test(name+' has a specific link-preview title and canonical image',()=>{
    assert.ok(html.includes('property="og:title" content="'+name+' | Dustin Leung"'));
    assert.match(html, /property="og:image" content="https:\/\/dustin07\.github\.io\/DustinPortfolio\/images\/portfolio-share-home\.jpg"/);
  });
}

test('archive controls precede the gallery, with a skip to the non-gallery list',()=>{
  assert.ok(archive.indexOf('id="project-search"')<archive.indexOf('id="selected-projects"'));
  assert.ok(archive.indexOf('aria-label="Filter Projects by Affiliation"')<archive.indexOf('id="selected-projects"'));
  assert.match(archive,/<a class="work-skip" href="#project-grid">Browse project index/);
  assert.doesNotMatch(archive,/class="work-skip sr-only"/);
  assert.match(archive,/<title id="archive-nasa-pipeline">.*Jetson Thor inference.*operator LEDs/);
});
test('the homepage offers the original PDF next to the portrait',()=>{
  assert.match(home,/<div class="cell-hero-identity">.*<a class="front-resume" href="documents\/dustin-leung-resume\.pdf" type="application\/pdf">Resume \(PDF\)/);
});
test('the AI case opens with the confounded comparison before the workflow',()=>{
  const ai=fs.readFileSync(path.join(__dirname,'../projects/ai-research-workflow.html'),'utf8');
  assert.ok(ai.includes('The weld order changed. So did the path.'));
  assert.ok(ai.indexOf('id="ai-record-heading"')<ai.indexOf('class="ai-flow"'));
});
