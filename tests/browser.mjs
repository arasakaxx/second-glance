// Run against the shipped build using a real Chromium. BASE_URL and CDP_URL
// optionally select an existing local server and locally managed test browser.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,symlink,rm,readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {chromium} from 'playwright-core';
import {assess} from '../app/check.js';
import {highlightBand,missedDrillScam} from '../app/evidence.js';
import {deck} from '../app/drill.js';
const require=createRequire(import.meta.url);
const axeSource=await readFile(require.resolve('axe-core/axe.min.js'),'utf8');
const doc=await readFile(new URL('../ml/REPORT.md',import.meta.url),'utf8');
const model=JSON.parse(await readFile(new URL('../app/data/model.json',import.meta.url),'utf8'));
let server,staging,browser;
async function localSite(){
  staging=await mkdtemp(resolve('.qa-site-'));
  await symlink(resolve('dist'),staging+'/second-glance','dir');
  server=spawn('python3',['-u','-m','http.server','0','--bind','127.0.0.1','--directory',staging],{stdio:['ignore','pipe','ignore']});
  const port=await new Promise((accept,reject)=>{
    server.once('error',reject);
    server.once('exit',()=>reject(Error('Python server stopped')));
    server.stdout.on('data',data=>{const m=/port (\d+)/.exec(data);if(m)accept(m[1]);});
  });
  return 'http://127.0.0.1:'+port+'/second-glance/';
}
async function audit(page,screen){
  // Use an isolated CDP world so loading the QA library does not modify CSP.
  const session=await page.context().newCDPSession(page);
  try{
    const {frameTree}=await session.send('Page.getFrameTree');
    const {executionContextId}=await session.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'accessibility-audit'});
    await session.send('Runtime.evaluate',{expression:axeSource,contextId:executionContextId});
    const {result,exceptionDetails}=await session.send('Runtime.evaluate',{contextId:executionContextId,awaitPromise:true,returnByValue:true,
      expression:"axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))"});
    assert.ok(!exceptionDetails,JSON.stringify(exceptionDetails));assert.deepEqual(result.value,[],screen);
  }finally{await session.detach();}
}
try{
  const url=process.env.BASE_URL||await localSite();
  browser=process.env.CDP_URL?await chromium.connectOverCDP(process.env.CDP_URL):await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
  await mkdir('screenshots',{recursive:true});
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
    const name=viewport.width===390?'mobile':'desktop';
    const ctx=await browser.newContext({viewport,colorScheme:'light',reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
    try{
      const page=await ctx.newPage();
      const errors=[],requests=[];
      ctx.on('request',r=>requests.push(r.url()));
      page.on('pageerror',e=>errors.push(String(e)));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      await page.goto(url,{waitUntil:'networkidle'});
      await page.getByText('Ready to use offline',{exact:true}).waitFor();
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
      await page.evaluate(()=>document.fonts.ready);
      assert.ok(requests.every(u=>u.startsWith(url)),'External request at first load');
      requests.length=0;
      await page.screenshot({path:'screenshots/check-'+name+'.png'});
      await audit(page,'light check');
      const pick=name=>page.getByRole('button',{name,exact:true}).click();
      const checkTitle=async (name,title)=>{
        await pick(name);
        assert.equal(await page.locator('#result h2').textContent(),title);
        assert.deepEqual(await page.locator('#result .signals dt').allTextContents(),['Wording','Links','What it asks you to do']);
        assert.equal(await page.locator('#result meter').count(),1);
      };
      await checkTitle('Delivery fee','Likely scam');
      assert.ok(await page.locator('.request-quote mark').count()>0);
      await page.screenshot({path:'screenshots/result-'+name+'.png'});
      const text=await page.locator('#message').inputValue();
      const tokens=assess(text,model).prediction.tokens;
      const marked=tokens.filter(t=>highlightBand(t.contribution));
      assert.ok(marked.length<tokens.length/2);
      assert.deepEqual(await page.locator('.evidence mark').allTextContents(),marked.map(t=>text.slice(t.start,t.end)));
      assert.match(await page.locator('.baseline').innerText(),new RegExp((100/(1+Math.exp(-model.bias))).toFixed(2)+'%'));
      const shades=await page.locator('.evidence mark.up').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundColor));
      assert.ok(new Set(shades).size>=2,'Different positive contributions have different shading');
      await page.locator('.baseline').evaluate(el=>el.previousElementSibling.scrollIntoView({block:'start'}));
      await page.screenshot({path:'screenshots/wording-'+name+'.png'});
      await checkTitle('Account lock','Likely scam');
      await checkTitle('Family number','Worth a second look');
      assert.match(await page.locator('.insight').innerText(),/scored this low/);
      await checkTitle('Appointment','Looks ordinary');
      await checkTitle('Everyday text','Looks ordinary');
      await checkTitle('Prize draw','Likely scam');
      assert.equal(await page.locator('#result h2').textContent(),'Likely scam');
      assert.equal(await page.locator('.evidence').textContent(),await page.locator('#message').inputValue());
      assert.ok(await page.locator('.evidence mark').count()>0);
      assert.match(await page.locator('.link-item').innerText(),/short link/);
      await page.getByRole('button',{name:'Use dark theme'}).click();
      await audit(page,'dark result');
      const pasted='Meet me by the garden at six. Here are my notes: mossparcel.example and https://127.0.0.1.';
      await page.evaluate(s=>navigator.clipboard.writeText(s),pasted);
      await page.locator('#message').focus();
      const modifier=await page.evaluate(()=>/Mac/i.test(navigator.platform)?'Meta':'Control');
      await page.locator('#message').press(modifier+'+a');
      await page.locator('#message').press(modifier+'+v');
      assert.equal(await page.locator('#message').inputValue(),pasted);
      await page.getByRole('button',{name:'Check message',exact:true}).click();
      assert.equal(await page.locator('.evidence').textContent(),pasted);
      assert.equal(await page.locator('.link-item').count(),2);
      await page.getByRole('link',{name:'Drill',exact:true}).click();
      // Reproduce a mixed round containing a real automatic miss.
      await page.evaluate(()=>{let state=3; Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);});
      await page.getByRole('button',{name:'Begin round'}).click();
      let capturedScam=false, sawMiss=false;
      for(let i=1;i<=5;i++){
        const phrases=await page.locator('.choice').allTextContents();
        const card=deck.find(c=>c.text===phrases.join(' '));assert.ok(card);
        if(i===1)await audit(page,'dark drill');
        if(i>1)assert.equal(card.difficulty,Math.min(i,3));
        const flag=card.spans.findIndex(span=>span.type);
        const choice=page.locator('.choice').nth(Math.max(0,flag));
        await choice.focus();
        await choice.press('Space');
        assert.equal(await choice.getAttribute('aria-pressed'),'true');
        assert.match(await page.locator('.sender').innerText(),/\d\d:\d\d/);
        if(card.scam && !capturedScam){
          await page.locator('.page-intro').evaluate(el=>el.scrollIntoView({block:'start'}));
          await page.screenshot({path:'screenshots/drill-'+name+'.png'});
          capturedScam=true;
        }
        await page.getByRole('button',{name:card.scam?'Scam':'Fine',exact:true}).click();
        await page.getByText('You read it correctly.').waitFor();
        assert.equal(await page.locator('.evidence').textContent(),card.text);
        assert.equal(await page.locator('.signals dt').count(),3);
        const missed=missedDrillScam(card,assess(card.text,model));
        assert.equal(await page.locator('.drill-miss').count(),Number(missed));
        if(missed){
          sawMiss=true;
          assert.match(await page.locator('.drill-miss').innerText(),/automatic checks missed this one/);
          for(const clue of card.spans.filter(span=>span.type))
            assert.ok(await page.locator('.practice li').filter({hasText:card.text.slice(clue.start,clue.end)}).count()>0);
          await page.locator('.drill-miss').evaluate(el=>el.scrollIntoView({block:'start'}));
          await page.screenshot({path:'screenshots/missed-drill-'+name+'.png'});
        }
        if(i===1)await audit(page,'drill feedback');
        await page.getByRole('button',{name:i===5?'See my score':'Next message'}).click();
      }
      assert.ok(sawMiss,'Reveal for a missed scam was exercised');
      await page.getByText('5 of 5',{exact:true}).waitFor();
      assert.equal(await page.locator('.recap li').count(),5);
      assert.match(await page.locator('.round-stats').innerText(),/\dm \d+s/);
      assert.ok(await page.locator('.flag-review li').count()>0);
      await audit(page,'round recap');
      await page.getByRole('button',{name:/^Practise /}).click();
      await page.getByText('Message 1 of 5').waitFor();
      await page.getByRole('link',{name:'How it works'}).click();
      await page.locator('summary').click();
      const tables=await page.locator('table tr').allTextContents();
      // Compare complete rows in order, including every robustness and calibration bin.
      for(const line of doc.split('\n').filter(l=>l.startsWith('| ')&&(/\d\.\d{6}/.test(l)||l.includes('held-out |')||l.includes('(development) |')))){
        const values=line.slice(1,-1).split('|').map(x=>x.trim());
        assert.ok(tables.includes(values.join('')),values.join(' | '));
      }
      await audit(page,'dark model card');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Page overflows');
      assert.deepEqual(requests,[],'New requests during check, drill, theme or model card');
      await ctx.setOffline(true);
      const response=await page.reload({waitUntil:'load'});assert.ok(response.fromServiceWorker());
      await page.getByRole('link',{name:'Check',exact:true}).click();
      await page.getByRole('button',{name:'Everyday text'}).click();
      assert.equal(await page.locator('#result h2').textContent(),'Looks ordinary');
      await page.getByRole('link',{name:'Drill',exact:true}).click();
      await page.getByRole('button',{name:'Begin round'}).click();
      assert.ok(await page.locator('.choice').count()>1);
      assert.deepEqual(errors,[]);
      console.log(name,viewport.width+'×'+viewport.height,'passed: real paste, check, drill, targeted retry, report tables, accessibility, zero post-load requests, offline reload, no console errors.');
    }finally{await ctx.close();}
  }
}finally{
  if(browser)await browser.close();
  server?.kill();
  if(staging)await rm(staging,{recursive:true,force:true});
}
