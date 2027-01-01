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
      else if(url==='/vegas' || url==='/tournament') url+='/index.html';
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

async function setupVisible(page){
  return page.evaluate(function(){
    var start=document.getElementById('start');
    return !!(start && !start.classList.contains('hidden') && document.getElementById('btnStart') && document.getElementById('stakes'));
  });
}
function vegasUrl(url){
  return /\/vegas\/?$|\/vegas\/index\.html$/.test(url);
}
async function playUntil(page, stop){
  var guard=0;
  while(guard++<500){
    var state=await page.evaluate(function(){
      return {
        end:!document.getElementById('endScreen').classList.contains('hidden'),
        rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden'),
        next:!!document.getElementById('btnNext'),
        cont:!!document.getElementById('btnContinue'),
        fold:!!document.querySelector('#controls [data-act="fold"]'),
        hero:!!document.querySelector('#controls [data-act]')
      };
    });
    if(stop(state)) return state;
    if(state.rebuy){
      await page.evaluate(function(){ var b=document.getElementById('btnRebuy'); if(b) b.click(); });
      await page.waitForTimeout(40);
      continue;
    }
    if(state.end) return state;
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
    await page.waitForTimeout(20);
  }
  return null;
}
async function openVegas(browser, base, spec){
  var context=await browser.newContext({
    viewport:{width:spec.width||390, height:spec.height||664},
    deviceScaleFactor:spec.scale||2, isMobile:true, hasTouch:true, userAgent:spec.userAgent
  });
  if(spec.standalone){
    await context.addInitScript(function(){
      Object.defineProperty(navigator, 'standalone', {configurable:true, get:function(){ return true; }});
    });
  }
  var page=await context.newPage();
  page.on('dialog', function(dialog){ dialog.accept(); });
  await page.goto(base+(spec.path||'/vegas/'), {waitUntil:'networkidle'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle'});
  return {context:context, page:page};
}
async function startSession(page, hands){
  await page.fill('#hands', String(hands));
  await page.click('#btnStart');
  try{
    await page.waitForSelector('#tableWrap .seat', {timeout:8000});
  }catch(err){
    var dump=await page.evaluate(function(){
      return {
        url:location.href,
        start:document.getElementById('start') && !document.getElementById('start').classList.contains('hidden'),
        play:document.getElementById('play') && !document.getElementById('play').classList.contains('hidden'),
        end:document.getElementById('endScreen') && !document.getElementById('endScreen').classList.contains('hidden'),
        err:(document.getElementById('err')||{}).textContent||'',
        text:(document.body.innerText||'').slice(0,240)
      };
    }).catch(function(e){ return {eval:String(e && e.message || e)}; });
    throw new Error('seats missing '+JSON.stringify(dump));
  }
}
async function landOnSetup(page, label){
  await page.waitForSelector('#btnStart', {timeout:8000});
  var url=page.url();
  var ok=await setupVisible(page);
  if(!vegasUrl(url)) return label+' landed on '+url;
  if(!ok) return label+' did not show Vegas setup';
  if(url.indexOf('/vegas')<0 || /\/index\.html$/.test(url) && url.indexOf('/vegas/')<0) return label+' left Vegas';
  return '';
}
async function shotSetup(page, shotDir, name){
  if(!shotDir) return;
  await page.screenshot({path:require('path').join(shotDir, name)});
}
async function runExitCase(browser, base, spec){
  var opened=await openVegas(browser, base, spec);
  var page=opened.page, context=opened.context;
  var tag=(spec.standalone?'standalone_':'')+spec.width+'x'+spec.height;
  try{
    await startSession(page, 8);
    var ended=await playUntil(page, function(s){ return s.end; });
    if(!ended || !ended.end) return spec.name+' hand limit never reached the summary';
    await page.click('#btnVegasHome');
    var home=await landOnSetup(page, spec.name+' hand-limit back');
    if(home) return home;
    await shotSetup(page, spec.shotDir, 'vegas_exit_handlimit_'+tag+'.png');

    await startSession(page, 8);
    ended=await playUntil(page, function(s){ return s.end; });
    if(!ended || !ended.end) return spec.name+' new-session path never reached the summary';
    await page.click('#btnNew');
    var neu=await landOnSetup(page, spec.name+' new session');
    if(neu) return neu;
    await shotSetup(page, spec.shotDir, 'vegas_exit_new_'+tag+'.png');

    await startSession(page, 8);
    var cashGuard=0, onFinal=false;
    while(cashGuard++<240){
      var cashState=await page.evaluate(function(){
        var meta=(document.getElementById('meta')||{}).innerText||'';
        return {
          end:!document.getElementById('endScreen').classList.contains('hidden'),
          rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden'),
          next:!!document.getElementById('btnNext'),
          cont:!!document.getElementById('btnContinue'),
          final:/8\s*\/\s*8/.test(meta)
        };
      });
      if(cashState.rebuy){
        await page.click('#btnRebuy');
        await page.waitForTimeout(40);
        continue;
      }
      if(cashState.end) return spec.name+' summary appeared before header Cash';
      if(cashState.final && (cashState.next || cashState.cont)){ onFinal=true; break; }
      if(cashState.next) await page.click('#btnNext');
      else if(cashState.cont) await page.click('#btnContinue');
      else await page.evaluate(function(){
        var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
        var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
        if(call) call.click();
        else { var any=buttons.filter(function(b){ return !b.disabled; })[0]; if(any) any.click(); }
      });
      await page.waitForTimeout(20);
    }
    if(!onFinal) return spec.name+' never reached the final hand result';
    var cashBtn=await page.$('#btnCash');
    if(!cashBtn) return spec.name+' header Cash missing on the final hand';
    await page.click('#btnCash');
    var cash=await landOnSetup(page, spec.name+' header cash');
    if(cash) return cash;
    await shotSetup(page, spec.shotDir, 'vegas_exit_cash_'+tag+'.png');

    await page.fill('#buyin', '100');
    await page.fill('#hands', '36');
    await page.click('#btnStart');
    await page.waitForSelector('#tableWrap .seat');
    var bust=null, spins=0;
    while(spins++<900){
      bust=await page.evaluate(function(){
        return {
          rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden'),
          end:!document.getElementById('endScreen').classList.contains('hidden'),
          next:!!document.getElementById('btnNext'),
          cont:!!document.getElementById('btnContinue')
        };
      });
      if(bust.rebuy || bust.end) break;
      if(bust.next) await page.click('#btnNext');
      else if(bust.cont) await page.click('#btnContinue');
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
    if(bust && bust.rebuy){
      await page.click('#btnExportR');
      await page.waitForSelector('#btnCloseExport');
      await page.click('#btnCloseExport');
      var closed=await page.evaluate(function(){ return document.getElementById('exportSheet').classList.contains('hidden') && !document.getElementById('rebuyScreen').classList.contains('hidden'); });
      if(!closed) return spec.name+' closing export left the felted screen';
      await page.click('#btnCashOut');
      await page.waitForSelector('#btnVegasHome');
      await page.click('#btnShare3');
      await page.click('#btnVegasHome');
      var felt=await landOnSetup(page, spec.name+' felted cash out');
      if(felt) return felt;
      await shotSetup(page, spec.shotDir, 'vegas_exit_felted_'+tag+'.png');
    } else return spec.name+' never reached the felted cash-out screen';

    await page.goto(base+'/vegas', {waitUntil:'networkidle'});
    await startSession(page, 8);
    ended=await playUntil(page, function(s){ return s.end; });
    if(!ended || !ended.end) return spec.name+' bare /vegas path never reached the summary';
    await page.click('#btnVegasHome');
    var bare=await landOnSetup(page, spec.name+' bare vegas url');
    if(bare) return bare;
    await shotSetup(page, spec.shotDir, 'vegas_exit_bare_'+tag+'.png');
    return '';
  } finally {
    try{ await context.close(); }catch(e){}
  }
}
async function runFoldCase(browser, base, spec){
  var opened=await openVegas(browser, base, spec);
  var page=opened.page, context=opened.context;
  try{
    await startSession(page, 36);
    var guard=0, folded=false;
    while(guard++<500){
      var canFold=await page.evaluate(function(){
        var fold=document.querySelector('#controls [data-act="fold"]');
        return !!(fold && !fold.disabled);
      });
      if(canFold){
        var before=await page.evaluate(function(){
          var hero=document.querySelector('.seat.hero');
          var box=hero?hero.getBoundingClientRect():null;
          return box?{w:box.width, h:box.height}:null;
        });
        await page.click('#controls [data-act="fold"]');
        await page.waitForTimeout(200);
        await page.waitForTimeout(500);
        var stillLive=await page.evaluate(function(){
          return !!document.getElementById('btnSkipWatch') && !document.getElementById('tableWrap').classList.contains('showdown');
        });
        if(!stillLive){
          var skip=0;
          while(skip++<20){
            var adv=await page.evaluate(function(){
              return {next:!!document.getElementById('btnNext'), cont:!!document.getElementById('btnContinue'), end:!document.getElementById('endScreen').classList.contains('hidden'), hero:!!document.querySelector('#controls [data-act="fold"]')};
            });
            if(adv.end) break;
            if(adv.hero) break;
            if(adv.cont) await page.click('#btnContinue');
            else if(adv.next) await page.click('#btnNext');
            else if(await page.$('#btnSkipWatch')) await page.click('#btnSkipWatch');
            else await page.waitForTimeout(40);
          }
          continue;
        }
        var after=await page.evaluate(function(){
          var hero=document.querySelector('.seat.hero');
          var cards=[].slice.call(document.querySelectorAll('.seat.hero .hole .card'));
          var style=cards[0]?getComputedStyle(cards[0]):null;
          var box=hero?hero.getBoundingClientRect():null;
          var others=!!document.querySelector('#tableWrap .seat:not(.hero) .tag:not(.slot)');
          return {
            folded:!!(hero && hero.classList.contains('folded')),
            cards:cards.length,
            opacity:style?Number(style.opacity):0,
            filter:style?style.filter:'',
            label:(document.querySelector('.seat.hero .hero-hand')||{}).textContent||'',
            w:box?box.width:0,
            h:box?box.height:0,
            betting:!!document.querySelector('#controls [data-act]') || !!(document.getElementById('btnContinue')||document.getElementById('btnNext')),
            others:others
          };
        });
        if(!after.folded || after.cards!==2) return spec.name+' folded hero cards disappeared';
        if(!(after.opacity>0.3 && after.opacity<0.45)) return spec.name+' folded cards opacity '+after.opacity;
        if(String(after.filter).indexOf('grayscale')<0) return spec.name+' folded cards are not grayscale';
        if(after.label.indexOf('Folded')<0) return spec.name+' folded hero is missing the Folded label';
        if(before && (Math.abs(after.w-before.w)>1 || Math.abs(after.h-before.h)>1)) return spec.name+' hero box moved or resized on fold';
        await page.waitForTimeout(400);
        if(spec.shotDir) await page.screenshot({path:require('path').join(spec.shotDir, 'vegas_fold_'+spec.width+'x'+spec.height+'.png')});
        folded=true;
        break;
      }
      var st=await page.evaluate(function(){
        return {
          next:!!document.getElementById('btnNext'),
          cont:!!document.getElementById('btnContinue'),
          end:!document.getElementById('endScreen').classList.contains('hidden'),
          rebuy:!document.getElementById('rebuyScreen').classList.contains('hidden')
        };
      });
      if(st.end) break;
      if(st.rebuy){ await page.click('#btnRebuy'); await page.waitForTimeout(40); continue; }
      if(await page.$('#btnSkipWatch')) await page.click('#btnSkipWatch');
      else if(st.cont) await page.click('#btnContinue');
      else if(st.next) await page.click('#btnNext');
      else await page.evaluate(function(){
        var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
        var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
        if(call) call.click();
        else { var any=buttons.filter(function(b){ return !b.disabled; })[0]; if(any) any.click(); }
      });
      await page.waitForTimeout(30);
    }
    if(!folded) return spec.name+' never got a hero fold';
    var hold=0;
    while(hold++<40){
      var done=await page.evaluate(function(){
        return !!(document.getElementById('btnContinue')||document.getElementById('btnNext')||!document.getElementById('endScreen').classList.contains('hidden'));
      });
      if(done) break;
      if(await page.$('#btnSkipWatch')) await page.click('#btnSkipWatch');
      await page.waitForTimeout(40);
    }
    var still=await page.evaluate(function(){
      var cards=document.querySelectorAll('.seat.hero .hole .card');
      var hero=document.querySelector('.seat.hero');
      return {cards:cards.length, folded:!!(hero && hero.classList.contains('folded')), next:!!document.getElementById('btnNext'), cont:!!document.getElementById('btnContinue')};
    });
    if(still.cards!==2 || !still.folded) return spec.name+' folded cards cleared before the hand ended';
    if(still.cont) await page.click('#btnContinue');
    if(await page.$('#btnNext')) await page.click('#btnNext');
    await page.waitForTimeout(250);
    var next=await page.evaluate(function(){
      var hero=document.querySelector('.seat.hero');
      var cards=document.querySelectorAll('.seat.hero .hole .card');
      return {cards:cards.length, folded:!!(hero && hero.classList.contains('folded')), end:!document.getElementById('endScreen').classList.contains('hidden')};
    });
    if(!next.end && (next.cards!==2 || next.folded)) return spec.name+' next hand did not clear the folded cards';
    return '';
  } finally {
    await context.close();
  }
}
async function runOfflineVegas(browser, base){
  var context=await browser.newContext({viewport:{width:390, height:664}});
  var page=await context.newPage();
  await page.goto(base+'/vegas/', {waitUntil:'networkidle'});
  await page.evaluate(function(){
    if(!navigator.serviceWorker) return Promise.resolve();
    return navigator.serviceWorker.ready.then(function(){ return true; });
  });
  await page.waitForTimeout(800);
  var cached=await page.evaluate(async function(){
    var keys=await caches.keys();
    var name=keys.filter(function(k){ return k.indexOf('gdr-shell-v24')>=0; })[0];
    if(!name) return {ok:false, why:'cache '+keys.join(',')};
    var cache=await caches.open(name);
    var hit=await cache.match(location.origin+'/vegas/index.html') || await cache.match(location.origin+'/vegas/');
    if(!hit) return {ok:false, why:'vegas page missing from cache'};
    var text=await hit.text();
    return {ok:text.indexOf('id="btnStart"')>=0 && text.indexOf('GDR Vegas')>=0, why:'cached vegas html'};
  });
  await context.close();
  if(!cached || !cached.ok) return 'offline vegas fallback '+(cached && cached.why || 'failed');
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
    try{ await navBrowser.close(); }catch(eNav){}
    if(navProblem && (String(navProblem).indexOf('crash')>=0 || String(navProblem).indexOf('closed')>=0)){
      navBrowser=await pw.webkit.launch({headless:true});
      try{ navProblem=await runNavCase(navBrowser, 'http://127.0.0.1:'+hosted.port); }
      catch(err3b){ navProblem=String(err3b && err3b.message || err3b); }
      try{ await navBrowser.close(); }catch(eNav2){}
    }
    if(navProblem){ fail++; console.error('FAIL: '+navProblem); }
    else console.log('vegas end navigation ok');
    var tapBrowser=await pw.webkit.launch({headless:true});
    var tapProblem='';
    try{ tapProblem=await runTapCase(tapBrowser, 'http://127.0.0.1:'+hosted.port); }
    catch(err4){ tapProblem=String(err4 && err4.message || err4); }
    try{ await tapBrowser.close(); }catch(eTap){}
    if(tapProblem){ fail++; console.error('FAIL: '+tapProblem); }
    else console.log('vegas one-tap advance ok');
    var exitSpecs=[
      {name:'browser exit', width:390, height:664, userAgent:ua, shotDir:shotDir, scale:1},
      {name:'standalone exit', width:390, height:844, userAgent:ua, standalone:true, shotDir:shotDir, scale:1},
      {name:'browser exit se', width:375, height:553, userAgent:ua, shotDir:shotDir, scale:1}
    ];
    for(var e=0;e<exitSpecs.length;e++){
      var exitBrowser=await pw.webkit.launch({headless:true});
      var exitProblem='';
      for(var exitTry=0; exitTry<3; exitTry++){
        if(exitTry){ await exitBrowser.close(); exitBrowser=await pw.webkit.launch({headless:true}); }
        try{ exitProblem=await runExitCase(exitBrowser, 'http://127.0.0.1:'+hosted.port, exitSpecs[e]); }
        catch(err5){ exitProblem=String(err5 && err5.message || err5); }
        if(!exitProblem || (String(exitProblem).indexOf('crash')<0 && String(exitProblem).indexOf('closed')<0 && String(exitProblem).indexOf('seats missing')<0)) break;
      }
      await exitBrowser.close();
      if(exitProblem){ fail++; console.error('FAIL: '+exitProblem); }
      else console.log(exitSpecs[e].name+' ok');
    }
    var foldViews=[[390,664],[375,553]];
    for(var g=0; g<foldViews.length; g++){
      var foldBrowser=await pw.webkit.launch({headless:true});
      var foldProblem='';
      try{ foldProblem=await runFoldCase(foldBrowser, 'http://127.0.0.1:'+hosted.port, {name:'fold '+foldViews[g][0], width:foldViews[g][0], height:foldViews[g][1], userAgent:ua, shotDir:shotDir}); }
      catch(err6){ foldProblem=String(err6 && err6.message || err6); }
      await foldBrowser.close();
      if(foldProblem){ fail++; console.error('FAIL: '+foldProblem); }
      else console.log('fold cards '+foldViews[g][0]+'x'+foldViews[g][1]+' ok');
    }
    var offBrowser=await pw.webkit.launch({headless:true});
    var offProblem='';
    try{ offProblem=await runOfflineVegas(offBrowser, 'http://127.0.0.1:'+hosted.port); }
    catch(err7){ offProblem=String(err7 && err7.message || err7); }
    await offBrowser.close();
    if(offProblem){ fail++; console.error('FAIL: '+offProblem); }
    else console.log('offline vegas fallback ok');
  } finally {
    hosted.server.close();
  }
  if(fail) process.exit(1);
}

main().catch(function(err){
  console.error(err && err.stack || err);
  process.exit(1);
});
