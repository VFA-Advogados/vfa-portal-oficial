import {chromium, firefox, webkit, devices} from 'playwright';
import {AxeBuilder} from '@axe-core/playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
const base='https://www.vfaadvogados.com.br';
const dir='qa-results';
await fs.mkdir(dir,{recursive:true});
const cases=[
 ['chromium-desktop',chromium,{viewport:{width:1440,height:900}}],
 ['firefox-desktop',firefox,{viewport:{width:1440,height:900}}],
 ['webkit-desktop',webkit,{viewport:{width:1440,height:900}}],
 ['ios-375',webkit,{...devices['iPhone 13 mini'],viewport:{width:375,height:812}}],
 ['ios-390',webkit,{...devices['iPhone 13'],viewport:{width:390,height:844}}],
 ['android-430',chromium,{...devices['Pixel 7'],viewport:{width:430,height:932}}],
 ['mobile-320',chromium,{viewport:{width:320,height:640},isMobile:true,hasTouch:true}]
];
const pages=['/','/memorial/paul-henry-bueno-fort.html','/equipe/andre-fort.html','/equipe/vania-fort.html','/defesa-lei-maria-da-penha.html'];
const report={date:new Date().toISOString(),base,method:'Synthetic live-browser measurements; mobile devices emulated; not field data',cases:[],links:[]};
const safe=s=>s.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'home';
for(const [name,engine,options] of cases){
 let browser;
 try{
 browser=await engine.launch({headless:true});
 const context=await browser.newContext({...options,locale:'pt-BR',reducedMotion:'reduce'});
 for(const route of pages){
 const page=await context.newPage();const record={name,route,checks:{},errors:[]};
 page.on('pageerror',e=>record.errors.push(String(e)));
 try{
 await page.addInitScript(()=>{window.__vfaPerf={lcp:null,cls:0};let session=0,start=0,last=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__vfaPerf.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})}catch{}try{new PerformanceObserver(l=>{for(const e of l.getEntries()){if(e.hadRecentInput)continue;if(e.startTime-last>1000||e.startTime-start>5000){session=0;start=e.startTime}session+=e.value;last=e.startTime;window.__vfaPerf.cls=Math.max(window.__vfaPerf.cls,session)}}).observe({type:'layout-shift',buffered:true})}catch{window.__vfaPerf.cls=null}});
 const response=await page.goto(base+route+'?qa='+Date.now(),{waitUntil:'load',timeout:45000});
 record.status=response?.status();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(1000);
 record.metrics=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {ttfb:n?.responseStart,lcp:window.__vfaPerf.lcp,cls:window.__vfaPerf.cls,domContentLoaded:n?.domContentLoadedEventEnd,load:n?.loadEventEnd,transferBytes:n?.transferSize}});
 record.checks.http=record.status===200;
 record.checks.noHorizontalOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
 record.checks.logoLoaded=await page.locator('header img').first().evaluate(img=>img.complete&&img.naturalWidth>0).catch(()=>false);
 await page.screenshot({path:path.join(dir,name+'-'+safe(route)+'.png'),animations:'disabled',fullPage:false});
 const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
 record.accessibility=a11y.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>n.target)}));
 if(route==='/'){
 record.checks.questions=await page.locator('#elite-scenario optgroup option').count()===232;
 record.checks.areas=await page.locator('#elite-scenario optgroup').count()===21;
 record.checks.firstArea=await page.locator('#elite-scenario optgroup').first().getAttribute('label')==='LEI MARIA DA PENHA';
 record.checks.catalogCount=await page.locator('#catalog article[data-area]:visible').count()===21;
 await page.locator('#elite-scenario-search').fill('medda protetiva');
 record.checks.fuzzySearch=await page.locator('#elite-search-results .vfa-search-hit').count()>0;
 await page.screenshot({path:path.join(dir,name+'-search.png'),animations:'disabled'});
 const hit=page.locator('#elite-search-results .vfa-search-hit').first();
 if(await hit.count()){await hit.click();record.checks.selected=await page.locator('#elite-scenario-result').innerText().then(t=>t.trim().length>0)}
 await page.locator('#elite-search-clear').click();
 record.checks.clearSearch=await page.locator('#elite-scenario optgroup option').count()===232;
 }
 record.checks.noJSExceptions=record.errors.length===0;
 }catch(e){record.errors.push(String(e));record.checks.execution=false}
 report.cases.push(record);await page.close();
 }
 await context.close();
 }catch(e){report.cases.push({name,errors:[String(e)],checks:{execution:false}})}
 finally{await browser?.close()}
}
try{
 const xml=await (await fetch(base+'/sitemap.xml')).text();
 const urls=[...new Set([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname).concat(pages,['/andre/','/vania/']))];
 for(const route of urls){try{const r=await fetch(base+route,{redirect:'follow',signal:AbortSignal.timeout(15000)});report.links.push({route,status:r.status,final:r.url,ok:r.ok});await r.body?.cancel()}catch(e){report.links.push({route,ok:false,error:String(e)})}}
}catch(e){report.links.push({ok:false,error:String(e)})}
await fs.writeFile(path.join(dir,'browser-report.json'),JSON.stringify(report,null,2));
const lines=report.cases.map(c=>JSON.stringify({name:c.name,route:c.route,metrics:c.metrics,checks:c.checks,a11y:c.accessibility?.length,errors:c.errors}));console.log(lines.join('\n'));console.log('LINKS',JSON.stringify(report.links));
const fail=report.cases.some(c=>Object.values(c.checks).includes(false)||c.errors?.length)||report.links.some(l=>!l.ok);
if(fail)process.exitCode=1;
