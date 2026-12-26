// Curated connections use only existing project-library content.
// --write performs the mechanical refresh; default mode is read-only.
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const pairs={
  'ai-research-workflow':['waam-thermal-planning','nasa-documentation-assistant'],
  'waam-thermal-planning':['nasa-manufacturing','gating-optimization'],
  'nasa-manufacturing':['nasa-documentation-assistant','waam-thermal-planning'],
  'nasa-documentation-assistant':['nasa-manufacturing','waam-thermal-planning'],
  'protective-covers':['ergonomic-tools','die-design'],
  'rocket-structures':['carabiner-fea','nasa-manufacturing'],
  'legacy-reverse-engineering':['gating-optimization','die-design'],
  'ergonomic-tools':['protective-covers','cnc-putter'],
  'carabiner-fea':['rocket-structures','aircraft-aerodynamics'],
  'cnc-putter':['die-design','protective-covers'],
  'rocket-propulsion':['aircraft-aerodynamics','rocket-structures'],
  'aircraft-aerodynamics':['rocket-propulsion','carabiner-fea'],
  'gating-optimization':['legacy-reverse-engineering','die-design'],
  'die-design':['gating-optimization','cnc-putter'],
  'point-cloud-quality-inspection':['legacy-reverse-engineering','nasa-manufacturing'],
  'transport-phenomena-modeling':['waam-thermal-planning','carabiner-fea'],
  'gym-onboarding-product-discovery':['protective-covers','nasa-documentation-assistant'],
};
const home=fs.readFileSync(path.join(root,'work.html'),'utf8');
const library=new Map([...home.matchAll(/<article class="project-card"[^>]*>([\s\S]*?)<\/article>/g)].map(([,card])=>{
  const [,file,title]=card.match(/<h3><a href="projects\/([^"]+)\.html">([\s\S]*?)<\/a><\/h3>/);
  return [file,{title,summary:card.match(/<p>([\s\S]*?)<\/p>/)[1],category:card.match(/<div class="card-top"><span>([\s\S]*?)<\/span>/)[1]}];
}));
const plain=text=>text.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"');
const attribute=text=>plain(text).replace(/&/g,'&amp;').replace(/"/g,'&quot;');
function relatedHTML(name){
  return '<nav class="related-projects" aria-labelledby="related-projects-heading"><h2 id="related-projects-heading">Related work</h2><div class="related-grid">'+pairs[name].map(key=>{
    const project=library.get(key);
    if(!project)throw Error(`Missing library entry: ${key}`);
    // Preserve old links to the documentation section after the NASA split.
    const legacyAnchor=name==='nasa-manufacturing'&&key==='nasa-documentation-assistant'?
      ' id="documentation" style="scroll-margin-top:calc(var(--nav-clearance,145px) + var(--case-toc-clearance,80px))"':'';
    return `<a class="related-card"${legacyAnchor} href="${key}.html" aria-label="Read Case Study: ${attribute(project.title)}"><span class="related-category">${project.category}</span><h3>${project.title}</h3><p>${project.summary}</p><span class="related-action">Read Case Study <span aria-hidden="true">→</span></span></a>`;
  }).join('')+'</div></nav>';
}
function refreshed(name,html){
  const nav=relatedHTML(name);
  const updated=html.includes('<nav class="related-projects"')?
    html.replace(/<nav class="related-projects"[\s\S]*?<\/nav>/,nav):
    html.replace('<div class="case-bottom">',nav+'<div class="case-bottom">');
  const title=plain(library.get(name).title);
  const subject=encodeURIComponent('Engineering Portfolio — '+title);
  const email=name==='waam-thermal-planning'?'leungdu@umich.edu':'dustinleung07@gmail.com';
  // Hide the unfiltered next action only when its destination is already in the related cards.
  // A filtered view may reveal its own distinct next result at runtime.
  const deduplicated=updated.replace(/<a href="([^"]+)" aria-label="Next Project: ([^"]+)"(?: hidden)?((?: class="[^"]+")?)>/,
    (_, href, nextTitle, extra) => `<a href="${href}" aria-label="Next Project: ${nextTitle}"${pairs[name].includes(href.replace(/\.html$/,''))?' hidden':''}${extra}>`);
  return deduplicated.replace(/<a href="(?:\.\.\/index\.html#contact|mailto:(?:dustinleung07@gmail\.com|leungdu@umich\.edu)\?subject=[^"]*)"(?: aria-label="[^"]*")?>Discuss This Work<\/a>/,
    `<a href="mailto:${email}?subject=${subject}" aria-label="Email Dustin About ${attribute(library.get(name).title)}">Discuss This Work</a>`);
}
function main(){
  const write=process.argv.includes('--write'),changed=[];
  for(const name of Object.keys(pairs)){
    const file=path.join(root,'projects',name+'.html'),original=fs.readFileSync(file,'utf8'),next=refreshed(name,original);
    if(next!==original){changed.push(name);if(write)fs.writeFileSync(file,next,'utf8');}
  }
  if(changed.length&&!write){console.error('FAIL: refresh related work with node tools/build_related.cjs --write: '+changed.join(', '));process.exitCode=1;return;}
  console.log(`${write?'Refreshed':'Verified'} ${Object.keys(pairs).length*2} related-work links and ${Object.keys(pairs).length} project email contexts; ${changed.length} pages ${write?'updated':'stale'}.`);
}
module.exports={pairs,library,relatedHTML,refreshed};
if(require.main===module)main();
