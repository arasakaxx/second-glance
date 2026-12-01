import {highlightBand,missedDrillScam} from './evidence.js';
import {assess,examples} from './check.js';
import {flagNames,flagTips,newRound,draw,answer,weakest} from './drill.js';
import model from './data/model.json';
import metrics from './data/metrics.json';
import {modelCard} from './model-card.js';

const $=s=>document.querySelector(s);
const main=$('#main');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>'<svg class="ico" aria-hidden="true"><use href="#icon-'+name+'"></use></svg>';
const list=items=>'<ul>'+items.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>';
let message='', lastChecked=null, round=null, selected=new Set(), feedback=null, drillStage='intro';
const art='<div class="art" aria-hidden="true"><div class="note back"></div><div class="note front"><i class="inkline"></i><i class="inkline"></i><i class="inkline"></i><i class="inkline"></i></div><div class="lens"><i class="glint"></i></div><i class="spark">✧</i><i class="spark end">✦</i></div>';

function checkPage(){
  main.innerHTML='<section class="hero"><div class="hero-copy"><div class="hero-status">'+icon('lock-keyhole')+' Private, on-device check</div><h1>Take a second look.</h1><p>Check the wording, links and requests in a message before you reply.</p></div>'+art+'</section>'+
  '<div class="workspace"><section class="sheet"><label for="message" class="title">Check a message</label><p class="sub" id="hint">Paste an English text, chat, or short email.</p><div class="fieldwrap"><textarea id="message" maxlength="8000" aria-describedby="hint" placeholder="Paste the message here…"></textarea></div><div class="actions"><button class="primary" id="check-now">'+icon('scan-text')+'Check message</button><span class="count" id="count"></span></div><p class="error" role="alert" id="input-error"></p></section>'+
  '<section class="sheet"><h2>Try an example</h2><p class="sub">Choose a message to see its evidence.</p><div class="examples">'+examples.map(([label,symbol,tone],i)=>'<button class="example" data-example="'+i+'"><span class="square '+tone+'">'+icon(symbol)+'</span>'+label+icon('chevron-right')+'</button>').join('')+'</div></section></div>'+
  '<div id="output"></div><aside class="drill-link"><div class="drill-icon">'+icon('layers-2')+'</div><div><h3>Practise spotting scams</h3><p>Test your eye on five short messages.</p></div><a class="secondary" href="#drill">Start a drill '+icon('chevron-right')+'</a></aside>';
  const input=$('#message');
  input.value=message;
  const count=()=>$('#count').textContent=message.length.toLocaleString('en-US')+' / 8,000';
  count();
  input.oninput=()=>{message=input.value;lastChecked=null;$('#output').replaceChildren();$('#input-error').textContent='';count();};
  function submit(){
    if(!message.trim()){$('#input-error').textContent='Paste a message or choose an example to start.';input.focus();return;}
    lastChecked=message;renderResult(true);
  }
  $('#check-now').onclick=submit;
  input.onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter')submit();};
  document.querySelectorAll('[data-example]').forEach(button=>button.onclick=()=>{
    input.value=message=examples[Number(button.dataset.example)][3];count();$('#input-error').textContent='';submit();
  });
  if(lastChecked!==null)renderResult(false);
}

