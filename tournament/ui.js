/* Tournament table UI. Cash rehearsal is a different page. */
(function(){
'use strict';
if(typeof document==='undefined') return;
var E=GdrTournamentEngine, G=GdrTournament;
var KEY='gdrTournament.v2';
var OLD_KEY='gdrTournament.v1';
var T=null, rng=null;

function $(id){ return document.getElementById(id); }
function esc(s){
  return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; });
}
function show(id, on){ var el=$(id); if(el) el.classList.toggle('hidden', !on); }
function chip(n){ return E.chipText(n); }
function moneyLine(line){
  return String(line).replace(/\$(\d+)\.00/g, function(_, n){ return chip(parseInt(n, 10)); });
}
function cardHTML(c, cls){
  if(c==null) return '<div class="card back '+(cls||'')+'"></div>';
  var r=E.RANKS[c>>2], s=c&3, red=(s===1||s===2);
  return '<div class="card'+(red?' red':'')+' '+(cls||'')+'"><span class="r">'+(r==='T'?'10':r)+'</span><span class="s">'+E.SYM[s]+'</span></div>';
}
function shortName(n){
  var parts=String(n||'').trim().split(/\s+/);
  return parts.length>1 ? parts[0]+' '+parts[parts.length-1].charAt(0)+'.' : String(n||'');
}
function actionVerb(last){
  if(!last) return '';
  if(/^All-in/.test(last)) return 'All-in';
  if(/^Raise/.test(last)) return 'Raise';
  if(/^Bet/.test(last)) return 'Bet';
  if(/^Call/.test(last)) return 'Call';
  if(/^Check/.test(last)) return 'Check';
  if(/^Fold/.test(last)) return 'Fold';
  return '';
}
function heroLabel(hole, board){
  if(!hole||hole.length<2) return '';
  if(board&&board.length>=3){
    var s=E.spokenHand(E.evalHand(hole.concat(board)), []);
    return s.charAt(0).toUpperCase()+s.slice(1);
  }
  if((hole[0]>>2)===(hole[1]>>2)) return 'Pocket '+E.RNP[hole[0]>>2];
  return '';
}
function rectOf(x,y,w,h){ return {l:x-w/2,t:y-h/2,r:x+w/2,b:y+h/2}; }
function hits(a,b,gap){ gap=gap||0; return a.l<b.r+gap && b.l<a.r+gap && a.t<b.b+gap && b.t<a.b+gap; }
/* Same ring as the cash table: Max at the bottom centre, the other seats
   clockwise around the outside of the rail. */
function seatCenters(n, W, H, sizes, heroSize, heroInTable){
  var pad=3, i, out=[], m=n-1;
  var sw=0, sh=0;
  for(i=1;i<n;i++){ sw=Math.max(sw, sizes[i].w); sh=Math.max(sh, sizes[i].h); }
  if(!sw) sw=90; if(!sh) sh=72;
  var hh=heroSize.h||sh;
  var xL=pad+sw/2, xR=Math.max(xL+8, W-pad-sw/2), yT=pad+sh/2, yB=Math.max(yT+8, H-pad-sh/2);
  out[0]={x:W/2, y:heroInTable?H-pad-hh/2:H-pad-sh/2};
  var wide=W>H*1.15 && W>=560;
  var midV=wide?0.15:Math.max(-1+2*(sh+8)/Math.max(1,yB-yT), 0.05);
  var arcV=wide?0.22:Math.min(18, sh*0.22)*2/Math.max(1,yB-yT);
  var cU=wide?0.92:1, bU=wide?0.78:1, tU=wide?0.34:0.34;
  var slots=[[-bU,1],[-1,midV],[-cU,-1+arcV],[-tU,-1],[tU,-1],[cU,-1+arcV],[1,midV],[bU,1]].map(function(uv){
    return {x:(xL+xR)/2+uv[0]*(xR-xL)/2, y:(yT+yB)/2+uv[1]*(yB-yT)/2};
  });
  var used=[];
  for(i=1;i<=m;i++){
    var si=m>=8?i-1:Math.min(7, Math.max(0, Math.round(i*9/(m+1))-1));
    while(used.indexOf(si)>=0 && si<7) si++;
    used.push(si);
    out[i]=slots[Math.min(si, 7)];
  }
  return out;
}
function ios(){
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
}

