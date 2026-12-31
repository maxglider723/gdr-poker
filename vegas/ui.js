/* Vegas table UI. Cash and tournament stay on their own pages. */
(function(){
'use strict';
if(typeof document==='undefined') return;
var E=GdrVegasEngine, G=GdrVegas;
var KEY='gdrVegas.v1';
var NEXT_KEY='gdrVegasNext';
var S=null, rng=null;
var holdView=null, holdTimer=null, holdTick=null;
var animPrev=null, animTimers=[], skipAnims=false, animGhosts=[], animDealerFrom=null, animKey='';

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
function svgIcon(kind){
  var common='viewBox="0 0 16 16" aria-hidden="true"';
  if(kind==='ces') return '<svg '+common+'><rect x="4" y="2" width="8" height="12" rx="1.5" fill="#4de2ff"/><rect x="6" y="4" width="4" height="3" rx=".5" fill="#120814"/><path d="M6 9h4M6 11h4" stroke="#120814" stroke-width="1"/></svg>';
  if(kind==='tourist') return '<svg '+common+'><rect x="2" y="5" width="12" height="8" rx="1.5" fill="#ffd56a"/><circle cx="8" cy="9" r="2.4" fill="#120814"/><rect x="6" y="3" width="4" height="2" rx=".5" fill="#ffd56a"/></svg>';
  if(kind==='drunk') return '<svg '+common+'><path d="M3 3h10L8 9v4" fill="none" stroke="#ff4fd8" stroke-width="1.6"/><path d="M5.5 13h5" stroke="#ff4fd8" stroke-width="1.6"/><circle cx="11.5" cy="4.2" r="1.3" fill="#ffd56a"/></svg>';
  if(kind==='local') return '<svg '+common+'><rect x="2" y="7" width="9" height="3" rx="1.2" fill="#c9844a"/><rect x="10" y="6.2" width="3" height="2" rx=".6" fill="#f0d2a8"/><path d="M12.5 5.2c1 .2 1.4 1.2.6 2" stroke="#ddd" stroke-width="1" fill="none"/></svg>';
  if(kind==='solid') return '<svg '+common+'><path d="M5 3h6v3H5z" fill="#f4f4f4"/><path d="M6 6h4v6l-2 2-2-2z" fill="#c9844a"/><path d="M4 4h2M10 4h2" stroke="#f4f4f4" stroke-width="1.2"/></svg>';
  if(kind==='maniac') return '<svg '+common+'><path d="M8 1.5c2 2.2 3.5 3.6 3.5 6.1A3.5 3.5 0 1 1 4.5 8c0-1.6.8-2.6 1.6-3.6C6.4 5.6 7 6.4 7 7.4 8.2 6.2 8 3.6 8 1.5z" fill="#ff7a1a"/></svg>';
  return '';
}
function avatarSVG(gender){
  if(gender==='f') return '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5" r="2.4" fill="#ffd0ea"/><path d="M4.2 5.2c.4-2.4 7.2-2.4 7.6 0-.8-.4-1.6.2-1.6.2S9.2 4 8 4s-1.6 1.2-2.2 1.4c0 0-.8-.6-1.6-.2z" fill="#ff4fd8"/><path d="M3.5 14c.6-3.2 8.4-3.2 9 0" fill="#ffd0ea"/></svg>';
  return '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.2" r="2.5" fill="#d7ecff"/><path d="M5 4.2h6c0-1.6-6-1.6-6 0z" fill="#4de2ff"/><path d="M3.5 14c.6-3.2 8.4-3.2 9 0" fill="#d7ecff"/></svg>';
}
function seatInfo(name){
  if(!S||!S.seats) return null;
  for(var i=0;i<S.seats.length;i++) if(S.seats[i].name===name) return S.seats[i];
  return null;
}
function stackHTML(cents, bb){
  return '<span class="caschip '+chipClass(cents)+'" aria-hidden="true"></span><span class="amt" data-cents="'+Math.round(cents)+'">'+money(cents)+'</span>'+(bb!=null?' <small>'+esc(bb)+'</small>':'');
}
function motionOff(){
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function clearAnims(){
  animTimers.forEach(function(id){ clearTimeout(id); });
  animTimers=[];
}
function revealLive(){
  var wrap=$('tableWrap');
  if(!wrap) return;
  Array.prototype.forEach.call(wrap.querySelectorAll('.anim-deal,.anim-flip,.anim-bet,.anim-sweep,.anim-fold,.anim-pop,.anim-award,.anim-move,.wait,.anim-hold'), function(el){
    el.classList.remove('anim-deal','anim-flip','anim-bet','anim-sweep','anim-fold','anim-pop','anim-award','anim-move','wait','anim-hold');
  });
  var fx=$('fx');
  if(!fx) return;
  requestAnimationFrame(function(){ if(fx) fx.innerHTML=''; });
}
function finishAnims(){
  skipAnims=true;
  clearAnims();
  revealLive();
  var wrap=$('tableWrap');
  if(!wrap) return;
  Array.prototype.forEach.call(wrap.querySelectorAll('.amt'), function(el){
    if(el.getAttribute('data-cents')!=null) el.textContent=money(Number(el.getAttribute('data-cents')));
  });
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
function seatSize(el){
  var box=el.getBoundingClientRect(), w=box.width, h=box.height, i, r;
  for(i=0;i<el.children.length;i++){
    r=el.children[i].getBoundingClientRect();
    if(!r.width && !r.height) continue;
    w=Math.max(w, r.right-box.left, box.right-r.left);
    h=Math.max(h, r.bottom-box.top, box.bottom-r.top);
  }
  return {w:Math.ceil(w), h:Math.ceil(h)};
}
function seatCenters(n, W, H, sizes){
  var pad=4, i, out=[], sw=0, sh=0;
  for(i=1;i<n;i++){ sw=Math.max(sw, sizes[i].w); sh=Math.max(sh, sizes[i].h); }
  if(!sw) sw=78; if(!sh) sh=58;
  var hh=sizes[0]?sizes[0].h:sh;
  var xL=pad+sw/2, xR=Math.max(xL+8, W-pad-sw/2);
  var topY=pad+sh/2;
  out[0]={x:W/2, y:H-pad-hh/2};
  var colTop=topY+sh/2+6;
  var heroTop=Math.max(colTop+sh, out[0].y-hh/2-6);
  function placeCol(idxs, x, y0, y1){
    var total=0, k, h, gap, y;
    for(k=0;k<idxs.length;k++) total+=sizes[idxs[k]]?sizes[idxs[k]].h:sh;
    gap=Math.max(6, (y1-y0-total)/Math.max(1, idxs.length+1));
    y=y0+gap;
    for(k=0;k<idxs.length;k++){
      h=sizes[idxs[k]]?sizes[idxs[k]].h:sh;
      out[idxs[k]]={x:x, y:y+h/2};
      y+=h+gap;
    }
  }
  if((H<360 || (window.innerHeight||H)<700) && n>=10){
    placeCol([2,1], xL, colTop, heroTop);
    out[3]={x:W*0.20, y:topY};
    out[4]={x:W*0.40, y:topY};
    out[5]={x:W*0.60, y:topY};
    out[6]={x:W*0.80, y:topY};
    placeCol([8,7], xR, colTop, heroTop);
    out[9]={x:xR, y:(colTop+heroTop)/2};
  } else if(H<360 || (window.innerHeight||H)<700){
    placeCol([2,1], xL, colTop, heroTop);
    out[3]={x:W*0.22, y:topY};
    out[4]={x:W*0.41, y:topY};
    out[5]={x:W*0.59, y:topY};
    out[6]={x:W*0.78, y:topY};
    placeCol([8,7], xR, colTop, heroTop);
  } else if(n>=10){
    placeCol([3,2,1], xL, colTop, heroTop);
    out[4]={x:W*0.28, y:topY};
    out[5]={x:W/2, y:topY};
    out[6]={x:W*0.72, y:topY};
    placeCol([7,8,9], xR, colTop, heroTop);
  } else {
    placeCol([3,2,1], xL, colTop, heroTop);
    out[4]={x:W*0.34, y:topY};
    out[5]={x:W*0.66, y:topY};
    placeCol([6,7,8], xR, colTop, heroTop);
  }
  for(i=1;i<n;i++){
    if(!out[i]) out[i]={x:W/2, y:topY};
    out[i].x=Math.min(Math.max(out[i].x, sizes[i].w/2+2), W-sizes[i].w/2-2);
    out[i].y=Math.min(Math.max(out[i].y, sizes[i].h/2+2), H-sizes[i].h/2-2);
  }
  return out;
}
function bannerMoney(cents){ return E.chipText(cents); }
function compactHand(score){
  var spoken=E.spokenHand(score, [])||'';
  spoken=spoken.replace(/^a |^an /,'').replace(/, /g, ', ');
  spoken=spoken.replace(/\b(two|three|four|five|six|seven|eight|nine|ten|jack|queen|king|ace)\b/g, function(w){
    return {two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',ten:'10',jack:'J',queen:'Q',king:'K',ace:'A'}[w]||w;
  });
  spoken=spoken.replace(/ high$/, '-high');
  return spoken.charAt(0).toUpperCase()+spoken.slice(1);
}
function bannerText(st){
  var res=st&&st.result;
  if(!res) return 'Hand complete';
  if(res.type!=='showdown'){
    var wi=res.winners&&res.winners[0];
    var w=wi!=null?st.players[wi]:null;
    if(!w) return 'Hand complete';
    return w.name+' wins '+bannerMoney(res.pot||0);
  }
  var pots=res.pots||[], hands=res.hands||{}, parts=[], handBits=[], pi, pt, ws, names, label;
  for(pi=0;pi<pots.length;pi++){
    pt=pots[pi]; ws=pt.winners||[]; if(!ws.length) continue;
    names=ws.map(function(i){ return st.players[i].name; });
    label=pots.length>1?(String(pt.label||'pot').toLowerCase().indexOf('side')===0?'side':'main'):'';
    if(ws.length>1) parts.push('Split'+(label?' '+label:'')+' '+bannerMoney(pt.amount));
    else parts.push(names[0]+(label?' '+label:' wins')+' '+bannerMoney(pt.amount));
    if(hands[ws[0]]) handBits.push(compactHand(hands[ws[0]].score));
  }
  if(!parts.length) return E.winSentence(st)||'Hand complete';
  var uniq=[], hi;
  for(hi=0;hi<handBits.length;hi++) if(uniq.indexOf(handBits[hi])<0) uniq.push(handBits[hi]);
  return parts.join(' · ')+(uniq.length?' · '+uniq.join(' · '):'');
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
    try{ ta.focus({preventScroll:true}); }catch(e){ ta.focus(); }
    ta.select();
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
    if(!ta) return;
    try{ ta.focus({preventScroll:true}); }catch(e){ ta.focus(); }
    ta.select();
  };
}
function openTips(){
  $('tipsSheet').innerHTML=
    '<header><div class="brand">Etiquette</div><button type="button" class="hbtn" id="btnCloseTips">Close</button></header>'+
    '<div class="body"><div class="tips"><b>Casino etiquette</b>'+
    '<div>Verbal declarations are binding. No string bets. One oversized chip with no announcement is only a call. Act in turn. Protect your cards.</div>'+
    '<div class="legend">'+
      '<div>'+svgIcon('ces')+' CES badge</div>'+
      '<div>'+svgIcon('tourist')+' Tourist</div>'+
      '<div>'+svgIcon('drunk')+' Drunk</div>'+
      '<div>'+svgIcon('local')+' Tight local</div>'+
      '<div>'+svgIcon('solid')+' Solid regular</div>'+
      '<div>'+svgIcon('maniac')+' Maniac</div>'+
    '</div>'+
    '<p class="mut" style="margin:8px 0 0;font-size:12px">The small figure is a male or female seat look. It does not change how anyone plays, and it never shows hole cards.</p>'+
    '</div></div>';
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
  var holding=!!(S.awaitingContinue&&holdView);
  var showCards=holding?!!holdView.cardsUp:((st.phase==='done'&&st.result&&st.result.type==='showdown')||!!st.revealed);
  var showResult=!holding||!!holdView.result;
  var boardN=holding?holdView.boardN:st.board.length;
  var showAll=showCards;
  wrap.classList.toggle('showdown', !!showAll);
  var winners=showResult?(st.result&&st.result.winners)||[]:[];
  var html='';
  order.forEach(function(p){
    var isHero=p.name==='Max';
    var faceUp=p.inHand&&!p.folded&&p.hole&&p.hole.length===2&&(showCards||(!holding&&p.shown)||(isHero&&st.phase==='done'));
    var win=winners.indexOf(p.i)>=0&&st.phase==='done';
    var verb=actionVerb(p.last);
    var cls='seat'+(isHero?' hero':'')+(p.inHand&&p.folded?' folded':'')+(st.phase==='betting'&&st.toAct===p.i?' active':'')+(win?' winner':'');
    var pos=E.posLabel(st, p.i);
    var bb=E.bbText(p.stack, st.bbAmt);
    var inner='';
    if(isHero){
      var hc=(!p.folded&&p.hole&&p.hole.length)?p.hole.map(function(c){ return cardHTML(c, win?' win':''); }).join(''):'';
      var hn=p.inHand&&p.folded?'Folded':heroLabel(p.hole, st.board);
      inner='<div class="hole hero-cards">'+hc+'</div><div class="hero-col"><div class="plate">'+
        '<div class="hero-hand">'+esc(hn)+'</div><div class="nm">Max</div>'+
        '<div class="meta"><span class="pos">'+esc(pos)+'</span><span class="stk">'+stackHTML(p.stack, bb)+'</span></div></div>'+
        '<div class="tag win'+(win?'':' slot')+'">'+(win?'Wins':'')+'</div></div>';
    } else {
      if(p.inHand&&!p.folded){
        inner+=faceUp?'<div class="hole shown">'+p.hole.map(function(c){ return cardHTML(c, win?'win':''); }).join('')+'</div>':'<div class="hole mini">'+cardHTML(null)+cardHTML(null)+'</div>';
      } else inner+='<div class="hole empty"></div>';
      var info=seatInfo(p.name)||{};
      inner+='<div class="plate"><div class="pos">'+esc(pos)+'</div><div class="who"><span class="avatar">'+avatarSVG(info.gender)+'</span><button type="button" class="tbadge" data-legend="1" aria-label="Player type">'+svgIcon(info.type)+'</button></div><div class="nm" title="'+esc(p.name)+'">'+esc(p.name)+'</div>'+
        '<div class="stk">'+stackHTML(p.stack, bb)+'</div></div>';
      if(win) inner+='<div class="tag win">Wins</div>';
      else if(verb && p.inHand && st.phase!=='done') inner+='<div class="tag'+(verb==='All-in'?' allin':verb==='Raise'||verb==='Bet'?' agg':'')+'">'+esc(verb)+'</div>';
      else inner+='<div class="tag slot"></div>';
    }
    html+='<div class="'+cls+'" data-i="'+p.i+'">'+inner+'</div>';
  });
  var oldDealer=wrap.querySelector('.dbtn');
  animGhosts=Array.prototype.map.call(wrap.querySelectorAll('.chip'), function(chip){
    return {left:chip.style.left, top:chip.style.top, html:chip.innerHTML, cls:chip.className};
  });
  animDealerFrom=oldDealer?{left:oldDealer.style.left, top:oldDealer.style.top}:null;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat,.chip,.dbtn'), function(el){ el.remove(); });
  wrap.insertAdjacentHTML('beforeend', html);
  Array.prototype.forEach.call(wrap.querySelectorAll('[data-legend]'), function(btn){
    btn.addEventListener('click', function(ev){ ev.stopPropagation(); openTips(); });
  });
  var pot=$('potBox');
  if(st.phase==='done'&&st.result&&showResult){
    var sent=bannerText(st);
    pot.className=(st.result.type==='showdown'?'result':'result noshow')+(S.celebrate?' big':'');
    pot.textContent=sent||'Hand complete';
  } else {
    pot.className='';
    pot.textContent='Pot '+money(E.potTotal(st));
  }
  var bhtml='';
  for(var i=0;i<5;i++) bhtml+=i<boardN?cardHTML(st.board[i]):'<div class="slot"></div>';
  $('board').innerHTML=bhtml;
  var logo=$('feltLogo');
  if(logo) logo.textContent=S.stakes+'  '+S.seatsN+'-handed';
  layoutSeats(st, order);
}
function layoutSeats(st, order){
  var wrap=$('tableWrap'); if(!wrap) return;
  var TW=wrap.clientWidth, TH=wrap.clientHeight;
  if(TH<430||TW<370) wrap.classList.add('tight');
  if(TH<360 && !wrap.classList.contains('showdown')) wrap.classList.add('tight');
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
  var sizes=seats.map(seatSize);
  var centers=seatCenters(n, TW, TH, sizes);
  if(!wrap.classList.contains('tight') && !layoutSeats.retry){
    var need=false, a, b;
    for(a=0;a<n&&!need;a++) for(b=a+1;b<n;b++){
      if(hits(rectOf(centers[a].x,centers[a].y,sizes[a].w,sizes[a].h), rectOf(centers[b].x,centers[b].y,sizes[b].w,sizes[b].h), 0)){ need=true; break; }
    }
    if(need){ wrap.classList.add('tight'); layoutSeats.retry=true; try{ renderTable(); } finally { layoutSeats.retry=false; } return; }
  }
  var feltEl=$('felt');
  if(feltEl){ feltEl.style.left=''; feltEl.style.right=''; feltEl.style.top=''; feltEl.style.bottom=''; }
  var felt=feltEllipse(wrap);
  seats.forEach(function(el, k){
    var w=sizes[k].w, h=sizes[k].h, c=centers[k], x=c.x, y=c.y, guard=0;
    while(seatHitsFelt(x, y, w, h, felt) && guard++<8){
      var dx=x-felt.cx, dy=y-felt.cy, d=Math.sqrt(dx*dx+dy*dy)||1;
      x+=dx/d*3; y+=dy/d*3;
    }
    x=Math.min(Math.max(x, w/2+10), TW-w/2-10);
    y=Math.min(Math.max(y, h/2+14), TH-h/2-10);
    el.style.left=(x-w/2)+'px';
    el.style.top=(y-h/2)+'px';
    centers[k]={x:x, y:y};
  });
  var sep=0;
  while(sep++<16){
    var moved=false, i, j;
    for(i=0;i<n;i++) for(j=i+1;j<n;j++){
      var ri=rectOf(centers[i].x, centers[i].y, sizes[i].w, sizes[i].h);
      var rj=rectOf(centers[j].x, centers[j].y, sizes[j].w, sizes[j].h);
      if(!hits(ri, rj, 3)) continue;
      var dx=centers[j].x-centers[i].x, dy=centers[j].y-centers[i].y, d=Math.sqrt(dx*dx+dy*dy)||1;
      var push=4;
      if(Math.abs(dy)>=Math.abs(dx)){
        if(i!==0) centers[i].y-= (dy>=0?1:-1)*push;
        if(j!==0) centers[j].y+= (dy>=0?1:-1)*push;
      } else {
        if(i!==0) centers[i].x-= (dx>=0?1:-1)*push;
        if(j!==0) centers[j].x+= (dx>=0?1:-1)*push;
      }
      moved=true;
    }
    if(!moved) break;
    seats.forEach(function(el, k){
      var w=sizes[k].w, h=sizes[k].h;
      centers[k].x=Math.min(Math.max(centers[k].x, w/2+10), TW-w/2-10);
      centers[k].y=Math.min(Math.max(centers[k].y, h/2+14), TH-h/2-10);
      el.style.left=(centers[k].x-w/2)+'px';
      el.style.top=(centers[k].y-h/2)+'px';
    });
  }
  var guard=0;
  while(guard++<20){
    var clash=false, i, j;
    for(i=1;i<n;i++) for(j=i+1;j<n;j++){
      var ri=rectOf(centers[i].x, centers[i].y, sizes[i].w, sizes[i].h);
      var rj=rectOf(centers[j].x, centers[j].y, sizes[j].w, sizes[j].h);
      if(!hits(ri, rj, 2)) continue;
      clash=true;
      if(Math.abs(centers[j].x-centers[i].x)>=Math.abs(centers[j].y-centers[i].y)){
        var pushX=((sizes[i].w+sizes[j].w)/2+3-Math.abs(centers[j].x-centers[i].x))/2;
        var dirX=centers[j].x>=centers[i].x?1:-1;
        centers[i].x-=dirX*pushX;
        centers[j].x+=dirX*pushX;
      } else {
        var pushY=((sizes[i].h+sizes[j].h)/2+3-Math.abs(centers[j].y-centers[i].y))/2;
        var dirY=centers[j].y>=centers[i].y?1:-1;
        centers[i].y-=dirY*pushY;
        centers[j].y+=dirY*pushY;
      }
    }
    seats.forEach(function(el, k){
      if(k===0) return;
      centers[k].x=Math.min(Math.max(centers[k].x, sizes[k].w/2+4), TW-sizes[k].w/2-4);
      centers[k].y=Math.min(Math.max(centers[k].y, sizes[k].h/2+4), TH-sizes[k].h/2-4);
      el.style.left=(centers[k].x-sizes[k].w/2)+'px';
      el.style.top=(centers[k].y-sizes[k].h/2)+'px';
    });
    if(!clash) break;
  }
  shrinkFeltOffSeats(wrap, centers, sizes);
  felt=feltEllipse(wrap);
  var pot=$('potBox'), board=$('board');
  var topB=0, botT=TH;
  centers.forEach(function(c, k){
    var r=rectOf(c.x, c.y, sizes[k].w, sizes[k].h);
    if(r.t<TH*0.34) topB=Math.max(topB, r.b);
    if(r.b>TH*0.66) botT=Math.min(botT, r.t);
  });
  if(botT<=topB+40){ topB=felt.cy-felt.ry*0.35; botT=felt.cy+felt.ry*0.45; }
  var bh=board.offsetHeight||48, ph=Math.max(36, pot.offsetHeight||40);
  var cy=Math.round((topB+botT)/2 - 8);
  board.style.left=(TW/2)+'px'; board.style.top=cy+'px';
  pot.style.left=(TW/2)+'px';
  pot.style.top=Math.round(cy+bh/2+8+ph/2)+'px';
  if(centers[0] && sizes[0]){
    var heroTopEdge=centers[0].y-sizes[0].h/2;
    var potBottom=(parseFloat(pot.style.top)||0)+ph/2;
    if(potBottom>heroTopEdge-6){
      pot.style.top=Math.round(heroTopEdge-6-ph/2)+'px';
      var boardBottom=(parseFloat(board.style.top)||0)+bh/2;
      if(boardBottom>(parseFloat(pot.style.top)||0)-ph/2-4){
        board.style.top=Math.round((parseFloat(pot.style.top)||0)-ph/2-4-bh/2)+'px';
      }
    }
  }
  ph=Math.max(ph, pot.offsetHeight||ph);
  var potGuard=0;
  while(potGuard++<12){
    var potHit=false, pk;
    var trial=rectOf(TW/2, parseFloat(pot.style.top)||TH/2, Math.max(pot.offsetWidth||70, 118)+8, ph+6);
    for(pk=0;pk<n;pk++){
      if(hits(trial, rectOf(centers[pk].x, centers[pk].y, sizes[pk].w, sizes[pk].h), 3)){ potHit=true; break; }
    }
    if(!potHit) break;
    pot.style.top=Math.round((parseFloat(pot.style.top)||TH/2)-6)+'px';
  }
  board.style.top=Math.round((parseFloat(pot.style.top)||TH/2)-ph/2-6-bh/2)+'px';
  var topSeatB=0;
  centers.forEach(function(c, k){
    if(k===0) return;
    var r=rectOf(c.x, c.y, sizes[k].w, sizes[k].h);
    if(r.t<TH*0.34) topSeatB=Math.max(topSeatB, r.b);
  });
  if((parseFloat(board.style.top)||0)-bh/2 < topSeatB+4){
    board.style.top=Math.round(topSeatB+4+bh/2)+'px';
  }
  if((parseFloat(pot.style.top)||0)-ph/2 < (parseFloat(board.style.top)||0)+bh/2+4){
    pot.style.top=Math.round((parseFloat(board.style.top)||0)+bh/2+4+ph/2)+'px';
  }
  var slide=0;
  while(slide++<8){
    var boardHit=false, bk;
    var boardNow=rectOf(TW/2, parseFloat(board.style.top)||TH/2, (board.offsetWidth||160)+4, (board.offsetHeight||48)+4);
    for(bk=1;bk<n;bk++){
      if(hits(boardNow, rectOf(centers[bk].x, centers[bk].y, sizes[bk].w, sizes[bk].h), 2)){ boardHit=true; break; }
    }
    if(!boardHit) break;
    board.style.top=Math.round((parseFloat(board.style.top)||0)+4)+'px';
    pot.style.top=Math.round(Math.max(parseFloat(pot.style.top)||0, (parseFloat(board.style.top)||0)+bh/2+4+ph/2))+'px';
  }
  if(centers[0] && sizes[0] && (parseFloat(pot.style.top)||0)+ph/2>centers[0].y-sizes[0].h/2-4){
    pot.style.top=Math.round(centers[0].y-sizes[0].h/2-4-ph/2)+'px';
  }
  if((window.innerHeight||TH)<700 && (parseFloat(board.style.top)||0)<TH*0.46){
    board.style.top=Math.round(TH*0.46)+'px';
    pot.style.top=Math.round(Math.max(parseFloat(pot.style.top)||0, TH*0.46+bh/2+4+ph/2))+'px';
    if(centers[0] && (parseFloat(pot.style.top)||0)+ph/2>centers[0].y-sizes[0].h/2-4){
      pot.style.top=Math.round(centers[0].y-sizes[0].h/2-4-ph/2)+'px';
    }
  }
  if(centers[0] && sizes[0]){
    var heroLimit=centers[0].y-sizes[0].h/2-6;
    if((parseFloat(pot.style.top)||0)+ph/2>heroLimit){
      pot.style.top=Math.round(heroLimit-ph/2)+'px';
      if((parseFloat(board.style.top)||0)+bh/2>(parseFloat(pot.style.top)||0)-ph/2-4){
        board.style.top=Math.round((parseFloat(pot.style.top)||0)-ph/2-4-bh/2)+'px';
      }
    }
  }
  var potR=rectOf(TW/2, parseFloat(pot.style.top)||TH/2, Math.max(pot.offsetWidth||70, 118)+8, ph+6);
  var boardR=rectOf(TW/2, parseFloat(board.style.top)||TH/2, (board.offsetWidth||160)+6, (board.offsetHeight||48)+6);
  seats.forEach(function(el, k){
    centers[k].x=Math.min(Math.max(centers[k].x, sizes[k].w/2+2), TW-sizes[k].w/2-2);
    centers[k].y=Math.min(Math.max(centers[k].y, sizes[k].h/2+2), TH-sizes[k].h/2-2);
    el.style.left=(centers[k].x-sizes[k].w/2)+'px';
    el.style.top=(centers[k].y-sizes[k].h/2)+'px';
  });
  seats.forEach(function(el, k){
    if(k===0) return;
    var guard=0, sr;
    while(guard++<18){
      sr=rectOf(centers[k].x, centers[k].y, sizes[k].w, sizes[k].h);
      if(!hits(sr, boardR, 4) && !hits(sr, potR, 4)) break;
      if(hits(sr, potR, 4) && Math.abs(centers[k].x-TW/2)<sizes[k].w){
        centers[k].y+= centers[k].y< (parseFloat(pot.style.top)||TH/2) ? -6 : 6;
        centers[k].y=Math.min(Math.max(centers[k].y, sizes[k].h/2+4), TH-sizes[k].h/2-4);
        el.style.top=(centers[k].y-sizes[k].h/2)+'px';
        continue;
      }
      var away=centers[k].x<TW/2?-4:4;
      centers[k].x=Math.min(Math.max(centers[k].x+away, sizes[k].w/2+10), TW-sizes[k].w/2-10);
      if(hits(rectOf(centers[k].x, centers[k].y, sizes[k].w, sizes[k].h), boardR, 3) || hits(rectOf(centers[k].x, centers[k].y, sizes[k].w, sizes[k].h), potR, 3)){
        centers[k].y+= centers[k].y< (parseFloat(board.style.top)||TH/2) ? -3 : 3;
        centers[k].y=Math.min(Math.max(centers[k].y, sizes[k].h/2+14), TH-sizes[k].h/2-10);
      }
      el.style.left=(centers[k].x-sizes[k].w/2)+'px';
      el.style.top=(centers[k].y-sizes[k].h/2)+'px';
    }
  });
  var settle=0;
  while(settle++<24){
    var again=false, a, b;
    for(a=1;a<n;a++) for(b=a+1;b<n;b++){
      if(!hits(rectOf(centers[a].x, centers[a].y, sizes[a].w, sizes[a].h), rectOf(centers[b].x, centers[b].y, sizes[b].w, sizes[b].h), 2)) continue;
      again=true;
      if(Math.abs(centers[b].x-centers[a].x)>=Math.abs(centers[b].y-centers[a].y)){
        var gapX=((sizes[a].w+sizes[b].w)/2+4-Math.abs(centers[b].x-centers[a].x))/2;
        var sx=centers[b].x>=centers[a].x?1:-1;
        centers[a].x-=sx*gapX; centers[b].x+=sx*gapX;
      } else {
        var gapY=((sizes[a].h+sizes[b].h)/2+4-Math.abs(centers[b].y-centers[a].y))/2;
        var sy=centers[b].y>=centers[a].y?1:-1;
        centers[a].y-=sy*gapY; centers[b].y+=sy*gapY;
      }
    }
    seats.forEach(function(el, k){
      if(k===0) return;
      centers[k].x=Math.min(Math.max(centers[k].x, sizes[k].w/2+4), TW-sizes[k].w/2-4);
      centers[k].y=Math.min(Math.max(centers[k].y, sizes[k].h/2+4), TH-sizes[k].h/2-4);
      el.style.left=(centers[k].x-sizes[k].w/2)+'px';
      el.style.top=(centers[k].y-sizes[k].h/2)+'px';
    });
    if(!again) break;
  }
  if(TH<360 || (window.innerHeight||TH)<700){
    seats.forEach(function(el, k){
      if(k===0) return;
      if(centers[k].x>TW*0.28 && centers[k].x<TW*0.72 && centers[k].y>sizes[k].h+8){
        centers[k].x=centers[k].x<TW/2 ? sizes[k].w/2+4 : TW-sizes[k].w/2-4;
        el.style.left=(centers[k].x-sizes[k].w/2)+'px';
      }
    });
  }
  var placed=[potR, boardR];
  seats.forEach(function(el, k){
    placed.push(rectOf(centers[k].x, centers[k].y, sizes[k].w, sizes[k].h));
  });
  var wrapBox=wrap.getBoundingClientRect();
  Array.prototype.forEach.call(wrap.querySelectorAll('#board .card, .seat .hole .card'), function(card){
    var cr=card.getBoundingClientRect();
    placed.push({l:cr.left-wrapBox.left-3, t:cr.top-wrapBox.top-3, r:cr.right-wrapBox.left+3, b:cr.bottom-wrapBox.top+3});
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
      var t;
      for(t=0.28;t<=0.86;t+=0.07) tries.push([from.x+(felt.cx-from.x)*t, from.y+(felt.cy-from.y)*t]);
      tries.push([felt.cx, felt.cy]);
      tries.push([felt.cx+(from.x-felt.cx)*0.35, felt.cy+(from.y-felt.cy)*0.35]);
    }
    var best=null, bestHits=99;
    for(k=0;k<tries.length;k++){
      x=Math.min(Math.max(tries[k][0], w/2+1), TW-w/2-1);
      y=Math.min(Math.max(tries[k][1], h/2+1), TH-h/2-1);
      r=rectOf(x, y, w, h); hit=false;
      var nHit=0;
      for(i=0;i<placed.length;i++){ if(hits(r, placed[i], 6)){ hit=true; nHit++; } }
      if(!hit){ placed.push(r); return {x:x, y:y}; }
      if(nHit<bestHits){ bestHits=nHit; best={x:x, y:y, r:r}; }
    }
    if(best){ placed.push(best.r); return {x:best.x, y:best.y}; }
    x=Math.min(Math.max(x, w/2+1), TW-w/2-1);
    y=Math.min(Math.max(y, h/2+1), TH-h/2-1);
    placed.push(rectOf(x, y, w, h));
    return {x:x, y:y};
  }
  order.forEach(function(p, k){
    if(p.i===st.button && st.phase!=='done'){
      var spot=towardFelt(centers[k], sizes[k], felt, 28, 28);
      spot=clearSpot(spot.x, spot.y, 28, 28, centers[k]);
      var d=document.createElement('div');
      d.className='dbtn'; d.title='Dealer button'; d.textContent='D';
      d.style.left=spot.x+'px'; d.style.top=spot.y+'px';
      wrap.appendChild(d);
      placed.push(rectOf(spot.x, spot.y, 28, 28));
    }
  });
  order.forEach(function(p, k){
    if(p.bet>0 && st.phase!=='done'){
      var chipEl=document.createElement('div');
      var agg=st.streetAggressor===p.i && st.phase==='betting';
      chipEl.className='chip'+(agg?' agg':'');
      chipEl.innerHTML='<span class="caschip '+chipClass(p.bet)+'"></span>'+money(p.bet);
      wrap.appendChild(chipEl);
      var cw=chipEl.offsetWidth||54, ch=chipEl.offsetHeight||22;
      var ang=Math.atan2(centers[k].y-felt.cy, centers[k].x-felt.cx);
      var cs=null, rad, tw, tx, ty, rr, hit, pi;
      var radii=[0.50,0.56,0.44,0.62,0.38], twists=[0,0.14,-0.14,0.28,-0.28,0.42,-0.42,0.56,-0.56];
      for(rad=0; rad<radii.length && !cs; rad++){
        for(tw=0; tw<twists.length && !cs; tw++){
          tx=felt.cx+Math.cos(ang+twists[tw])*felt.rx*radii[rad];
          ty=felt.cy+Math.sin(ang+twists[tw])*felt.ry*radii[rad];
          tx=Math.min(Math.max(tx, cw/2+1), TW-cw/2-1);
          ty=Math.min(Math.max(ty, ch/2+1), TH-ch/2-1);
          rr=rectOf(tx, ty, cw, ch); hit=false;
          for(pi=0;pi<placed.length;pi++){ if(hits(rr, placed[pi], 4)){ hit=true; break; } }
          if(!hit){ placed.push(rr); cs={x:tx, y:ty}; }
        }
      }
      if(!cs) cs=clearSpot(felt.cx+(centers[k].x-felt.cx)*0.52, felt.cy+(centers[k].y-felt.cy)*0.52, cw, ch, centers[k]);
      var fix=0, chipRect=rectOf(cs.x, cs.y, cw, ch), seatHit=false, si;
      while(fix++<10){
        seatHit=false;
        for(si=0;si<seats.length;si++){
          if(hits(chipRect, rectOf(centers[si].x, centers[si].y, sizes[si].w, sizes[si].h), 2)) seatHit=true;
        }
        var cardHit=false, ci, cards=wrap.querySelectorAll('#board .card, .seat .hole .card');
        for(ci=0;ci<cards.length;ci++){
          var cr=cards[ci].getBoundingClientRect();
          if(hits(chipRect, {l:cr.left-wrapBox.left, t:cr.top-wrapBox.top, r:cr.right-wrapBox.left, b:cr.bottom-wrapBox.top}, 3)) cardHit=true;
        }
        if(!seatHit && !cardHit && !hits(chipRect, boardR, 2) && !hits(chipRect, potR, 2)) break;
        cs.x+=(felt.cx-cs.x)*0.18;
        cs.y+=(felt.cy-cs.y)*0.18;
        chipRect=rectOf(cs.x, cs.y, cw, ch);
      }
      chipEl.style.left=cs.x+'px'; chipEl.style.top=cs.y+'px';
      chipEl.setAttribute('data-seat', String(k));
      var clear=0;
      while(clear++<12 && chipHitsCard(chipEl, wrap)){
        cs.x+=(felt.cx-cs.x)*0.22;
        cs.y+=(felt.cy-cs.y)*0.22;
        chipEl.style.left=cs.x+'px'; chipEl.style.top=cs.y+'px';
      }
    }
  });
  Array.prototype.forEach.call(wrap.querySelectorAll('.chip, .dbtn'), function(el){
    clearChipFromCards(el, wrap, felt);
  });
  runTableAnims(st, order, centers);
}
function clearChipFromCards(el, wrap, felt){
  var guard=0, x, y, w, h, step, ang;
  while(guard++<16 && chipHitsCard(el, wrap)){
    x=parseFloat(el.style.left)||0;
    y=parseFloat(el.style.top)||0;
    el.style.left=(x+(felt.cx-x)*0.28)+'px';
    el.style.top=(y+(felt.cy-y)*0.28)+'px';
  }
  if(!chipHitsCard(el, wrap)) return;
  w=el.offsetWidth||28; h=el.offsetHeight||20;
  for(step=1; step<=8 && chipHitsCard(el, wrap); step++){
    for(ang=0; ang<8 && chipHitsCard(el, wrap); ang++){
      x=felt.cx+Math.cos(ang*Math.PI/4)*step*8;
      y=felt.cy+Math.sin(ang*Math.PI/4)*step*8;
      el.style.left=Math.min(Math.max(x, w/2+2), wrap.clientWidth-w/2-2)+'px';
      el.style.top=Math.min(Math.max(y, h/2+2), wrap.clientHeight-h/2-2)+'px';
    }
  }
}
function chipHitsCard(el, wrap){
  var a=el.getBoundingClientRect();
  var cards=wrap.querySelectorAll('#board .card, .seat .hole .card, .seat .plate');
  for(var i=0;i<cards.length;i++){
    var b=cards[i].getBoundingClientRect();
    if(a.left<b.right+2 && b.left<a.right+2 && a.top<b.bottom+2 && b.top<a.bottom+2) return true;
  }
  return false;
}
function fxPoint(el, wrapBox){
  var r=el.getBoundingClientRect();
  return {x:r.left-wrapBox.left+r.width/2, y:r.top-wrapBox.top+r.height/2, w:r.width, h:r.height};
}
function cloneCard(card, pt){
  var c=card.cloneNode(true);
  c.classList.remove('anim-deal','anim-flip','wait','dim');
  c.style.opacity='1';
  c.style.left=pt.x+'px';
  c.style.top=pt.y+'px';
  c.style.setProperty('--cw', Math.max(12, Math.round(pt.w))+'px');
  return c;
}
function runTableAnims(st, order, centers){
  var wrap=$('tableWrap'), fx=$('fx');
  if(!wrap||!S) return;
  var prev=animPrev;
  var now={
    hand:S.history.length+(st.phase==='done'?0:1),
    phase:st.phase,
    board:st.board.length,
    button:st.button,
    street:st.street,
    bets:{},
    stacks:{},
    folded:{},
    shown:!!wrap.classList.contains('showdown')
  };
  order.forEach(function(p){
    now.bets[p.i]=p.bet||0;
    now.stacks[p.i]=p.stack||0;
    now.folded[p.i]=!!p.folded;
    now.last=now.last||{};
    now.last[p.i]=p.last||'';
  });
  var key=[now.hand, now.phase, now.board, now.button, now.street, now.shown?1:0, JSON.stringify(now.bets), JSON.stringify(now.stacks), JSON.stringify(now.folded)].join('|');
  if(key===animKey){
    if(fx && fx.childNodes.length){
      Array.prototype.forEach.call(wrap.querySelectorAll('.seat .hole .card, #board .card, .chip[data-seat], .dbtn, #potBox'), function(el){
        el.classList.add('anim-hold');
      });
    }
    return;
  }
  animPrev=now;
  animKey=key;
  if(fx) fx.innerHTML='';
  if(motionOff() || !prev) return;
  skipAnims=false;
  var dealer=wrap.querySelector('.dbtn');
  var wrapBox=wrap.getBoundingClientRect();
  var dealerPt=dealer?fxPoint(dealer, wrapBox):{x:wrap.clientWidth/2, y:wrap.clientHeight/2};
  if(now.hand!==prev.hand){
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .hole .card'), function(card, idx){
      var pt=fxPoint(card, wrapBox);
      card.classList.add('anim-deal');
      if(!fx) return;
      var fly=cloneCard(card, pt);
      fly.classList.add('anim-deal');
      fly.style.setProperty('--dx', Math.round(dealerPt.x-pt.x)+'px');
      fly.style.setProperty('--dy', Math.round(dealerPt.y-pt.y)+'px');
      fly.style.animationDelay=(idx*48)+'ms';
      fx.appendChild(fly);
    });
  } else if(now.board>prev.board){
    var cards=wrap.querySelectorAll('#board .card');
    for(var i=prev.board;i<cards.length;i++){
      var bp=fxPoint(cards[i], wrapBox);
      cards[i].classList.add('anim-flip');
      if(!fx) continue;
      var flip=cloneCard(cards[i], bp);
      flip.classList.add('anim-flip');
      fx.appendChild(flip);
    }
  }
  if(now.shown && !prev.shown){
    Array.prototype.forEach.call(wrap.querySelectorAll('.hole.shown .card'), function(card){
      var sp=fxPoint(card, wrapBox);
      card.classList.add('anim-flip');
      if(!fx) return;
      var shown=cloneCard(card, sp);
      shown.classList.add('anim-flip');
      fx.appendChild(shown);
    });
  }
  order.forEach(function(p, k){
    if(prev.folded[p.i]===false && now.folded[p.i] && fx){
      var hole=wrap.querySelector('.seat[data-i="'+p.i+'"] .hole');
      if(hole){
        var hp=fxPoint(hole, wrapBox);
        var ghost=document.createElement('div');
        ghost.className='hole anim-fold';
        ghost.innerHTML=cardHTML(null)+cardHTML(null);
        ghost.style.left=hp.x+'px';
        ghost.style.top=hp.y+'px';
        fx.appendChild(ghost);
      }
    }
    var tag=wrap.querySelector('.seat[data-i="'+p.i+'"] .tag:not(.slot)');
    if(tag && p.last && (!prev.last || prev.last[p.i]!==p.last)) tag.classList.add('anim-pop');
    var amt=wrap.querySelector('.seat[data-i="'+p.i+'"] .amt');
    if(amt && prev.stacks[p.i]!=null && prev.stacks[p.i]!==now.stacks[p.i]) countStack(amt, prev.stacks[p.i], now.stacks[p.i]);
  });
  Array.prototype.forEach.call(wrap.querySelectorAll('.chip[data-seat]'), function(chip){
    var k=Number(chip.getAttribute('data-seat'));
    var seat=centers[k];
    var pid=order[k]&&order[k].i;
    if(!seat || pid==null || !((now.bets[pid]||0)>(prev.bets[pid]||0))) return;
    var x=parseFloat(chip.style.left)||0, y=parseFloat(chip.style.top)||0;
    chip.classList.add('anim-bet');
    if(!fx) return;
    var fly=chip.cloneNode(true);
    fly.classList.add('anim-bet');
    fly.style.opacity='1';
    fly.style.left=x+'px';
    fly.style.top=y+'px';
    fly.style.setProperty('--dx', Math.round(seat.x-x)+'px');
    fly.style.setProperty('--dy', Math.round(seat.y-y)+'px');
    fx.appendChild(fly);
  });
  if(dealer && animDealerFrom && prev.button!==now.button && prev.button!=null){
    dealer.classList.add('anim-move');
    if(fx){
      var puck=dealer.cloneNode(true);
      puck.classList.add('anim-move');
      puck.style.left=dealer.style.left;
      puck.style.top=dealer.style.top;
      puck.style.setProperty('--dx', Math.round((parseFloat(animDealerFrom.left)||0)-(parseFloat(dealer.style.left)||0))+'px');
      puck.style.setProperty('--dy', Math.round((parseFloat(animDealerFrom.top)||0)-(parseFloat(dealer.style.top)||0))+'px');
      fx.appendChild(puck);
    }
  }
  if(prev.street && now.street!==prev.street && animGhosts.length && fx){
    var potX=wrap.clientWidth/2, potY=parseFloat(($('potBox')||{}).style.top)||wrap.clientHeight/2;
    animGhosts.forEach(function(g){
      var ghost=document.createElement('div');
      ghost.className='chip anim-sweep';
      ghost.innerHTML=g.html;
      ghost.style.left=potX+'px';
      ghost.style.top=potY+'px';
      ghost.style.setProperty('--dx', Math.round((parseFloat(g.left)||0)-potX)+'px');
      ghost.style.setProperty('--dy', Math.round((parseFloat(g.top)||0)-potY)+'px');
      fx.appendChild(ghost);
    });
  }
  var pot=$('potBox');
  if(pot && st.phase==='done' && prev.phase!=='done' && fx){
    var potPt=fxPoint(pot, wrapBox);
    var banner=document.createElement('div');
    banner.className='potfx anim-pop';
    banner.textContent=pot.textContent;
    banner.style.left=potPt.x+'px';
    banner.style.top=potPt.y+'px';
    banner.style.width=potPt.w+'px';
    banner.style.minHeight=potPt.h+'px';
    banner.style.background='#161018';
    banner.style.border='1.5px solid #ffd56a';
    banner.style.borderRadius='12px';
    banner.style.color='#fff3c4';
    banner.style.fontWeight='800';
    banner.style.textAlign='center';
    banner.style.padding='6px 10px';
    pot.classList.add('anim-pop');
    fx.appendChild(banner);
  }
  var dealt=wrap.querySelectorAll('.seat .hole .card').length;
  var wait=Math.max(320, 260+Math.max(0, dealt-1)*48+40);
  animTimers.push(setTimeout(function(){ if(!skipAnims) finishAnimsSoft(); }, wait));
}
function snapStacks(){
  var wrap=$('tableWrap');
  if(!wrap) return;
  Array.prototype.forEach.call(wrap.querySelectorAll('.amt'), function(el){
    if(el.getAttribute('data-cents')!=null) el.textContent=money(Number(el.getAttribute('data-cents')));
  });
}
function finishAnimsSoft(){
  revealLive();
  snapStacks();
}
function countStack(el, from, to){
  var start=0, dur=220;
  function ease(t){ return 1-Math.pow(1-t, 3); }
  function tick(now){
    if(!start) start=now;
    if(skipAnims){ el.textContent=money(to); return; }
    var t=Math.min(1, (now-start)/dur);
    var stepped=Math.round((from+(to-from)*ease(t))/100)*100;
    el.textContent=money(stepped);
    if(t<1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
function shrinkFeltOffSeats(wrap, centers, sizes){
  var feltEl=$('felt');
  if(!feltEl||!wrap) return;
  var guard=0, hit, i, felt, box;
  while(guard++<18){
    felt=feltEllipse(wrap);
    hit=false;
    for(i=0;i<centers.length;i++){
      box=sizes[i];
      if(seatHitsFelt(centers[i].x, centers[i].y, box.w, box.h, felt)){ hit=true; break; }
    }
    if(!hit) return;
    feltEl.style.left=(36+guard)+'%';
    feltEl.style.right=(36+guard)+'%';
    feltEl.style.top=(32+guard)+'%';
    feltEl.style.bottom=(40+guard)+'%';
  }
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
    '<div class="sub">'+Math.min(S.history.length+(S.table.phase==='done'?0:1), S.handLimit)+'/'+S.handLimit+
    ' · '+money(stack)+' · rake '+money(S.maxRakeTotal||0)+'</div>';
}
function renderTicker(){
  var st=S.table, lines=[];
  if(S.talk&&S.talk.length) lines.push(S.talk[S.talk.length-1]);
  if(st&&st.hh) lines=lines.concat(st.hh.slice(-3));
  if(S.lastEcon&&st.phase==='done'){
    lines.push('Rake '+money(S.lastEcon.rake)+' · drop '+money(S.lastEcon.drop)+' · tip '+money(S.lastEcon.tip));
  }
  var tick=$('ticker');
  tick.innerHTML=lines.map(function(l){ return '<div>'+esc(l)+'</div>'; }).join('');
  var lineEl=tick.firstElementChild;
  var line=lineEl?Math.round(lineEl.getBoundingClientRect().height)||18:18;
  var max=Math.max(0, tick.scrollHeight-tick.clientHeight);
  tick.scrollTop=Math.floor(max/line)*line;
}
function renderControls(){
  var box=$('controls'), prompt=$('prompt');
  if(box) box.classList.remove('idle');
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
  if(S.awaitingContinue){
    if(!holdView||!holdView.result){
      prompt.textContent=holdView&&holdView.cardsUp?'Dealing the rest of the board…':'Cards are face up.';
      box.innerHTML='';
      return;
    }
    prompt.textContent=bannerText(S.table)||S.lastSentence||'Hand complete.';
    box.classList.add('idle');
    box.innerHTML='<button type="button" class="abtn next" id="btnContinue">Continue</button>';
    $('btnContinue').onclick=dismissHold;
    return;
  }
  if(S.status==='next'){
    prompt.textContent=bannerText(S.table)||S.lastSentence||'Hand complete.';
    box.classList.add('idle');
    box.innerHTML='<button type="button" class="abtn next" id="btnNext">Next hand</button>';
    $('btnNext').onclick=goNext;
    return;
  }
  prompt.textContent='';
  box.innerHTML='';
}
function lockPage(){
  if(window.scrollX||window.scrollY) window.scrollTo(0, 0);
  document.documentElement.scrollTop=0;
  document.body.scrollTop=0;
}
function renderPlay(){
  show('start', false); show('rebuyScreen', false); show('endScreen', false); show('play', true);
  renderMeta(); renderTicker(); renderControls(); renderTable();
  lockPage();
}
function renderRebuy(){
  show('start', false); show('play', false); show('endScreen', false); show('rebuyScreen', true);
  if($('controls')) $('controls').innerHTML='';
  if($('prompt')) $('prompt').textContent='';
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
  if($('controls')) $('controls').innerHTML='';
  if($('prompt')) $('prompt').textContent='';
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
function clearHoldTimers(){
  if(holdTimer){ clearTimeout(holdTimer); holdTimer=null; }
  if(holdTick){ clearTimeout(holdTick); holdTick=null; }
}
function reducedMotion(){
  return window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function armHoldAdvance(){
  clearHoldTimers();
  holdTimer=setTimeout(function(){ dismissHold(); }, 4000);
}
function stepHold(){
  if(!S||!S.awaitingContinue||!holdView) return;
  var full=(S.table.board||[]).length;
  if(!holdView.cardsUp){
    holdView.cardsUp=true;
    renderPlay();
    holdTick=setTimeout(stepHold, 280);
    return;
  }
  if(holdView.boardN<full){
    holdView.boardN++;
    renderPlay();
    holdTick=setTimeout(stepHold, 300);
    return;
  }
  holdView.result=true;
  renderPlay();
  armHoldAdvance();
}
function beginHold(){
  clearHoldTimers();
  var st=S.table, full=(st.board||[]).length;
  var runout=!!S.sawRunout && S.runoutFrom!=null && S.runoutFrom<full;
  if(!runout||reducedMotion()){
    holdView={cardsUp:true, boardN:full, result:true};
    return;
  }
  holdView={cardsUp:false, boardN:S.runoutFrom, result:false};
  holdTick=setTimeout(stepHold, 220);
}
function dismissHold(){
  if(!S||!S.awaitingContinue) return;
  clearHoldTimers();
  if(holdView&&!holdView.result){
    holdView={cardsUp:true, boardN:(S.table.board||[]).length, result:true};
    renderPlay();
    armHoldAdvance();
    return;
  }
  holdView=null;
  try{ G.releaseHold(S, rng); save(); render(); }
  catch(e){ flash(e.message||String(e)); }
}
function render(){
  if(!S){ showStart(); return; }
  if(S.awaitingContinue){
    if(!holdView) beginHold();
    renderPlay();
    if(holdView&&holdView.result&&!holdTimer) armHoldAdvance();
    return;
  }
  clearHoldTimers();
  holdView=null;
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
  try{
    if(S.awaitingContinue) G.releaseHold(S, rng);
    G.nextHand(S, rng); save(); render();
  }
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
  var play=$('play');
  if(play) play.addEventListener('pointerdown', function(){ if(!motionOff()) finishAnims(); }, true);
  showStart();
  window.addEventListener('scroll', lockPage, {passive:true});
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
