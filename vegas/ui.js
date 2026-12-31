/* Vegas table UI. Cash and tournament stay on their own pages. */
(function(){
'use strict';
if(typeof document==='undefined') return;
var E=GdrVegasEngine, G=GdrVegas;
var KEY='gdrVegas.v1';
var NEXT_KEY='gdrVegasNext';
var S=null, rng=null;

function $(id){ return document.getElementById(id); }
function esc(s){
  return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; });
}
function show(id, on){ var el=$(id); if(el) el.classList.toggle('hidden', !on); }
function money(n){ return E.chipText(n); }
function cardHTML(c, cls){
  if(c==null) return '<div class="card back '+(cls||'')+'"></div>';
  var r=E.RANKS[c>>2], s=c&3, red=(s===1||s===2);
  return '<div class="card'+(red?' red':'')+' '+(cls||'')+'"><span class="r">'+(r==='T'?'10':r)+'</span><span class="s">'+E.SYM[s]+'</span></div>';
}
function chipClass(cents){
  var d=Math.round(cents/100);
  if(d>=100) return 'k';
  if(d>=25) return 'g';
  if(d>=5) return 'r';
  return 'w';
}
function stackHTML(cents, bb){
  return '<span class="caschip '+chipClass(cents)+'" aria-hidden="true"></span>'+money(cents)+(bb!=null?' <small>'+esc(bb)+'</small>':'');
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
function seatCenters(n, W, H, sizes){
  var pad=2, i, out=[], m=n-1;
  var sw=0, sh=0;
  for(i=1;i<n;i++){ sw=Math.max(sw, sizes[i].w); sh=Math.max(sh, sizes[i].h); }
  if(!sw) sw=78; if(!sh) sh=58;
  var hh=sizes[0]?sizes[0].h:sh;
  var xL=pad+sw/2, xR=Math.max(xL+8, W-pad-sw/2);
  var yT=pad+sh/2, yB=Math.max(yT+8, H-pad-hh-sh*0.15);
  out[0]={x:W/2, y:H-pad-hh/2};
  var slots9=[
    [0.00, 0.00],
    [0.02, 0.78],
    [0.02, 0.50],
    [0.02, 0.22],
    [0.28, 0.02],
    [0.72, 0.02],
    [0.98, 0.22],
    [0.98, 0.50],
    [0.98, 0.78]
  ];
  var slots10=[
    [0.00, 0.00],
    [0.02, 0.80],
    [0.02, 0.56],
    [0.02, 0.32],
    [0.18, 0.04],
    [0.50, 0.00],
    [0.82, 0.04],
    [0.98, 0.32],
    [0.98, 0.56],
    [0.98, 0.80]
  ];
  var slots=n>=10?slots10:slots9;
  for(i=1;i<=m;i++){
    var s=slots[Math.min(i, slots.length-1)];
    out[i]={x:xL+s[0]*(xR-xL), y:yT+s[1]*(yB-yT)};
  }
  return out;
}
function ios(){
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
}
function nextNumber(){
  var n=1;
  try{ var v=parseInt(localStorage.getItem(NEXT_KEY),10); if(Number.isInteger(v)&&v>n) n=v; }catch(e){}
  return n;
}
function rememberNext(n){
  try{ localStorage.setItem(NEXT_KEY, String(n)); }catch(e){}
}
function save(){
  if(!S||!rng) return;
  try{
    var copy=JSON.parse(JSON.stringify(S, function(k, v){ return k==='_rng'?undefined:v; }));
    localStorage.setItem(KEY, JSON.stringify({seed:S.seed, calls:rng.getCalls?rng.getCalls():0, state:copy}));
  }catch(e){}
}
function loadSaved(){
  try{
    var raw=localStorage.getItem(KEY);
    if(!raw) return null;
    var o=JSON.parse(raw);
    if(!o||!o.state||o.state.mode!=='vegas'||!o.state.table) return null;
    return o;
  }catch(e){ return null; }
}
function clearSave(){ try{ localStorage.removeItem(KEY); }catch(e){} }
function flash(msg){ var el=$('err'); if(el) el.textContent=msg||''; }

function exportText(){ return JSON.stringify(G.buildExport(S), null, 2); }
function exportName(){ return G.exportFilename(S); }
function fillExport(text){
  document.querySelectorAll('textarea.export').forEach(function(el){ el.value=text||''; });
}
function setStatus(msg, kind){
  document.querySelectorAll('[data-export-status]').forEach(function(el){
    el.textContent=msg||'';
    el.className=(kind==='warn'?'warn':'ok');
  });
}
function copyText(text){
  function ok(){ setStatus('Copied. Paste it into chat, or share the file.'); }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    return navigator.clipboard.writeText(text).then(ok).catch(fallback);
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
function download(text, name){
  try{
    var blob=new Blob([text], {type:'application/json'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');
    a.href=url; a.download=name; a.rel='noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1500);
    setStatus(ios()?'If nothing opened, tap Copy, or select the JSON below.':'Saved '+name+'.');
  }catch(e){ setStatus('Select the JSON and copy it.', 'warn'); }
}
function shareOrDownload(){
  var text=exportText(), name=exportName(), file=null;
  fillExport(text);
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
function openExport(){
  if(!S) return;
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
      ?'On iPhone, tap Export and choose Save to Files, then attach that file in chat.'
      :'Same gdr-html-export-v1 shape, plus Vegas stakes, room, rake, drop, and tips.')+'</p>'+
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
function openTips(){
  $('tipsSheet').innerHTML=
    '<header><div class="brand">Etiquette</div><button type="button" class="hbtn" id="btnCloseTips">Close</button></header>'+
    '<div class="body"><div class="tips"><b>Casino etiquette</b>'+
    '<div>Verbal declarations are binding. No string bets. One oversized chip with no announcement is only a call. Act in turn. Protect your cards.</div></div></div>';
  $('tipsSheet').classList.remove('hidden');
  $('btnCloseTips').onclick=function(){ $('tipsSheet').classList.add('hidden'); };
}

function seatOrder(st){
  var ps=st.players.filter(function(p){ return !p.out && (p.stack>0||p.inHand); });
  var i=ps.findIndex(function(p){ return p.name==='Max'; });
  if(i>0) ps=ps.slice(i).concat(ps.slice(0, i));
  return ps;
}
function renderTable(){
  var st=S.table, wrap=$('tableWrap');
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
        '<div class="hero-hand">'+esc(hn)+'</div><div class="nm">Max</div>'+
        '<div class="meta"><span class="pos">'+esc(pos)+'</span><span class="stk">'+stackHTML(p.stack, bb)+'</span></div></div>'+
        (win?'<div class="tag win">Wins</div>':'')+'</div>';
    } else {
      if(p.inHand&&!p.folded){
        inner+=faceUp?'<div class="hole shown">'+p.hole.map(function(c){ return cardHTML(c, win?'win':''); }).join('')+'</div>':'<div class="hole mini">'+cardHTML(null)+cardHTML(null)+'</div>';
      } else inner+='<div class="hole empty"></div>';
      inner+='<div class="plate"><div class="pos">'+esc(pos)+'</div><div class="nm" title="'+esc(p.name)+'">'+esc(p.name)+'</div>'+
        '<div class="stk">'+stackHTML(p.stack, bb)+'</div></div>';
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
    pot.className=(st.result.type==='showdown'?'result':'result noshow')+(S.celebrate?' big':'');
    pot.textContent=sent||'Hand complete';
  } else {
    pot.className='';
    pot.textContent='Pot '+money(E.potTotal(st));
  }
  var bhtml='';
  for(var i=0;i<5;i++) bhtml+=i<st.board.length?cardHTML(st.board[i]):'<div class="slot"></div>';
  $('board').innerHTML=bhtml;
  var logo=$('feltLogo');
  if(logo) logo.textContent=S.stakes+'  '+S.seatsN+'-handed';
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
  var centers=seatCenters(n, TW, TH, sizes);
  if(!wrap.classList.contains('tight') && !layoutSeats.retry){
    var need=false, a, b;
    for(a=0;a<n&&!need;a++) for(b=a+1;b<n;b++){
      if(hits(rectOf(centers[a].x,centers[a].y,sizes[a].w,sizes[a].h), rectOf(centers[b].x,centers[b].y,sizes[b].w,sizes[b].h), 0)){ need=true; break; }
    }
    if(need){ wrap.classList.add('tight'); layoutSeats.retry=true; try{ renderTable(); } finally { layoutSeats.retry=false; } return; }
  }
  var felt=feltEllipse(wrap);
  seats.forEach(function(el, k){
    var w=sizes[k].w, h=sizes[k].h, c=centers[k], x=c.x, y=c.y, guard=0;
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
  var sep=0;
  while(sep++<8){
    var moved=false, i, j;
    for(i=0;i<n;i++) for(j=i+1;j<n;j++){
      var ri=rectOf(centers[i].x, centers[i].y, sizes[i].w, sizes[i].h);
      var rj=rectOf(centers[j].x, centers[j].y, sizes[j].w, sizes[j].h);
      if(!hits(ri, rj, 2)) continue;
      var dx=centers[j].x-centers[i].x, dy=centers[j].y-centers[i].y, d=Math.sqrt(dx*dx+dy*dy)||1;
      var push=3;
      if(i!==0){ centers[i].x-=dx/d*push; centers[i].y-=dy/d*push; }
      if(j!==0){ centers[j].x+=dx/d*push; centers[j].y+=dy/d*push; }
      moved=true;
    }
    if(!moved) break;
    seats.forEach(function(el, k){
      var w=sizes[k].w, h=sizes[k].h;
      centers[k].x=Math.min(Math.max(centers[k].x, w/2+1), TW-w/2-1);
      centers[k].y=Math.min(Math.max(centers[k].y, h/2+1), TH-h/2-1);
      el.style.left=(centers[k].x-w/2)+'px';
      el.style.top=(centers[k].y-h/2)+'px';
    });
  }
  var pot=$('potBox'), board=$('board');
  var topB=0, botT=TH;
  centers.forEach(function(c, k){
    var r=rectOf(c.x, c.y, sizes[k].w, sizes[k].h);
    if(r.t<TH*0.34) topB=Math.max(topB, r.b);
    if(r.b>TH*0.66) botT=Math.min(botT, r.t);
  });
  if(botT<=topB+40){ topB=felt.cy-felt.ry*0.35; botT=felt.cy+felt.ry*0.45; }
  var bh=board.offsetHeight||48, ph=pot.offsetHeight||26;
  var cy=Math.round((topB+botT)/2 - 8);
  board.style.left=(TW/2)+'px'; board.style.top=cy+'px';
  pot.style.left=(TW/2)+'px'; pot.style.top=Math.round(cy+bh/2+6+ph/2)+'px';
  var potR=rectOf(TW/2, parseFloat(pot.style.top)||TH/2, (pot.offsetWidth||70)+8, (pot.offsetHeight||26)+6);
  var boardR=rectOf(TW/2, parseFloat(board.style.top)||TH/2, (board.offsetWidth||160)+6, (board.offsetHeight||48)+6);
  var placed=[potR, boardR];
  seats.forEach(function(el, k){
    placed.push(rectOf(centers[k].x, centers[k].y, sizes[k].w, sizes[k].h));
  });
  function clearSpot(x, y, w, h, from){
    var tries=[[x,y]], k, ang, rad, i, hit, r;
    for(k=1;k<=14;k++){
      rad=7*k;
      for(ang=0;ang<8;ang++){
        tries.push([x+Math.cos(ang*Math.PI/4)*rad, y+Math.sin(ang*Math.PI/4)*rad]);
      }
    }
    if(from){
      tries.push([from.x+(felt.cx-from.x)*0.42, from.y+(felt.cy-from.y)*0.42]);
      tries.push([from.x+(felt.cx-from.x)*0.62, from.y+(felt.cy-from.y)*0.62]);
      tries.push([felt.cx+(from.x-felt.cx)*0.55, felt.cy+(from.y-felt.cy)*0.55]);
    }
    for(k=0;k<tries.length;k++){
      x=Math.min(Math.max(tries[k][0], w/2+1), TW-w/2-1);
      y=Math.min(Math.max(tries[k][1], h/2+1), TH-h/2-1);
      r=rectOf(x, y, w, h); hit=false;
      for(i=0;i<placed.length;i++){ if(hits(r, placed[i], 6)){ hit=true; break; } }
      if(!hit){ placed.push(r); return {x:x, y:y}; }
    }
    if(from){
      x=from.x+(felt.cx-from.x)*0.5;
      y=from.y+(felt.cy-from.y)*0.5;
    }
    x=Math.min(Math.max(x, w/2+1), TW-w/2-1);
    y=Math.min(Math.max(y, h/2+1), TH-h/2-1);
    placed.push(rectOf(x, y, w, h));
    return {x:x, y:y};
  }
  order.forEach(function(p, k){
    if(p.i===st.button){
      var spot=towardFelt(centers[k], sizes[k], felt, 28, 28);
      spot=clearSpot(spot.x, spot.y, 28, 28, centers[k]);
      var d=document.createElement('div');
      d.className='dbtn'; d.title='Dealer button'; d.textContent='D';
      d.style.left=spot.x+'px'; d.style.top=spot.y+'px';
      wrap.appendChild(d);
    }
    if(p.bet>0 && st.phase!=='done'){
      var chipEl=document.createElement('div');
      var agg=st.streetAggressor===p.i && st.phase==='betting';
      chipEl.className='chip'+(agg?' agg':'');
      chipEl.innerHTML='<span class="caschip '+chipClass(p.bet)+'"></span>'+money(p.bet);
      wrap.appendChild(chipEl);
      var cw=chipEl.offsetWidth||54, ch=chipEl.offsetHeight||22;
      var cs=towardFelt(centers[k], sizes[k], felt, cw, ch);
      cs=clearSpot(cs.x, cs.y, cw, ch, centers[k]);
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
  if(outsideFelt(x, y, felt)){ x=center.x+dx*(dist+10); y=center.y+dy*(dist+10); }
  return {x:x, y:y};
}
function renderMeta(){
  var h=S.table.players.filter(function(p){ return p.name==='Max'; })[0];
  var stack=h?h.stack:0;
  $('meta').innerHTML='<div><b>'+esc(S.session)+'</b> '+esc(S.stakes)+'</div>'+
    '<div class="sub">Hand '+Math.min(S.history.length+(S.table.phase==='done'?0:1), S.handLimit)+'/'+S.handLimit+
    ' · '+money(stack)+' · rake '+money(S.maxRakeTotal||0)+'</div>';
}
function renderTicker(){
  var st=S.table, lines=[];
  if(S.talk&&S.talk.length) lines.push(S.talk[S.talk.length-1]);
  if(st&&st.hh) lines=lines.concat(st.hh.slice(-3));
  if(S.lastEcon&&st.phase==='done'){
    lines.push('Rake '+money(S.lastEcon.rake)+' · drop '+money(S.lastEcon.drop)+' · tip '+money(S.lastEcon.tip));
  }
  $('ticker').innerHTML=lines.map(function(l){ return '<div>'+esc(l)+'</div>'; }).join('');
}
function renderControls(){
  var box=$('controls'), prompt=$('prompt');
  flash('');
  if(S.status==='hero'){
    var w=G.widget(S.table);
    if(!w){ box.innerHTML=''; prompt.textContent=''; return; }
    prompt.textContent=w.prompt;
    var html='';
    if(w.quick&&w.quick.length){
      html+='<div class="quick">';
      w.quick.forEach(function(q){
        if(q.enabled){
          var act=q.action==='allin'?'allin':'raise '+(q.to||0);
          html+='<button type="button" class="abtn bet'+(q.allin?' danger':'')+'" data-act="'+esc(act)+'">'+esc(q.label)+'</button>';
        } else html+='<button type="button" class="abtn bet" disabled>'+esc(q.label)+'</button>';
      });
      html+='</div>';
    }
    var n=w.options.length;
    html+='<div class="acts '+(n<=1?'one':n===3||n>=5?'three':'')+'">';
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
      html+='<div class="custom"><input id="customAmt" type="text" inputmode="numeric" placeholder="Raise to, whole dollars" aria-label="Raise to, whole dollars" autocomplete="off"><button type="button" id="customGo">Go</button></div>';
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
  if(S.status==='next'){
    prompt.textContent=S.lastSentence||'Hand complete.';
    box.innerHTML='<button type="button" class="abtn next" id="btnNext">Next hand</button>';
    $('btnNext').onclick=goNext;
    return;
  }
  prompt.textContent='';
  box.innerHTML='';
}
function renderPlay(){
  show('start', false); show('rebuyScreen', false); show('endScreen', false); show('play', true);
  renderMeta(); renderTicker(); renderControls(); renderTable();
}
function renderRebuy(){
  show('start', false); show('play', false); show('endScreen', false); show('rebuyScreen', true);
  $('rebuyScreen').innerHTML=
    '<h1 class="neon">Felted</h1>'+
    '<p class="mut">You can rebuy for '+money(S.buyin)+' and keep the session going, or cash out.</p>'+
    '<div class="row"><button type="button" class="hbtn primary" id="btnRebuy">Rebuy '+money(S.buyin)+'</button>'+
    '<button type="button" class="hbtn" id="btnCashOut">Cash out</button>'+
    '<button type="button" class="hbtn" id="btnExportR">Export</button></div>';
  $('btnRebuy').onclick=function(){ try{ G.rebuy(S, rng); save(); render(); }catch(e){ flash(e.message); } };
  $('btnCashOut').onclick=function(){ G.cashOut(S); save(); render(); };
  $('btnExportR').onclick=openExport;
}
function summaryHTML(){
  var exp=G.buildExport(S);
  var v=exp.vegas;
  var net=v.net;
  return '<div class="plist"><div>Hands</div><div>'+S.history.length+' / '+S.handLimit+'</div></div>'+
    '<div class="plist"><div>Stakes · buy-in</div><div>'+esc(S.stakes)+' · '+money(S.buyin)+(S.rebuys?' · '+S.rebuys+' rebuy':'')+'</div></div>'+
    '<div class="plist"><div>Room</div><div>'+esc(S.room.label)+'</div></div>'+
    '<div class="plist"><div>Rake you paid</div><div>'+money(S.maxRakeTotal||0)+'</div></div>'+
    '<div class="plist"><div>Drop you paid</div><div>'+money(S.maxDropTotal||0)+'</div></div>'+
    '<div class="plist"><div>Dealer tips</div><div>'+money(S.tipTotal)+'</div></div>'+
    '<div class="plist"><div class="mut">Table rake · drop</div><div class="mut">'+money(S.rakeTotal)+' · '+money(S.dropTotal)+'</div></div>'+
    '<div class="plist"><div>Cash out</div><div>'+money(exp.cashout)+'</div></div>'+
    '<div class="plist"><div>Net</div><div style="color:'+(net>=0?'var(--up)':'var(--down)')+'">'+esc(v.netMoney)+'</div></div>'+
    '<p class="mut" style="margin:0;font-size:12px">Net is cash-out minus buy-in and rebuys. Rake and drop already left the pots you won.</p>';
}
function renderEnd(){
  show('start', false); show('play', false); show('rebuyScreen', false); show('endScreen', true);
  var exp=G.buildExport(S);
  $('endScreen').innerHTML=
    '<h1 class="neon">Session '+esc(S.session)+'</h1>'+
    '<p class="mut">'+esc(S.reason==='busted'?'Cashed out after a bust.':'Session complete.')+'</p>'+
    summaryHTML()+
    '<p data-export-status class="ok"></p>'+
    '<div class="row"><button type="button" class="hbtn primary" id="btnShare3">Export hand history</button><button type="button" class="hbtn" id="btnCopy3">Copy</button><button type="button" class="hbtn" id="btnNew">New session</button></div>'+
    '<textarea class="export" readonly spellcheck="false" aria-label="Hand history JSON" style="max-width:720px;min-height:180px"></textarea>'+
    '<p><a href="../index.html">Back to cash rehearsal</a></p>';
  fillExport(JSON.stringify(exp, null, 2));
  $('btnShare3').onclick=shareOrDownload;
  $('btnCopy3').onclick=function(){ copyText(exportText()); };
  $('btnNew').onclick=function(){
    if(!confirm('Start a new Vegas session? Export this one first if you still need it.')) return;
    clearSave(); S=null; rng=null; showStart();
  };
}
function render(){
  if(!S){ showStart(); return; }
  if(S.status==='rebuy') return renderRebuy();
  if(S.status==='complete'||S.complete) return renderEnd();
  renderPlay();
}
function showStart(){
  show('play', false); show('rebuyScreen', false); show('endScreen', false); show('start', true);
  var saved=loadSaved();
  $('btnResume').classList.toggle('hidden', !saved);
  var hint=$('sessHint');
  if(hint) hint.textContent='Next Vegas session: '+G.pad3(nextNumber())+'. This counter stays on this device.';
  syncCustom();
}
function goNext(){
  try{ G.nextHand(S, rng); save(); render(); }
  catch(e){ flash(e.message||String(e)); }
}
function act(spec){
  try{ G.heroAct(S, rng, spec); save(); render(); }
  catch(e){ flash(e.message||String(e)); }
}
function submitCustom(){
  var raw=($('customAmt').value||'').replace(/[$,\s]/g,'');
  if(!raw){ flash('Enter a raise-to amount in whole dollars.'); return; }
  var n=Number(raw);
  if(!isFinite(n)||n<=0){ flash('Enter a whole-dollar amount.'); return; }
  if(Math.round(n)!==n){ flash('Whole dollars only.'); return; }
  act('raise '+(n*100));
}
function readSetup(){
  var stakes=$('stakes').value;
  var buyin=Math.round(Number($('buyin').value)||300);
  var hands=Math.round(Number($('hands').value)||36);
  var seats=parseInt($('seats').value,10)===10?10:9;
  var room=$('room').value;
  return {
    stakes:stakes, bb:stakes==='1/3'?300:200, sb:100,
    buyin:buyin*100, handLimit:hands, seats:seats, room:room,
    customDrop:$('customDrop').checked, tip:$('tip').checked
  };
}
function startNew(){
  var saved=loadSaved();
  if(saved&&saved.state&&!saved.state.complete){
    if(!confirm('A Vegas session is saved on this device. Start a new one and replace it?')) return;
  }
  var setup=readSetup();
  if(setup.buyin<10000||setup.buyin>50000){ alert('Buy-in must be between $100 and $500.'); return; }
  var n=nextNumber();
  var seed=(Date.now()^((Math.random()*0x7fffffff)>>>0))>>>0 || 1;
  rng=G.makeRng(seed);
  try{
    S=G.createSession({
      rng:rng, seed:seed, sessionNumber:n, session:G.pad3(n),
      stakes:setup.stakes, bb:setup.bb, sb:setup.sb,
      buyin:setup.buyin, handLimit:setup.handLimit, seats:setup.seats,
      room:setup.room, customDrop:setup.customDrop, tip:setup.tip
    });
  }catch(e){ alert(e.message||String(e)); return; }
  rememberNext(n+1);
  save();
  render();
}
function resume(){
  var o=loadSaved();
  if(!o) return;
  S=o.state;
  rng=G.restoreRng(o.seed, o.calls||0);
  S._rng=rng;
  render();
}
function syncCustom(){
  var custom=$('room')&&$('room').value==='custom';
  if($('customDrop')) $('customDrop').disabled=!custom;
}
function bind(){
  document.documentElement.classList.toggle('ios', ios());
  $('btnStart').onclick=startNew;
  $('btnResume').onclick=resume;
  $('btnTips').onclick=openTips;
  $('btnExport').onclick=openExport;
  $('btnCash').onclick=function(){
    if(S&&!S.complete&&!confirm('Leave this Vegas session? It stays saved on this device.')) return;
    location.href='../index.html';
  };
  if($('room')) $('room').onchange=syncCustom;
  showStart();
  window.addEventListener('resize', function(){
    var wrap=$('tableWrap');
    if(wrap) wrap.classList.remove('tight');
    if(S && $('play') && !$('play').classList.contains('hidden')) renderTable();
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