function playerOf(roster, name){
  if(!roster) return null;
  for(var i=0;i<roster.length;i++) if(roster[i].name===name) return roster[i];
  return null;
}
/* A saved game from before Jack was the season champion, or from before seats
   lived on the table, must not be resumed. Those saves keep the old stacks. */
function saveMatchesSeason(state){
  if(!state||!state.roster||!state.tables||!state.tables[0]||!state.tables[0].players||!state.tables[0].players.length) return false;
  var jack=playerOf(state.roster,'Jack'), max=playerOf(state.roster,'Max'), christian=playerOf(state.roster,'Christian');
  if(!jack||jack.seed!==1||jack.startStack!==15000) return false;
  if(!max||max.seed!==2||max.startStack!==13000) return false;
  if(!christian||christian.seed!==4||christian.startStack!==11500) return false;
  return true;
}
function save(){
  if(!T||!rng) return;
  try{
    var copy=JSON.parse(JSON.stringify(T, function(k, v){ return k==='_rng'?undefined:v; }));
    localStorage.setItem(KEY, JSON.stringify({rosterVersion:2, seed:T.seed, calls:rng.getCalls?rng.getCalls():0, state:copy}));
  }catch(e){}
}
function loadSaved(){
  try{ localStorage.removeItem(OLD_KEY); }catch(e){}
  try{
    var raw=localStorage.getItem(KEY);
    if(!raw) return null;
    var o=JSON.parse(raw);
    if(!saveMatchesSeason(o&&o.state)){ clearSave(); return null; }
    return o;
  }catch(e){ clearSave(); return null; }
}
function clearSave(){ try{ localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); }catch(e){} }

function flash(msg){
  var el=$('err');
  if(!el) return;
  el.textContent=msg||'';
}

function exportObject(){ return G.buildExport(T); }
function exportText(){ return JSON.stringify(exportObject(), null, 2); }
function exportName(){ return G.exportFilename(T); }

