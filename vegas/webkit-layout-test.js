/* WebKit iPhone check: the action panel stays below the log and fully on screen. */
'use strict';
var fs=require('fs');
var path=require('path');
var http=require('http');

function loadPlaywright(){
  try{ return require('playwright'); }catch(e){}
  try{ return require('/tmp/gdr-webkit/node_modules/playwright'); }catch(e2){}
  return null;
}

function serve(root){
  return new Promise(function(resolve, reject){
    var server=http.createServer(function(req, res){
      var url=decodeURIComponent((req.url||'/').split('?')[0]);
      if(url.endsWith('/')) url+='index.html';
      var file=path.normalize(path.join(root, url));
      if(file.indexOf(root)!==0){ res.writeHead(403); res.end(); return; }
      fs.readFile(file, function(err, data){
        if(err){ res.writeHead(404); res.end('missing'); return; }
        var ext=path.extname(file);
        var type=ext==='.html'?'text/html':ext==='.js'?'text/javascript':ext==='.webmanifest'?'application/manifest+json':'application/octet-stream';
        res.writeHead(200, {'Content-Type':type});
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', function(){
      resolve({server:server, port:server.address().port});
    });
    server.on('error', reject);
  });
}

async function panelState(page){
  return page.evaluate(function(){
    var controls=document.getElementById('controls');
    var prompt=document.getElementById('prompt');
    var ticker=document.getElementById('ticker');
    if(!controls || !prompt) return {skip:true};
    var rows=controls.querySelectorAll('.quick, .acts, .custom').length;
    var pr=prompt.getBoundingClientRect();
    var tr=ticker.getBoundingClientRect();
    var cr=controls.getBoundingClientRect();
    var safe=0;
    var probe=document.createElement('div');
    probe.style.cssText='position:absolute;padding-bottom:env(safe-area-inset-bottom);';
    document.body.appendChild(probe);
    safe=parseFloat(getComputedStyle(probe).paddingBottom)||0;
    probe.remove();
    var nodes=[].slice.call(controls.querySelectorAll('button, input'));
    var problems=[];
    if(cr.top+0.5 < pr.bottom) problems.push('panel top '+Math.round(cr.top)+' above status bottom '+Math.round(pr.bottom));
    if(pr.top+0.5 < tr.bottom) problems.push('status overlaps log');
    var lastBottom=0;
    nodes.forEach(function(el){
      var r=el.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      lastBottom=Math.max(lastBottom, r.bottom);
      if(r.top<0 || r.bottom>window.innerHeight+1 || r.left<0 || r.right>window.innerWidth+1) problems.push('button outside viewport');
      var pts=[[r.left+r.width/2, r.top+r.height/2],[r.left+8, r.top+8],[r.right-8, r.top+8],[r.left+8, r.bottom-8],[r.right-8, r.bottom-8]];
      pts.forEach(function(pt){
        var hit=document.elementFromPoint(pt[0], pt[1]);
        if(!hit || (hit!==el && !el.contains(hit))) problems.push('button obstructed');
      });
    });
    var gap=window.innerHeight-lastBottom;
    if(nodes.length && gap>24+safe+1) problems.push('bottom gap '+Math.round(gap));
    var quick=controls.querySelector('.quick');
    return {
      rows:rows,
      facing:/to call/.test(prompt.textContent||''),
      squeeze:!!(quick && /3-bet|Squeeze/.test(quick.textContent||'')),
      problem:problems[0]||'',
      gap:Math.round(gap)
    };
  });
}

async function step(page){
  await page.evaluate(function(){
    var cont=document.getElementById('btnContinue');
    if(cont){ cont.click(); return; }
    var next=document.getElementById('btnNext');
    if(next){ next.click(); return; }
    var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
    var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
    if(call){ call.click(); return; }
    var any=buttons.filter(function(b){ return !b.disabled; })[0];
    if(any) any.click();
  });
}

async function runCase(browser, base, spec){
  var context=await browser.newContext({
    viewport:{width:spec.width, height:spec.height},
    deviceScaleFactor:2,
    isMobile:true,
    hasTouch:true,
    reducedMotion:'reduce',
    userAgent:spec.userAgent
  });
  if(spec.standalone){
    await context.addInitScript(function(){
      Object.defineProperty(navigator, 'standalone', {configurable:true, get:function(){ return true; }});
    });
  }
  var page=await context.newPage();
  await page.goto(base+'/vegas/', {waitUntil:'networkidle'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle'});
  await page.click('#btnStart');
  await page.waitForSelector('#tableWrap .seat');
  var seen={3:false, 4:false, 5:false};
  var raiseShot=false;
  var guard=0;
  var problem='';
  while(guard++<140){
    await page.waitForTimeout(40);
    var st=await panelState(page);
    if(st.skip){ await step(page); continue; }
    if(st.problem){ problem=spec.name+' '+spec.width+'x'+spec.height+' '+st.problem; break; }
    if(st.rows===3 || st.rows===4 || st.rows===5) seen[st.rows]=true;
    if(!raiseShot && st.facing && st.squeeze && spec.shot){
      await page.screenshot({path:spec.shot});
      raiseShot=true;
    }
    if(seen[3] && seen[4] && seen[5] && raiseShot) break;
    var playing=await page.evaluate(function(){ return !document.getElementById('play').classList.contains('hidden'); });
    if(!playing){
      await page.goto(base+'/vegas/', {waitUntil:'networkidle'});
      await page.evaluate(function(){ localStorage.clear(); });
      await page.reload({waitUntil:'networkidle'});
      await page.click('#btnStart');
      await page.waitForSelector('#tableWrap .seat');
      continue;
    }
    await step(page);
  }
  await context.close();
  if(problem) return problem;
  if(!seen[3] || !seen[4] || !seen[5]) return spec.name+' missing panel rows '+JSON.stringify(seen);
  if(spec.shot && !raiseShot) return spec.name+' never showed a preflop raise panel';
  return '';
}

async function runFitCase(browser, base, width, height, shotDir){
  var context=await browser.newContext({viewport:{width:width, height:height}, deviceScaleFactor:2, isMobile:true, hasTouch:true});
  var page=await context.newPage();
  await page.goto(base+'/vegas/', {waitUntil:'networkidle'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle'});
  await page.click('#btnStart');
  await page.waitForSelector('#tableWrap .seat');
  var result=await page.evaluate(function(){
    var banner='Dave, Tasha and Luis split the main pot · Dave wins the side pot · Full house, queens full of nines';
    var pot=document.getElementById('potBox');
    pot.className='result';
    pot.textContent=banner;
    var controls=document.getElementById('controls');
    controls.classList.add('idle');
    controls.innerHTML='<div class="showsum"><div class="winline">'+banner+'</div><div>Pot $1,925 · rake $5 · drop $2</div><div>Dave · A♠ K♠ · Full house, queens full of nines</div><div>Tasha · Q♥ Q♦ · Full house, queens full of nines</div><div>Luis · 9♣ 9♦ · Full house, nines full of queens</div></div><button type="button" class="abtn next" id="btnContinue">Continue</button>';
    if(window.__fitVegasResults) window.__fitVegasResults();
    if(window.__clearVegasResult) window.__clearVegasResult();
    var cards=[].slice.call(document.querySelectorAll('.seat.hero .hole .card'));
    var potBox=pot.getBoundingClientRect();
    var ci;
    for(ci=0;ci<cards.length;ci++){
      var cr=cards[ci].getBoundingClientRect();
      if(cr.height>1 && cr.top<potBox.bottom+5) return 'hero cards crowd the result banner';
    }
    var plates=[].slice.call(document.querySelectorAll('#tableWrap .seat .plate, #tableWrap .seat .hole .card'));
    var pi, pj;
    for(pi=0;pi<plates.length;pi++){
      var pr=plates[pi].getBoundingClientRect();
      if(pr.width<1 || pr.height<1) continue;
      if(plates[pi].closest('.seat.hero')) continue;
      if(pr.left<potBox.right+4 && potBox.left<pr.right+4 && pr.top<potBox.bottom+4 && potBox.top<pr.bottom+4) return 'result banner crowds a seat';
    }
    var plateNodes=[].slice.call(document.querySelectorAll('#tableWrap .seat .plate'));
    for(pi=0;pi<plateNodes.length;pi++) for(pj=pi+1;pj<plateNodes.length;pj++){
      var a=plateNodes[pi].getBoundingClientRect(), b=plateNodes[pj].getBoundingClientRect();
      if(a.left<b.right-1 && b.left<a.right-1 && a.top<b.bottom-1 && b.top<a.bottom-1) return 'seat plates overlap';
    }
    function bad(el, label){
      if(!el) return label+' missing';
      var size=parseFloat(getComputedStyle(el).fontSize)||0;
      if(size<11) return label+' font '+size;
      if(el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1) return label+' overflow';
      var kids=el.querySelectorAll('div'), i;
      for(i=0;i<kids.length;i++){
        if(kids[i].scrollWidth>kids[i].clientWidth+1) return label+' line overflow';
      }
      var box=el.getBoundingClientRect();
      var pad=getComputedStyle(el);
      if(box.width<8 || box.height<8) return label+' collapsed';
      if(parseFloat(pad.paddingLeft)<4 || parseFloat(pad.paddingRight)<4) return label+' padding';
      return '';
    }
    return bad(pot, 'banner') || bad(controls.querySelector('.showsum'), 'summary');
  });
    if(shotDir && width===390){
      await page.evaluate(function(){
        document.querySelectorAll('#tableWrap .chip, #tableWrap .dbtn, #tableWrap .tag').forEach(function(el){ el.style.visibility='hidden'; });
      });
      await page.screenshot({path:require('path').join(shotDir, 'webkit_split_pot_390x664.png')});
    }
  await context.close();
  return result ? width+'x'+height+' '+result : '';
}

async function runNavCase(browser, base){
  var context=await browser.newContext({viewport:{width:390, height:664}, deviceScaleFactor:2, isMobile:true, hasTouch:true});
  var page=await context.newPage();
  page.on('dialog', function(dialog){ dialog.accept(); });
  await page.goto(base+'/vegas/', {waitUntil:'networkidle'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle'});
  await page.fill('#hands', '8');
  await page.click('#btnStart');
  await page.waitForSelector('#tableWrap .seat');
  var guard=0;
  while(guard++<220){
    var done=await page.evaluate(function(){ return !document.getElementById('endScreen').classList.contains('hidden'); });
    if(done) break;
    await page.evaluate(function(){
      var cont=document.getElementById('btnContinue');
      if(cont){ cont.click(); return; }
      var next=document.getElementById('btnNext');
      if(next){ next.click(); return; }
      var rebuy=document.getElementById('btnCashOut');
      if(rebuy){ rebuy.click(); return; }
      var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
      var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
      if(call){ call.click(); return; }
      var any=buttons.filter(function(b){ return !b.disabled; })[0];
      if(any) any.click();
    });
    await page.waitForTimeout(20);
  }
  var end=await page.evaluate(function(){
    var links=[].slice.call(document.querySelectorAll('#endScreen a, #rebuyScreen a')).map(function(a){ return a.getAttribute('href')||''; });
    return {
      end:!document.getElementById('endScreen').classList.contains('hidden'),
      links:links,
      home:!!document.getElementById('btnVegasHome'),
      neu:!!document.getElementById('btnNew')
    };
  });
  if(!end.end) { await context.close(); return 'session never reached the summary'; }
  if(!end.home || !end.neu) { await context.close(); return 'summary missing home or new session'; }
  if(end.links.some(function(href){ return href==='/' || href==='../' || href.indexOf('index.html')>=0 || href.indexOf('/gdr-poker/')===0; })){
    await context.close();
    return 'summary link leaves Vegas: '+end.links.join(',');
  }
  await page.click('#btnVegasHome');
  await page.waitForSelector('#btnStart');
  var url=page.url();
  var setup=await page.evaluate(function(){
    return !document.getElementById('start').classList.contains('hidden') && !!document.getElementById('stakes') && !!document.getElementById('room');
  });
  await context.close();
  if(!/\/vegas\/?$|\/vegas\/index\.html$/.test(url)) return 'home landed on '+url;
  if(!setup) return 'home did not show Vegas setup';
  return '';
}

async function runTapCase(browser, base){
  var context=await browser.newContext({viewport:{width:390, height:664}, deviceScaleFactor:2, isMobile:true, hasTouch:true});
  var page=await context.newPage();
  page.on('dialog', function(dialog){ dialog.accept(); });
  await page.goto(base+'/vegas/', {waitUntil:'networkidle'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle'});
  await page.fill('#hands', '8');
  await page.tap('#btnStart');
  await page.waitForSelector('#tableWrap .seat');
  var guard=0, sawNext=false;
  while(guard++<400){
    var st=await page.evaluate(function(){
      var meta=(document.getElementById('meta')||{}).innerText||'';
      return {
        next:!!document.getElementById('btnNext'),
        cont:!!document.getElementById('btnContinue'),
        hand:meta,
        rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden'),
        end:!document.getElementById('endScreen').classList.contains('hidden')
      };
    });
    if(st.next){
      var before=st.hand;
      await page.tap('#btnNext');
      await page.waitForTimeout(250);
      var after=await page.evaluate(function(){
        var meta=(document.getElementById('meta')||{}).innerText||'';
        return {
          next:!!document.getElementById('btnNext'),
          cont:!!document.getElementById('btnContinue'),
          hand:meta,
          rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden'),
          end:!document.getElementById('endScreen').classList.contains('hidden'),
          hero:!!document.querySelector('#controls [data-act]')
        };
      });
      if(after.next || after.cont) { await context.close(); return 'one Next hand tap did not advance'; }
      if(!after.rebuy && !after.end && after.hand===before && !after.hero) { await context.close(); return 'one Next hand tap left the finished hand on screen'; }
      sawNext=true;
      break;
    }
    if(st.rebuy){
      await page.tap('#btnRebuy');
      await page.waitForTimeout(200);
      continue;
    }
    if(st.end) break;
    if(st.cont) await page.tap('#btnContinue');
    else await page.evaluate(function(){
      var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
      var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
      if(call) call.click();
      else { var any=buttons.filter(function(b){ return !b.disabled; })[0]; if(any) any.click(); }
    });
    await page.waitForTimeout(40);
  }
  if(!sawNext) { await context.close(); return 'never reached a Next hand button'; }

  guard=0;
  while(guard++<260){
    var endState=await page.evaluate(function(){
      return {
        rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden'),
        end:!document.getElementById('endScreen').classList.contains('hidden'),
        next:!!document.getElementById('btnNext'),
        cont:!!document.getElementById('btnContinue')
      };
    });
    if(endState.rebuy || endState.end) break;
    if(endState.next) await page.tap('#btnNext');
    else if(endState.cont) await page.tap('#btnContinue');
    else await page.evaluate(function(){
      var allin=[].slice.call(document.querySelectorAll('#controls [data-act]')).filter(function(b){ return b.getAttribute('data-act')==='allin' && !b.disabled; })[0];
      if(allin){ allin.click(); return; }
      var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
      var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
      if(call) call.click();
      else { var any=buttons.filter(function(b){ return !b.disabled; })[0]; if(any) any.click(); }
    });
    await page.waitForTimeout(15);
  }
  var onRebuy=await page.evaluate(function(){ return !document.getElementById('rebuyScreen').classList.contains('hidden'); });
  if(onRebuy){
    await page.tap('#btnExportR');
    await page.waitForTimeout(150);
    var sheet=await page.evaluate(function(){ return !document.getElementById('exportSheet').classList.contains('hidden'); });
    if(!sheet) { await context.close(); return 'one Export tap did not open the hand history'; }
    await page.tap('#btnCloseExport');
    await page.waitForTimeout(100);
    await page.tap('#btnCashOut');
    await page.waitForTimeout(200);
  }
  var onEnd=await page.evaluate(function(){ return !document.getElementById('endScreen').classList.contains('hidden'); });
  if(!onEnd) { await context.close(); return 'session did not reach the summary after one-tap advances'; }
  await page.tap('#btnSelect3');
  var selected=await page.evaluate(function(){
    var ta=document.querySelector('#endScreen textarea.export');
    return !!(ta && ta.value && ta.selectionEnd>ta.selectionStart);
  });
  if(!selected) { await context.close(); return 'one Select JSON tap did not select the export'; }
  await page.tap('#btnVegasHome');
  await page.waitForSelector('#btnStart');
  var home=await page.evaluate(function(){ return !document.getElementById('start').classList.contains('hidden'); });
  await context.close();
  if(!home) return 'one Back to Vegas setup tap did not open setup';
  return '';
}

async function main(){
  var pw=loadPlaywright();
  if(!pw){
    console.error('FAIL: webkit layout test needs Playwright');
    process.exit(1);
  }
  var root=path.join(__dirname, '..');
  var hosted=await serve(root);
  var ua='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  var shotDir=process.env.VEGAS_SHOT_DIR||'';
  var cases=[
    {name:'iPhone 14 toolbar', width:390, height:664, userAgent:ua, shot:shotDir?path.join(shotDir, 'webkit_raise_390x664.png'):''},
    {name:'iPhone 14 collapsed', width:390, height:750, userAgent:ua},
    {name:'iPhone SE toolbar', width:375, height:553, userAgent:ua, shot:shotDir?path.join(shotDir, 'webkit_raise_375x553.png'):''},
    {name:'iPhone SE collapsed', width:375, height:640, userAgent:ua},
    {name:'iPhone 15 Pro Max toolbar', width:430, height:739, userAgent:ua, shot:shotDir?path.join(shotDir, 'webkit_raise_430x739.png'):''},
    {name:'iPhone 15 Pro Max collapsed', width:430, height:830, userAgent:ua},
    {name:'iPhone 14 standalone', width:390, height:844, userAgent:ua, standalone:true}
  ];
  var fail=0;
  try{
    for(var i=0;i<cases.length;i++){
      var problem='';
      for(var attempt=0; attempt<2; attempt++){
        var browser=await pw.webkit.launch({headless:true});
        try{ problem=await runCase(browser, 'http://127.0.0.1:'+hosted.port, cases[i]); }
        catch(err){ problem=cases[i].name+' '+(err && err.message || err); }
        await browser.close();
        if(!problem || (String(problem).indexOf('crashed')<0 && String(problem).indexOf('missing panel rows')<0)) break;
      }
      if(problem){ fail++; console.error('FAIL: '+problem); }
      else console.log(cases[i].name+' '+cases[i].width+'x'+cases[i].height+' panel clear');
    }
    var fitViews=[[375,553],[390,664]];
    for(var f=0; f<fitViews.length; f++){
      var fitBrowser=await pw.webkit.launch({headless:true});
      var fitProblem='';
      try{ fitProblem=await runFitCase(fitBrowser, 'http://127.0.0.1:'+hosted.port, fitViews[f][0], fitViews[f][1], shotDir); }
      catch(err2){ fitProblem=String(err2 && err2.message || err2); }
      await fitBrowser.close();
      if(fitProblem){ fail++; console.error('FAIL: '+fitProblem); }
      else console.log('result fit '+fitViews[f][0]+'x'+fitViews[f][1]+' ok');
    }
    var navBrowser=await pw.webkit.launch({headless:true});
    var navProblem='';
    try{ navProblem=await runNavCase(navBrowser, 'http://127.0.0.1:'+hosted.port); }
    catch(err3){ navProblem=String(err3 && err3.message || err3); }
    await navBrowser.close();
    if(navProblem){ fail++; console.error('FAIL: '+navProblem); }
    else console.log('vegas end navigation ok');
    var tapBrowser=await pw.webkit.launch({headless:true});
    var tapProblem='';
    try{ tapProblem=await runTapCase(tapBrowser, 'http://127.0.0.1:'+hosted.port); }
    catch(err4){ tapProblem=String(err4 && err4.message || err4); }
    await tapBrowser.close();
    if(tapProblem){ fail++; console.error('FAIL: '+tapProblem); }
    else console.log('vegas one-tap advance ok');
  } finally {
    hosted.server.close();
  }
  if(fail) process.exit(1);
}

main().catch(function(err){
  console.error(err && err.stack || err);
  process.exit(1);
});
