/* Browser check: a full Vegas hand must not shift the header, table, or buttons. */
'use strict';
var fs=require('fs');
var path=require('path');
var http=require('http');
var child=require('child_process');

function loadPuppeteer(){
  try{ return require('puppeteer-core'); }catch(e){}
  try{ return require('/tmp/gdr-pw/node_modules/puppeteer-core'); }catch(e2){}
  return null;
}

function chromePath(){
  var candidates=['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
  for(var i=0;i<candidates.length;i++) if(fs.existsSync(candidates[i])) return candidates[i];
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

function rect(box){
  return box ? {t:Math.round(box.top), l:Math.round(box.left), w:Math.round(box.width), h:Math.round(box.height)} : null;
}

async function sample(page){
  return page.evaluate(function(){
    function box(sel){
      var el=document.querySelector(sel);
      if(!el) return null;
      var r=el.getBoundingClientRect();
      return {top:r.top, left:r.left, width:r.width, height:r.height};
    }
    return {
      header: box('#play header'),
      table: box('#tableWrap'),
      controls: box('#controls'),
      ticker: box('#ticker'),
      prompt: box('#prompt'),
      scrollY: window.scrollY||document.documentElement.scrollTop||0,
      playScroll: (document.getElementById('play')||{}).scrollTop||0
    };
  });
}

function same(a, b, label){
  if(!a||!b) return label+' missing';
  var keys=['t','l','w','h'];
  for(var i=0;i<keys.length;i++){
    if(Math.abs(a[keys[i]]-b[keys[i]])>1) return label+' moved '+keys[i]+' '+a[keys[i]]+' -> '+b[keys[i]];
  }
  return '';
}

async function step(page){
  return page.evaluate(function(){
    var cont=document.getElementById('btnContinue');
    if(cont){ cont.click(); return 'continue'; }
    var next=document.getElementById('btnNext');
    if(next){ next.click(); return 'next'; }
    var buttons=[].slice.call(document.querySelectorAll('#controls [data-act]'));
    var call=buttons.filter(function(b){ var a=b.getAttribute('data-act'); return (a==='call'||a==='check') && !b.disabled; })[0];
    if(call){ call.click(); return 'call'; }
    return 'wait';
  });
}

function panelScript(){
  return function(){
    function rect(el){
      var r=el.getBoundingClientRect();
      return {l:r.left, t:r.top, r:r.right, b:r.bottom, w:r.width, h:r.height};
    }
    function hit(a, b){ return a.w>0 && a.h>0 && b.w>0 && b.h>0 && a.l<b.r-0.5 && b.l<a.r-0.5 && a.t<b.b-0.5 && b.t<a.b-0.5; }
    var controls=document.getElementById('controls');
    var ticker=document.getElementById('ticker');
    var prompt=document.getElementById('prompt');
    if(!controls || controls.classList.contains('idle') || !controls.querySelector('button, input')) return '';
    var cr=rect(controls);
    if(ticker && hit(cr, rect(ticker))) return 'action panel intersects log';
    if(prompt && prompt.textContent.trim() && hit(cr, rect(prompt))) return 'action panel intersects status line';
    var nodes=controls.querySelectorAll('button, input');
    var last=cr.t, i, r;
    for(i=0;i<nodes.length;i++){
      r=rect(nodes[i]);
      if(r.w<1 || r.h<1) continue;
      if(r.t<cr.t-1 || r.b>cr.b+1 || r.l<cr.l-1 || r.r>cr.r+1) return 'button clipped by action panel';
      if(r.t<0 || r.b>window.innerHeight+1) return 'button clipped by viewport';
      if(r.h<44) return 'tap target '+Math.round(r.h)+' '+((nodes[i].textContent||nodes[i].placeholder||'').trim());
      if(r.b>last) last=r.b;
    }
    var gap=window.innerHeight-cr.b;
    if(gap>24) return 'bottom gap '+Math.round(gap);
    if(gap<0) return 'bottom gap '+Math.round(gap);
    if(window.innerHeight-last>cr.h) return 'action buttons not packed from the top';
    var rows=controls.querySelectorAll('.quick, .acts, .custom').length;
    if(rows<1) return 'action panel has no rows';
    return '';
  };
}

function overlapScript(){
  return function(){
    function rect(el){
      var r=el.getBoundingClientRect();
      return {l:r.left, t:r.top, r:r.right, b:r.bottom, w:r.width, h:r.height};
    }
    function hit(a, b){ return a.w>0 && a.h>0 && b.w>0 && b.h>0 && a.l<b.r-0.5 && b.l<a.r-0.5 && a.t<b.b-0.5 && b.t<a.b-0.5; }
    function clipped(el, box){
      var r=rect(el);
      return r.l<box.l-1 || r.t<box.t-1 || r.r>box.r+1 || r.b>box.b+1;
    }
    var wrap=document.getElementById('tableWrap');
    if(!wrap) return 'table missing';
    var box=rect(wrap);
    var rail={l:box.l, t:box.b-18, r:box.r, b:box.b, w:box.w, h:18};
    var items=[];
    function add(el, name){
      if(!el) return;
      var r=rect(el);
      if(r.w<1 || r.h<1) return;
      var st=getComputedStyle(el);
      if(st.display==='none' || st.visibility==='hidden' || Number(st.opacity)===0) return;
      items.push({name:name, r:r, el:el});
    }
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat'), function(seat, i){
      add(seat.querySelector('.plate'), 'panel '+i);
      var holeCards=seat.querySelectorAll('.hole .card');
      if(holeCards.length) Array.prototype.forEach.call(holeCards, function(card, ci){ add(card, 'cards '+i+'-'+ci); });
      else add(seat.querySelector('.hole'), 'cards '+i);
      var tag=seat.querySelector('.tag');
      if(tag && tag.textContent.trim()) add(tag, 'tag '+i);
      if(clipped(seat.querySelector('.plate')||seat, box)) return;
    });
    add(document.getElementById('potBox'), 'banner');
    add(document.getElementById('board'), 'board');
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip, n){ add(chip, 'chip '+n); });
    add(wrap.querySelector(':scope > .dbtn'), 'dealer');
    var feltNow=document.getElementById('felt');
    if(feltNow){
      var feltBox=rect(feltNow);
      var fcx=feltBox.l+feltBox.w/2, fcy=feltBox.t+feltBox.h/2;
      var seatEls=wrap.querySelectorAll('.seat');
      var bad='';
      Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(chip){
        if(bad) return;
        var k=Number(chip.getAttribute('data-seat'));
        var seat=seatEls[k];
        if(!seat){ bad='bet spot missing seat'; return; }
        var plate=seat.querySelector('.plate')||seat;
        var sr=rect(plate), cr=rect(chip);
        var sx=sr.l+sr.w/2, sy=sr.t+sr.h/2, cx=cr.l+cr.w/2, cy=cr.t+cr.h/2;
        var vx=fcx-sx, vy=fcy-sy, len=Math.hypot(vx, vy)||1;
        var along=((cx-sx)*vx+(cy-sy)*vy)/(len*len);
        var off=Math.abs((cx-sx)*vy-(cy-sy)*vx)/len;
        if(along<0.05 || along>0.95 || off>24) bad='bet spot off line '+k;
        var nx=(cx-fcx)/Math.max(1, feltBox.w/2), ny=(cy-fcy)/Math.max(1, feltBox.h/2);
        if(nx*nx+ny*ny>1.02) bad='bet spot off felt '+k;
        var chipBox=rect(chip);
        function gapTo(a, b){
          var dx=Math.max(0, Math.max(a.l-b.r, b.l-a.r));
          var dy=Math.max(0, Math.max(a.t-b.b, b.t-a.b));
          if(dx===0 && dy===0) return -1;
          return Math.hypot(dx, dy);
        }
        Array.prototype.forEach.call(seatEls, function(other){
          if(bad) return;
          var plate=other.querySelector('.plate');
          if(plate && gapTo(chipBox, rect(plate))<2) bad='bet spot touches plate';
          var tag=other.querySelector('.tag');
          if(tag && tag.textContent.trim() && gapTo(chipBox, rect(tag))<2) bad='bet spot touches label';
          Array.prototype.forEach.call(other.querySelectorAll('.hole .card'), function(card){
            if(!bad && card.getBoundingClientRect().width>1 && gapTo(chipBox, rect(card))<2) bad='bet spot touches card';
          });
        });
        var boardEl=document.getElementById('board');
        var potEl=document.getElementById('potBox');
        if(!bad && boardEl && gapTo(chipBox, rect(boardEl))<2) bad='bet spot touches board';
        if(!bad && potEl && gapTo(chipBox, rect(potEl))<2) bad='bet spot touches pot';
        var label=chip.querySelector('.betamt');
        if(!label || !label.textContent.trim()) bad='bet label missing';
        else if(label.scrollWidth>label.clientWidth+1 || getComputedStyle(label).color!=='rgb(255, 255, 255)') bad='bet label unreadable';
      });
      if(bad) return bad;
      var dealer=wrap.querySelector(':scope > .dbtn');
      if(dealer){
        var dk=Number(dealer.getAttribute('data-seat'));
        var dseat=seatEls[dk];
        if(dseat){
          var dr=rect(dealer), pr=rect(dseat.querySelector('.plate')||dseat);
          var ddx=(dr.l+dr.w/2)-(pr.l+pr.w/2), ddy=(dr.t+dr.h/2)-(pr.t+pr.h/2);
          var plateDist=Math.hypot((pr.l+pr.w/2)-fcx, (pr.t+pr.h/2)-fcy);
          if(Math.hypot(ddx, ddy)>Math.max(36, plateDist*0.85)) return 'dealer far from button seat';
        }
      }
    }
    var i, j;
    for(i=0;i<items.length;i++){
      if(clipped(items[i].el, box)) return items[i].name+' clipped';
      var stk=items[i].el.querySelector && items[i].el.querySelector('.stk');
      if(stk){
        var sr=rect(stk), pr=items[i].r;
        if(sr.b>pr.b+1 || sr.t<pr.t-1 || sr.r>pr.r+1 || sr.l<pr.l-1) return items[i].name+' stack clipped';
      }
      var nm=items[i].el.querySelector && items[i].el.querySelector('.nm');
      if(nm && nm.textContent.trim()){
        var nr=rect(nm), plate=items[i].r;
        if(nr.w>0 && nr.h>0 && (nr.b>plate.b+1 || nr.t<plate.t-1)) return items[i].name+' name clipped';
      }
      var texts=items[i].el.querySelectorAll ? items[i].el.querySelectorAll('.hero-hand, .nm, .stk, .pos, .amt, small') : [];
      for(var ti=0;ti<texts.length;ti++){
        var tx=texts[ti];
        if(!tx.textContent.trim() || getComputedStyle(tx).display==='none') continue;
        if(tx.scrollWidth>tx.clientWidth+1 || tx.scrollHeight>tx.clientHeight+1) return items[i].name+' text overflow '+tx.textContent.trim();
        var tr=rect(tx), host=items[i].r;
        if(tr.w>0 && (tr.l<host.l-1 || tr.r>host.r+1 || tr.t<host.t-1 || tr.b>host.b+1)) return items[i].name+' text clipped '+tx.textContent.trim();
      }
      if(items[i].name!=='board' && hit(items[i].r, rail)) return items[i].name+' hits rail';
      for(j=i+1;j<items.length;j++){
        if(items[i].name.indexOf('chip')===0 && items[j].name.indexOf('chip')===0) continue;
        var tagOwn=(items[i].name.indexOf('tag ')===0 && items[j].name==='panel '+items[i].name.slice(4)) || (items[j].name.indexOf('tag ')===0 && items[i].name==='panel '+items[j].name.slice(4));
        if(tagOwn) continue;
        if(hit(items[i].r, items[j].r)) return items[i].name+' overlaps '+items[j].name;
      }
    }
    var seats=[].map.call(wrap.querySelectorAll('.seat'), function(el){
      var plate=el.querySelector('.plate')||el;
      var r=plate.getBoundingClientRect();
      return {pos:(el.querySelector('.pos')||{}).textContent.trim(), x:r.left+r.width/2, y:r.top+r.height/2};
    });
    var labels=seats.map(function(s){ return s.pos; }).filter(Boolean);
    var seen={};
    for(i=0;i<labels.length;i++){
      if(seen[labels[i]]) return 'duplicate position '+labels[i];
      seen[labels[i]]=1;
    }
    var cx=box.l+box.w/2, cy=box.t+box.h/2;
    var ordered=seats.slice().sort(function(a, b){
      return Math.atan2(a.y-cy, a.x-cx)-Math.atan2(b.y-cy, b.x-cx);
    });
    var bb=ordered.findIndex(function(s){ return s.pos==='BB'; });
    if(bb>=0){
      var expect=labels.length>=10
        ? ['BB','UTG','UTG1','UTG2','MP','LJ','HJ','CO','BTN','SB']
        : ['BB','UTG','UTG1','MP','LJ','HJ','CO','BTN','SB'];
      if(labels.length===expect.length){
        for(i=0;i<expect.length;i++){
          if(ordered[(bb+i)%ordered.length].pos!==expect[i]) return 'seat order '+ordered.map(function(s){ return s.pos; }).join(',');
        }
      }
    }
    var centers=seats.map(function(s){ return s; });
    var gaps=[], gi;
    var orderedGap=centers.slice().sort(function(a, b){
      return Math.atan2(a.y-cy, a.x-cx)-Math.atan2(b.y-cy, b.x-cx);
    });
    for(gi=0;gi<orderedGap.length;gi++){
      var ga=orderedGap[gi], gb=orderedGap[(gi+1)%orderedGap.length];
      gaps.push(Math.hypot(gb.x-ga.x, gb.y-ga.y));
    }
    var minGap=Math.min.apply(null, gaps), maxGap=Math.max.apply(null, gaps);
    if(minGap>0 && maxGap>minGap*1.6) return 'seat spacing '+Math.round(maxGap)+'/'+Math.round(minGap);
    var felt=document.getElementById('felt');
    var board=document.getElementById('board');
    var pot=document.getElementById('potBox');
    if(felt && board && pot){
      var fr=rect(felt), br=rect(board), pr=rect(pot);
      if(br.l<fr.l-1 || br.r>fr.r+1 || br.t<fr.t-1 || br.b>fr.b+1) return 'board outside felt';
      if(pr.l<fr.l-1 || pr.r>fr.r+1 || pr.t<fr.t-1 || pr.b>fr.b+1) return 'banner outside felt';
      if(fr.w<box.w*0.42 || fr.h<box.h*0.28) return 'felt too small';
    }
    var sub=document.querySelector('#meta .sub');
    if(sub && sub.scrollWidth>sub.clientWidth+1) return 'header stats clipped';
    if(sub && sub.getClientRects().length>1) return 'header stats wrapped';
    var opp=[].slice.call(wrap.querySelectorAll('.seat:not(.hero)'));
    for(i=0;i<opp.length;i++){
      var badge=opp[i].querySelector('.tbadge');
      var gender=opp[i].querySelector('.avatar');
      if(!badge || !badge.querySelector('svg') || getComputedStyle(badge).display==='none' || badge.getBoundingClientRect().width<8) return 'missing type badge '+i;
      if(!gender || !gender.querySelector('svg') || getComputedStyle(gender).display==='none' || gender.getBoundingClientRect().width<8) return 'missing gender figure '+i;
      var plate=opp[i].querySelector('.plate');
      if(plate && badge.getBoundingClientRect().bottom>plate.getBoundingClientRect().bottom+1) return 'badge clipped '+i;
    }
    var puck=wrap.querySelector(':scope > .dbtn');
    if(puck){
      var puckBox=puck.getBoundingClientRect();
      if(puckBox.width<19 || puckBox.width>23 || puckBox.height<19 || puckBox.height>23) return 'dealer size '+Math.round(puckBox.width);
    }
    var boardCard=document.querySelector('#board .card, #board .slot');
    var needBoard=(window.innerWidth>=390 && window.innerHeight>=800) || window.innerWidth>=430 ? 40 : 34;
    if(boardCard && boardCard.getBoundingClientRect().width<needBoard) return 'board card small '+Math.round(boardCard.getBoundingClientRect().width);
    return '';
  };
}

