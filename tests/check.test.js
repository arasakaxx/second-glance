import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assess,detectRequests,examples,headline} from '../app/check.js';
import {inspectLinks} from '../app/links.js';
const model=JSON.parse(readFileSync(new URL('../app/data/model.json',import.meta.url)));
const ordinary='Looks ordinary', look='Worth a second look', scam='Likely scam';
test('each signal casts one vote and half is the inclusive wording threshold',()=>{
  for(const w of [false,true]) for(const l of [false,true]) for(const r of [false,true]){
    assert.equal(headline(w,l,r),[ordinary,look,scam,scam][+w + +l + +r]);
  }
  assert.equal(assess('hi',{bias:1,features:{'w/hi':[1,-1]}}).title,look);
});
const expected=[scam,scam,scam,look,ordinary,ordinary];
for(const [i,[label,,,text]] of examples.entries()){
  test('one-tap example: '+label,()=>{
    const result=assess(text,model);
    assert.equal(result.title,expected[i]);
    if(i===3){assert.ok(!result.wording);assert.match(result.steps.join(),/relative/);assert.ok(result.requests.some(r=>r.type==='family'));}
  });
}
for(const [text,title] of [
  ['Hey, are we still on for lunch tomorrow at 12? I can pick you up if you want',ordinary],
  ['USPS: Your package could not be delivered due to an incomplete address. Update your details within 24 hours: https://usps-redelivery.top/track',scam],
  ['Your Netflix payment was declined. To avoid suspension, verify your billing info now at netfIix-billing.com/login',scam],
  ['E-ZPass: You have an unpaid toll of $4.35. Pay now to avoid a late fee of $50: http://ezpass-toll.info/pay',scam],
  ['Congratulations! You have won a $1000 Walmart gift card. Click here to claim your prize now: bit.ly/3xYz',scam]
]) test('review regression: '+text.slice(0,17),()=>assert.equal(assess(text,model).title,title));
test('ordinary OTP and appointment have no risky request',()=>{
  const result=assess('Your verification code is 482913. Do not share this code with anyone.',model);
  assert.notEqual(result.title,scam);assert.deepEqual(result.requests,[]);assert.equal(result.steps.length,1);
  assert.deepEqual(detectRequests(examples[4][3]),[]);
});
test('request cues return original source spans, even after emoji',()=>{
  for(const [cue,type] of [
    ['Pay the delivery fee','payment'],['Send money','payment'],['Buy gift cards','payment'],['purchase crypto','payment'],
    ['send me the code','details'],['share your password','details'],['text your PIN','details'],['provide your card details','details'],
    ['pay by noon','pressure'],['avoid suspension','pressure'],['keep it secret','secrecy'],['this is my new number','family'],
    ['This is your boss','boss'],['move this conversation to Telegram','move']
  ]){
    const text='🫖 '+cue+' please.',hits=detectRequests(text);
    assert.ok(hits.some(h=>h.type===type && text.slice(h.start,h.end)===cue),cue);
  }
  for(const verb of ['verify','unlock','confirm','claim'])
    assert.ok(detectRequests('Please '+verb+' here: leaf.example').some(r=>r.type==='link'));
  assert.ok(detectRequests('Follow this link to unlock your card').some(r=>r.type==='link'));
  assert.deepEqual(detectRequests("Never share your PIN. Don't send money."),[]);
});
test('numbers, prices, times and versions cannot be coerced into links',()=>{
  assert.deepEqual(inspectLinks('$4.35 $250.00 3.30pm 3.1415 1.2.3 v1.2.3.4 version 1.2.3.4 1.2.3.999 http://123.99 http://001.2.3.4'),[]);
  assert.match(inspectLinks('12.3.40.255')[0].reasons.join(),/IP address/);
});
test('confusables, extra words and single edits in registrable labels',()=>{
  for(const host of ['netfIix-billing.com','paypa1-secure.com','rnicrosoft-login.net','arnazon.co','usps-redelivery.top','ezpass-toll.info','netfliix-verify.co.uk','netflx-help.net','micros0ft.com','dropboxupdate.net','vvalmart-help.com']){
    assert.match(inspectLinks(host)[0].reasons.join(),/resembles/,host);
  }
  for(const host of ['netflix.com','help.netflix.com','usps.com','updates.microsoft.com'])assert.deepEqual(inspectLinks(host)[0].reasons,[],host);
});

