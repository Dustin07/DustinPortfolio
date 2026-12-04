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
const cards=[...home.matchAll(/<article class="project-card"[^>]*>([\s\S]*?)<\/article>/g)].map(([,card])=>({html:card,target:card.match(/<h3><a href="([^"]+)"/)[1]}));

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

test('WAAM case explains ongoing methods without publishing results',()=>{
  const html=read('projects/waam-thermal-planning.html');
  assert.match(html,/Physical measurements and a completed physical demonstration remain pending/);
  assert.match(html,/Research Approach/);
  assert.match(html,/Numerical verification/);
  assert.doesNotMatch(html.split('<main')[1].split('<nav class="related-projects"')[0],/<table|[0-9]+(?:\.[0-9]+)?%|Strategy A|Strategy B|Preliminary Outcome/);
});

test('every case appears exactly once in the library',()=>{
  const cases=fs.readdirSync(path.join(root,'projects')).filter(file=>file.endsWith('.html')).map(file=>'projects/'+file).sort();
  assert.deepEqual(cards.map(card=>card.target).sort(),cases);
});
test('project numbers are sequential',()=>cards.forEach((card,index)=>assert.equal(card.html.match(/class="number">(\d+)/)[1],String(index+1).padStart(2,'0'))));

test('current WAAM research has a spotlight and leads the library',()=>{
  assert.equal(cards[0].target,'projects/waam-thermal-planning.html');
  const spotlight=home.match(/<section class="current-research shell"[\s\S]*?<\/section>/)[0];
  assert.match(spotlight,/href="projects\/waam-thermal-planning\.html"/);
  assert.match(spotlight,/Which pass goes next\?/);
  assert.match(spotlight,/https:\/\/doi\.org\/10\.1016\/j\.addma\.2022\.102643/);
  assert.match(spotlight,/laser should scan next in powder bed fusion/);
  assert.match(spotlight,/No measured temperatures or print results are shown/);
  assert.match(spotlight,/haven’t printed a part for this project yet/);
  assert.doesNotMatch(spotlight,/waam-example-print\.jpg|six-sided wall/);
});
test('the homepage leads with the WAAM cell, preserves the portrait and links the NASA case',()=>{
  const hero=home.match(/<section class="cell-hero"[\s\S]*?<\/section>/)[0];
  assert.match(hero,/Same part\.<br>Different print order\./);
  assert.match(hero,/class="cell-hero-primary" href="projects\/waam-thermal-planning\.html">View WAAM project<\/a>/);
  assert.match(hero,/class="cell-hero-secondary" href="#project-library">Browse projects<\/a>/);
  assert.match(hero,/dustin-leung-headshot\.jpg/);
  assert.match(hero,/waam-cell-in-operation\.webp/);
  assert.match(hero,/<figcaption>WAAM cell in operation<\/figcaption>/);
  assert.doesNotMatch(hero,/waam-cell-illustration\.webp/);
  const research=read('projects/waam-thermal-planning.html');
  assert.match(research,/waam-cell-illustration\.webp/);
  assert.match(research,/representative models, not a recreation of the exact cell/);
  assert.match(home,/class="award-issuer"><a href="https:\/\/www\.pccstructurals\.com\/">PCC Structurals<\/a>/);
  const feature=home.match(/<section class="shell editorial-feature"[\s\S]*?<\/section>/)[0];
  assert.match(feature,/href="projects\/nasa-manufacturing\.html"/);
  assert.ok(home.indexOf('id="research"')<home.indexOf(feature));
  assert.match(home,/Research inquiries<\/span><a href="mailto:leungdu@umich.edu"/);
  assert.match(home,/Personal inquiries<\/span><a class="contact-primary" href="mailto:dustinleung07@gmail.com"/);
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
  const reflections=cards.map(card=>{
    const page=read(card.target);
    assert.equal((page.match(/id="what-i-learned"/g)||[]).length,1,card.target);
    const toc=page.match(/<nav class="case-toc"[\s\S]*?<\/nav>/)[0];
    assert.ok(toc.includes('href="#what-i-learned"'),card.target);
    return page.match(/<section class="project-lessons"[\s\S]*?<p>([\s\S]*?)<\/p>/)[1];
  });
  assert.equal(new Set(reflections).size,cards.length);
});

test('every case offers a valid, specifically labeled project highlight shortcut',()=>{
  const targets={'waam-thermal-planning':['section-3','View Research Methods'],'nasa-manufacturing':['engineering-decisions','Engineering Decisions'],'nasa-documentation-assistant':['assistant-approach','Explore the Approach'],'protective-covers':['section-4','View Outcome'],'rocket-structures':['section-5','View Results'],'legacy-reverse-engineering':['section-3','View Impact'],'ergonomic-tools':['section-4','View Outcome'],'carabiner-fea':['section-4','View Results'],'cnc-putter':['section-4','View Machining Plan'],'rocket-propulsion':['section-8','View Key Results'],'aircraft-aerodynamics':['section-2','View My Contribution'],'gating-optimization':['section-3','View Deliverables'],'die-design':['section-3','View Deliverables']};
  assert.equal(Object.keys(targets).length,cards.length);
  for(const [name,[id,label]] of Object.entries(targets)){
    const html=read('projects/'+name+'.html');
    const nav=html.match(/<nav class="case-shortcuts"[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.ok(nav.includes(`<a href="#${id}">${label}`));assert.ok(html.includes(`id="${id}"`));
    assert.equal((html.match(/class="case-shortcuts"/g)||[]).length,1);
  }
});

test('project-file shortcuts appear only when the page hosts project files',()=>cards.forEach(card=>{
  const html=read(card.target),nav=html.match(/<nav class="case-shortcuts"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.equal(nav.includes('href="#project-files-heading"'),html.includes('id="project-files-heading"'));
}));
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
test('every library card uses one labeled preview panel',()=>cards.forEach(card=>{
  assert.equal((card.html.match(/class="card-preview"/g)||[]).length,1);
  assert.match(card.html,/<div class="preview-label">[^<]+<\/div>/);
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
console.log(`${total} engineering data and navigation checks passed.`);