async function checkPanelRows(browser, base, width, height){
  var page=await browser.newPage();
  await page.setViewport({width:width, height:height, deviceScaleFactor:2, isMobile:true, hasTouch:true});
  await page.goto(base+'/vegas/', {waitUntil:'networkidle0'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle0'});
  await page.click('#btnStart');
  await page.waitForSelector('#controls button');
  checkPanelRows.table=null;
  var counts=[3,4,5];
  for(var i=0;i<counts.length;i++){
    await page.evaluate(function(rows){
      var box=document.getElementById('controls');
      var html='';
      if(rows>=5) html+='<div class="quick"><button type="button" class="abtn bet">Raise over limpers</button><button type="button" class="abtn bet">3-bet $51</button></div>';
      html+='<div class="acts"><button type="button" class="abtn fold">Fold</button><button type="button" class="abtn call">Call $17</button></div>';
      if(rows>=4) html+='<div class="acts three"><button type="button" class="abtn bet">1/3 $32</button><button type="button" class="abtn bet">1/2 $48</button><button type="button" class="abtn bet">3/4 $64</button></div>';
      html+='<div class="acts"><button type="button" class="abtn bet">Pot $96</button><button type="button" class="abtn danger">All-in $299</button></div>';
      html+='<div class="custom"><input id="customAmt" type="text" placeholder="Raise to, whole dollars"><button type="button">Go</button></div>';
      box.classList.remove('idle');
      box.innerHTML=html;
      document.getElementById('prompt').textContent='$17 to call · Pot $20 · 150 BB';
    }, counts[i]);
    var problem=await page.evaluate(panelScript());
    if(problem){
      await page.close();
      return width+'x'+height+' rows '+counts[i]+' '+problem;
    }
    var tableBox=await page.evaluate(function(){
      var r=document.getElementById('tableWrap').getBoundingClientRect();
      return {t:Math.round(r.top), l:Math.round(r.left), w:Math.round(r.width), h:Math.round(r.height)};
    });
    if(!checkPanelRows.table) checkPanelRows.table=tableBox;
    else if(Math.abs(checkPanelRows.table.h-tableBox.h)>1 || Math.abs(checkPanelRows.table.t-tableBox.t)>1 || Math.abs(checkPanelRows.table.w-tableBox.w)>1){
      await page.close();
      return width+'x'+height+' table resized across panel rows';
    }
  }
  await page.close();
  return '';
}

async function runViewport(browser, base, width, height, seats){
  var page=await browser.newPage();
  await page.setViewport({width:width, height:height, deviceScaleFactor:2, isMobile:true, hasTouch:true});
  await page.evaluateOnNewDocument(function(){
    window.__cls=0;
    try{
      new PerformanceObserver(function(list){
        list.getEntries().forEach(function(e){ if(!e.hadRecentInput) window.__cls+=e.value; });
      }).observe({type:'layout-shift', buffered:true});
    }catch(err){}
  });
  await page.goto(base+'/vegas/', {waitUntil:'networkidle0'});
  await page.evaluate(function(){ localStorage.clear(); });
  await page.reload({waitUntil:'networkidle0'});
  await page.evaluate(function(){ window.__cls=0; });
  await page.select('#seats', String(seats||9));
  await page.click('#btnStart');
  await page.waitForSelector('#tableWrap .seat');
  await new Promise(function(r){ setTimeout(r, 80); });
  var first=await sample(page);
  var locked={
    header:rect(first.header),
    table:rect(first.table),
    controls:rect(first.controls),
    ticker:rect(first.ticker),
    prompt:rect(first.prompt)
  };
  var startHand=await page.evaluate(function(){ return (document.getElementById('meta')||{}).innerText||''; });
  var tableLock=await page.evaluate(function(){
    var r=document.getElementById('tableWrap').getBoundingClientRect();
    return {t:Math.round(r.top), l:Math.round(r.left), w:Math.round(r.width), h:Math.round(r.height)};
  });
  var sawResult=false, guard=0, problem='';
  while(guard++<80){
    await new Promise(function(r){ setTimeout(r, 70); });
    await page.evaluate(function(){
      return new Promise(function(resolve){
        var n=0;
        (function wait(){
          var fx=document.getElementById('fx');
          var busy=document.querySelector('#tableWrap .anim-deal, #tableWrap .anim-flip, #tableWrap .anim-bet, #tableWrap .anim-move, #tableWrap .anim-pop, #fx .anim-deal, #fx .anim-bet, #fx .anim-move, #fx .anim-sweep');
          if((!busy && !(fx && fx.childNodes.length)) || n++>40) resolve();
          else setTimeout(wait, 40);
        })();
      });
    });
    var now=await sample(page);
    var tableNow=await page.evaluate(function(){
      var r=document.getElementById('tableWrap').getBoundingClientRect();
      return {t:Math.round(r.top), l:Math.round(r.left), w:Math.round(r.width), h:Math.round(r.height)};
    });
    var tableMove=same(tableLock, tableNow, width+'x'+height+' table');
    if(tableMove) problem=tableMove;
    if((locked.controls && now.controls && Math.abs(locked.controls.height-now.controls.height)>1) || (locked.table && now.table && Math.abs(locked.table.height-now.table.height)>1)){
      locked.controls=rect(now.controls);
      locked.table=rect(now.table);
      await page.evaluate(function(){ window.__cls=0; window.__betCls=0; });
    }
    var showingResult=await page.evaluate(function(){
      var pot=document.getElementById('potBox');
      var controls=document.getElementById('controls');
      return !!(document.getElementById('btnContinue') || document.getElementById('btnNext') || (controls && controls.classList.contains('idle')) || (pot && pot.classList.contains('result')));
    });
    problem=same(locked.header, rect(now.header), width+' header');
    if(!showingResult){
      var panel=await page.evaluate(panelScript());
      if(panel) problem=problem || width+'x'+height+' '+panel;
    }
    if(!showingResult && locked.controls && now.controls && Math.abs(locked.controls.height-now.controls.height)<=1){
      await page.evaluate(function(){ window.__betCls=window.__cls||0; });
    } else if(!showingResult){
      await page.evaluate(function(){ window.__cls=0; window.__betCls=0; });
    }
    if(now.scrollY||now.playScroll) problem=width+' page scrolled';
    if(problem) break;
    var clashNow=await page.evaluate(overlapScript());
    if(clashNow){ problem=width+'x'+height+' '+seats+' '+clashNow; break; }
    var st=await page.evaluate(function(){
      var pot=document.getElementById('potBox');
      return {
        result:!!(pot && pot.classList.contains('result')),
        next:!!document.getElementById('btnNext'),
        cont:!!document.getElementById('btnContinue'),
        hand:(document.getElementById('meta')||{}).innerText||''
      };
    });
    if(st.result || st.next || st.cont){
      sawResult=true;
      var clash=await page.evaluate(function(){
        function box(el){
          var r=el.getBoundingClientRect(), i, c, u={l:r.left,t:r.top,r:r.right,b:r.bottom};
          for(i=0;i<el.children.length;i++){
            c=el.children[i].getBoundingClientRect();
            if(!c.width&&!c.height) continue;
            u.l=Math.min(u.l,c.left); u.t=Math.min(u.t,c.top); u.r=Math.max(u.r,c.right); u.b=Math.max(u.b,c.bottom);
          }
          return u;
        }
        function hit(a,b){ return a.l<b.r-1 && b.l<a.r-1 && a.t<b.b-1 && b.t<a.b-1; }
        var seats=[].slice.call(document.querySelectorAll('#tableWrap .seat'));
        var boxes=seats.map(box), i, j;
        for(i=0;i<boxes.length;i++) for(j=i+1;j<boxes.length;j++) if(hit(boxes[i], boxes[j])) return 'seat overlap '+i+' '+j;
        var pot=document.getElementById('potBox');
        var hero=document.querySelector('#tableWrap .seat.hero');
        if(pot && hero && hit(pot.getBoundingClientRect(), box(hero))) return 'banner overlaps hero';
        if(pot && pot.scrollHeight>pot.clientHeight+2) return 'banner clipped';
        var tick=document.getElementById('ticker');
        if(tick && tick.firstElementChild){
          var tr=tick.getBoundingClientRect(), lr=tick.firstElementChild.getBoundingClientRect();
          if(tick.scrollTop<1 && lr.top<tr.top-1) return 'log clipped';
        }
        var cont=document.getElementById('btnContinue')||document.getElementById('btnNext');
        if(cont){
          var gap=window.innerHeight-cont.getBoundingClientRect().bottom;
          if(gap>24) return 'bottom gap '+Math.round(gap);
        }
        var meta=document.getElementById('meta');
        var header=document.querySelector('#play header');
        var topbar=document.getElementById('iosTop');
        if(header && topbar && header.getBoundingClientRect().top < topbar.getBoundingClientRect().bottom-1) return 'header under top bar';
        if(meta){
          var sub=meta.querySelector('.sub');
          if(sub && getComputedStyle(sub).color!=='rgb(255, 255, 255)') return 'header stats not white';
        }
        return '';
      });
      if(clash) problem=width+' '+clash;
    }
    if(sawResult && (st.next || st.cont || st.result) && guard>8) break;
    if(!st.cont && !st.next) await step(page);
    else if(st.cont && !sawResult) await step(page);
  }
  var cls=await page.evaluate(function(){ return window.__betCls!=null?window.__betCls:(window.__cls||0); });
  await page.close();
  return {problem:problem, cls:cls, sawResult:sawResult, startHand:startHand, locked:locked};
}

async function main(){
  var puppeteer=loadPuppeteer();
  var chrome=chromePath();
  if(!puppeteer || !chrome){
    console.error('FAIL: layout test needs Chrome and puppeteer-core');
    process.exit(1);
  }
  var root=path.join(__dirname, '..');
  var hosted=await serve(root);
  var browser=await puppeteer.launch({executablePath:chrome, headless:'new', args:['--no-sandbox','--disable-gpu']});
  var fail=0;
  try{
    var views=[[390,844,9],[375,667,9],[430,932,9],[390,664,9],[390,844,10],[375,667,10],[430,932,10],[390,664,10]];
    for(var i=0;i<views.length;i++){
      var out=await runViewport(browser, 'http://127.0.0.1:'+hosted.port, views[i][0], views[i][1], views[i][2]);
      if(out.problem){ fail++; console.error('FAIL: '+out.problem); }
      if(!out.sawResult){ fail++; console.error('FAIL: '+views[i][0]+' '+views[i][2]+' hand never reached a result'); }
      if(out.cls>0.01){ fail++; console.error('FAIL: '+views[i][0]+' CLS '+out.cls); }
      else console.log(views[i][0]+'x'+views[i][1]+' '+views[i][2]+'-handed CLS '+out.cls.toFixed(4)+' frame locked');
      var rowsProblem=await checkPanelRows(browser, 'http://127.0.0.1:'+hosted.port, views[i][0], views[i][1]);
      if(rowsProblem){ fail++; console.error('FAIL: '+rowsProblem); }
    }
  } finally {
    await browser.close();
    hosted.server.close();
  }
  if(fail) process.exit(1);
}

main().catch(function(err){
  console.error(err && err.stack || err);
  process.exit(1);
});