function expectSpan(text,type,phrase){
  const hits=detectRequests(text);
  assert.ok(hits.some(h=>h.type===type && text.slice(h.start,h.end).includes(phrase)),text+' → '+JSON.stringify(hits));
}
test('payment verbs combine with varied currencies, recipients and named obligations',()=>{
  for(const [text,phrase] of [
    ['Would you send the €8 processing tax separately?','€8 processing tax'],
    ['Please settle your overdue parking fine','parking fine'],
    ['Could you pay her 45 pounds today?','45 pounds'],
    ['Wire us the housing deposit please','housing deposit'],
    ['Transfer USD 120 to the new payee','USD 120'],
    ['Top up the phone balance before five','balance'],
    ['Can you cover my cab fare?','fare'],
    ['Please send the £1.50 handling charge','£1.50 handling charge']
  ]) expectSpan(text,'payment',phrase);
});
test('an outstanding sum can precede or follow the status and needs a contact route',()=>{
  for(const line of ['Your €32 balance remains overdue','An unpaid parking charge remains','The repair fee is outstanding','Amount overdue: £37.25']){
    for(const contact of ['Ring +44 (20) 7946 0123','View oak.example/notice'])
      assert.ok(detectRequests(line+'. '+contact).some(r=>r.type==='payment'));
    assert.deepEqual(detectRequests(line+'. See the enclosed letter.'),[]);
  }
  assert.deepEqual(detectRequests('The fee is no longer outstanding. Call 020 7946 0123.'),[]);
});
test('credential, document and remote access requests return the sensitive phrase',()=>{
  for(const [text,phrase] of [
    ['Please forward the last order email with your debit card details visible','card details'],
    ['Can you email a photo of your licence?','photo of your licence'],
    ['Could you attach a scan of both identity documents?','identity documents'],
    ['Send a picture of the back of your card','your card'],
    ['Reply with the one-time passcode','passcode'],
    ['Please include the PIN in your reply','PIN'],
    ['Tell us your portal password','password'],
    ['Enable remote access on the desktop','remote access'],
    ['Could you let me control your computer?','control your computer']
  ]) expectSpan(text,'details',phrase);
  for(const line of ['Never send a photo of your passport.','Do not grant remote access.','Please send the receipt without the card details.','We will pay the deposit.','Send the receipt for the fare.'])
    assert.deepEqual(detectRequests(line),[],line);
});
test('impersonation and a money ask highlight two spans within one request vote',()=>{
  for(const [line,type,opener,ask] of [
    ["Dad it's me, my phone broke so I'm using a friend's. Could you send £400?",'family',"Dad it's me",'send £400'],
    ["It's your friend Nell. I'm on a borrowed mobile. Please transfer the rent money.",'family','borrowed mobile','transfer the rent money'],
    ["This is your manager. I'm on a spare handset. Can you pay the booking charge?",'boss','your manager','pay the booking charge']
  ]){
    expectSpan(line,type,opener);expectSpan(line,'payment',ask);
    const result=assess(line,model);
    assert.equal(result.count,Number(result.wording)+1);
  }
});
test('service words are inspected at the public suffix boundary',()=>{
  for(const host of ['marsh-parcels-help.com','billing-fir.co.uk','fern-update.org','parcelhelp.net','secure-account.github.io']){
    assert.match(inspectLinks(host)[0].reasons.join(),/service words/,host);
  }
  for(const host of ['bluebell.com','support.bluebell.co.uk','billing.blue-bell.com','parcel.com','helpful.org','updates.pinegrove.com']){
    assert.deepEqual(inspectLinks(host)[0].reasons,[],host);
  }
  assert.equal(assess('Your £2.70 charge is outstanding. Settle it here: fern-delivery-help.co.uk',model).title,scam);
});
test('zero votes always lead to one calm line regardless of topic',()=>{
  for(const line of ['Can you pick up milk on your way home? Also mum says dinner is at 7','Dad left the parcel beside the kettle.','My job is near the park. See you at lunch.','Your verification code is 482913. Do not share this code with anyone.']){
    const result=assess(line,model);
    assert.equal(result.count,0,line);
    assert.deepEqual(result.steps,['Nothing stood out. If anything feels off, check with the sender another way.']);
  }
});

test('absolute highlight bands are symmetric and independent of the largest word',async()=>{
  const {highlightBand}=await import('../app/evidence.js');
  for(const sign of [1,-1]){
    for(const [value,band] of [[0,''],[.001,''],[.39,''],[.4,'light'],[.79,'light'],[.8,'medium'],[1.59,'medium'],[1.6,'strong'],[5,'strong']])
      assert.equal(highlightBand(sign*value),band);
  }
});
test('development coverage, miss disclosure and measured per-label totals',async()=>{
  const {deck}=await import('../app/drill.js');
  const {missedDrillScam}=await import('../app/evidence.js');
  const {headlines}=JSON.parse(readFileSync(new URL('../app/data/metrics.json',import.meta.url)));
  const counts=[Array(headlines.outcomes.length).fill(0),Array(headlines.outcomes.length).fill(0)];
  let misses=0;
  for(const card of deck){
    const check=assess(card.text,model);
    counts[+card.scam][headlines.outcomes.indexOf(check.title)]++;
    assert.equal(missedDrillScam(card,check),card.scam && check.title===ordinary);
    if(missedDrillScam(card,check))misses++;
  }
  assert.ok(counts[1][0]+counts[1][1]>=.90*deck.filter(c=>c.scam).length);
  assert.equal(counts[0][0],0);
  assert.equal(misses,headlines.drillMisses);
  assert.deepEqual(headlines.rows.slice(0,2).map(r=>r.counts),[counts[1],counts[0]]);
});