function fillExport(text){
  document.querySelectorAll('textarea.export').forEach(function(el){ el.value=text||''; });
}
function copyText(text){
  function ok(){ setStatus('Copied. Paste it into chat, or share the file.'); }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    return navigator.clipboard.writeText(text).then(ok).catch(function(){ fallback(); });
  }
  fallback();
  function fallback(){
    var ta=document.querySelector('textarea.export');
    if(!ta){ setStatus('Select the JSON and copy it.', 'warn'); return; }
    ta.focus(); ta.select();
    try{ document.execCommand('copy'); ok(); }
    catch(e){ setStatus('Select the JSON and copy it.', 'warn'); }
  }
}
function setStatus(msg, kind){
  document.querySelectorAll('[data-export-status]').forEach(function(el){
    el.textContent=msg||'';
    el.className=(kind==='warn'?'warn':'ok');
  });
}
function shareOrDownload(){
  var text=exportText(), name=exportName();
  fillExport(text);
  var file=null;
  try{ file=new File([text], name, {type:'application/json'}); }catch(e){}
  if(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
    navigator.share({files:[file], title:name}).then(function(){ setStatus('Shared '+name+'.'); }).catch(function(e){
      if(e&&e.name==='AbortError') return;
      download(text, name);
    });
    return;
  }
  download(text, name);
}
function download(text, name){
  try{
    var blob=new Blob([text], {type:'application/json'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url; a.download=name; a.rel='noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1500);
    setStatus(ios()?'If nothing opened, tap Copy, or select the JSON below.':'Saved '+name+'.');
  }catch(e){
    setStatus('Select the JSON and copy it.', 'warn');
  }
}
function openExport(){
  if(!T) return;
  var text=exportText();
  $('exportSheet').innerHTML=
    '<header><div class="brand">Hand history</div><button type="button" class="hbtn" id="btnCloseExport">Close</button></header>'+
    '<p data-export-status class="ok"></p>'+
    '<div class="row">'+
      '<button type="button" class="hbtn primary" id="btnShare">Export</button>'+
      '<button type="button" class="hbtn" id="btnCopy">Copy</button>'+
      '<button type="button" class="hbtn" id="btnSelect">Select JSON</button>'+
    '</div>'+
    '<p class="mut" style="margin:0;font-size:13px">'+(ios()
      ?'On iPhone, tap Export and choose Save to Files, then attach that file in chat. Or tap Copy and paste.'
      :'The file is the cash-game review format plus tournament blinds, places, and payouts. $1.00 in the history is 1 chip.')+'</p>'+
    '<textarea class="export" readonly spellcheck="false" aria-label="Hand history JSON"></textarea>';
  $('exportSheet').classList.remove('hidden');
  fillExport(text);
  $('btnCloseExport').onclick=function(){ $('exportSheet').classList.add('hidden'); };
  $('btnShare').onclick=shareOrDownload;
  $('btnCopy').onclick=function(){ copyText(exportText()); };
  $('btnSelect').onclick=function(){
    var ta=document.querySelector('#exportSheet textarea.export');
    if(!ta) return; ta.focus(); ta.select();
  };
}

function rosterHTML(){
  return G.ROSTER.slice().sort(function(a,b){ return a.seed-b.seed; }).map(function(p){
    var you=p.name==='Max'?' style="border-color:#f5c542"':'';
    return '<div'+you+'><b>'+p.seed+'. '+esc(p.name)+' · '+chip(p.stack)+'</b><small>'+esc(p.style)+'</small></div>';
  }).join('');
}

function standingsHTML(rows){
  var b=G.currentBlinds(T);
  var next=G.peekBlinds(T);
  var pay=G.PAYOUTS.map(function(p){ return p.label+' $'+p.amount; }).join(' · ');
  var head='<p class="mut" style="margin:0">Level '+b.level+' · '+chip(b.sb)+'/'+chip(b.bb)+
    (next!==b?' · next '+chip(next.sb)+'/'+chip(next.bb):'')+
    ' · '+G.fieldLeft(T)+' left<br>'+esc(pay)+'</p>';
  var list=rows.map(function(p){
    var right=p.alive?chip(p.stack)+'<br>'+E.bbText(p.stack, b.bb)+(p.table?' · T'+p.table:''):G.ordinal(p.place);
    return '<div class="plist'+(p.name==='Max'?' me':'')+(p.alive?'':' out')+'"><div><div class="nm">'+esc(p.name)+'</div><div class="mut">'+esc(p.style)+'</div></div><div class="right">'+right+'</div></div>';
  }).join('');
  return head+'<div class="list" style="margin-top:8px">'+list+'</div>';
}
function openField(){
  if(!T) return;
  $('fieldSheet').innerHTML=
    '<header><div class="brand">Field</div><button type="button" class="hbtn" id="btnCloseField">Close</button></header>'+
    '<div class="body">'+standingsHTML(G.standings(T))+'</div>';
  $('fieldSheet').classList.remove('hidden');
  $('btnCloseField').onclick=function(){ $('fieldSheet').classList.add('hidden'); };
}

function seatOrder(st){
  var ps=st.players.filter(function(p){ return !p.out && (p.stack>0||p.inHand); });
  var i=ps.findIndex(function(p){ return p.name==='Max'; });
  if(i>0) ps=ps.slice(i).concat(ps.slice(0, i));
  return ps;
}
function renderTable(){
  var st=T.tables[T.heroTable];
  var wrap=$('tableWrap');
  if(!st||!wrap) return;
  var order=seatOrder(st);
  var showAll=(st.phase==='done'&&st.result&&st.result.type==='showdown')||!!st.revealed;
  var winners=(st.result&&st.result.winners)||[];
  var html='';
  order.forEach(function(p){
    var isHero=p.name==='Max';
    var faceUp=p.inHand&&!p.folded&&p.hole&&p.hole.length===2&&(p.shown||showAll);
    var win=winners.indexOf(p.i)>=0&&st.phase==='done';
    var verb=actionVerb(p.last);
    var cls='seat'+(isHero?' hero':'')+(p.inHand&&p.folded?' folded':'')+(st.phase==='betting'&&st.toAct===p.i?' active':'')+(win?' winner':'');
    var pos=E.posLabel(st, p.i);
    var bb=E.bbText(p.stack, st.bbAmt);
    var inner='';
    if(isHero){
      var hc=p.hole&&p.hole.length?p.hole.map(function(c){ return cardHTML(c, (p.folded?'dim':'')+(win?' win':'')); }).join(''):'';
      var hn=p.inHand&&p.folded?'Folded':heroLabel(p.hole, st.board);
      inner='<div class="hole hero-cards">'+hc+'</div><div class="hero-col"><div class="plate">'+
        '<div class="hero-hand">'+esc(hn)+'</div><div class="nm">'+esc(p.name)+'</div>'+
        '<div class="meta"><span class="pos">'+esc(pos)+'</span><span class="stk">'+chip(p.stack)+' <small>'+esc(bb)+'</small></span></div></div>'+
        (win?'<div class="tag win">Wins</div>':'')+'</div>';
    } else {
      if(p.inHand&&!p.folded){
        inner+=faceUp?'<div class="hole shown">'+p.hole.map(function(c){ return cardHTML(c, win?'win':''); }).join('')+'</div>':'<div class="hole mini">'+cardHTML(null)+cardHTML(null)+'</div>';
      } else inner+='<div class="hole empty"></div>';
      inner+='<div class="plate"><div class="pos">'+esc(pos)+'</div><div class="nm" title="'+esc(p.name)+'">'+esc(shortName(p.name))+'</div>'+
        '<div class="stk">'+chip(p.stack)+'<small>'+esc(bb)+'</small></div></div>';
      if(win) inner+='<div class="tag win">Wins</div>';
      else if(verb && p.inHand && st.phase!=='done') inner+='<div class="tag'+(verb==='All-in'?' allin':verb==='Raise'||verb==='Bet'?' agg':'')+'">'+esc(verb)+'</div>';
    }
    html+='<div class="'+cls+'" data-i="'+p.i+'">'+inner+'</div>';
  });
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat,.chip,.dbtn'), function(el){ el.remove(); });
  wrap.insertAdjacentHTML('beforeend', html);
  var pot=$('potBox');
  if(st.phase==='done'&&st.result){
    var sent=E.winSentence(st);
    pot.className=st.result.type==='showdown'?'result':'result noshow';
    pot.textContent=sent||'Hand complete';
  } else {
    pot.className='';
    pot.textContent='Pot '+chip(E.potTotal(st));
  }
  var bhtml='';
  for(var i=0;i<5;i++) bhtml+=i<st.board.length?cardHTML(st.board[i]):'<div class="slot"></div>';
  $('board').innerHTML=bhtml;
  var logo=$('feltLogo');
  if(logo) logo.textContent=T.phase==='final'?'FINAL TABLE':(T.heroTable?'TABLE 2':'TABLE 1');
  layoutSeats(st, order);
}
function layoutSeats(st, order){
  var wrap=$('tableWrap'); if(!wrap) return;
  var TW=wrap.clientWidth, TH=wrap.clientHeight;
  if(!TW||!TH){
    if(!layoutSeats.pending){
      layoutSeats.pending=true;
      requestAnimationFrame(function(){ layoutSeats.pending=false; layoutSeats(st, order); });
    }
    return;
  }
  var seats=Array.prototype.slice.call(wrap.querySelectorAll('.seat'));
  var n=order.length;
  if(!n||seats.length!==n) return;
  var sizes=seats.map(function(el){ return {w:el.offsetWidth, h:el.offsetHeight}; });
  var heroIn=order[0]&&order[0].name==='Max';
  var centers=seatCenters(n, TW, TH, sizes, heroIn?sizes[0]:sizes[0], true);
  if(heroIn&&n>1){
    var hr=rectOf(centers[0].x, centers[0].y, sizes[0].w, sizes[0].h);
    for(var q=1;q<n;q++){
      var qr=rectOf(centers[q].x, centers[q].y, sizes[q].w, sizes[q].h);
      if(hits(qr, hr, 6)) centers[q]={x:centers[q].x, y:Math.max(sizes[q].h/2+2, hr.t-8-sizes[q].h/2)};
    }
  }
  if(!wrap.classList.contains('tight') && !layoutSeats.retry){
    var need=false;
    for(var a=0;a<n&&!need;a++) for(var b=a+1;b<n;b++){
      if(hits(rectOf(centers[a].x,centers[a].y,sizes[a].w,sizes[a].h), rectOf(centers[b].x,centers[b].y,sizes[b].w,sizes[b].h), 0)){ need=true; break; }
    }
    if(need){ wrap.classList.add('tight'); layoutSeats.retry=true; try{ renderTable(); } finally { layoutSeats.retry=false; } return; }
  }
  var felt=feltEllipse(wrap);
  seats.forEach(function(el, k){
    var w=sizes[k].w, h=sizes[k].h, c=centers[k];
    var x=c.x, y=c.y;
    // Keep the plate outside the rail. Nudge away from the felt centre until the
    // inner edge of the seat clears the ellipse, without leaving the table area.
    var guard=0;
    while(seatHitsFelt(x, y, w, h, felt) && guard++<8){
      var dx=x-felt.cx, dy=y-felt.cy, d=Math.sqrt(dx*dx+dy*dy)||1;
      x+=dx/d*3; y+=dy/d*3;
    }
    x=Math.min(Math.max(x, w/2+1), TW-w/2-1);
    y=Math.min(Math.max(y, h/2+1), TH-h/2-1);
    el.style.left=(x-w/2)+'px';
    el.style.top=(y-h/2)+'px';
    centers[k]={x:x, y:y};
  });
  var pot=$('potBox'), board=$('board');
  var topB=0, botT=TH;
  centers.forEach(function(c, k){
    var r=rectOf(c.x, c.y, sizes[k].w, sizes[k].h);
    if(r.t<TH*0.28) topB=Math.max(topB, r.b);
    if(r.b>TH*0.72) botT=Math.min(botT, r.t);
  });
  var bh=board.offsetHeight||60, ph=pot.offsetHeight||28;
  var cy=topB+(botT-topB)*0.42;
  var by=Math.round(cy), py=Math.round(by+bh/2+8+ph/2);
  board.style.left=(TW/2)+'px'; board.style.top=by+'px';
  pot.style.left=(TW/2)+'px'; pot.style.top=py+'px';
  order.forEach(function(p, k){
    if(p.i===st.button){
      var spot=towardFelt(centers[k], sizes[k], felt, 16, 16);
      var d=document.createElement('div');
      d.className='dbtn'; d.title='Dealer button'; d.textContent='D';
      d.style.left=spot.x+'px'; d.style.top=spot.y+'px';
      wrap.appendChild(d);
    }
    if(p.bet>0 && st.phase!=='done'){
      var chipEl=document.createElement('div');
      var agg=st.streetAggressor===p.i && st.phase==='betting';
      chipEl.className='chip'+(agg?' agg':'');
      chipEl.innerHTML='<i></i>'+chip(p.bet);
      wrap.appendChild(chipEl);
      var cw=chipEl.offsetWidth||54, ch=chipEl.offsetHeight||23;
      var cs=towardFelt(centers[k], sizes[k], felt, cw, ch);
      chipEl.style.left=cs.x+'px'; chipEl.style.top=cs.y+'px';
    }
  });
}
function feltEllipse(wrap){
  var f=$('felt');
  if(!f) return {cx:0, cy:0, rx:1, ry:1};
  var fr=f.getBoundingClientRect(), wr=wrap.getBoundingClientRect();
  return {cx:fr.left-wr.left+fr.width/2, cy:fr.top-wr.top+fr.height/2, rx:Math.max(1, fr.width/2), ry:Math.max(1, fr.height/2)};
}
function outsideFelt(x, y, felt){
  var nx=(x-felt.cx)/felt.rx, ny=(y-felt.cy)/felt.ry;
  return nx*nx+ny*ny>1;
}
function seatHitsFelt(x, y, w, h, felt){
  var ix, iy;
  for(iy=0;iy<=4;iy++) for(ix=0;ix<=4;ix++){
    if(!outsideFelt(x-w/2+w*ix/4, y-h/2+h*iy/4, felt)) return true;
  }
  return false;
}
function towardFelt(center, size, felt, w, h){
  var dx=felt.cx-center.x, dy=felt.cy-center.y, d=Math.sqrt(dx*dx+dy*dy)||1;
  dx/=d; dy/=d;
  var dist=Math.max(size.w, size.h)*0.42+Math.max(w, h)*0.35;
  var x=center.x+dx*dist, y=center.y+dy*dist;
  if(outsideFelt(x, y, felt)){
    x=center.x+dx*(dist+10);
    y=center.y+dy*(dist+10);
  }
  return {x:x, y:y};
}

function renderMeta(){
  var b=G.currentBlinds(T);
  var left=G.handsUntilNextLevel(T);
  var st=T.tables[T.heroTable];
  var live=st&&st.players.filter(function(p){ return p.name==='Max'; })[0];
  var max=T.roster.filter(function(p){ return p.name==='Max'; })[0];
  var stack=live?live.stack:max.stack;
  $('meta').innerHTML='<div><b>Level '+b.level+'</b> '+chip(b.sb)+'/'+chip(b.bb)+'</div>'+
    '<div class="sub">'+(left==null?'Final level':left+' to blinds')+' · '+G.fieldLeft(T)+' left · '+E.bbText(stack, b.bb)+'</div>';
}
function renderTicker(){
  var st=T.tables[T.heroTable];
  var lines=[];
  if(st&&st.hh) lines=st.hh.slice(-4).map(moneyLine);
  if(!lines.length) lines=T.log.slice(-3);
  $('ticker').innerHTML=lines.map(function(l){ return '<div>'+esc(l)+'</div>'; }).join('');
}
function renderControls(){
  var box=$('controls'), prompt=$('prompt');
  flash('');
  if(T.status==='hero'){
    var w=G.widget(T.tables[T.heroTable]);
    if(!w){ box.innerHTML=''; prompt.textContent=''; return; }
    prompt.textContent=w.prompt;
    var html='';
    if(w.quick&&w.quick.length){
      html+='<div class="quick">';
      w.quick.forEach(function(q){
        if(q.enabled){
          var act=q.action==='allin'?'allin':'raise '+(q.to||0);
          html+='<button type="button" class="abtn bet'+(q.allin?' danger':'')+'" data-act="'+esc(act)+'">'+esc(q.label)+'</button>';
        } else {
          html+='<button type="button" class="abtn bet" disabled>'+esc(q.label)+'</button>';
        }
      });
      html+='</div>';
    }
    var n=w.options.length;
    var cls=n<=1?'one':n===3||n>=5?'three':'';
    html+='<div class="acts '+cls+'">';
    w.options.forEach(function(o){
      var c='abtn';
      if(o.kind==='fold'||o.action==='fold') c+=' fold';
      else if(o.kind==='call'||o.kind==='check'||o.action==='call'||o.action==='check') c+=' call';
      else c+=' bet';
      if(o.danger) c+=' danger';
      var act=o.action==='raise'||o.action==='allin'?(o.action==='allin'?'allin':'raise '+(o.to||0)):o.action;
      html+='<button type="button" class="'+c+'" data-act="'+esc(act)+'">'+esc(o.label)+'</button>';
    });
    html+='</div>';
    if(w.allowCustom){
      html+='<div class="custom"><input id="customAmt" type="text" inputmode="numeric" placeholder="Raise to, in chips" aria-label="Raise to, in chips" autocomplete="off"><button type="button" id="customGo">Go</button></div>';
    }
    box.innerHTML=html;
    Array.prototype.forEach.call(box.querySelectorAll('[data-act]'), function(btn){
      btn.addEventListener('click', function(){ act(btn.getAttribute('data-act')); });
    });
    if($('customGo')){
      $('customGo').onclick=submitCustom;
      $('customAmt').addEventListener('keydown', function(ev){ if(ev.key==='Enter'){ ev.preventDefault(); submitCustom(); } });
    }
    return;
  }
  var st=T.tables[T.heroTable];
  var sent=st&&st.phase==='done'?E.winSentence(st):'';
  if(T.status==='next'||T.status==='eliminated'||T.status==='complete'){
    prompt.textContent=sent||'Hand complete.';
    var label=T.status==='next'?'Next hand':'Results';
    box.innerHTML='<button type="button" class="abtn next" id="btnNext">'+label+'</button>';
    $('btnNext').onclick=function(){ if(T.status==='next') goNext(); else showResults(); };
    return;
  }
  prompt.textContent='';
  box.innerHTML='';
}
function renderPlay(){
  show('start', false); show('breakScreen', false); show('endScreen', false); show('play', true);
  renderMeta(); renderTicker(); renderControls(); renderTable();
}
function renderBreak(){
  show('start', false); show('play', false); show('endScreen', false); show('breakScreen', true);
  var b=G.peekBlinds(T);
  var rows=G.standings(T).filter(function(p){ return p.alive; });
  $('breakScreen').innerHTML=
    '<h1>Break</h1>'+
    '<p class="mut" style="max-width:640px;text-align:center">Eight players. One table from here. Next blinds are level '+b.level+' · '+chip(b.sb)+' / '+chip(b.bb)+'.</p>'+
    '<div class="list">'+rows.map(function(p){
      return '<div class="plist'+(p.name==='Max'?' me':'')+'"><div><div class="nm">'+esc(p.name)+'</div><div class="mut">'+esc(p.style)+'</div></div><div class="right">'+chip(p.stack)+'<br>'+E.bbText(p.stack, b.bb)+'</div></div>';
    }).join('')+'</div>'+
    '<div class="list"><div class="plist"><div><div class="nm">Payouts</div><div class="mut">$20 buy-in · $320 pool · no rebuys</div></div><div class="right">'+G.PAYOUTS.map(function(p){ return p.label+' $'+p.amount; }).join('<br>')+'</div></div></div>'+
    '<div class="row"><button type="button" class="hbtn" id="btnField2">Field</button><button type="button" class="hbtn" id="btnExport2">Export</button><button type="button" class="abtn next" id="btnFT" style="min-width:220px">Start final table</button></div>';
  $('btnFT').onclick=function(){ try{ G.continueFromBreak(T, rng); save(); render(); }catch(e){ flash(e.message); } };
  $('btnField2').onclick=openField;
  $('btnExport2').onclick=openExport;
}
function renderEnd(){
  show('start', false); show('play', false); show('breakScreen', false); show('endScreen', true);
  var place=T.places.Max;
  var pay=place?G.payoutFor(place):null;
  var title=place===1?'You win':place?G.ordinal(place):'Tournament over';
  var money=pay&&pay.amount?('$'+pay.amount):'$0';
  var winner=T.winner?(T.winner==='Max'?'You have the chips.':esc(T.winner)+' wins the tournament.'):'';
  $('endScreen').innerHTML=
    '<h1>'+esc(title)+'</h1>'+
    '<p class="mut">'+winner+'</p>'+
    '<div style="font-size:32px;font-weight:800;color:'+(pay&&pay.amount?'var(--up)':'var(--mut)')+'">'+esc(money)+'</div>'+
    '<p class="mut">'+T.history.length+' hands · '+T.decisions.length+' decisions · '+chip(T.roster.filter(function(p){ return p.name==='Max'; })[0].startStack)+' starting stack</p>'+
    '<div class="list">'+G.standings(T).map(function(p){
      var right=p.place?G.ordinal(p.place)+(G.payoutFor(p.place).amount?' · $'+G.payoutFor(p.place).amount:''):'';
      return '<div class="plist'+(p.name==='Max'?' me':'')+'"><div class="nm">'+esc(p.name)+'</div><div class="right">'+right+'</div></div>';
    }).join('')+'</div>'+
    '<p data-export-status class="ok"></p>'+
    '<div class="row"><button type="button" class="hbtn primary" id="btnShare3">Export hand history</button><button type="button" class="hbtn" id="btnCopy3">Copy</button><button type="button" class="hbtn" id="btnNew">New tournament</button></div>'+
    '<p class="mut" style="max-width:640px;font-size:13px">'+(ios()
      ?'On iPhone, tap Export hand history → Save to Files, then attach the JSON in chat. Copy works if sharing does not.'
      :'Download the JSON or copy it. The importer reads it like a cash GDR export. $1.00 in the file is 1 tournament chip.')+'</p>'+
    '<textarea class="export" readonly spellcheck="false" aria-label="Hand history JSON" style="max-width:720px;min-height:180px"></textarea>'+
    '<p><a href="../index.html">Back to cash rehearsal</a></p>';
  fillExport(exportText());
  $('btnShare3').onclick=shareOrDownload;
  $('btnCopy3').onclick=function(){ copyText(exportText()); };
  $('btnNew').onclick=function(){
    if(!confirm('Start a new tournament? Export this one first if you still need it.')) return;
    clearSave(); T=null; rng=null; showStart();
  };
}
function render(){
  if(!T){ showStart(); return; }
  if(T.status==='break') return renderBreak();
  if((T.status==='complete'||T.status==='eliminated')&&T.endSeen) return renderEnd();
  renderPlay();
}
function showStart(){
  show('play', false); show('breakScreen', false); show('endScreen', false); show('start', true);
  $('roster').innerHTML=rosterHTML();
  var saved=loadSaved();
  $('btnResume').classList.toggle('hidden', !saved);
}
function showResults(){
  try{
    if(T.status==='eliminated') G.simRest(T, rng);
    T.endSeen=true;
    save();
    render();
  }catch(e){ flash(e.message||String(e)); }
}
function goNext(){
  try{
    G.nextHand(T, rng);
    save();
    render();
  }catch(e){ flash(e.message||String(e)); }
}
function act(spec){
  try{
    G.heroAct(T, rng, spec);
    save();
    render();
  }catch(e){ flash(e.message||String(e)); }
}
function submitCustom(){
  var raw=($('customAmt').value||'').replace(/[,\s]/g,'');
  if(!raw){ flash('Enter a raise-to amount in chips.'); return; }
  var n=parseInt(raw, 10);
  if(!isFinite(n)){ flash('Enter a whole number of chips.'); return; }
  if(n%10){ flash('Chip amounts step by 10.'); return; }
  act('raise '+n);
}

function startNew(){
  var saved=loadSaved();
  if(saved&&saved.state&&saved.state.status!=='complete'){
    if(!confirm('A tournament is saved on this device. Start a new one and replace it?')) return;
  }
  var sess=parseInt($('sess').value, 10);
  var seed=(Date.now()^((Math.random()*0x7fffffff)>>>0))>>>0 || 1;
  rng=G.makeRng(seed);
  try{
    T=G.createTournament({rng:rng, seed:seed, session:isFinite(sess)?sess:null});
  }catch(e){ alert(e.message||String(e)); return; }
  save();
  render();
}
function resume(){
  var o=loadSaved();
  if(!o) return;
  T=o.state;
  rng=G.restoreRng(o.seed, o.calls||0);
  T._rng=rng;
  render();
}

function bind(){
  document.documentElement.classList.toggle('ios', ios());
  $('btnStart').onclick=startNew;
  $('btnResume').onclick=resume;
  $('btnField').onclick=openField;
  $('btnExport').onclick=openExport;
  $('btnCash').onclick=function(){
    if(T&&T.status!=='complete'&&!confirm('Leave this tournament? It stays saved on this device.')) return;
    location.href='../index.html';
  };
  showStart();
  window.addEventListener('resize', function(){
    var wrap=$('tableWrap');
    if(wrap) wrap.classList.remove('tight');
    if(T && $('play') && !$('play').classList.contains('hidden')) renderTable();
  });
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', bind);
else bind();

if('serviceWorker' in navigator){
  var ok=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
  if(ok) window.addEventListener('load', function(){
    var had=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function(){
      if(!had){ had=true; return; }
      try{
        if(sessionStorage.getItem('gdrSwReloaded')==='1') return;
        sessionStorage.setItem('gdrSwReloaded','1');
      }catch(e){}
      location.reload();
    });
    navigator.serviceWorker.register('../sw.js').catch(function(){});
    setTimeout(function(){ try{ sessionStorage.removeItem('gdrSwReloaded'); }catch(e){} }, 15000);
  });
}
})();
