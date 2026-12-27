// Internal consistency checks for displayed study data, not physical validation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const text = value => value.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').trim();
const rows = html => [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].flatMap(([,body])=>[...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([,row])=>[...row.matchAll(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/g)].map(([,cell])=>text(cell))));
const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual-expected)<=tolerance, `${actual} differs from ${expected}`);
let total=0; const test=(name,action)=>{action();total++;console.log('PASS '+name);};
const home=read('index.html');
const archive=read('work.html');
const cards=[...archive.matchAll(/<article class="project-card"[^>]*>([\s\S]*?)<\/article>/g)].map(([,card])=>({html:card,target:card.match(/<h3><a href="([^"]+)"/)[1]}));

test('native technical diagrams separate their names from detailed descriptions',()=>{
  let checked=0;
  for(const card of cards){
    for(const [,attributes,body] of read(card.target).matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g)){
      if(!/role="img"/.test(attributes))continue;
      const title=body.match(/<title id="([^"]+)">([^<]+)<\/title>/);
      const description=body.match(/<desc id="([^"]+)">([^<]+)<\/desc>/);
      assert.ok(title&&description,card.target);
      assert.equal(attributes.match(/aria-labelledby="([^"]+)"/)?.[1],title[1],card.target);
      assert.equal(attributes.match(/aria-describedby="([^"]+)"/)?.[1],description[1],card.target);
      checked++;
    }
  }
  assert.ok(checked>0);
});

test('WAAM case reports the approved matched simulation without physical claims',()=>{
  const html=read('projects/waam-thermal-planning.html');
  assert.match(html,/Physical measurements and a completed physical demonstration remain pending/);
  assert.match(html,/Research Approach/);
  assert.match(html,/Numerical verification/);
  const result=html.match(/<section class="lead-evidence" aria-labelledby="comparison-readout">([\s\S]*?)<\/section>/)[1];
  assert.match(result,/4\.7%/);
  assert.match(result,/30\.44 °C[\s\S]*29\.01 °C/);
  assert.match(result,/48:27[\s\S]*49:31/);
  near((30.442-29.010)/30.442*100,4.7,.05);
  assert.match(result,/including waits and excluding final cooling/);
  assert.match(result,/Physical validation is pending/);
  assert.match(result,/does not establish lower distortion or residual stress/);
});

test('WAAM presents the actual simulation comparison before the illustrative sketch',()=>{
  const html=read('projects/waam-thermal-planning.html');
  const results=html.indexOf('id="comparison-readout"');
  const illustration=html.indexOf('id="sequence-evidence-title"');
  assert.ok(results>=0 && results<illustration);
  assert.match(html,/<a href="#comparison-readout">See the simulation results/);
  assert.match(html,/Illustration only\. The numbers show weld order, not the actual print schedule/);
});

test('every case appears exactly once in the library',()=>{
  const cases=fs.readdirSync(path.join(root,'projects')).filter(file=>file.endsWith('.html')).map(file=>'projects/'+file).sort();
  assert.deepEqual(cards.map(card=>card.target).sort(),cases);
});
test('project numbers are sequential',()=>cards.forEach((card,index)=>assert.equal(card.html.match(/class="number">(\d+)/)[1],String(index+1).padStart(2,'0'))));

test('Michigan research is the single homepage lead and first archive entry',()=>{
  assert.equal(cards[0].target,'projects/waam-thermal-planning.html');
  assert.ok(home.indexOf('id="research"') < home.indexOf('id="work"'));
  assert.doesNotMatch(home,/mi-research-feature|Five-layer simulation/);
  assert.match(home,/<div class="navlinks"><a href="#research">Research<\/a>/);
});
test('the homepage leads with the WAAM cell, preserves the portrait and links the NASA case',()=>{
  const hero=home.match(/<section class="cell-hero"[\s\S]*?<\/section>/)[0];
  assert.match(hero,/Robotic metal printing/);
  assert.match(hero,/class="cell-hero-primary" href="projects\/waam-thermal-planning\.html#comparison-readout">Compare weld sequences /);
  assert.match(hero,/five-layer simulation[\s\S]*4\.7%[\s\S]*64 additional seconds[\s\S]*Physical validation is pending/);
  assert.match(hero,/dustin-leung-headshot\.jpg/);
  assert.match(hero,/waam-cell-in-operation\.webp/);
  assert.match(hero,/<figcaption>The Michigan WAAM cell in operation<\/figcaption>/);
  assert.doesNotMatch(hero,/waam-cell-illustration\.webp/);
  const research=read('projects/waam-thermal-planning.html');
  assert.match(research,/waam-cell-illustration\.webp/);
  assert.match(research,/representative models, not a recreation of the exact cell/);
  assert.match(read('experience.html'),/Innovation &amp; Impact Intern Award/);
  const feature=home.match(/<section class="shell front-selected"[\s\S]*?<\/section>/)[0];
  assert.match(feature,/href="projects\/nasa-manufacturing\.html"/);
  assert.match(hero,/Current research · Michigan S2A Lab/);
  assert.doesNotMatch(feature,/id="research"/);
  assert.match(home,/href="contact\.html">Contact<\/a>/);
  assert.match(read("contact.html"),/href="mailto:leungdu@umich\.edu"/);
  assert.match(read("contact.html"),/href="mailto:dustinleung07@gmail\.com"/);
});