const legend='<div class="legend"><span class="up">↑ Raises the score</span><span class="down">↓ Lowers the score</span></div>';
function evidence(text,tokens){
  // A Unicode compatibility character can produce multiple normalized words.
  // Combine intersecting source ranges so every original character appears once.
  const spans=[];
  for(const t of tokens){
    const last=spans.at(-1);
    if(last && t.start<last.end){last.end=Math.max(t.end,last.end);last.contribution+=t.contribution;}
    else spans.push({...t});
  }
  let html='',offset=0;
  for(const t of spans){
    const source=esc(text.slice(t.start,t.end)), val=t.contribution;
    html+=esc(text.slice(offset,t.start));
    const band=highlightBand(val);
    if(!band)html+=source;
    else html+='<mark class="'+(val>0?'up':'down')+' '+band+'" title="'+(val>0?'+':'')+val.toPrecision(4)+' log-odds">'+source+'</mark>';
    offset=t.end;
  }
  const baseline=100/(1+Math.exp(-model.bias));
  return '<p class="small baseline">Before reading any words, the model starts at '+baseline.toFixed(2)+'%. Stronger shading means a larger change. Small changes still count and are left unmarked.</p><div class="evidence">'+html+esc(text.slice(offset))+'</div>'+legend;
}
function linksPanel(links){
  if(!links.length)return '<h3>Link inspection</h3><p>No links found.</p>';
  return '<h3>Link inspection</h3><p class="small">Addresses are inspected as text. You can read them here without opening them.</p>'+links.map(l=>'<div class="link-item"><code>'+esc(l.raw)+'</code><p>Registered domain <strong>'+esc(l.domain)+'</strong></p>'+(l.reasons.length?list(l.reasons):'<p>No listed warning signs found. The site could still be unsafe.</p>')+'</div>').join('');
}
function percent(p){return p<.001?'&lt;0.1%':p>.999?'&gt;99.9%':(p*100).toFixed(1)+'%';}
function signalRows(check){
  const {prediction,supported,wording,links,linkWarning,requests}=check;
  const row=(label,status,active,detail='')=>'<div class="signal"><dt>'+label+'</dt><dd><span class="signal-status '+(active?'flagged':'')+'">'+(active?'◆ ':'')+status+'</span>'+detail+'</dd></div>';
  const meter=supported?'<small>Wording model estimate · '+percent(prediction.probability)+'</small><meter min="0" max="1" value="'+prediction.probability+'" aria-label="Wording model estimate"></meter>':'';
  return '<dl class="signals">'+
    row('Wording',supported?(wording?'Model flagged the wording':'Below the model threshold'):'Insufficient English wording',wording,meter)+
    row('Links',linkWarning?'Link warning':links.length?'No listed warning signs':'No links found',linkWarning)+
    row('What it asks you to do',requests.length?'Risky request detected':'No risky request found',requests.length>0)+'</dl>';
}
function requestEvidence(text,requests){
  if(!requests.length)return '';
  // Multiple reasons can cover the same source words. Render their union
  // inline and retain every exact quote and reason in the accessible key.
  const ranges=[];
  for(const {start,end} of requests){
    const last=ranges.at(-1);
    if(last && start<last.end)last.end=Math.max(last.end,end);
    else ranges.push({start,end});
  }
  let offset=0,html='';
  for(const {start,end} of ranges){
    html+=esc(text.slice(offset,start))+'<mark>'+esc(text.slice(start,end))+'</mark>';
    offset=end;
  }
  return '<h3>Requests to check</h3><p class="request-quote">'+html+esc(text.slice(offset))+'</p>'+
    list(requests.map(r=>'“'+text.slice(r.start,r.end)+'” — '+r.reason));
}
function renderResult(focus){
  const text=lastChecked,check=assess(text,model);
  const {prediction,supported,title,count,requests}=check;
  let explanation=supported?'': '<p>The wording model needs recognizable English text.</p>';
  if(supported && !check.wording && /new (?:phone |mobile )?number/i.test(text) && requests.some(r=>r.type==='family'))
    explanation+='<p class="insight">The wording model scored this low. The request rule noticed the change of number.</p>';
  $('#output').innerHTML='<section class="result" id="result" tabindex="-1" aria-label="Check result"><div class="result-head"><p class="small">Message check</p><h2>'+title+'</h2><p>'+count+' of 3 signals raised a concern.</p></div>'+signalRows(check)+explanation+
    '<h3>What to do now</h3>'+list(check.steps)+requestEvidence(text,requests)+linksPanel(check.links)+
    (supported?'<h3>Wording model highlights</h3>'+evidence(text,prediction.tokens):'')+
    '<p class="caveat">This is a second opinion, not proof. A familiar-looking message can still be a scam.</p></section>';
  if(focus){$('#result').focus({preventScroll:true});$('#result').scrollIntoView({block:'start'});}
}
function bubble(card,interactive){
  const phrases=card.spans.map((span,i)=>{
    const phrase=esc(card.text.slice(span.start,span.end));
    return interactive?'<span role="button" tabindex="0" class="choice" aria-pressed="'+selected.has(i)+'" data-part="'+i+'">'+phrase+'</span>':phrase;
  }).join(' ');
  return '<div class="sms"><p class="sender">'+icon('message-circle')+esc(card.sender)+' <time>'+esc(card.time)+'</time></p><div class="bubble">'+phrases+'</div></div>';
}
function recap(round){
  const ranks=weakest(round),score=round.history.filter(r=>r.correct).length;
  const seconds=Math.max(0,Math.round((round.finished-round.started)/1000));
  const elapsed=Math.floor(seconds/60)+'m '+seconds%60+'s';
  const missed=ranks.filter(([,t])=>t.caught<t.seen);
  return '<h2>Round complete</h2><div class="round-stats"><div><strong>'+score+' of 5</strong><span>Decisions correct</span></div><div><strong>'+elapsed+'</strong><span>Time taken</span></div></div>'+
    '<h3>'+(missed.length?'Flags to practise':'You caught every flag')+'</h3>'+
    '<ul class="flag-review">'+(missed.length?missed:ranks).map(([k,t])=>'<li><strong>'+flagNames[k]+'</strong> · '+t.caught+' of '+t.seen+' caught<br>'+esc(flagTips[k])+'</li>').join('')+'</ul>'+
    '<h3>Your five messages</h3><ol class="recap">'+round.history.map(h=>'<li><strong>'+esc(h.card.sender)+'</strong> · '+(h.correct?'Correct':'Missed')+'<p>'+esc(h.card.text)+'</p><small>You chose '+(h.decision?'Scam':'Fine')+' · Answer: '+(h.card.scam?'Scam':'Fine')+'</small></li>').join('')+'</ol>'+
    '<div class="decide"><button class="primary" id="target">Practise '+esc(flagNames[ranks[0][0]].toLowerCase())+'</button><button class="secondary" id="begin">New mixed round</button></div>';
}
function drillPage(focus=false){
  const intro='<div class="page-intro"><h1>Spot the red flags.</h1><p>A short practice round for the messages that catch us off guard.</p></div>';
  let body='';
  if(drillStage==='intro'){
    body='<h2>Five messages, one at a time</h2><p class="sub">About 60–90 seconds. Take longer if you like.</p><ol><li>Tap any phrases that give you pause.</li><li>Decide whether the message is a scam or fine.</li><li>Compare your reasoning with the practice notes and the model.</li></ol><button class="primary" id="begin">Begin round '+icon('chevron-right')+'</button>';
  }else if(drillStage==='done'){
    body=recap(round);
  }else{
    const card=round.current,number=round.history.length+(feedback?0:1);
    body='<div class="topline"><strong>Message '+number+' of 5</strong><span>'+['','Clear cues','Closer look','Subtle cues'][card.difficulty]+'</span></div><div class="segments" aria-hidden="true">'+round.pattern.map((_,i)=>'<i class="'+(i<number?'on':'')+'"></i>').join('')+'</div>';
    if(!feedback){
      body+='<h2>What gives you pause?</h2><p class="sub">Select any suspicious phrases, or leave them all clear.</p>'+bubble(card,true)+'<p><strong>What would you call this message?</strong></p><div class="decide"><button class="primary" id="scam">Scam</button><button class="secondary" id="fine">Fine</button></div>';
    }else{
      const check=assess(card.text,model);
      const notes=spans=>list(spans.map(s=>'“'+card.text.slice(s.start,s.end)+'” — '+flagNames[s.type]+'. '+flagTips[s.type]));
      body+='<h2>'+(feedback.correct?'You read it correctly.':'Take another look.')+'</h2><p class="sub">This practice message is '+(card.scam?'a scam.':'ordinary.')+'</p>'+bubble(card,false);
      if(missedDrillScam(card,check)){
        body+='<aside class="insight drill-miss"><h3>The automatic checks missed this one</h3><p>All three checks were quiet. Practising helps you spot requests they miss. Here’s what a careful reader can notice.</p></aside>';
      }
      if(card.scam){body+='<h3>Caught</h3>'+(feedback.hits.length?notes(feedback.hits):'<p>No annotated flags selected.</p>')+'<h3>Missed</h3>'+(feedback.missed.length?notes(feedback.missed):'<p>You caught every annotated flag.</p>');}
      else body+='<p>This example has no annotated red flags.</p>';
      if(feedback.extra.length)body+='<h3>Also selected</h3>'+list(feedback.extra.map(s=>'“'+card.text.slice(s.start,s.end)+'” has no annotated red flag.'));
      body+='<h3>Message check · '+check.title+'</h3>'+signalRows(check)+requestEvidence(card.text,check.requests)+'<h3>Wording model highlights</h3>'+evidence(card.text,check.prediction.tokens)+'<p class="small">The practice answer comes from the scenario. The model can disagree.</p><div class="decide"><button class="primary" id="next">'+(number===5?'See my score':'Next message')+' '+icon('chevron-right')+'</button></div>';
    }
  }
  main.innerHTML='<div class="reading">'+intro+'<section class="practice" tabindex="-1" aria-label="Practice round">'+body+'</section></div>';
  const begin=target=>{round=newRound(target);drillStage='playing';next();};
  function next(){feedback=null;selected=new Set();draw(round);drillPage(true);}
  if($('#begin'))$('#begin').onclick=()=>begin(null);
  if($('#target'))$('#target').onclick=()=>begin(weakest(round)[0][0]);
  document.querySelectorAll('[data-part]').forEach(button=>{
    const index=Number(button.dataset.part);
    button.onclick=()=>{
      if(selected.has(index))selected.delete(index);else selected.add(index);
      button.setAttribute('aria-pressed',String(selected.has(index)));
    };
    button.onkeydown=event=>{
      if(event.key===' ' || event.key==='Enter'){
        event.preventDefault();
        if(!event.repeat)button.click();
      }
    };
  });
  function decide(value){feedback=answer(round,value,selected);drillPage(true);}
  if($('#scam')){$('#scam').onclick=()=>decide(true);$('#fine').onclick=()=>decide(false);}
  if($('#next'))$('#next').onclick=()=>{if(round.history.length===5){drillStage='done';drillPage(true);}else next();};
  if(focus)$('.practice').focus();
}

