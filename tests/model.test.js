import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze,tokenize} from '../app/model.js';
import {inspectLinks} from '../app/links.js';
import {deck,flagNames,newRound,draw,answer,weakest,topic} from '../app/drill.js';
import {modelCard} from '../app/model-card.js';
const read=f=>JSON.parse(readFileSync(new URL(f,import.meta.url)));
const model=read('../app/data/model.json');
test('every browser probability matches its calibrated sklearn prediction within 1e-6',t=>{
  const fixture=read('parity.json');
  assert.ok(new Set(fixture.map(row=>row[0])).size>=200);
  let max=0;
  for(const [text,p] of fixture)max=Math.max(max,Math.abs(analyze(text,model).probability-p));
  assert.ok(max<=1e-6,String(max));t.diagnostic(fixture.length+' messages; maximum absolute error '+max);
});
test('normalization preserves source ranges and leaves monetary digits alone',()=>{
  const s='🫖 ＦＲ３３ c1ick раypal f r e e he\u200bllo £103';
  const tokens=tokenize(s);
  assert.deepEqual(tokens.map(t=>t.word),['free','click','paypal','free','hello','£','103']);
  assert.deepEqual(tokens.map(t=>s.slice(t.start,t.end)),['ＦＲ３３','c1ick','раypal','f r e e','he\u200bllo','£','103']);
});
test('word pairs and repeated terms conserve their exact calibrated logit',()=>{
  const toy={bias:-1,features:{'w/red':[2,3],'b/red blue':[1,-2]}};
  const result=analyze('red blue red',toy), w=2*(1+Math.log(2)), norm=Math.hypot(w,1);
  const expected=[(3*w/2-1)/norm,-1/norm,3*w/2/norm];
  result.tokens.forEach((t,i)=>assert.ok(Math.abs(t.contribution-expected[i])<1e-12));
  assert.ok(Math.abs(result.logit-(-1+(3*w-2)/norm))<1e-12);
});
test('inspect every occurrence, private suffixes, lookalikes and mixed-script ACE labels offline',()=>{
  const links=inspectLinks('bit.ly/demo then https://a.b.paypal.x.co.uk/paypal and раypal.com, https://127.0.0.1:80/a or payapl.com, notes.xyz and https://[::1].');
  assert.equal(links.length,7);
  assert.match(links[0].reasons.join(),/short link/);
  assert.equal(links[1].domain,'x.co.uk');
  assert.match(links[1].reasons.join(),/subdomains/);assert.match(links[1].reasons.join(),/outside/);
  assert.match(links[2].reasons.join(),/mixes writing systems/);assert.match(links[2].reasons.join(),/Punycode/);
  assert.match(links[3].reasons.join(),/IP address/);assert.match(links[4].reasons.join(),/resembles/);
  assert.match(links[5].reasons.join(),/ending/);assert.match(links[6].reasons.join(),/IP address/);
  assert.equal(inspectLinks('docs.leaf.github.io')[0].domain,'leaf.github.io');
  assert.deepEqual(inspectLinks('a@friend.example is an email'),[]);
  assert.equal(inspectLinks('fern.example fern.example').length,2);
});
test('70 distinct scenarios with selectable neutral phrases, valid annotation offsets and fictional hosts',()=>{
  assert.equal(deck.length,70);assert.equal(new Set(deck.map(c=>c.text)).size,70);assert.equal(deck.filter(c=>c.scam).length,35);
  assert.equal(new Set(deck.filter(c=>c.scam).map(c=>c.category)).size,7);
  for(const c of deck){
    assert.ok([1,2,3].includes(c.difficulty));
    assert.equal(c.spans.some(s=>s.type),c.scam);
    assert.ok(c.spans.some(s=>!s.type));assert.ok(c.spans.every(s=>s.end>s.start && (!s.type||flagNames[s.type])));
    assert.equal(c.spans.map(s=>c.text.slice(s.start,s.end)).join(' '),c.text);
    assert.ok(inspectLinks(c.text).every(l=>l.host.endsWith('.example')));
  }
});
test('round mixes labels, adapts, measures misses and retries a selected flag',()=>{
  const r=newRound(null,()=>.41);
  for(let i=0;i<5;i++){
    const c=draw(r);assert.equal(c.difficulty,Math.min(i+1,3));
    const out=answer(r,c.scam,new Set());assert.ok(out.correct);assert.equal(out.missed.length,c.spans.filter(s=>s.type).length);
  }
  assert.equal(new Set(r.history.map(h=>h.card.id)).size,5);
  assert.equal(r.history.filter(h=>h.card.scam).length,3);
  assert.equal(weakest(r)[0][1].caught,0);
  const target=weakest(r)[0][0],again=newRound(target,()=>.2);
  assert.ok(draw(again).spans.some(s=>s.type===target));
  answer(again,true,new Set());const c=draw(again);answer(again,!c.scam,new Set());assert.equal(again.level,1);
});
test('each advice category has a route',()=>{for(const [text,key] of Object.entries({parcel:'delivery',bank:'account',prize:'prize',investment:'investment',mum:'family',job:'job',tax:'tax',hello:'general'}))assert.equal(topic(text),key);});
test('model card contains every reported six-decimal result',()=>{
  const doc=readFileSync(new URL('../ml/REPORT.md',import.meta.url),'utf8');
  const html=modelCard(read('../app/data/metrics.json'));
  for(const s of doc.match(/-?\d+\.\d{6}/g))assert.ok(html.includes('>'+s+'<'),s);
});