test('NASA monitoring and documentation retain distinct implementation scopes',()=>{
  const monitoring=read('projects/nasa-manufacturing.html').split('<nav class="related-projects"')[0];
  const assistant=read('projects/nasa-documentation-assistant.html').split('<nav class="related-projects"')[0];
  assert.match(monitoring,/NVIDIA Jetson Thor/);assert.match(monitoring,/Holoscan/);assert.match(monitoring,/LED/);
  assert.doesNotMatch(monitoring,/Raspberry Pi|local language model|retrieval-augmented generation/i);
  assert.match(assistant,/Raspberry Pi/);assert.match(assistant,/retrieval-augmented generation/);
  assert.doesNotMatch(assistant,/NVIDIA Jetson|Holoscan/);
});

test('every project has its own reflection reachable from its contents',()=>{
  const longCases=cards.filter(card=>!card.target.endsWith("/ai-research-workflow.html"));
  const reflections=longCases.map(card=>{
    const page=read(card.target);
    assert.equal((page.match(/id="what-i-learned"/g)||[]).length,1,card.target);
    const toc=page.match(/<nav class="case-toc"[\s\S]*?<\/nav>/)[0];
    assert.ok(toc.includes('href="#what-i-learned"'),card.target);
    return page.match(/<section class="project-lessons"[\s\S]*?<p>([\s\S]*?)<\/p>/)[1];
  });
  assert.equal(new Set(reflections).size,longCases.length);
});