function route(focus=false){
  const name=['#drill','#how'].includes(location.hash)?location.hash:'#check';
  document.querySelectorAll('nav a').forEach(a=>{if(a.hash===name)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  if(name==='#check')checkPage();else if(name==='#drill')drillPage();else main.innerHTML=modelCard(metrics);
  document.title=({'#check':'Message check','#drill':'Practice drill','#how':'How it works'}[name])+' · Second Glance';
  if(focus){main.focus({preventScroll:true});window.scrollTo(0,0);}
}
document.querySelector('.skip').onclick=e=>{e.preventDefault();main.focus();};
window.addEventListener('hashchange',()=>route(true));
const preference=matchMedia('(prefers-color-scheme: dark)');
let theme=null;
try{theme=localStorage.getItem('sg-theme');}catch{/* Storage can be disabled. */}
function paintTheme(){
  const dark=theme?theme==='dark':preference.matches;
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('#theme').innerHTML=icon(dark?'sun':'moon');$('#theme').setAttribute('aria-label','Use '+(dark?'light':'dark')+' theme');
}
$('#theme').onclick=()=>{theme=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('sg-theme',theme);}catch{}paintTheme();};
preference.addEventListener('change',paintTheme);
paintTheme();route();
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
    $('#offline-status').textContent='Ready to use offline';
  }).catch(()=>{$('#offline-status').textContent='Offline setup unavailable';});
}
