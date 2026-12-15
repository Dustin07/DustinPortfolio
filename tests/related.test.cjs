const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pairs,library,relatedHTML,refreshed}=require('../tools/build_related.cjs');
const root=path.join(__dirname,'..');
let total=0;const test=(name,fn)=>{fn();total++;console.log('PASS '+name);};
test('every library case has a curated related-work pair',()=>assert.deepEqual(Object.keys(pairs).sort(),[...library.keys()].sort()));
for(const [name,targets] of Object.entries(pairs))test(`${name} has current, distinct links and an encoded email context`,()=>{
  assert.equal(targets.length,2);assert.equal(new Set(targets).size,2);assert.ok(!targets.includes(name));
  const html=fs.readFileSync(path.join(root,'projects',name+'.html'),'utf8');
  assert.equal(html,refreshed(name,html));
  const expected=relatedHTML(name);assert.ok(html.includes(expected));
  assert.equal((expected.match(/class="related-card"/g)||[]).length,2);
  for(const target of targets){assert.ok(library.has(target));assert.ok(fs.existsSync(path.join(root,'projects',target+'.html')));assert.ok(expected.includes(library.get(target).summary));}
  const mail=html.match(/href="(mailto:(?:dustinleung07@gmail\.com|leungdu@umich\.edu)\?subject=[^"]+)" aria-label="Email Dustin About/);
  assert.ok(mail);const address=new URL(mail[1]);const subject=address.searchParams.get('subject');
  assert.equal(address.pathname,name==='waam-thermal-planning'?'leungdu@umich.edu':'dustinleung07@gmail.com');
  assert.equal(subject,'Engineering Portfolio — '+library.get(name).title.replace(/&amp;/g,'&'));
  assert.equal((html.match(/id="related-projects-heading"/g)||[]).length,1);
  const next = html.match(/<a href="([^"]+)\.html" aria-label="Next Project: [^"]+"( hidden)?>/);
  assert.ok(next, 'Preserves next-case destination for the filtered library');
  assert.equal(Boolean(next[2]), targets.includes(next[1]), 'Only duplicated ordinary next links should be hidden');
});
test('the old NASA documentation fragment reaches its separate case-study link',()=>{
  const html=relatedHTML('nasa-manufacturing');
  assert.equal((html.match(/id="documentation"/g)||[]).length,1);
  assert.match(html,/<a class="related-card" id="documentation"[^>]*href="nasa-documentation-assistant.html"/);
  assert.ok(!relatedHTML('waam-thermal-planning').includes('id="documentation"'));
});

test('mechanical refresh preserves case-study body and originals',()=>{
  const original='<article><p>Keep my source facts.</p><div class="case-bottom"><a href="../index.html#contact">Discuss This Work</a></div></article>';
  const next=refreshed('nasa-manufacturing',original);
  assert.ok(next.includes('<p>Keep my source facts.</p>'));assert.equal(next,refreshed('nasa-manufacturing',next));
});
console.log(`${total} related-work and project-email checks passed.`);