test('every case offers a valid, specifically labeled project highlight shortcut',()=>{
  const targets={'nasa-documentation-assistant':['assistant-approach','Explore the Approach'],'protective-covers':['section-4','View Outcome'],'rocket-structures':['section-5','View Results'],'legacy-reverse-engineering':['section-3','View Impact'],'ergonomic-tools':['section-4','View Outcome'],'carabiner-fea':['section-4','View Results'],'cnc-putter':['section-4','View Machining Plan'],'rocket-propulsion':['section-8','View Key Results'],'aircraft-aerodynamics':['section-2','View My Contribution'],'gating-optimization':['section-3','View Deliverables'],'die-design':['section-3','View Deliverables'],'point-cloud-quality-inspection':['section-3','View Results'],'transport-phenomena-modeling':['section-3','View Results'],'gym-onboarding-product-discovery':['section-3','View Outcome']};
  assert.equal(Object.keys(targets).length,cards.length-3);
  for(const name of ['waam-thermal-planning','nasa-manufacturing']){
    const html=read('projects/'+name+'.html');
    assert.match(html,/<figure class="lead-evidence" aria-labelledby="[^"]+">[\s\S]*?<figcaption>/);
    assert.ok(html.indexOf('class="lead-evidence"') < html.indexOf('class="case-toc"'));
  }
  assert.match(read('projects/ai-research-workflow.html'),/<ol class="ai-flow" aria-label="Engineering workflow">/);
  for(const [name,[id,label]] of Object.entries(targets)){
    const html=read('projects/'+name+'.html');
    const nav=html.match(/<nav class="case-shortcuts"[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.ok(nav.includes(`<a href="#${id}">${label}`));assert.ok(html.includes(`id="${id}"`));
    assert.equal((html.match(/class="case-shortcuts"/g)||[]).length,1);
  }
});

test('project-file shortcuts appear only when the page hosts project files',()=>cards.forEach(card=>{
  const html=read(card.target),nav=html.match(/<nav class="case-shortcuts"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || '';
  assert.equal(nav.includes('href="#project-files-heading"'),html.includes('id="project-files-heading"'));
}));
test('project and home navigation use one set of labels and a clear return',()=>{
  for(const file of ['index.html','work.html','experience.html','contact.html','outside-engineering.html',...cards.map(card=>card.target)]){
    const html=read(file);
    const nav=html.match(/<nav class="shell nav"[^>]*>[\s\S]*?<\/nav>/)[0];
    assert.deepEqual([...nav.matchAll(/((?:work|experience|contact)\.html)"(?: aria-current="page")?>([^<]+)<\/a>/g)].map(match=>match[2]),['Projects','Experience','Contact'],file);
    assert.match(nav,/href="(?:\.\.\/)?index\.html#research">Research<\/a>|href="#research">Research<\/a>/,file);
    assert.doesNotMatch(nav,/#about">/);
    assert.match(nav,/<a class="brand" href="[^"]+">Dustin Leung<\/a>/);
    assert.doesNotMatch(nav,/<b>DL<\/b>/);
    if(file.startsWith('projects/')) assert.match(html,/href="\.\.\/work\.html#project-library">← Back to projects<\/a>/);
  }
});
test('next-project links follow the library and include NASA',()=>cards.forEach((card,index)=>{
  const html=read(card.target);
  const next=html.match(/<a href="([^"]+)" aria-label="Next Project:/);
  assert.ok(next,`${card.target} has no next-project destination`);
  assert.equal(path.posix.join('projects',next[1]),cards[(index+1)%cards.length].target);
}));
test('carabiner trade-off percentages match its displayed table',()=>{
  const [base,spine]=rows(read('projects/carabiner-fea.html')).map(row=>row.slice(1).map(Number));
  near((base[2]-spine[2])/base[2]*100,6.1,.05);
  near((spine[1]-base[1])/base[1]*100,2.6,.05);
  near((spine[0]-base[0])/base[0]*100,9.8,.05);
});
test('stress penalty uses stress increase per removed volume',()=>{
  const [base,spine,tube]=rows(read('projects/carabiner-fea.html')).map(row=>row.slice(1).map(Number));
  near((spine[1]-base[1])/(base[2]-spine[2]),.084,.0005);
  near((tube[1]-base[1])/(base[2]-tube[2]),.137,.0005);
  assert.match(read('projects/carabiner-fea.html'),/Stress Penalty per Removed Volume \(MPa\/mm³\)/);
});
test('carabiner trade-off bars match rounded baseline-relative table changes',()=>{
  const html=read('projects/carabiner-fea.html');
  const plot=html.match(/<figure class="engineering-figure tradeoff-plot">([\s\S]*?)<\/figure>/)[1];
  const [base,...variants]=rows(html).map(row=>row.slice(1).map(Number));
  const widths=series=>[...plot.matchAll(new RegExp(`<rect data-series="${series}"[^>]*width="([\\d.]+)"`,'g'))].map(([,width])=>Number(width));
  assert.equal(widths('volume').length,2);assert.equal(widths('stress').length,2);
  variants.forEach((row,index)=>{
    const removed=(base[2]-row[2])/base[2]*100,added=(row[1]-base[1])/base[1]*100;
    assert.equal(widths('volume')[index],Number(removed.toFixed(1))*10);
    assert.equal(widths('stress')[index],Number(added.toFixed(1))*10);
  });
  assert.match(plot,/same zero-based 0 to 30 percent scale/);
  assert.match(plot,/360 N load, not measured capacity or a tested load rating/);
});
test('wing reference area and mean chord match displayed geometry',()=>{
  const data=Object.fromEntries(rows(read('projects/aircraft-aerodynamics.html')).slice(0,7));
  const rootChord=parseFloat(data['Root Chord (Co)']),tip=parseFloat(data['Tip Chord (Ct)']),span=parseFloat(data.Wingspan),taper=tip/rootChord;
  near((rootChord+tip)*span/2,parseFloat(data['Reference Planform Area']),.01);
  near(2*rootChord/3*(1+taper+taper*taper)/(1+taper),parseFloat(data['Mean Aerodynamic Chord'].replace('≈','')),.005);
});
test('rocket testing chart agrees with the case-study results',()=>{
  const report=rows(read('projects/rocket-structures.html'));
  const card=cards.find(card=>card.target==='projects/rocket-structures.html').html;
  for(const [hours,,strength] of report){assert.match(card,new RegExp(`<span>${strength.replace('.','\\.')}</span>`));assert.match(card,new RegExp(`<small>${hours}h</small>`));}
});
test('rocket strength plot uses the displayed data on a zero-based scale',()=>{
  const html=read('projects/rocket-structures.html');
  const plot=html.match(/<figure class="engineering-figure results-plot">([\s\S]*?)<\/figure>/)[1];
  const strength=rows(html).map(row=>Number(row[2]));
  const points=[...plot.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(([,x,y])=>({x:Number(x),y:Number(y)}));
  assert.equal(points.length,strength.length);
  points.forEach((point,index)=>near(point.y,230-strength[index]*3,.001));
  assert.match(plot,/Zero-based strength axis from 0 to 60 MPa/);
  assert.match(plot,/no uncertainty bars or fitted trend/);
});
test('condition-level means are rounded and scoped, not specimen statistics',()=>{
  const html=read('projects/rocket-structures.html'),data=rows(html);
  const mean=index=>data.reduce((sum,row)=>sum+Number(row[index]),0)/data.length;
  near(mean(2),45.9,.05);near(mean(3),1629,.5);
  assert.match(html,/averages of the condition-level values, not pooled specimen statistics/);
});
test('putter operation estimates total approximately twenty minutes',()=>{
  const html=read('projects/cnc-putter.html');
  const times=[...html.matchAll(/— (\d+) min (\d+) sec/g)].map(([,min,sec])=>Number(min)*60+Number(sec));
  const short=[...html.matchAll(/— (\d+) sec/g)].map(([,sec])=>Number(sec));
  assert.equal(times.length+short.length,6);near([...times,...short].reduce((a,b)=>a+b,0)/60,20,.2);
});
test('putter reference geometry is credited',()=>assert.match(read('projects/cnc-putter.html'),/using a GrabCAD reference model/));
test('rocket baseline comparison is descriptive and arithmetically correct',()=>{
  const html=read('projects/rocket-structures.html'),data=rows(html);
  near(Number(data[0][2])-Number(data[4][2]),6.38,.0001);
  near((Number(data[0][2])-Number(data[4][2]))/Number(data[0][2])*100,13.1,.05);
  assert.match(html,/6.38 MPa \(13.1%\)/);
  assert.match(html,/not a significance test/);
});
test('rocket method connects schematic loading to the reported setup without claiming playback',()=>{
  const html=read('projects/rocket-structures.html');
  assert.match(html,/50 mm gauge length and 115 mm grip separation/);
  assert.match(html,/not to scale/);
  assert.match(html,/0 hours = unannealed baseline/);
  assert.match(html,/does not provide the count, scatter/);
  assert.match(html,/These specimen tests are not a flight qualification/);
});
test('only graphical evidence warrants a second layer on a library card',()=>cards.forEach(card=>{
  const previews=card.html.match(/class="card-preview"/g)||[];
  assert.ok(previews.length<=1);
  if(previews.length) assert.match(card.html,/class="(?:chart|card-figure)\b/);
}));
test('shorter case studies retain their key evidence boundaries',()=>{
  assert.match(read('projects/aircraft-aerodynamics.html'),/I owned the wing and horizontal-tail geometric reconstruction/);
  assert.match(read('projects/carabiner-fea.html'),/initial loading condition different from the final comparison/);
  assert.match(read('projects/rocket-structures.html'),/not pooled specimen statistics/);
  assert.match(read('projects/rocket-propulsion.html'),/neglects drag and gravity losses/);
  assert.match(read('projects/gating-optimization.html'),/Customer approval was pending at handoff/);
  assert.match(read('projects/cnc-putter.html'),/not measured shop-floor cycle times/);
});
test('carabiner comparison includes both deflection penalties',()=>{
  const html=read('projects/carabiner-fea.html'),data=rows(html);
  near((Number(data[1][1])/Number(data[0][1])-1)*100,9.8,.05);
  near((Number(data[2][1])/Number(data[0][1])-1)*100,19.0,.05);
  assert.match(html,/<dt>Deflection<\/dt><dd>\+9.8%/);
  assert.match(html,/<dt>Deflection<\/dt><dd>\+19.0%/);
  assert.match(html,/not a complete design acceptance criterion/);
});
test('carabiner initial mesh evidence is separate from final-case validation',()=>{
  const html=read('projects/carabiner-fea.html');
  near((971-970)/971*100,.10,.005);
  assert.match(html,/995, 974, 971, and 970 MPa/);
  assert.match(html,/Final-case convergence is not independently verified/);
  assert.match(html,/initial mesh series is not proof of final-case accuracy/);
  assert.match(html,/These steps were not completed in this study/);
});

test('published engineering evidence is kept ahead of borrowed examples and labeled honestly',()=>{
  const waam=read('projects/waam-thermal-planning.html');
  assert.match(waam, /data-figure-fallback href="\.\.\/images\/waam-cell-illustration\.webp"/);
  assert.ok(waam.indexOf('id="waam-cell-layout"')<waam.indexOf('id="waam-examples-heading"'));
  assert.match(waam,/fixture STEP model[\s\S]*?This is CAD, not a temperature result/);
  const nasa=read('projects/nasa-manufacturing.html');
  assert.match(nasa,/id="operator-feedback-caption"><strong>From inference to a physical signal/);
  assert.match(nasa,/not the original panel, indicator meanings, or measured timing/);
  assert.match(read('llms.txt'),/https:\/\/dustin07\.github\.io\/DustinPortfolio\/projects\/ai-research-workflow\.html/);
});

console.log(`${total} engineering data and navigation checks passed.`);

test('employer leads distinguish adoption from modeling handoff',()=>{
  assert.match(home,/Protective covers for the 767 line/);
  assert.match(read('projects/protective-covers.html'),/class="case-summary">I designed three reusable TPU covers that Boeing adopted/);
  assert.match(read('projects/gating-optimization.html'),/class="case-summary">[^<]*favorable simulations at handoff\. Customer approval was pending/);
});
test('the NASA case and archive identify Jetson Thor and distinguish its reference photo',()=>{
  const nasa=read('projects/nasa-manufacturing.html');
  assert.match(nasa,/class="case-summary">[^<]*NVIDIA Jetson Thor[^<]*Holoscan/);
  assert.match(nasa,/Reference photo of the developer kit, not the NASA unit/);
  assert.match(nasa,/creativecommons\.org\/licenses\/by-sa\/4\.0/);
  assert.match(archive,/NVIDIA Jetson Thor · Holoscan · Operator LEDs/);
});

// Coursework comparison is a small team dataset, not a production claim.
test('graduate inspection comparison uses consistent held-out denominators and caveats',()=>{const h=read('projects/point-cloud-quality-inspection.html');const data=rows(h);assert.equal(data.length,5);for(const row of data){const correct=Number(row[1].split('/')[0]);near(correct/30*100,Number(row[2].replace('%','')),.01);}assert.match(h,/before claiming production accuracy/);assert.match(h,/team reviewed the work/);});

// Preserve the evidence boundaries and substantive coursework methods.
test('course case details preserve scope and numerical evidence',()=>{const q=read('projects/point-cloud-quality-inspection.html');assert.match(q,/60 training parts and 30 held-out test parts/);assert.match(q,/2,048 points/);assert.match(q,/Maximum hole clearance/);assert.match(q,/Maximum bump height/);assert.match(q,/held-out comparison also informed selection/);assert.match(q,/not an end-to-end inspection time/);const t=read('projects/transport-phenomena-modeling.html');assert.match(t,/0\.6, 1\.0 and 3\.0/);assert.match(t,/not experimentally validated predictions/);const g=read('projects/gym-onboarding-product-discovery.html');assert.match(g,/paper workout path covering three machines/);assert.match(g,/future digital features, not part of the paper prototype/);assert.match(g,/did not demonstrate a retention improvement/);});

test('coursework gallery uses the reviewed engineering visuals and retains evidence context',()=>{
  for (const asset of ['me599-flange-conditions.webp','me580-transient-model.webp','entr570-guideme-ecosystem.webp']) assert.match(archive,new RegExp('images/'+asset.replace('.','\\.')));
  assert.match(archive,/Three flange conditions · Team study · 30 test parts/);
  assert.match(archive,/Separate temperature scales/);
  assert.match(archive,/GuideMe · Proposed team concept/);
  assert.match(read('projects/waam-thermal-planning.html'),/waam-cell-evidence-pair[\s\S]*waam-cell-in-operation\.webp[\s\S]*waam-cell-illustration\.webp/);
});
