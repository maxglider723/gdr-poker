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
function showLogLine(line){
  return String(line||'').replace(/\$([0-9,]+)\.00\b/g, '$$$1');
}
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
    return compactHand(E.evalHand(hole.concat(board))).replace(/ and /g, ' & ').replace(/\b10s\b/g, 'Ts').replace(/\b10\b/g, 'T');
  }
  if((hole[0]>>2)===(hole[1]>>2)) return 'Pocket '+E.RNP[hole[0]>>2];
  return '';
}
function rectOf(x,y,w,h){ return {l:x-w/2,t:y-h/2,r:x+w/2,b:y+h/2}; }
function hits(a,b,gap){ gap=gap||0; return a.l<b.r+gap && b.l<a.r+gap && a.t<b.b+gap && b.t<a.b+gap; }
function seatSize(el){
  var box=el.getBoundingClientRect(), w=box.width, h=box.height, i, r;
  for(i=0;i<el.children.length;i++){
    if(el.children[i].classList && el.children[i].classList.contains('tag') && getComputedStyle(el.children[i]).position==='absolute') continue;
    r=el.children[i].getBoundingClientRect();
    if(!r.width && !r.height) continue;
    w=Math.max(w, r.right-box.left, box.right-r.left);
    h=Math.max(h, r.bottom-box.top, box.bottom-r.top);
  }
  return {w:Math.ceil(w), h:Math.ceil(h)};
}
function ellipsePoint(t, rx, ry){ return {x:rx*Math.cos(t), y:ry*Math.sin(t)}; }
function nextChordAngle(t, d, rx, ry){
  var p=ellipsePoint(t, rx, ry), step=Math.PI/360, i, nt, q, prev=t, prevD=0, dist;
  for(i=1;i<=720;i++){
    nt=t+step*i;
    q=ellipsePoint(nt, rx, ry);
    dist=Math.hypot(q.x-p.x, q.y-p.y);
    if(dist>=d){
      var span=dist-prevD || 1;
      return prev+(nt-prev)*((d-prevD)/span);
    }
    prev=nt;
    prevD=dist;
  }
  return t+Math.PI*2;
}
function evenArcAngles(n, rx, ry){
  var start=Math.PI/2, lo=4, hi=rx+ry, iter, d, t, i, angles=[0];
  for(iter=0;iter<28;iter++){
    d=(lo+hi)/2;
    t=start;
    for(i=0;i<n;i++) t=nextChordAngle(t, d, rx, ry);
    if(t<start+Math.PI*2) lo=d; else hi=d;
  }
  d=(lo+hi)/2;
  t=start;
  for(i=1;i<n;i++){
    t=nextChordAngle(t, d, rx, ry);
    angles.push(t-start);
  }
  return angles;
}
function seatCenters(n, W, H, sizes){
  var pad=6, rail=18, i, out=[], sw=0, sh=0;
  for(i=1;i<n;i++){ sw=Math.max(sw, sizes[i].w); sh=Math.max(sh, sizes[i].h); }
  if(!sw) sw=64; if(!sh) sh=58;
  var hh=sizes[0]?sizes[0].h:sh;
  var top=pad+sh/2, bot=H-rail-hh/2;
  var left=pad+sw/2, right=W-pad-sw/2;
  var cx=W/2, cy=(top+bot)/2;
  var rx=Math.max(36, (right-left)/2);
  var ry=Math.max(36, (bot-top)/2);
  var turns=evenArcAngles(n, rx, ry);
  for(i=0;i<n;i++){
    var ang=Math.PI/2+turns[i];
    var w=sizes[i]?sizes[i].w:sw, h=sizes[i]?sizes[i].h:sh;
    out[i]={x:cx+rx*Math.cos(ang), y:cy+ry*Math.sin(ang)};
    out[i].x=Math.min(Math.max(out[i].x, w/2+2), W-w/2-2);
    out[i].y=Math.min(Math.max(out[i].y, h/2+2), H-rail-h/2);
  }
  out[0]={x:W/2, y:bot};
  seatCenters.ring={cx:cx, cy:cy, rx:rx, ry:ry, sw:sw, sh:sh};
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
      inner+='<div class="plate"><div class="pos">'+esc(pos)+'</div><div class="who"><span class="avatar" aria-hidden="true">'+avatarSVG(info.gender||'m')+'</span><button type="button" class="tbadge" data-legend="1" aria-label="Player type">'+svgIcon(info.type||'solid')+'</button></div><div class="nm" title="'+esc(p.name)+'">'+esc(p.name)+'</div>'+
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
  wrap.classList.toggle('short', TH<300);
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
  wrap.classList.toggle('ten', n>=10);
  wrap.style.setProperty('--bw', boardFloor()+'px');
  wrap.style.setProperty('--hw', boardFloor()+'px');
  var key=[window.innerWidth, window.innerHeight, TW, TH, n, wrap.classList.contains('showdown')?1:0, wrap.classList.contains('tight')?1:0].join(':');
  if(!layoutSeats.cache || layoutSeats.cache.key!==key) layoutSeats.cache=computeLockedLayout(wrap, seats, n, key);
  applyLockedLayout(wrap, seats, layoutSeats.cache);
  placeBoardAndBanner(wrap, layoutSeats.cache);
  placeCachedBets(wrap, st, order, seats, layoutSeats.cache);
  runTableAnims(st, order, layoutSeats.cache.centers);
}
function plateCenter(el, wrapBox){
  var plate=el.querySelector('.plate')||el;
  var r=plate.getBoundingClientRect();
  return {x:r.left-wrapBox.left+r.width/2, y:r.top-wrapBox.top+r.height/2, w:r.width, h:r.height};
}
function shiftSeat(el, dx, dy){
  el.style.left=((parseFloat(el.style.left)||0)+dx)+'px';
  el.style.top=((parseFloat(el.style.top)||0)+dy)+'px';
}
function seatBox(el, wrapBox){
  var r=el.getBoundingClientRect(), i, c, nodes;
  var box={l:r.left, t:r.top, r:r.right, b:r.bottom};
  nodes=el.querySelectorAll('.hole, .plate, .tag');
  box={l:1e9, t:1e9, r:-1e9, b:-1e9};
  for(i=0;i<nodes.length;i++){
    c=nodes[i].getBoundingClientRect();
    if(c.width<1 && c.height<1) continue;
    if(nodes[i].classList.contains('tag') && (!nodes[i].textContent.trim() || nodes[i].classList.contains('slot') || nodes[i].classList.contains('win'))) continue;
    box.l=Math.min(box.l, c.left); box.t=Math.min(box.t, c.top);
    box.r=Math.max(box.r, c.right); box.b=Math.max(box.b, c.bottom);
  }
  if(box.l>box.r){ r=el.getBoundingClientRect(); box={l:r.left, t:r.top, r:r.right, b:r.bottom}; }
  return {l:box.l-wrapBox.left, t:box.t-wrapBox.top, r:box.r-wrapBox.left, b:box.b-wrapBox.top, w:box.r-box.l, h:box.b-box.t};
}
function computeLockedLayout(wrap, seats, n, key){
  var TW=wrap.clientWidth, TH=wrap.clientHeight, rail=18;
  var wrapBox=wrap.getBoundingClientRect();
  var sizes=seats.map(function(el){ return seatBox(el, wrapBox); });
  var sw=0, sh=0, i;
  for(i=1;i<n;i++){ sw=Math.max(sw, sizes[i].w); sh=Math.max(sh, sizes[i].h); }
  if(!sw) sw=64; if(!sh) sh=58;
  var hero=sizes[0]||{w:136, h:110};
  var left=sw/2+3, right=TW-sw/2-3;
  var top=sh/2+2, bot=TH-rail-hero.h/2;
  var cx=TW/2, cy=(top+bot)/2;
  var rx=Math.max(40, (right-left)/2);
  var ry=Math.max(36, (bot-top)/2);
  var turns=evenArcAngles(n, rx, ry);
  var centers=[], ang, pc;
  for(i=0;i<n;i++){
    ang=Math.PI/2+turns[i];
    centers[i]={x:cx+rx*Math.cos(ang), y:cy+ry*Math.sin(ang), ang:ang};
  }
  centers[0]={x:cx, y:bot, ang:Math.PI/2};
  seats.forEach(function(el, k){
    var box=seatBox(el, wrap.getBoundingClientRect());
    el.style.left=(centers[k].x-box.w/2)+'px';
    el.style.top=(centers[k].y-box.h/2)+'px';
  });
  wrapBox=wrap.getBoundingClientRect();
  seats.forEach(function(el, k){
    pc=plateCenter(el, wrapBox);
    shiftSeat(el, centers[k].x-pc.x, centers[k].y-pc.y);
  });
  wrapBox=wrap.getBoundingClientRect();
  seats.forEach(function(el, k){
    var box=seatBox(el, wrapBox), dx=0, dy=0;
    if(box.l<2) dx=2-box.l;
    if(box.r>TW-2) dx=TW-2-box.r;
    if(box.t<1) dy=1-box.t;
    if(box.b>TH-rail) dy=TH-rail-box.b;
    if(dx||dy) shiftSeat(el, dx, dy);
    pc=plateCenter(el, wrap.getBoundingClientRect());
    centers[k].x=pc.x; centers[k].y=pc.y;
    centers[k].ang=Math.atan2(pc.y-cy, pc.x-cx);
  });
  centers[0].ang=Math.PI/2;
  anchorHero(wrap, seats[0]);
  separateLockedSeats(wrap, seats);
  liftTopSeats(wrap, seats);
  anchorHero(wrap, seats[0]);
  var felt=fitFeltInsidePlates(wrap, seats, cx, cy);
  pushSeatsOffFelt(wrap, seats, felt);
  separateLockedSeats(wrap, seats);
  liftTopSeats(wrap, seats);
  anchorHero(wrap, seats[0]);
  separateLockedSeats(wrap, seats);
  anchorHero(wrap, seats[0]);
  felt=fitFeltInsidePlates(wrap, seats, felt.cx, felt.cy);
  separateLockedSeats(wrap, seats);
  anchorHero(wrap, seats[0]);
  clearHeroPlateHits(wrap, seats);
  wrapBox=wrap.getBoundingClientRect();
  seats.forEach(function(el, k){
    pc=plateCenter(el, wrapBox);
    centers[k].x=pc.x; centers[k].y=pc.y;
    centers[k].ang=k===0?Math.PI/2:Math.atan2(pc.y-felt.cy, pc.x-felt.cx);
  });
  wrap.style.setProperty('--bw', boardFloor()+'px');
  wrap.style.setProperty('--hw', boardFloor()+'px');
  return {key:key, felt:felt, centers:centers, angs:centers.map(function(c){ return c.ang; }), bets:null, puck:null, chipW:0, chipH:0};
}
function anchorHero(wrap, hero){
  if(!hero) return;
  var wrapBox=wrap.getBoundingClientRect();
  var box=seatBox(hero, wrapBox);
  var rail=18;
  var dy=(wrap.clientHeight-rail)-box.b;
  var dx=wrap.clientWidth/2-(box.l+box.w/2);
  if(dx || dy) shiftSeat(hero, dx, dy);
}
function clearHeroPlateHits(wrap, seats){
  var hero=seats[0] && seats[0].querySelector('.plate');
  if(!hero) return;
  var pass, k, hp, np, dx;
  for(pass=0; pass<12; pass++){
    var moved=false;
    hp=hero.getBoundingClientRect();
    for(k=1;k<seats.length;k++){
      np=seats[k].querySelector('.plate').getBoundingClientRect();
      if(!(hp.left<np.right+3 && np.left<hp.right+3 && hp.top<np.bottom+3 && np.top<hp.bottom+3)) continue;
      dx=(np.left+np.right)/2 < (hp.left+hp.right)/2 ? -(hp.left-np.right+4) : (hp.right-np.left+4);
      shiftSeat(seats[k], dx, 0);
      moved=true;
    }
    if(!moved) break;
  }
}
function liftTopSeats(wrap, seats){
  var wrapBox=wrap.getBoundingClientRect(), i, box, minTop=1e9, dy;
  for(i=1;i<seats.length;i++){
    box=seatBox(seats[i], wrapBox);
    if(box.t+box.h/2<wrap.clientHeight*0.45) minTop=Math.min(minTop, box.t);
  }
  dy=2-minTop;
  if(!(dy<0)) return;
  for(i=1;i<seats.length;i++){
    box=seatBox(seats[i], wrap.getBoundingClientRect());
    if(box.t+box.h/2<wrap.clientHeight*0.45) shiftSeat(seats[i], 0, dy);
  }
}
function separateLockedSeats(wrap, seats){
  var TW=wrap.clientWidth, TH=wrap.clientHeight, rail=18, pass, a, b, ba, bb, ox, oy;
  for(pass=0; pass<16; pass++){
    var moved=false;
    var wrapBox=wrap.getBoundingClientRect();
    for(a=0;a<seats.length;a++) for(b=a+1;b<seats.length;b++){
      ba=seatBox(seats[a], wrapBox); bb=seatBox(seats[b], wrapBox);
      if(!(ba.l<bb.r+3 && bb.l<ba.r+3 && ba.t<bb.b+3 && bb.t<ba.b+3)) continue;
      moved=true;
      ox=Math.min(ba.r, bb.r)-Math.max(ba.l, bb.l)+4;
      oy=Math.min(ba.b, bb.b)-Math.max(ba.t, bb.t)+4;
      var move=a===0?b:a;
      var other=move===a?bb:ba;
      var self=move===a?ba:bb;
      if(a===0 || b===0){
        if(ox<oy) shiftSeat(seats[move], self.l+self.w/2<other.l+other.w/2?-ox:ox, 0);
        else shiftSeat(seats[move], 0, self.t+self.h/2<other.t+other.h/2?-oy:oy);
      } else if(ox<oy){
        shiftSeat(seats[a], ba.l<bb.l?-ox/2:ox/2, 0);
        shiftSeat(seats[b], ba.l<bb.l?ox/2:-ox/2, 0);
      } else {
        shiftSeat(seats[a], 0, ba.t<bb.t?-oy/2:oy/2);
        shiftSeat(seats[b], 0, ba.t<bb.t?oy/2:-oy/2);
      }
    }
    seats.forEach(function(el){
      var box=seatBox(el, wrap.getBoundingClientRect()), dx=0, dy=0;
      if(box.l<2) dx=2-box.l;
      if(box.r>TW-2) dx=TW-2-box.r;
      if(box.t<1) dy=1-box.t;
      if(box.b>TH-rail) dy=TH-rail-box.b;
      if(dx||dy) shiftSeat(el, dx, dy);
    });
    if(!moved) break;
  }
}
function pushSeatsOffFelt(wrap, seats, felt){
  var TW=wrap.clientWidth, TH=wrap.clientHeight, rail=18, pass, k, box, dx, dy, len;
  for(pass=0; pass<24; pass++){
    var moved=false;
    var wrapBox=wrap.getBoundingClientRect();
    for(k=1;k<seats.length;k++){
      var plate=(seats[k].querySelector('.plate')||seats[k]).getBoundingClientRect();
      var hit=seatHitsFelt((plate.left+plate.right)/2-wrapBox.left, (plate.top+plate.bottom)/2-wrapBox.top, plate.width+6, plate.height+6, felt);
      var cards=seats[k].querySelectorAll('.hole .card');
      for(var ci=0; ci<cards.length && !hit; ci++){
        var cr=cards[ci].getBoundingClientRect();
        if(cr.width>1 && seatHitsFelt((cr.left+cr.right)/2-wrapBox.left, (cr.top+cr.bottom)/2-wrapBox.top, cr.width+4, cr.height+4, felt)) hit=true;
      }
      if(!hit) continue;
      box=seatBox(seats[k], wrapBox);
      dx=box.l+box.w/2-felt.cx; dy=box.t+box.h/2-felt.cy; len=Math.hypot(dx, dy)||1;
      var nx=dx/len*3, ny=dy/len*3;
      if(box.l+nx<2 || box.r+nx>TW-2) nx=0;
      if(box.t+ny<1 || box.b+ny>TH-rail) ny=0;
      if(!nx && !ny) continue;
      shiftSeat(seats[k], nx, ny);
      moved=true;
    }
    if(!moved) break;
  }
}
function fitFeltInsidePlates(wrap, seats, cx, cy){
  var feltEl=$('felt');
  var TW=wrap.clientWidth, TH=wrap.clientHeight;
  var wrapBox=wrap.getBoundingClientRect();
  var need=boardFloor()*5+28;
  var heroCards=wrap.querySelector('.seat.hero .hole');
  var heroTop=heroCards && heroCards.getBoundingClientRect().height>1 ? heroCards.getBoundingClientRect().top-wrapBox.top : TH-20;
  var topLimit=6, sideL=6, sideR=TW-6;
  Array.prototype.forEach.call(seats, function(el, idx){
    if(idx===0) return;
    var r=(el.querySelector('.plate')||el).getBoundingClientRect();
    var tag=el.querySelector('.tag');
    var bottom=r.bottom;
    if(tag && tag.getBoundingClientRect().height>0) bottom=Math.max(bottom, tag.getBoundingClientRect().bottom);
    var px=(r.left+r.right)/2-wrapBox.left, py=(r.top+r.bottom)/2-wrapBox.top;
    if(py<TH*0.42 && Math.abs(px-TW/2)<TW*0.28) topLimit=Math.max(topLimit, bottom-wrapBox.top+2);
    if(px<TW*0.42) sideL=Math.max(sideL, r.right-wrapBox.left+3);
    if(px>TW*0.58) sideR=Math.min(sideR, r.left-wrapBox.left-3);
  });
  var top=topLimit;
  var bot=heroTop-3;
  if(bot>TH-8) bot=TH-8;
  if(bot<top+36) bot=Math.min(TH-8, top+36);
  cx=TW/2;
  cy=Math.round((top+bot)/2);
  var rx=Math.max(need/2, (sideR-sideL)/2);
  var ry=Math.max(20, (bot-top)/2);
  feltEl.style.left=Math.round(cx-rx)+'px';
  feltEl.style.right=Math.round(TW-(cx+rx))+'px';
  feltEl.style.top=Math.round(top)+'px';
  feltEl.style.bottom=Math.round(TH-bot)+'px';
  feltEl.dataset.key=[Math.round(TW), Math.round(TH), Math.round(rx), Math.round(ry), Math.round(cy)].join(':');
  return feltEllipse(wrap);
}
function applyLockedLayout(wrap, seats, geom){
  var wrapBox=wrap.getBoundingClientRect();
  seats.forEach(function(el, k){
    var pc=plateCenter(el, wrapBox);
    shiftSeat(el, geom.centers[k].x-pc.x, geom.centers[k].y-pc.y);
  });
  var felt=geom.felt, feltEl=$('felt');
  feltEl.style.left=Math.round(felt.cx-felt.rx)+'px';
  feltEl.style.right=Math.round(wrap.clientWidth-(felt.cx+felt.rx))+'px';
  feltEl.style.top=Math.round(felt.cy-felt.ry)+'px';
  feltEl.style.bottom=Math.round(wrap.clientHeight-(felt.cy+felt.ry))+'px';
}
function placeBoardAndBanner(wrap, geom){
  var board=$('board'), pot=$('potBox'), felt=geom.felt;
  if(!board||!pot) return;
  wrap.style.setProperty('--bw', boardFloor()+'px');
  wrap.style.setProperty('--hw', boardFloor()+'px');
  var bh=board.offsetHeight||Math.round(boardFloor()*1.4);
  var ph=Math.max(16, pot.offsetHeight||22);
  var feltTop=felt.cy-felt.ry+4, feltBot=felt.cy+felt.ry-4;
  var heroHole=wrap.querySelector('.seat.hero .hole');
  if(heroHole){
    var heroTop=heroHole.getBoundingClientRect().top-wrap.getBoundingClientRect().top;
    if(heroTop>feltTop) feltBot=Math.min(feltBot, heroTop-3);
  }
  var boardCy, potCy;
  if(pot.classList.contains('result')){
    boardCy=feltTop+bh/2+1;
    potCy=boardCy+bh/2+3+ph/2;
    if(potCy+ph/2>feltBot){
      potCy=Math.max(feltTop+ph/2, feltBot-ph/2);
      boardCy=Math.max(feltTop+bh/2, potCy-ph/2-3-bh/2);
    }
  } else if(feltBot-feltTop>=bh+ph+8){
    boardCy=feltTop+bh/2+2;
    potCy=boardCy+bh/2+3+ph/2;
    if(potCy-ph/2<boardCy+bh/2+3) potCy=boardCy+bh/2+3+ph/2;
    if(potCy+ph/2>feltBot){
      potCy=feltBot-ph/2;
      boardCy=Math.min(boardCy, potCy-ph/2-3-bh/2);
    }
    if(feltBot-feltTop>bh+ph+28){
      boardCy=felt.cy-(bh+ph+6)/2+bh/2;
      potCy=boardCy+bh/2+3+ph/2;
    }
  } else {
    potCy=feltTop+ph/2+1;
    boardCy=potCy+ph/2+3+bh/2;
    if(boardCy-bh/2<potCy+ph/2+3) boardCy=potCy+ph/2+3+bh/2;
    if(boardCy+bh/2>feltBot){
      boardCy=feltBot-bh/2;
      potCy=Math.max(feltTop+ph/2, Math.min(potCy, boardCy-bh/2-3-ph/2));
    }
  }
  board.style.left=Math.round(felt.cx)+'px';
  board.style.top=Math.round(boardCy)+'px';
  pot.style.left=Math.round(felt.cx)+'px';
  pot.style.top=Math.round(potCy)+'px';
  pot.style.maxWidth=Math.round(Math.max(72, felt.rx*1.5))+'px';
  if(pot.classList.contains('result')) pot.style.width=Math.round(Math.min(felt.rx*1.55, 220))+'px';
  else pot.style.width='';
  geom.boardCy=boardCy;
  geom.potCy=potCy;
}
function exclusionZones(wrap){
  var wrapBox=wrap.getBoundingClientRect();
  var zones=[];
  function add(el, pad){
    if(!el) return;
    var r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    zones.push({l:r.left-wrapBox.left-pad, t:r.top-wrapBox.top-pad, r:r.right-wrapBox.left+pad, b:r.bottom-wrapBox.top+pad});
  }
  add($('board'), 3);
  add($('potBox'), 3);
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card'), function(el){
    if(el.classList.contains('tag') && !el.textContent.trim()) return;
    add(el, 2);
  });
  return zones;
}
function chipHitsZones(box, zones){
  var i;
  for(i=0;i<zones.length;i++) if(hits(box, zones[i], 2)) return true;
  return false;
}
function chipInsideFeltBox(x, y, w, h, felt){
  var pts=[[x-w/2,y-h/2],[x+w/2,y-h/2],[x-w/2,y+h/2],[x+w/2,y+h/2],[x,y]], i, nx, ny;
  for(i=0;i<pts.length;i++){
    nx=(pts[i][0]-felt.cx)/Math.max(1, felt.rx-1);
    ny=(pts[i][1]-felt.cy)/Math.max(1, felt.ry-1);
    if(nx*nx+ny*ny>0.99) return false;
  }
  return true;
}
function spotOnInner(felt, ang, k){
  return {x:felt.cx+Math.cos(ang)*felt.rx*k, y:felt.cy+Math.sin(ang)*felt.ry*k};
}
function resolveSpot(felt, ang, w, h, zones, startK){
  var k, spot, box, tang, side, tx, ty, trial;
  tx=-Math.sin(ang); ty=Math.cos(ang);
  for(k=startK; k<=0.901; k+=0.03){
    spot=spotOnInner(felt, ang, k);
    box=rectOf(spot.x, spot.y, w, h);
    if(chipInsideFeltBox(spot.x, spot.y, w, h, felt) && !chipHitsZones(box, zones)) return {x:spot.x, y:spot.y, k:k};
    for(tang=4; tang<=22; tang+=2){
      for(side=-1; side<=1; side+=2){
        trial={x:spot.x+tx*tang*side, y:spot.y+ty*tang*side};
        box=rectOf(trial.x, trial.y, w, h);
        if(chipInsideFeltBox(trial.x, trial.y, w, h, felt) && !chipHitsZones(box, zones)) return {x:trial.x, y:trial.y, k:k};
      }
    }
  }
  for(k=startK; k>=0.42; k-=0.03){
    spot=spotOnInner(felt, ang, k);
    box=rectOf(spot.x, spot.y, w, h);
    if(chipInsideFeltBox(spot.x, spot.y, w, h, felt) && !chipHitsZones(box, zones)) return {x:spot.x, y:spot.y, k:k};
  }
  spot=spotOnInner(felt, ang, 0.78);
  return {x:spot.x, y:spot.y, k:0.78};
}
function legalChipSpot(felt, x, y, w, h, zones){
  var nx=(x-felt.cx)/Math.max(1, felt.rx-2), ny=(y-felt.cy)/Math.max(1, felt.ry-2);
  if(nx*nx+ny*ny>0.96) return false;
  var box=rectOf(x, y, w, h), i, gap;
  for(i=0;i<zones.length;i++){
    gap=Math.max(0, Math.max(zones[i].l-box.r, box.l-zones[i].r), Math.max(zones[i].t-box.b, box.t-zones[i].b));
    if(box.l<zones[i].r && zones[i].l<box.r && box.t<zones[i].b && zones[i].t<box.b) return false;
    if(gap<2 && !(box.r<=zones[i].l || zones[i].r<=box.l || box.b<=zones[i].t || zones[i].b<=box.t)) return false;
  }
  return !chipHitsZones(box, zones);
}
function spotOnSeatLine(felt, seat, w, h, zones){
  var sx=seat.x, sy=seat.y;
  var vx=felt.cx-sx, vy=felt.cy-sy, len=Math.hypot(vx, vy)||1;
  var ux=vx/len, uy=vy/len, px=-uy, py=ux;
  var frac, off, side, x, y;
  for(off=0; off<=24; off+=1){
    for(frac=0.10; frac<=0.90; frac+=0.02){
      for(side=-1; side<=1; side+=2){
        if(off===0 && side<0) continue;
        x=sx+ux*len*frac+px*off*side;
        y=sy+uy*len*frac+py*off*side;
        var along=((x-sx)*vx+(y-sy)*vy)/(len*len);
        var perp=Math.abs((x-sx)*vy-(y-sy)*vx)/len;
        if(along<0.06 || along>0.94 || perp>23.5) continue;
        if(legalChipSpot(felt, x, y, w, h, zones)) return {x:x, y:y, k:frac};
      }
    }
  }
  return null;
}
function heroBetSpot(wrap, felt, chipW, chipH, zones){
  var hero=wrap.querySelector('.seat.hero');
  var wrapBox=wrap.getBoundingClientRect();
  var cards=hero?hero.querySelectorAll('.hole .card'):[];
  var top=felt.cy+felt.ry-chipH, cx=felt.cx, i, r;
  if(cards.length){
    top=1e9;
    for(i=0;i<cards.length;i++){
      r=cards[i].getBoundingClientRect();
      if(r.height<1) continue;
      top=Math.min(top, r.top-wrapBox.top);
      cx=r.left-wrapBox.left+r.width/2;
    }
    if(cards.length>1){
      var a=cards[0].getBoundingClientRect(), b=cards[cards.length-1].getBoundingClientRect();
      cx=((a.left+b.right)/2)-wrapBox.left;
    }
  }
  var spot={x:cx, y:top-chipH/2-5, k:0.62};
  var box=rectOf(spot.x, spot.y, chipW, chipH);
  if(chipInsideFeltBox(spot.x, spot.y, chipW, chipH, felt) && !chipHitsZones(box, zones)) return spot;
  spot.y=Math.max(felt.cy-felt.ry+chipH/2+3, Math.min(spot.y, top-chipH/2-5));
  if(!chipInsideFeltBox(spot.x, spot.y, chipW, chipH, felt) || chipHitsZones(rectOf(spot.x, spot.y, chipW, chipH), zones)){
    return resolveSpot(felt, Math.PI/2, chipW, chipH, zones, 0.5);
  }
  return spot;
}
function computeBetCache(wrap, seats, geom){
  var felt=geom.felt;
  var zones=exclusionZones(wrap);
  var chipW=window.innerHeight<700?46:58, chipH=window.innerHeight<700?14:20;
  var bets=[], k, ang, spot;
  for(k=0;k<seats.length;k++){
    ang=geom.angs[k];
    if(k===0) spot=heroBetSpot(wrap, felt, chipW, chipH, zones);
    else spot=spotOnSeatLine(felt, geom.centers[k], chipW, chipH, zones) || resolveSpot(felt, ang, chipW, chipH, zones, 0.72);
    bets[k]=spot;
    zones.push(rectOf(spot.x, spot.y, chipW, chipH));
  }
  geom.bets=bets;
  geom.chipW=chipW;
  geom.chipH=chipH;
  geom.pucks={};
}
function puckSpot(wrap, seats, geom, buttonK){
  if(geom.pucks && geom.pucks[buttonK]) return geom.pucks[buttonK];
  var felt=geom.felt;
  var bet=geom.bets[buttonK]||spotOnInner(felt, geom.angs[buttonK]||Math.PI/2, 0.72);
  var ang=geom.angs[buttonK]||Math.PI/2;
  var tx=-Math.sin(ang), ty=Math.cos(ang);
  var chipW=geom.chipW||46;
  var leftN=geom.angs[(buttonK+seats.length-1)%seats.length];
  var rightN=geom.angs[(buttonK+1)%seats.length];
  var side=Math.abs(ang-leftN)<Math.abs(ang-rightN)?1:-1;
  var puck={x:bet.x+tx*chipW*side, y:bet.y+ty*chipW*side};
  var zones=exclusionZones(wrap);
  var i;
  for(i=0;i<geom.bets.length;i++) if(geom.bets[i]) zones.push(rectOf(geom.bets[i].x, geom.bets[i].y, geom.chipW, geom.chipH));
  var box=rectOf(puck.x, puck.y, 22, 22);
  if(!chipInsideFeltBox(puck.x, puck.y, 22, 22, felt) || chipHitsZones(box, zones)){
    var found=false, step, tang, trySpot, s;
    for(step=bet.k||0.72; step<=0.901 && !found; step+=0.03){
      trySpot=spotOnInner(felt, ang, step);
      for(tang=chipW; tang<=chipW+16 && !found; tang+=4){
        for(s=-1; s<=1 && !found; s+=2){
          puck={x:trySpot.x+tx*tang*s, y:trySpot.y+ty*tang*s};
          box=rectOf(puck.x, puck.y, 22, 22);
          if(chipInsideFeltBox(puck.x, puck.y, 22, 22, felt) && !chipHitsZones(box, zones)) found=true;
        }
      }
    }
    if(!found) puck=resolveSpot(felt, ang, 22, 22, zones, 0.72);
  }
  if(!geom.pucks) geom.pucks={};
  geom.pucks[buttonK]=puck;
  return puck;
}
function placedBoxes(wrap){
  var wrapBox=wrap.getBoundingClientRect(), out=[];
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(el){
    var r=el.getBoundingClientRect();
    if(r.width>1) out.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
  });
  return out;
}
function placeCachedBets(wrap, st, order, seats, geom){
  if(!geom.bets) computeBetCache(wrap, seats, geom);
  var buttonK=-1;
  order.forEach(function(player, idx){
    if(player.i===st.button) buttonK=idx;
    if(!(player.bet>0) || st.phase==='done') return;
    var chipEl=document.createElement('div');
    chipEl.className='chip'+(st.streetAggressor===player.i && st.phase==='betting'?' agg':'');
    chipEl.innerHTML='<span class="caschip '+chipClass(player.bet)+'"></span><span class="betamt">'+money(player.bet)+'</span>';
    wrap.appendChild(chipEl);
    var cw=chipEl.offsetWidth||geom.chipW, ch=chipEl.offsetHeight||geom.chipH;
    var zonesNow=exclusionZones(wrap).concat(placedBoxes(wrap));
    var spot=idx===0 ? heroBetSpot(wrap, geom.felt, cw, ch, zonesNow) : geom.bets[idx];
    if(!spot || !legalChipSpot(geom.felt, spot.x, spot.y, cw, ch, zonesNow)){
      spot=spotOnSeatLine(geom.felt, geom.centers[idx], cw, ch, zonesNow);
      if(!spot) spot=resolveSpot(geom.felt, geom.angs[idx]||Math.PI/2, cw, ch, zonesNow, idx===0?0.5:0.72);
    }
    geom.bets[idx]=spot;
    chipEl.style.left=Math.round(spot.x)+'px';
    chipEl.style.top=Math.round(spot.y)+'px';
    chipEl.setAttribute('data-seat', String(idx));
  });
  if(buttonK<0 || st.phase==='done') return;
  var d=document.createElement('div');
  d.className='dbtn'; d.title='Dealer button'; d.textContent='D';
  wrap.appendChild(d);
  var puck=puckSpot(wrap, seats, geom, buttonK);
  d.style.left=Math.round(puck.x)+'px';
  d.style.top=Math.round(puck.y)+'px';
  d.setAttribute('data-seat', String(buttonK));
}
function clampSeatsAboveRail(wrap, seats){
  if(!wrap||!seats) return;
  var limit=wrap.clientHeight-18, i, el, r, dy;
  var wr=wrap.getBoundingClientRect();
  for(i=0;i<seats.length;i++){
    el=seats[i];
    var plate=el.querySelector('.plate');
    r=(plate||el).getBoundingClientRect();
    var tag=el.querySelector('.tag');
    var bottom=r.bottom;
    if(tag && tag.getBoundingClientRect().height>0) bottom=Math.max(bottom, tag.getBoundingClientRect().bottom);
    dy=bottom-(wr.top+limit);
    if(dy>0) el.style.top=((parseFloat(el.style.top)||0)-dy)+'px';
  }
}
function clearBoardOffPlates(wrap){
  var board=$('board');
  if(!board||!wrap) return;
  var guard=0, hit, br, plates, i, pr, bw;
  while(guard++<12){
    br=board.getBoundingClientRect();
    hit=false;
    plates=wrap.querySelectorAll('.seat .plate');
    for(i=0;i<plates.length;i++){
      pr=plates[i].getBoundingClientRect();
      if(br.left<pr.right+2 && pr.left<br.right+2 && br.top<pr.bottom+2 && pr.top<br.bottom+2){ hit=true; break; }
    }
    if(!hit) return;
    bw=parseFloat(getComputedStyle(wrap).getPropertyValue('--bw'))||34;
    if(bw<=boardFloor()) return;
    wrap.style.setProperty('--bw', (bw-1)+'px');
  }
}
function separateChipsFromTable(wrap, centers, felt){
  felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var liveSeats=wrap.querySelectorAll('.seat');
  var obstacles=[];
  function add(el){
    if(!el) return;
    var r=el.getBoundingClientRect();
    if(r.width<1||r.height<1) return;
    obstacles.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
  }
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .hole, .seat .tag, #board, #potBox'), add);
  var hard=obstacles.slice();
  var soft=[];
  function placeOnLine(el, seat){
    var w=el.offsetWidth||28, h=el.offsetHeight||20;
    var spot=clearBetSpot(betSpotOnFelt(seat, felt, w, h), seat, felt, w, h, obstacles);
    el.style.left=Math.round(spot.x)+'px';
    el.style.top=Math.round(spot.y)+'px';
    var dx=felt.cx-seat.x, dy=felt.cy-seat.y, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len;
    var bestAlong=null, bestChipHits=99, trial, box, i, nHit, chipHits;
    for(trial=10; trial<=len-10; trial+=1){
      el.style.left=Math.round(seat.x+ux*trial)+'px';
      el.style.top=Math.round(seat.y+uy*trial)+'px';
      var rr=el.getBoundingClientRect();
      box={l:rr.left-wrapBox.left, t:rr.top-wrapBox.top, r:rr.right-wrapBox.left, b:rr.bottom-wrapBox.top};
      var cx=(box.l+box.r)/2, cy=(box.t+box.b)/2;
      if(!chipOnFelt(cx, cy, el.offsetWidth||28, el.offsetHeight||18, felt)) continue;
      nHit=0;
      for(i=0;i<hard.length;i++) if(hits(box, hard[i], 4)) nHit++;
      if(nHit) continue;
      chipHits=0;
      for(i=0;i<soft.length;i++) if(hits(box, soft[i], 2)) chipHits++;
      if(bestAlong==null || chipHits<bestChipHits){
        bestAlong=trial; bestChipHits=chipHits;
      }
      if(chipHits===0) break;
    }
    if(bestAlong==null){
      var px=-uy, py=ux, off, side;
      for(off=4; off<=16 && bestAlong==null; off+=4){
        for(side=-1; side<=1; side+=2){
          for(trial=10; trial<=len-10; trial+=1){
            el.style.left=Math.round(seat.x+ux*trial+px*off*side)+'px';
            el.style.top=Math.round(seat.y+uy*trial+py*off*side)+'px';
            var rr3=el.getBoundingClientRect();
            var box3={l:rr3.left-wrapBox.left, t:rr3.top-wrapBox.top, r:rr3.right-wrapBox.left, b:rr3.bottom-wrapBox.top};
            var cx3=(box3.l+box3.r)/2, cy3=(box3.t+box3.b)/2;
            if(!chipOnFelt(cx3, cy3, el.offsetWidth||28, el.offsetHeight||18, felt)) continue;
            var hit3=false;
            for(i=0;i<hard.length;i++) if(hits(box3, hard[i], 4)){ hit3=true; break; }
            if(!hit3){ bestAlong=trial; seat={x:seat.x+px*off*side, y:seat.y+py*off*side}; break; }
          }
          if(bestAlong!=null) break;
        }
      }
    }
    if(bestAlong==null){
      var bestScore=1e9, score, rr2, box2;
      for(trial=10; trial<=len-10; trial+=1){
        el.style.left=Math.round(seat.x+ux*trial)+'px';
        el.style.top=Math.round(seat.y+uy*trial)+'px';
        rr2=el.getBoundingClientRect();
        box2={l:rr2.left-wrapBox.left, t:rr2.top-wrapBox.top, r:rr2.right-wrapBox.left, b:rr2.bottom-wrapBox.top};
        score=trial*0.01;
        for(i=0;i<hard.length;i++){
          if(!hits(box2, hard[i], 0)) continue;
          score+=Math.max(0, Math.min(box2.r, hard[i].r)-Math.max(box2.l, hard[i].l))*Math.max(0, Math.min(box2.b, hard[i].b)-Math.max(box2.t, hard[i].t));
        }
        if(score<bestScore){ bestScore=score; bestAlong=trial; }
      }
    }
    if(bestAlong==null) bestAlong=((parseFloat(el.style.left)||0)-seat.x)*ux+((parseFloat(el.style.top)||0)-seat.y)*uy;
    el.style.left=Math.round(seat.x+ux*bestAlong)+'px';
    el.style.top=Math.round(seat.y+uy*bestAlong)+'px';
    for(var pass=0; pass<10; pass++){
      var now=el.getBoundingClientRect();
      var nowBox={l:now.left-wrapBox.left, t:now.top-wrapBox.top, r:now.right-wrapBox.left, b:now.bottom-wrapBox.top};
      var stuck=false;
      for(i=0;i<hard.length;i++) if(hits(nowBox, hard[i], 4)){ stuck=true; break; }
      if(!stuck) break;
      var moved=false;
      for(var step=-1; step<=1; step+=2){
        var next=bestAlong+step;
        if(next<8 || next>len-10) continue;
        el.style.left=Math.round(seat.x+ux*next)+'px';
        el.style.top=Math.round(seat.y+uy*next)+'px';
        now=el.getBoundingClientRect();
        nowBox={l:now.left-wrapBox.left, t:now.top-wrapBox.top, r:now.right-wrapBox.left, b:now.bottom-wrapBox.top};
        stuck=false;
        for(i=0;i<hard.length;i++) if(hits(nowBox, hard[i], 4)){ stuck=true; break; }
        if(!stuck){ bestAlong=next; moved=true; break; }
      }
      if(!moved){
        el.style.left=Math.round(seat.x+ux*bestAlong)+'px';
        el.style.top=Math.round(seat.y+uy*bestAlong)+'px';
        break;
      }
    }
    var placedBox=el.getBoundingClientRect();
    var live={l:placedBox.left-wrapBox.left, t:placedBox.top-wrapBox.top, r:placedBox.right-wrapBox.left, b:placedBox.bottom-wrapBox.top};
    obstacles.push(live);
    soft.push(live);
    return {x:parseFloat(el.style.left)||0, y:parseFloat(el.style.top)||0};
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=liveSeats[k];
    var seat=centers[k];
    if(seatEl){
      var plate=seatEl.querySelector('.plate')||seatEl;
      var sr=plate.getBoundingClientRect();
      seat={x:sr.left-wrapBox.left+sr.width/2, y:sr.top-wrapBox.top+sr.height/2};
    }
    if(seat) placeOnLine(el, seat);
  });
  var dealer=wrap.querySelector(':scope > .dbtn');
  if(dealer){
    var dk=Number(dealer.getAttribute('data-seat'));
    var dseat=centers[dk];
    var dseatEl=liveSeats[dk];
    if(dseatEl){
      var dplate=dseatEl.querySelector('.plate')||dseatEl;
      var dr=dplate.getBoundingClientRect();
      dseat={x:dr.left-wrapBox.left+dr.width/2, y:dr.top-wrapBox.top+dr.height/2};
    }
    if(dseat){
      var chip=wrap.querySelector(':scope > .chip[data-seat="'+dk+'"]');
      var dw=dealer.offsetWidth||28, dh=dealer.offsetHeight||28;
      var spot=chip?{x:parseFloat(chip.style.left)||0, y:parseFloat(chip.style.top)||0}:betSpotOnFelt(dseat, felt, dw, dh);
      var puck=besideBetSpot(spot, dseat, felt, Math.max(dw, dh), obstacles);
      dealer.style.left=Math.round(puck.x)+'px';
      dealer.style.top=Math.round(puck.y)+'px';
    }
  }
  clearLiveBits(wrap, centers, felt);
}
function clearLiveBits(wrap, centers, felt){
  var wrapBox=wrap.getBoundingClientRect();
  var hard=[];
  function add(el){
    if(!el) return;
    var r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
  }
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .hole, .seat .tag, #board, #potBox'), add);
  function boxOf(el){
    var r=el.getBoundingClientRect();
    return {l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top};
  }
  function blocked(el){
    var box=boxOf(el), i;
    for(i=0;i<hard.length;i++) if(hits(box, hard[i], 4)) return true;
    return false;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    if(!blocked(el)){ hard.push(boxOf(el)); return; }
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=wrap.querySelectorAll('.seat')[k];
    var plate=seatEl && seatEl.querySelector('.plate');
    var seat=plate?{x:plate.getBoundingClientRect().left-wrapBox.left+plate.getBoundingClientRect().width/2, y:plate.getBoundingClientRect().top-wrapBox.top+plate.getBoundingClientRect().height/2}:centers[k];
    if(!seat) return;
    var startLeft=el.style.left, startTop=el.style.top;
    var dx=felt.cx-seat.x, dy=felt.cy-seat.y, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var along=((parseFloat(el.style.left)||0)-seat.x)*ux+((parseFloat(el.style.top)||0)-seat.y)*uy;
    var found=false, off, side, trial;
    for(off=0; off<=18 && !found; off+=3){
      for(side=-1; side<=1 && !found; side+=2){
        if(off===0 && side<0) continue;
        for(trial=Math.max(8, along-16); trial<=Math.min(len-10, along+24); trial+=2){
          el.style.left=Math.round(seat.x+ux*trial+px*off*side)+'px';
          el.style.top=Math.round(seat.y+uy*trial+py*off*side)+'px';
          if(!blocked(el)){ found=true; break; }
        }
      }
    }
    if(!found){
      el.style.left=startLeft;
      el.style.top=startTop;
    }
    hard.push(boxOf(el));
  });
  var dealer=wrap.querySelector(':scope > .dbtn');
  if(dealer && blocked(dealer)){
    var dk=Number(dealer.getAttribute('data-seat'));
    var dseatEl=wrap.querySelectorAll('.seat')[dk];
    var dplate=dseatEl && dseatEl.querySelector('.plate');
    var dseat=dplate?{x:dplate.getBoundingClientRect().left-wrapBox.left+dplate.getBoundingClientRect().width/2, y:dplate.getBoundingClientRect().top-wrapBox.top+dplate.getBoundingClientRect().height/2}:(centers[dk]||{x:felt.cx, y:felt.cy});
    var chip=wrap.querySelector(':scope > .chip[data-seat="'+dk+'"]');
    var spot=chip?{x:parseFloat(chip.style.left)||0, y:parseFloat(chip.style.top)||0}:betSpotOnFelt(dseat, felt, 22, 22);
    var size=dealer.offsetWidth||22;
    var puck=besideBetSpot(spot, dseat, felt, size, hard);
    dealer.style.left=Math.round(puck.x)+'px';
    dealer.style.top=Math.round(puck.y)+'px';
    if(blocked(dealer)){
      var rad, ang, gx, gy, found=false;
      var dealerLeft=dealer.style.left, dealerTop=dealer.style.top;
      for(rad=16; rad<=56 && !found; rad+=4){
        for(ang=0; ang<16 && !found; ang++){
          gx=spot.x+Math.cos(ang*Math.PI/8)*rad;
          gy=spot.y+Math.sin(ang*Math.PI/8)*rad;
          dealer.style.left=Math.round(gx)+'px';
          dealer.style.top=Math.round(gy)+'px';
          if(!blocked(dealer) && Math.hypot(gx-dseat.x, gy-dseat.y)<Math.min(felt.rx, felt.ry)*0.95) found=true;
        }
      }
      if(!found){
        dealer.style.left=dealerLeft;
        dealer.style.top=dealerTop;
      }
    }
  }
  enforceBetGaps(wrap);
}
function enforceBetGaps(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var seats=wrap.querySelectorAll('.seat');
  function gap(a, b){
    var dx=Math.max(0, Math.max(a.l-b.r, b.l-a.r));
    var dy=Math.max(0, Math.max(a.t-b.b, b.t-a.b));
    if(dx===0 && dy===0) return -1;
    return Math.hypot(dx, dy);
  }
  function boxes(){
    var out=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #board .card, #potBox'), function(el){
      if(!el) return;
      if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
      var r=el.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      out.push({l:r.left, t:r.top, r:r.right, b:r.bottom});
    });
    return out;
  }
  function tooClose(el, extra){
    var raw=el.getBoundingClientRect();
    var box={l:raw.left, t:raw.top, r:raw.right, b:raw.bottom};
    var i, all=boxes().concat(extra||[]);
    for(i=0;i<all.length;i++){
      var other=all[i];
      if(other.left!=null) other={l:other.left, t:other.top, r:other.right, b:other.bottom};
      if(gap(box, other)<2) return true;
    }
    return false;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    if(!tooClose(el)) return;
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=seats[k];
    var plate=seatEl && seatEl.querySelector('.plate');
    if(!plate) return;
    var pr=plate.getBoundingClientRect();
    var seat={x:pr.left-wrapBox.left+pr.width/2, y:pr.top-wrapBox.top+pr.height/2};
    var dx=felt.cx-seat.x, dy=felt.cy-seat.y, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len;
    var along=((parseFloat(el.style.left)||0)-seat.x)*ux+((parseFloat(el.style.top)||0)-seat.y)*uy;
    var startLeft=el.style.left, startTop=el.style.top, trial, found=false;
    for(trial=along+1; trial<=len-12; trial+=1){
      el.style.left=Math.round(seat.x+ux*trial)+'px';
      el.style.top=Math.round(seat.y+uy*trial)+'px';
      var rr=el.getBoundingClientRect();
      var cx=rr.left-wrapBox.left+rr.width/2, cy=rr.top-wrapBox.top+rr.height/2;
      var nx=(cx-felt.cx)/Math.max(1, felt.rx-1), ny=(cy-felt.cy)/Math.max(1, felt.ry-1);
      if(!tooClose(el) && nx*nx+ny*ny<=0.98){ found=true; break; }
    }
    if(!found){
      for(trial=along-1; trial>=8; trial-=1){
        el.style.left=Math.round(seat.x+ux*trial)+'px';
        el.style.top=Math.round(seat.y+uy*trial)+'px';
        var rr2=el.getBoundingClientRect();
        var cx2=rr2.left-wrapBox.left+rr2.width/2, cy2=rr2.top-wrapBox.top+rr2.height/2;
        var nx2=(cx2-felt.cx)/Math.max(1, felt.rx-1), ny2=(cy2-felt.cy)/Math.max(1, felt.ry-1);
        if(!tooClose(el) && nx2*nx2+ny2*ny2<=0.98){ found=true; break; }
      }
    }
    if(!found){
      var px=-uy, py=ux, off, side;
      for(off=2; off<=18 && !found; off+=2){
        for(side=-1; side<=1 && !found; side+=2){
          for(trial=16; trial<=len-12; trial+=2){
            if(trial<8 || trial>len-12) continue;
            el.style.left=Math.round(seat.x+ux*trial+px*off*side)+'px';
            el.style.top=Math.round(seat.y+uy*trial+py*off*side)+'px';
            var rr3=el.getBoundingClientRect();
            var cx3=rr3.left-wrapBox.left+rr3.width/2, cy3=rr3.top-wrapBox.top+rr3.height/2;
            var nx3=(cx3-felt.cx)/Math.max(1, felt.rx-1), ny3=(cy3-felt.cy)/Math.max(1, felt.ry-1);
            if(!tooClose(el) && nx3*nx3+ny3*ny3<=0.98){ found=true; break; }
          }
        }
      }
    }
    if(!found){
      el.style.left=startLeft;
      el.style.top=startTop;
    }
  });
  var dealer=wrap.querySelector(':scope > .dbtn');
  if(dealer){
    var chipBoxes=[];
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip){
      var r=chip.getBoundingClientRect();
      chipBoxes.push({l:r.left, t:r.top, r:r.right, b:r.bottom});
    });
    if(tooClose(dealer, chipBoxes)){
      var dk=Number(dealer.getAttribute('data-seat'));
      var dseatEl=seats[dk];
      var dplate=dseatEl && dseatEl.querySelector('.plate');
      if(dplate){
        var dpr=dplate.getBoundingClientRect();
        var dseat={x:dpr.left+dpr.width/2, y:dpr.top+dpr.height/2};
        var chip=wrap.querySelector(':scope > .chip[data-seat="'+dk+'"]');
        var origin=chip?chip.getBoundingClientRect():dpr;
        var ox=chip?(origin.left+origin.right)/2:dseat.x;
        var oy=chip?(origin.top+origin.bottom)/2:dseat.y;
        var rad, ang, found=false;
        var keepL=dealer.style.left, keepT=dealer.style.top;
        var dw=dealer.offsetWidth||18, dh=dealer.offsetHeight||18;
        var candidates=[];
        var chipBox=chip?chip.getBoundingClientRect():null;
        if(chipBox){
          candidates.push([chipBox.right+dw/2+4, (chipBox.top+chipBox.bottom)/2]);
          candidates.push([chipBox.left-dw/2-4, (chipBox.top+chipBox.bottom)/2]);
          candidates.push([(chipBox.left+chipBox.right)/2, chipBox.bottom+dh/2+4]);
          candidates.push([(chipBox.left+chipBox.right)/2, chipBox.top-dh/2-4]);
        }
        var origins=[{x:ox, y:oy},{x:dseat.x, y:dseat.y}];
        for(var oi=0; oi<origins.length; oi++){
          for(rad=16; rad<=72; rad+=3){
            for(ang=0; ang<24; ang++){
              candidates.push([origins[oi].x+Math.cos(ang*Math.PI/12)*rad, origins[oi].y+Math.sin(ang*Math.PI/12)*rad]);
            }
          }
        }
        var limit=Math.min(felt.rx, felt.ry)*1.2;
        for(var ci=0; ci<candidates.length && !found; ci++){
          var gx=candidates[ci][0], gy=candidates[ci][1];
          dealer.style.left=Math.round(gx-wrapBox.left)+'px';
          dealer.style.top=Math.round(gy-wrapBox.top)+'px';
          if(!tooClose(dealer, chipBoxes) && Math.hypot(gx-dseat.x, gy-dseat.y)<limit) found=true;
        }
        if(!found){
          dealer.style.left=keepL;
          dealer.style.top=keepT;
        }
      }
    }
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=seats[k];
    if(!seatEl) return;
    var cards=seatEl.querySelectorAll('.hole .card');
    var cardTop=null, i, cr;
    for(i=0;i<cards.length;i++){
      cr=cards[i].getBoundingClientRect();
      if(cr.width<1 || cr.height<1) continue;
      if(cardTop==null || cr.top<cardTop) cardTop=cr.top;
    }
    if(cardTop==null) return;
    var chipBox=el.getBoundingClientRect();
    if(chipBox.bottom<cardTop-2 && chipBox.top>cardTop-2) return;
    if(gap({l:chipBox.left, t:chipBox.top, r:chipBox.right, b:chipBox.bottom}, {l:seatEl.getBoundingClientRect().left, t:cardTop, r:seatEl.getBoundingClientRect().right, b:cardTop+40})>=2 && chipBox.bottom<=cardTop-2) return;
    var overlaps=false;
    for(i=0;i<cards.length;i++){
      cr=cards[i].getBoundingClientRect();
      if(cr.width<1) continue;
      if(chipBox.left<cr.right+2 && cr.left<chipBox.right+2 && chipBox.top<cr.bottom+2 && cr.top<chipBox.bottom+2) overlaps=true;
    }
    if(!overlaps) return;
    var lift=chipBox.bottom-(cardTop-3);
    el.style.top=Math.round((parseFloat(el.style.top)||0)-lift)+'px';
  });
  var puck=wrap.querySelector(':scope > .dbtn');
  if(puck){
    var pr=puck.getBoundingClientRect();
    var wr=wrap.getBoundingClientRect();
    var dx=0, dy=0;
    if(pr.left<wr.left+2) dx=wr.left+2-pr.left;
    if(pr.right>wr.right-2) dx=wr.right-2-pr.right;
    if(pr.top<wr.top+2) dy=wr.top+2-pr.top;
    if(pr.bottom>wr.bottom-2) dy=wr.bottom-2-pr.bottom;
    if(dx||dy){
      puck.style.left=Math.round((parseFloat(puck.style.left)||0)+dx)+'px';
      puck.style.top=Math.round((parseFloat(puck.style.top)||0)+dy)+'px';
      var felt=feltEllipse(wrap);
      var guard=0;
      while(guard++<8){
        var hitPlate=false;
        Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate'), function(plate){
          var a=puck.getBoundingClientRect(), b=plate.getBoundingClientRect();
          if(a.left<b.right-0.5 && b.left<a.right-0.5 && a.top<b.bottom-0.5 && b.top<a.bottom-0.5) hitPlate=true;
        });
        if(!hitPlate) break;
        var cx=parseFloat(puck.style.left)||0, cy=parseFloat(puck.style.top)||0;
        puck.style.left=Math.round(cx+(felt.cx-cx)*0.2)+'px';
        puck.style.top=Math.round(cy+(felt.cy-cy)*0.2)+'px';
      }
    }
  }
}
function settleTableBits(wrap){
  if(!wrap) return;
  var TW=wrap.clientWidth, TH=wrap.clientHeight;
  var obstacles=[];
  function addEl(el){
    if(!el) return;
    var r=el.getBoundingClientRect(), w=wrap.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    obstacles.push({l:r.left-w.left, t:r.top-w.top, r:r.right-w.left, b:r.bottom-w.top});
  }
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .hole, .seat .tag, #board, #potBox'), addEl);
  Array.prototype.forEach.call(wrap.querySelectorAll('.chip, .dbtn'), function(el){
    var w=el.offsetWidth||28, h=el.offsetHeight||20;
    var x=parseFloat(el.style.left)||0, y=parseFloat(el.style.top)||0;
    function bad(px, py){
      var box=rectOf(px, py, w, h);
      if(box.l<2 || box.t<2 || box.r>TW-2 || box.b>TH-18) return true;
      for(var i=0;i<obstacles.length;i++) if(hits(box, obstacles[i], 2)) return true;
      return false;
    }
    if(bad(x, y)){
      var found=false, rad, ang, gx, gy;
      for(rad=8; rad<=160 && !found; rad+=8){
        for(ang=0; ang<16 && !found; ang++){
          gx=x+Math.cos(ang*Math.PI/8)*rad;
          gy=y+Math.sin(ang*Math.PI/8)*rad;
          if(!bad(gx, gy)){ x=gx; y=gy; found=true; }
        }
      }
      el.style.left=Math.round(x)+'px';
      el.style.top=Math.round(y)+'px';
    }
    obstacles.push(rectOf(x, y, w, h));
  });
}
function clearChipFromCards(el, wrap, felt){
  var guard=0, x, y, w, h, step, ang;
  while(guard++<16 && chipHitsCard(el, wrap)){
    x=parseFloat(el.style.left)||0;
    y=parseFloat(el.style.top)||0;
    el.style.left=(x+(felt.cx-x)*0.12)+'px';
    el.style.top=(y-10)+'px';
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
  var cards=wrap.querySelectorAll('#board .card, #board .slot, .seat .hole .card, .seat .plate, #potBox');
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
  if(animGhosts.length && fx && ((prev.street && now.street!==prev.street) || (now.phase==='done' && prev.phase!=='done' && !(prev.street && now.street!==prev.street)))){
    var potEl=$('potBox');
    var potPt=potEl?fxPoint(potEl, wrapBox):{x:wrap.clientWidth/2, y:wrap.clientHeight/2};
    var potX=potPt.x, potY=potPt.y;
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
  if(st.phase==='done' && prev.phase!=='done' && fx && st.result && st.result.winners && st.result.winners.length){
    var potNow=$('potBox');
    var potFrom=potNow?fxPoint(potNow, wrapBox):{x:wrap.clientWidth/2, y:wrap.clientHeight/2};
    st.result.winners.forEach(function(wi){
      var wk=order.findIndex(function(p){ return p.i===wi; });
      if(wk<0 || !centers[wk]) return;
      var award=document.createElement('div');
      award.className='chip anim-sweep';
      award.innerHTML='<span class="caschip g"></span><span class="betamt">Pot</span>';
      award.style.left=centers[wk].x+'px';
      award.style.top=centers[wk].y+'px';
      award.style.setProperty('--dx', Math.round(potFrom.x-centers[wk].x)+'px');
      award.style.setProperty('--dy', Math.round(potFrom.y-centers[wk].y)+'px');
      fx.appendChild(award);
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
function separateSeatRing(centers, sizes, W, H){
  var rail=18, pass, a, b, s, ra, rb, ox, oy, dir;
  for(pass=0; pass<10; pass++){
    var moved=false;
    for(a=0;a<centers.length;a++) for(b=a+1;b<centers.length;b++){
      ra=rectOf(centers[a].x, centers[a].y, sizes[a].w, sizes[a].h);
      rb=rectOf(centers[b].x, centers[b].y, sizes[b].w, sizes[b].h);
      if(!hits(ra, rb, 3)) continue;
      moved=true;
      ox=Math.min(ra.r, rb.r)-Math.max(ra.l, rb.l)+4;
      oy=Math.min(ra.b, rb.b)-Math.max(ra.t, rb.t)+4;
      if(a===0||b===0){
        s=a===0?b:a;
        if(ox<oy){ dir=centers[s].x>=W/2?1:-1; centers[s].x+=dir*ox; }
        else { dir=centers[s].y>=centers[a===0?b:a].y?1:-1; centers[s].y+=dir*oy; }
      } else if(ox<oy){
        dir=centers[b].x>=centers[a].x?1:-1;
        centers[a].x-=dir*ox/2;
        centers[b].x+=dir*ox/2;
      } else {
        dir=centers[b].y>=centers[a].y?1:-1;
        centers[a].y-=dir*oy/2;
        centers[b].y+=dir*oy/2;
      }
      [a,b].forEach(function(k){
        if(k===0) return;
        centers[k].x=Math.min(Math.max(centers[k].x, sizes[k].w/2+2), W-sizes[k].w/2-2);
        centers[k].y=Math.min(Math.max(centers[k].y, sizes[k].h/2+2), H-rail-sizes[k].h/2);
      });
    }
    if(!moved) break;
  }
}
function clearDealerFromCards(wrap){
  var dealer=wrap.querySelector(':scope > .dbtn');
  if(!dealer) return;
  var wrapBox=wrap.getBoundingClientRect();
  var felt=feltEllipse(wrap);
  function blockers(){
    var list=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .chip'), function(el){
      if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
      var r=el.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      list.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    return list;
  }
  function hitsNow(){
    var r=dealer.getBoundingClientRect();
    var box={l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top};
    var hard=blockers(), i;
    for(i=0;i<hard.length;i++) if(hits(box, hard[i], 2)) return true;
    var cx=r.left-wrapBox.left+r.width/2, cy=r.top-wrapBox.top+r.height/2;
    var nx=(cx-felt.cx)/Math.max(1, felt.rx-3), ny=(cy-felt.cy)/Math.max(1, felt.ry-3);
    if(nx*nx+ny*ny>1) return true;
    return false;
  }
  if(!hitsNow()) return;
  var k=Number(dealer.getAttribute('data-seat'));
  var seat=wrap.querySelectorAll('.seat')[k];
  var plate=seat && seat.querySelector('.plate');
  if(!plate) return;
  var pr=plate.getBoundingClientRect();
  var sx=pr.left-wrapBox.left+pr.width/2, sy=pr.top-wrapBox.top+pr.height/2;
  var chip=wrap.querySelector(':scope > .chip[data-seat="'+k+'"]');
  var spot=chip?{x:parseFloat(chip.style.left)||sx, y:parseFloat(chip.style.top)||sy}:{x:sx, y:sy};
  var rad, ang, gx, gy;
  for(rad=16; rad<=48; rad+=2){
    for(ang=0; ang<24; ang++){
      gx=spot.x+Math.cos(ang*Math.PI/12)*rad;
      gy=spot.y+Math.sin(ang*Math.PI/12)*rad;
      if(Math.hypot(gx-sx, gy-sy)>Math.max(46, Math.hypot(sx-felt.cx, sy-felt.cy)*0.9)) continue;
      dealer.style.left=Math.round(gx)+'px';
      dealer.style.top=Math.round(gy)+'px';
      if(!hitsNow()) return;
    }
  }
}
function nudgeIllegalBetSpots(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  function boxes(skip){
    var hard=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox'), function(el){
      if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
      var r=el.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
      if(el===skip) return;
      var r=el.getBoundingClientRect();
      hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    return hard;
  }
  function legal(el, seat){
    var r=el.getBoundingClientRect();
    var cx=r.left-wrapBox.left+r.width/2, cy=r.top-wrapBox.top+r.height/2;
    var plate=seat.querySelector('.plate').getBoundingClientRect();
    var sx=plate.left-wrapBox.left+plate.width/2, sy=plate.top-wrapBox.top+plate.height/2;
    var vx=felt.cx-sx, vy=felt.cy-sy, len=Math.hypot(vx, vy)||1;
    var along=((cx-sx)*vx+(cy-sy)*vy)/(len*len);
    var off=Math.abs((cx-sx)*vy-(cy-sy)*vx)/len;
    if(along<0.08 || along>0.92 || off>23) return false;
    var nx=(cx-felt.cx)/Math.max(1, felt.rx-2), ny=(cy-felt.cy)/Math.max(1, felt.ry-2);
    if(nx*nx+ny*ny>0.98) return false;
    var box={l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top};
    var hard=boxes(el), i;
    for(i=0;i<hard.length;i++) if(hits(box, hard[i], 3)) return false;
    return true;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seat=wrap.querySelectorAll('.seat')[k];
    if(!seat || legal(el, seat)) return;
    var startL=el.style.left, startT=el.style.top;
    var plate=seat.querySelector('.plate').getBoundingClientRect();
    var sx=plate.left-wrapBox.left+plate.width/2, sy=plate.top-wrapBox.top+plate.height/2;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var w=el.offsetWidth||28, h=el.offsetHeight||16;
    var frac, off, side, x, y;
    for(frac=0.2; frac<=0.8; frac+=0.02){
      for(off=0; off<=22; off+=2){
        for(side=-1; side<=1; side+=2){
          if(off===0 && side<0) continue;
          x=sx+ux*len*frac+px*off*side;
          y=sy+uy*len*frac+py*off*side;
          el.style.left=Math.round(x)+'px';
          el.style.top=Math.round(y)+'px';
          if(legal(el, seat)){ frac=9; off=99; break; }
        }
      }
    }
    if(!legal(el, seat)){
      el.style.left=startL;
      el.style.top=startT;
    }
  });
}
function separateTagsFromEachOther(wrap){
  if(!wrap) return;
  var tags=[].slice.call(wrap.querySelectorAll('.seat:not(.hero) .tag')).filter(function(tag){
    return tag.textContent.trim() && getComputedStyle(tag).position==='absolute';
  });
  var i, j, a, b, guard=0;
  while(guard++<8){
    var moved=false;
    for(i=0;i<tags.length;i++) for(j=i+1;j<tags.length;j++){
      a=tags[i].getBoundingClientRect();
      b=tags[j].getBoundingClientRect();
      if(!(a.left<b.right+1 && b.left<a.right+1 && a.top<b.bottom+1 && b.top<a.bottom+1)) continue;
      var seat=tags[j].parentElement;
      var plate=seat && seat.querySelector('.plate');
      if(!plate) continue;
      tags[j].style.top=((parseFloat(tags[j].style.top)||0)+Math.ceil(a.bottom-b.top+2))+'px';
      moved=true;
    }
    if(!moved) break;
  }
}
function separateShortPlates(wrap, seats){
  if(!wrap || !seats || wrap.clientHeight>=300) return;
  var pass, i, j, a, b, sa, sb, dx;
  for(pass=0; pass<10; pass++){
    var moved=false;
    for(i=0;i<seats.length;i++) for(j=i+1;j<seats.length;j++){
      a=seats[i].querySelector('.plate').getBoundingClientRect();
      b=seats[j].querySelector('.plate').getBoundingClientRect();
      if(!(a.left<b.right+2 && b.left<a.right+2 && a.top<b.bottom+2 && b.top<a.bottom+2)) continue;
      sa=seats[i]; sb=seats[j];
      dx=((a.left+a.right)/2 <= (b.left+b.right)/2) ? -3 : 3;
      if(i!==0) sa.style.left=Math.max(2, Math.min(wrap.clientWidth-(sa.offsetWidth||54)-2, (parseFloat(sa.style.left)||0)+dx))+'px';
      if(j!==0) sb.style.left=Math.max(2, Math.min(wrap.clientWidth-(sb.offsetWidth||54)-2, (parseFloat(sb.style.left)||0)-dx))+'px';
      moved=true;
    }
    if(!moved) break;
  }
}
function spreadLowerSeats(wrap, seats){
  if(!wrap || !seats || seats.length!==9 || wrap.clientHeight>=300) return;
  var wrapBox=wrap.getBoundingClientRect();
  var hero=seats[0].querySelector('.plate');
  if(!hero) return;
  var hp=hero.getBoundingClientRect();
  var heroTop=hp.top-wrapBox.top;
  var k, el, plate, pr, top, dy, left;
  for(k=1;k<seats.length;k++){
    el=seats[k];
    plate=el.querySelector('.plate');
    if(!plate) continue;
    pr=plate.getBoundingClientRect();
    top=pr.top-wrapBox.top;
    if(top<wrap.clientHeight*0.45 || top>=heroTop-2) continue;
    dy=heroTop-top;
    var prevTop=el.style.top, prevLeft=el.style.left;
    el.style.top=((parseFloat(el.style.top)||0)+dy)+'px';
    pr=plate.getBoundingClientRect();
    if(pr.left<hp.right+4 && hp.left<pr.right+4){
      left=parseFloat(el.style.left)||0;
      if((pr.left+pr.right)/2 < (hp.left+hp.right)/2) el.style.left=Math.max(2, left-(hp.left-pr.right+6))+'px';
      else el.style.left=Math.min(wrap.clientWidth-pr.width-2, left+(pr.left-hp.right+6))+'px';
    }
    pr=plate.getBoundingClientRect();
    var clash=false, oi, other;
    for(oi=0;oi<seats.length;oi++){
      if(oi===k) continue;
      other=seats[oi].querySelector('.plate').getBoundingClientRect();
      if(pr.left<other.right+3 && other.left<pr.right+3 && pr.top<other.bottom+3 && other.top<pr.bottom+3){ clash=true; break; }
    }
    if(clash){ el.style.top=prevTop; el.style.left=prevLeft; }
  }
}
function pushSideSeatsOut(wrap, seats){
  if(!wrap || !seats) return;
  var W=wrap.clientWidth, k, el, left;
  for(k=1;k<seats.length;k++){
    el=seats[k];
    left=parseFloat(el.style.left)||0;
    if(left+el.offsetWidth/2 < W*0.28) el.style.left=Math.max(2, left-6)+'px';
    else if(left+el.offsetWidth/2 > W*0.72) el.style.left=Math.min(W-el.offsetWidth-2, left+6)+'px';
  }
}
function separateHeroNeighbors(wrap, seats){
  if(!wrap || !seats || !seats.length) return;
  var hero=seats[0] && seats[0].querySelector('.plate');
  if(!hero) return;
  var guard=0, k, hp, np, el, dx;
  while(guard++<16){
    var moved=false;
    hp=hero.getBoundingClientRect();
    for(k=1;k<seats.length;k++){
      el=seats[k];
      np=el.querySelector('.plate').getBoundingClientRect();
      if(!(hp.left<np.right+3 && np.left<hp.right+3 && hp.top<np.bottom+3 && np.top<hp.bottom+3)) continue;
      dx=(np.left+np.right)/2 < (hp.left+hp.right)/2 ? -4 : 4;
      el.style.left=((parseFloat(el.style.left)||0)+dx)+'px';
      moved=true;
    }
    if(!moved) break;
  }
}
function placeActionTags(wrap){
  if(!wrap) return;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .tag'), function(tag){
    tag.style.position='';
    tag.style.left='';
    tag.style.top='';
    tag.style.right='';
  });
  return;
  var tight=wrap.classList.contains('short') || window.innerHeight<=700;
  var wrapBox=wrap.getBoundingClientRect();
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
    var tag=seat.querySelector('.tag');
    var plate=seat.querySelector('.plate');
    if(!tag || !plate) return;
    if(!tight || !tag.textContent.trim()){
      tag.style.position='';
      tag.style.left='';
      tag.style.top='';
      tag.style.right='';
      return;
    }
    var pr=plate.getBoundingClientRect();
    var sr=seat.getBoundingClientRect();
    var tw=Math.ceil(Math.max(tag.scrollWidth||0, tag.offsetWidth||28, 28));
    var th=Math.ceil(tag.offsetHeight||13);
    var outwardLeft=(pr.left+pr.right)/2 < wrapBox.left+wrapBox.width/2;
    var sideTop=(pr.top-sr.top)+(pr.height-th)/2;
    var candidates=[
      {left:outwardLeft ? (pr.left-sr.left)-tw-2 : (pr.right-sr.left)+2, top:sideTop},
      {left:outwardLeft ? (pr.right-sr.left)+2 : (pr.left-sr.left)-tw-2, top:sideTop},
      {left:(pr.left-sr.left)+(pr.width-tw)/2, top:(pr.bottom-sr.top)+1}
    ];
    var plates=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate'), function(other){
      if(other===plate) return;
      var r=other.getBoundingClientRect();
      plates.push({l:r.left, t:r.top, r:r.right, b:r.bottom});
    });
    var pick=candidates[2], ci, cand, absL, absT, box, hit, pi;
    for(ci=0;ci<candidates.length;ci++){
      cand=candidates[ci];
      absL=sr.left+cand.left;
      absT=sr.top+cand.top;
      if(absL<wrapBox.left+2 || absL+tw>wrapBox.right-2 || absT<wrapBox.top+1 || absT+th>wrapBox.bottom-16) continue;
      box={l:absL, t:absT, r:absL+tw, b:absT+th};
      hit=false;
      for(pi=0;pi<plates.length;pi++){
        if(box.l<plates[pi].r+1 && plates[pi].l<box.r+1 && box.t<plates[pi].b+1 && plates[pi].t<box.b+1){ hit=true; break; }
      }
      if(!hit && !(box.l<pr.right-1 && pr.left<box.r-1 && box.t<pr.bottom-1 && pr.top<box.b-1)){ pick=cand; break; }
    }
    tag.style.position='absolute';
    tag.style.left=Math.round(pick.left)+'px';
    tag.style.top=Math.round(pick.top)+'px';
    tag.style.right='auto';
  });
}
function sizeBoardCards(wrap){
  var feltEl=$('felt');
  var pot=$('potBox');
  if(!wrap||!feltEl) return;
  var felt=feltEl.getBoundingClientRect();
  var innerW=Math.max(90, felt.width-16);
  var innerH=Math.max(64, felt.height-12);
  var potH=pot?Math.max(18, pot.offsetHeight||22):22;
  var lane=felt.height<170?18:felt.width<220?12:8;
  var chipLane=felt.height<150?14:8;
  var byW=Math.floor((innerW-lane*2-8)/5);
  var byH=Math.floor((felt.height-potH-16)/1.4);
  if(felt.height<90) byH=Math.max(byH, 34);
  var fitW=Math.floor((felt.width-14)/5);
  var floor=boardFloor();
  var bw=Math.max(floor, Math.min(48, byW, Math.max(byH, floor), fitW));
  if(felt.height<130 || window.innerHeight<700) bw=floor;
  wrap.style.setProperty('--bw', bw+'px');
  wrap.style.setProperty('--hw', Math.max(bw, floor)+'px');
  wrap.dataset.boardFloor=String(floor);
}
function repairBetSpots(wrap){
  if(!wrap) return;
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var seats=wrap.querySelectorAll('.seat');
  function gap(a, b){
    var dx=Math.max(0, Math.max(a.l-b.r, b.l-a.r));
    var dy=Math.max(0, Math.max(a.t-b.b, b.t-a.b));
    if(dx===0 && dy===0) return -1;
    return Math.hypot(dx, dy);
  }
  function boxOf(el){
    var r=el.getBoundingClientRect();
    return {l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top};
  }
  function blockers(skip){
    var list=[], nodes=wrap.querySelectorAll('.seat .plate, .seat .hole .card, #board, #potBox');
    Array.prototype.forEach.call(nodes, function(el){
      var r=el.getBoundingClientRect();
      if(r.width>1 && r.height>1) list.push(boxOf(el));
    });
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
      if(el!==skip) list.push(boxOf(el));
    });
    return list;
  }
  function legal(el, seat){
    var r=el.getBoundingClientRect();
    var cx=r.left-wrapBox.left+r.width/2, cy=r.top-wrapBox.top+r.height/2;
    var plate=seat.querySelector('.plate').getBoundingClientRect();
    var sx=plate.left-wrapBox.left+plate.width/2, sy=plate.top-wrapBox.top+plate.height/2;
    var vx=felt.cx-sx, vy=felt.cy-sy, len=Math.hypot(vx, vy)||1;
    var along=((cx-sx)*vx+(cy-sy)*vy)/(len*len);
    var off=Math.abs((cx-sx)*vy-(cy-sy)*vx)/len;
    if(along<0.08 || along>0.92 || off>23.5) return false;
    var nx=(cx-felt.cx)/Math.max(1, felt.rx-1), ny=(cy-felt.cy)/Math.max(1, felt.ry-1);
    if(nx*nx+ny*ny>1) return false;
    var chip=boxOf(el), hard=blockers(el), i;
    for(i=0;i<hard.length;i++) if(gap(chip, hard[i])<2.5) return false;
    return true;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seat=seats[k];
    if(!seat || legal(el, seat)) return;
    var plate=seat.querySelector('.plate').getBoundingClientRect();
    var sx=plate.left-wrapBox.left+plate.width/2, sy=plate.top-wrapBox.top+plate.height/2;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var frac, off, side, x, y;
    for(frac=0.16; frac<=0.84; frac+=0.02){
      for(off=0; off<=24; off+=2){
        for(side=-1; side<=1; side+=2){
          if(off===0 && side<0) continue;
          x=sx+ux*len*frac+px*off*side;
          y=sy+uy*len*frac+py*off*side;
          el.style.left=Math.round(x)+'px';
          el.style.top=Math.round(y)+'px';
          if(legal(el, seat)){ frac=9; off=99; break; }
        }
      }
    }
  });
}
function separateDealerFromPot(wrap){
  var dealer=wrap && wrap.querySelector(':scope > .dbtn');
  var pot=$('potBox'), board=$('board');
  if(!dealer||!pot) return;
  var dr=dealer.getBoundingClientRect(), pr=pot.getBoundingClientRect(), br=board?board.getBoundingClientRect():null;
  function hit(a, b){ return a.left<b.right+2 && b.left<a.right+2 && a.top<b.bottom+2 && b.top<a.bottom+2; }
  if(!hit(dr, pr) && !(br && hit(dr, br))) return;
  var x=parseFloat(dealer.style.left)||0, y=parseFloat(dealer.style.top)||0;
  var step, dir;
  for(step=4; step<=28; step+=4){
    for(dir=0; dir<8; dir++){
      dealer.style.left=Math.round(x+Math.cos(dir*Math.PI/4)*step)+'px';
      dealer.style.top=Math.round(y+Math.sin(dir*Math.PI/4)*step)+'px';
      dr=dealer.getBoundingClientRect(); pr=pot.getBoundingClientRect(); br=board.getBoundingClientRect();
      if(!hit(dr, pr) && !hit(dr, br)) return;
    }
  }
}
function separateBoardAndPot(wrap){
  var board=$('board'), pot=$('potBox');
  if(!board||!pot||!wrap) return;
  var br=board.getBoundingClientRect(), pr=pot.getBoundingClientRect();
  if(br.bottom+3<=pr.top && pr.bottom<= (wrap.getBoundingClientRect().bottom)) {
    liftBoardOffHero(wrap);
    return;
  }
  var boardCy=parseFloat(board.style.top)||0;
  var potCy=parseFloat(pot.style.top)||0;
  var bh=br.height, ph=pr.height;
  if(pr.top<br.bottom+3){
    potCy=boardCy+bh/2+3+ph/2;
    pot.style.top=Math.round(potCy)+'px';
  }
  liftBoardOffHero(wrap);
  br=board.getBoundingClientRect(); pr=pot.getBoundingClientRect();
  if(pr.top<br.bottom+2){
    boardCy=(parseFloat(board.style.top)||0)-(br.bottom+3-pr.top);
    board.style.top=Math.round(boardCy)+'px';
  }
}
function liftBoardOffHero(wrap){
  var board=$('board'), pot=$('potBox'), feltEl=$('felt');
  var heroHole=wrap && wrap.querySelector('.seat.hero .hole');
  if(!board||!pot||!feltEl||!heroHole) return;
  var hr=heroHole.getBoundingClientRect();
  Array.prototype.forEach.call(heroHole.querySelectorAll('.card'), function(card){
    var cr=card.getBoundingClientRect();
    if(cr.height>1) hr={top:Math.min(hr.top, cr.top), height:Math.max(hr.height, cr.height)};
  });
  if(hr.height<2) return;
  var wrapBox=wrap.getBoundingClientRect();
  var felt=feltEl.getBoundingClientRect();
  var heroTop=hr.top-wrapBox.top;
  var feltTop=felt.top-wrapBox.top+3;
  var bh=board.offsetHeight||36, ph=Math.max(18, pot.offsetHeight||22);
  var boardCy=parseFloat(board.style.top)||0;
  var potCy=parseFloat(pot.style.top)||0;
  if(potCy+ph/2>heroTop-28) potCy=heroTop-28-ph/2;
  if(boardCy+bh/2>potCy-ph/2-3) boardCy=potCy-ph/2-3-bh/2;
  if(boardCy-bh/2<feltTop) boardCy=feltTop+bh/2;
  if(potCy-ph/2<boardCy+bh/2+3) potCy=Math.min(heroTop-28-ph/2, boardCy+bh/2+3+ph/2);
  board.style.top=Math.round(boardCy)+'px';
  pot.style.top=Math.round(potCy)+'px';
  if(window.innerHeight<700){
    var feltBox=feltEl.getBoundingClientRect();
    var laneTop=feltBox.top-wrapBox.top+16;
    var br=board.getBoundingClientRect();
    if(br.top<feltBox.top+14){
      boardCy=laneTop+bh/2;
      board.style.top=Math.round(boardCy)+'px';
      potCy=boardCy+bh/2+3+ph/2;
      if(potCy+ph/2>heroTop-28) potCy=heroTop-28-ph/2;
      if(potCy-ph/2<boardCy+bh/2+2) boardCy=potCy-ph/2-2-bh/2;
      board.style.top=Math.round(boardCy)+'px';
      pot.style.top=Math.round(potCy)+'px';
    }
  }
}
function boardFloor(){
  var w=window.innerWidth, h=window.innerHeight;
  if((w>=390 && h>=800) || w>=430) return 40;
  return 34;
}
function placeChipsOnSeatLines(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var hard=[];
  function addHard(el){
    if(!el) return;
    var r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
    hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
  }
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox'), addHard);
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=wrap.querySelectorAll('.seat')[k];
    var plate=seatEl && seatEl.querySelector('.plate');
    if(!plate) return;
    var pr=plate.getBoundingClientRect();
    var sx=pr.left-wrapBox.left+pr.width/2, sy=pr.top-wrapBox.top+pr.height/2;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var w=el.offsetWidth||28, h=el.offsetHeight||16;
    var best=null, bestScore=1e9, frac, off, side, x, y, box, i, blocked, nx, ny, score, pad;
    for(pad=3; pad>=2; pad--){
      for(frac=0.16; frac<=0.72; frac+=0.02){
        for(off=0; off<=22; off+=2){
          for(side=-1; side<=1; side+=2){
            if(off===0 && side<0) continue;
            x=sx+ux*len*frac+px*off*side;
            y=sy+uy*len*frac+py*off*side;
            nx=(x-felt.cx)/Math.max(1, felt.rx-2);
            ny=(y-felt.cy)/Math.max(1, felt.ry-2);
            if(nx*nx+ny*ny>0.98) continue;
            box=rectOf(x, y, w, h);
            if(box.l<felt.cx-felt.rx-1 || box.r>felt.cx+felt.rx+1 || box.t<felt.cy-felt.ry-1 || box.b>felt.cy+felt.ry+1) continue;
            blocked=false;
            for(i=0;i<hard.length;i++) if(hits(box, hard[i], Math.max(pad, 3))){ blocked=true; break; }
            if(blocked) continue;
            score=frac*30+off*1.2+(pad===2?8:0);
            if(score<bestScore){ bestScore=score; best={x:x, y:y}; }
          }
        }
      }
      if(best) break;
    }
    if(!best){
      for(frac=0.18; frac<=0.55; frac+=0.02){
        x=sx+ux*len*frac; y=sy+uy*len*frac;
        nx=(x-felt.cx)/Math.max(1, felt.rx-2); ny=(y-felt.cy)/Math.max(1, felt.ry-2);
        if(nx*nx+ny*ny>0.98) continue;
        box=rectOf(x, y, w, h); blocked=false;
        for(i=0;i<hard.length;i++) if(hits(box, hard[i], 2)){ blocked=true; break; }
        if(!blocked){ best={x:x, y:y}; break; }
      }
    }
    if(!best) return;
    el.style.left=Math.round(best.x)+'px';
    el.style.top=Math.round(best.y)+'px';
    hard.push(rectOf(best.x, best.y, w, h));
  });
}
function lockPlayFrame(force){
  var play=$('play');
  if(!play||play.classList.contains('hidden')) return;
  var key=window.innerWidth+'x'+window.innerHeight;
  if(!force && lockPlayFrame.cache && lockPlayFrame.cache.key===key){
    play.classList.add('framed');
    play.style.setProperty('--table-h', lockPlayFrame.cache.tableH+'px');
    play.style.setProperty('--panel-h', lockPlayFrame.cache.panelH+'px');
    return;
  }
  var header=play.querySelector('header');
  var ticker=$('ticker'), prompt=$('prompt'), controls=$('controls'), wrap=$('tableWrap');
  if(!header||!ticker||!prompt||!controls||!wrap) return;
  var landscape=window.innerWidth>window.innerHeight && window.innerHeight<=520;
  var prevHtml=controls.innerHTML, prevClass=controls.className;
  var prevFlex=controls.style.flex, prevH=controls.style.height, prevMin=controls.style.minHeight;
  play.classList.remove('framed');
  controls.style.flex='0 0 auto';
  controls.style.height='auto';
  controls.style.minHeight='0';
  controls.classList.remove('idle');
  function measurePanel(html){
    controls.innerHTML=html;
    return Math.ceil(controls.getBoundingClientRect().height);
  }
  var five='<div class="quick"><button type="button" class="abtn bet">Raise over limpers</button><button type="button" class="abtn bet">3-bet $51</button></div>'+
    '<div class="acts"><button type="button" class="abtn fold">Fold</button><button type="button" class="abtn call">Call $17</button></div>'+
    '<div class="acts three"><button type="button" class="abtn bet">1/3 $32</button><button type="button" class="abtn bet">1/2 $48</button><button type="button" class="abtn bet">3/4 $64</button></div>'+
    '<div class="acts"><button type="button" class="abtn bet">Pot $96</button><button type="button" class="abtn danger">All-in $299</button></div>'+
    '<div class="custom"><input type="text" placeholder="Raise to, whole dollars"><button type="button">Go</button></div>';
  var panelH=measurePanel(five);
  controls.innerHTML=prevHtml;
  controls.className=prevClass;
  controls.style.flex=prevFlex;
  controls.style.height=prevH;
  controls.style.minHeight=prevMin;
  var tableH;
  if(landscape){
    tableH=Math.max(160, play.clientHeight-header.offsetHeight-4);
  } else {
    tableH=Math.max(160, play.clientHeight-header.offsetHeight-ticker.offsetHeight-prompt.offsetHeight-panelH);
  }
  play.classList.add('framed');
  play.style.setProperty('--table-h', tableH+'px');
  play.style.setProperty('--panel-h', panelH+'px');
  var overflow=Math.ceil(controls.getBoundingClientRect().bottom-window.innerHeight);
  if(overflow>0) tableH=Math.max(160, tableH-overflow);
  lockPlayFrame.cache={key:key, tableH:tableH, panelH:panelH};
  play.style.setProperty('--table-h', tableH+'px');
  var felt=$('felt');
  if(felt) felt.dataset.key='';
}
function fitFeltToRing(wrap, ring){
  var feltEl=$('felt');
  if(!feltEl||!wrap||!ring) return;
  var wrapBox=wrap.getBoundingClientRect();
  var W=wrapBox.width, H=wrapBox.height;
  var cx=W/2;
  var boxes=[];
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate'), function(el){
    var r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    boxes.push({
      x:(r.left+r.right)/2-wrapBox.left,
      y:(r.top+r.bottom)/2-wrapBox.top,
      w:r.width+6,
      h:r.height+6
    });
  });
  function renderedHit(){
    var felt=feltEllipse(wrap);
    for(var bi=0;bi<boxes.length;bi++){
      if(seatHitsFelt(boxes[bi].x, boxes[bi].y, boxes[bi].w, boxes[bi].h, felt)) return boxes[bi];
    }
    return null;
  }
  var topBound=8, botBound=H-16, leftBound=8, rightBound=W-8, i;
  for(i=0;i<boxes.length;i++){
    if(Math.abs(boxes[i].x-cx)<W*0.30 && boxes[i].y<H*0.5) topBound=Math.max(topBound, boxes[i].y+boxes[i].h/2+3);
    if(Math.abs(boxes[i].x-cx)<W*0.30 && boxes[i].y>H*0.5) botBound=Math.min(botBound, boxes[i].y-boxes[i].h/2-3);
    if(boxes[i].x<cx-24 && boxes[i].y>H*0.22 && boxes[i].y<H*0.78) leftBound=Math.max(leftBound, boxes[i].x+boxes[i].w/2+3);
    if(boxes[i].x>cx+24 && boxes[i].y>H*0.22 && boxes[i].y<H*0.78) rightBound=Math.min(rightBound, boxes[i].x-boxes[i].w/2-3);
  }
  var cy=(topBound+botBound)/2;
  var rx=Math.max(70, Math.min((rightBound-leftBound)/2, W/2-8));
  var ry=Math.max(36, (botBound-topBound)/2);
  function applyFelt(){
    feltEl.style.left=Math.round(cx-rx)+'px';
    feltEl.style.right=Math.round(wrap.clientWidth-(cx+rx))+'px';
    feltEl.style.top=Math.round(cy-ry)+'px';
    feltEl.style.bottom=Math.round(wrap.clientHeight-(cy+ry))+'px';
    feltEl.dataset.key=[Math.round(W), Math.round(H), Math.round(rx), Math.round(ry), Math.round(cy)].join(':');
  }
  applyFelt();
  var guard=0, hit;
  while(guard++<240 && (hit=renderedHit()) && (rx>68 || ry>30)){
    var dx=Math.abs(hit.x-cx), dy=Math.abs(hit.y-cy);
    if(dy>=dx && ry>30) ry-=1;
    else if(rx>68) rx-=1;
    else if(ry>30) ry-=1;
    else break;
    applyFelt();
  }
  guard=0;
  while(guard++<140){
    var grew=false;
    ry+=1; applyFelt();
    if(renderedHit() || cy+ry>H-8 || cy-ry<4){ ry-=1; applyFelt(); }
    else grew=true;
    rx+=1; applyFelt();
    if(renderedHit() || cx+rx>W-4 || cx-rx<4){ rx-=1; applyFelt(); }
    else grew=true;
    if(!grew) break;
  }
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
function chipAlongInset(w, h, ux, uy){
  return Math.abs(ux)*w/2+Math.abs(uy)*h/2+5;
}
function betSpotOnFelt(seat, felt, w, h){
  var dx=felt.cx-seat.x, dy=felt.cy-seat.y;
  var len=Math.hypot(dx, dy)||1;
  var ux=dx/len, uy=dy/len;
  var hit=ellipseHit(seat.x, seat.y, felt.cx, felt.cy, Math.max(8, felt.rx-2), Math.max(8, felt.ry-2));
  var inset=chipAlongInset(w, h, ux, uy);
  var x=(hit?hit.x:seat.x+ux*Math.min(len*0.38, 36))+ux*inset;
  var y=(hit?hit.y:seat.y+uy*Math.min(len*0.38, 36))+uy*inset;
  var along=(x-seat.x)*ux+(y-seat.y)*uy;
  if(along<8){ x=seat.x+ux*Math.min(len*0.42, 28); y=seat.y+uy*Math.min(len*0.42, 28); }
  if(along>len-14){ x=felt.cx-ux*18; y=felt.cy-uy*18; }
  return {x:x, y:y};
}
function ellipseHit(x0, y0, cx, cy, rx, ry){
  var dx=cx-x0, dy=cy-y0;
  var a=(dx*dx)/(rx*rx)+(dy*dy)/(ry*ry);
  var b=2*(((x0-cx)*dx)/(rx*rx)+((y0-cy)*dy)/(ry*ry));
  var c=((x0-cx)*(x0-cx))/(rx*rx)+((y0-cy)*(y0-cy))/(ry*ry)-1;
  var disc=b*b-4*a*c;
  if(a<1e-6 || disc<0) return null;
  var root=Math.sqrt(disc);
  var t1=(-b-root)/(2*a), t2=(-b+root)/(2*a);
  var t=t1>0.02&&t1<0.98?t1:(t2>0.02&&t2<0.98?t2:null);
  if(t==null) return null;
  return {x:x0+dx*t, y:y0+dy*t, t:t};
}
function chipOnFelt(x, y, w, h, felt){
  var inset=Math.min(10, Math.max(4, Math.max(w, h)*0.28));
  var nx=(x-felt.cx)/Math.max(1, felt.rx-inset), ny=(y-felt.cy)/Math.max(1, felt.ry-inset);
  return nx*nx+ny*ny<=1;
}
function keepChipsNearSeats(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=wrap.querySelectorAll('.seat')[k];
    var plate=seatEl && seatEl.querySelector('.plate');
    if(!plate) return;
    var pr=plate.getBoundingClientRect();
    var sx=pr.left-wrapBox.left+pr.width/2, sy=pr.top-wrapBox.top+pr.height/2;
    var x=parseFloat(el.style.left)||0, y=parseFloat(el.style.top)||0;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var along=((x-sx)*ux+(y-sy)*uy)/len;
    var off=Math.abs((x-sx)*uy-(y-sy)*ux);
    var hard=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox'), function(node){
      var r=node.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      if(node.classList && node.classList.contains('tag') && !node.textContent.trim()) return;
      hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    function clearAt(ax, ay){
      var box=rectOf(ax, ay, el.offsetWidth||28, el.offsetHeight||16);
      for(var i=0;i<hard.length;i++) if(hits(box, hard[i], 3)) return false;
      var nx=(ax-felt.cx)/Math.max(1, felt.rx-1), ny=(ay-felt.cy)/Math.max(1, felt.ry-1);
      return nx*nx+ny*ny<=0.98;
    }
    if(along<=0.86 && along>=0.12 && off<=18 && clearAt(x, y)) return;
    var best=null, bestScore=1e9, trialOff, side, frac, ax, ay, score;
    for(frac=0.28; frac<=0.82; frac+=0.04){
      for(trialOff=0; trialOff<=16; trialOff+=2){
        for(side=-1; side<=1; side+=2){
          if(trialOff===0 && side<0) continue;
          ax=sx+ux*len*frac+px*trialOff*side;
          ay=sy+uy*len*frac+py*trialOff*side;
          if(!clearAt(ax, ay)) continue;
          score=Math.abs(frac-0.48)*20+trialOff;
          if(score<bestScore){ bestScore=score; best={x:ax, y:ay}; }
        }
      }
    }
    if(best){
      el.style.left=Math.round(best.x)+'px';
      el.style.top=Math.round(best.y)+'px';
    }
  });
}
function settleChipGaps(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  function obstacles(skip){
    var hard=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .chip, :scope > .dbtn'), function(el){
      if(el===skip) return;
      var r=el.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
      hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    return hard;
  }
  function gapOk(el, hard){
    var r=el.getBoundingClientRect();
    var box={l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top};
    for(var i=0;i<hard.length;i++) if(hits(box, hard[i], 3)) return false;
    var x=(box.l+box.r)/2, y=(box.t+box.b)/2;
    var nx=(x-felt.cx)/Math.max(1, felt.rx-1), ny=(y-felt.cy)/Math.max(1, felt.ry-1);
    return nx*nx+ny*ny<=0.98;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var hard=obstacles(el);
    if(gapOk(el, hard)) return;
    var k=Number(el.getAttribute('data-seat'));
    var plate=wrap.querySelectorAll('.seat')[k] && wrap.querySelectorAll('.seat')[k].querySelector('.plate');
    if(!plate) return;
    var pr=plate.getBoundingClientRect();
    var sx=pr.left-wrapBox.left+pr.width/2, sy=pr.top-wrapBox.top+pr.height/2;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var startX=parseFloat(el.style.left)||0, startY=parseFloat(el.style.top)||0;
    var along=((startX-sx)*ux+(startY-sy)*uy);
    var found=false, off, side, trial;
    for(off=0; off<=18 && !found; off+=2){
      for(side=-1; side<=1 && !found; side+=2){
        if(off===0 && side<0) continue;
        for(trial=Math.max(10, along-20); trial<=Math.min(len*0.8, along+16); trial+=2){
          el.style.left=Math.round(sx+ux*trial+px*off*side)+'px';
          el.style.top=Math.round(sy+uy*trial+py*off*side)+'px';
          if(gapOk(el, hard)){ found=true; break; }
        }
      }
    }
    if(!found){
      var boardEl=document.getElementById('board');
      var br=boardEl && boardEl.getBoundingClientRect();
      if(br){
        var awayX=startX>= (br.left+br.right)/2 ? 1 : -1;
        el.style.left=Math.round(startX+awayX*4)+'px';
        el.style.top=Math.round(startY)+'px';
        if(!gapOk(el, hard)){
          el.style.left=Math.round(startX)+'px';
          el.style.top=Math.round(startY-4)+'px';
        }
        if(!gapOk(el, hard)){
          el.style.left=Math.round(startX)+'px';
          el.style.top=Math.round(startY)+'px';
        }
      } else {
        el.style.left=Math.round(startX)+'px';
        el.style.top=Math.round(startY)+'px';
      }
    }
  });
}
function placeChipsOnRim(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var hard=[];
  function add(el){
    if(!el) return;
    var r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
    hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
  }
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox'), add);
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=wrap.querySelectorAll('.seat')[k];
    var plate=seatEl && seatEl.querySelector('.plate');
    if(!plate) return;
    var pr=plate.getBoundingClientRect();
    var sx=pr.left-wrapBox.left+pr.width/2, sy=pr.top-wrapBox.top+pr.height/2;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var w=el.offsetWidth||28, h=el.offsetHeight||16;
    var hit=ellipseHit(sx, sy, felt.cx, felt.cy, Math.max(8, felt.rx-2), Math.max(8, felt.ry-2));
    var base=hit?Math.hypot(hit.x-sx, hit.y-sy)+Math.max(w, h)*0.45+2:Math.min(len*0.42, 36);
    var best=null, bestScore=1e9, off, side, along, x, y, r, box, i, blocked, score;
    for(off=0; off<=16; off+=2){
      for(side=-1; side<=1; side+=2){
        if(off===0 && side<0) continue;
        for(along=base; along<=Math.min(len*0.78, base+28); along+=2){
          x=sx+ux*along+px*off*side;
          y=sy+uy*along+py*off*side;
          var nx=(x-felt.cx)/Math.max(1, felt.rx-1), ny=(y-felt.cy)/Math.max(1, felt.ry-1);
          if(nx*nx+ny*ny>0.98) continue;
          box=rectOf(x, y, w, h); blocked=false;
          for(i=0;i<hard.length;i++) if(hits(box, hard[i], 3)){ blocked=true; break; }
          if(blocked) continue;
          score=off*2+Math.abs(along-base);
          if(score<bestScore){ bestScore=score; best={x:x, y:y}; }
        }
      }
    }
    if(best){
      el.style.left=Math.round(best.x)+'px';
      el.style.top=Math.round(best.y)+'px';
      hard.push(rectOf(best.x, best.y, w, h));
    } else {
      var slide, sx2, sy2, box2, hit2, hi;
      for(slide=base; slide>=8; slide-=2){
        sx2=sx+ux*slide; sy2=sy+uy*slide;
        box2=rectOf(sx2, sy2, w, h); hit2=false;
        for(hi=0;hi<hard.length;hi++) if(hits(box2, hard[hi], 3)){ hit2=true; break; }
        var nx2=(sx2-felt.cx)/Math.max(1, felt.rx-1), ny2=(sy2-felt.cy)/Math.max(1, felt.ry-1);
        if(!hit2 && nx2*nx2+ny2*ny2<=0.98){ best={x:sx2, y:sy2}; break; }
      }
      if(best){
        el.style.left=Math.round(best.x)+'px';
        el.style.top=Math.round(best.y)+'px';
        hard.push(rectOf(best.x, best.y, w, h));
      } else {
        var cr=el.getBoundingClientRect();
        hard.push({l:cr.left-wrapBox.left, t:cr.top-wrapBox.top, r:cr.right-wrapBox.left, b:cr.bottom-wrapBox.top});
      }
    }
  });
}
function clampChipsToFelt(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  function hardBoxes(skip){
    var hard=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox'), function(el){
      var r=el.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      if(el.classList && el.classList.contains('tag') && !el.textContent.trim()) return;
      hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat], :scope > .dbtn'), function(el){
      if(el===skip) return;
      var r=el.getBoundingClientRect();
      hard.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    return hard;
  }
  function onFelt(el){
    var r=el.getBoundingClientRect();
    var x=r.left-wrapBox.left+r.width/2, y=r.top-wrapBox.top+r.height/2;
    var nx=(x-felt.cx)/Math.max(1, felt.rx-1), ny=(y-felt.cy)/Math.max(1, felt.ry-1);
    return nx*nx+ny*ny<=0.98;
  }
  function clear(el, hard){
    var r=el.getBoundingClientRect();
    var box={l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top};
    for(var i=0;i<hard.length;i++) if(hits(box, hard[i], 3)) return false;
    return true;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    var hard=hardBoxes(el);
    var k0=Number(el.getAttribute('data-seat'));
    var seat0=wrap.querySelectorAll('.seat')[k0];
    var plate0=seat0 && seat0.querySelector('.plate');
    var onLine=true;
    if(plate0){
      var pr0=plate0.getBoundingClientRect();
      var sx0=pr0.left-wrapBox.left+pr0.width/2, sy0=pr0.top-wrapBox.top+pr0.height/2;
      var cr0=el.getBoundingClientRect();
      var cx0=cr0.left-wrapBox.left+cr0.width/2, cy0=cr0.top-wrapBox.top+cr0.height/2;
      var vx0=felt.cx-sx0, vy0=felt.cy-sy0, len0=Math.hypot(vx0, vy0)||1;
      var off0=Math.abs((cx0-sx0)*vy0-(cy0-sy0)*vx0)/len0;
      if(off0>16) onLine=false;
    }
    if(onFelt(el) && clear(el, hard) && onLine) return;
    var k=Number(el.getAttribute('data-seat'));
    var seatEl=wrap.querySelectorAll('.seat')[k];
    var plate=seatEl && seatEl.querySelector('.plate');
    if(!plate) return;
    var pr=plate.getBoundingClientRect();
    var sx=pr.left-wrapBox.left+pr.width/2, sy=pr.top-wrapBox.top+pr.height/2;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var best=null, bestScore=1e9, off, side, trial, score;
    for(off=0; off<=16; off+=2){
      for(side=-1; side<=1; side+=2){
        if(off===0 && side<0) continue;
        for(trial=8; trial<=len-6; trial+=1){
          el.style.left=Math.round(sx+ux*trial+px*off*side)+'px';
          el.style.top=Math.round(sy+uy*trial+py*off*side)+'px';
          if(!onFelt(el) || !clear(el, hard)) continue;
          var alongNow=trial;
          if(alongNow>len*0.82) continue;
          score=trial+off*1.4;
          if(score<bestScore){ bestScore=score; best={x:parseFloat(el.style.left), y:parseFloat(el.style.top)}; }
        }
      }
    }
    if(best){
      el.style.left=Math.round(best.x)+'px';
      el.style.top=Math.round(best.y)+'px';
    }
  });
}
function clearBetSpot(spot, seat, felt, w, h, placed){
  var dx=felt.cx-seat.x, dy=felt.cy-seat.y, len=Math.hypot(dx, dy)||1;
  var ux=dx/len, uy=dy/len;
  var hit=ellipseHit(seat.x, seat.y, felt.cx, felt.cy, felt.rx, felt.ry);
  var railAlong=hit?Math.hypot(hit.x-seat.x, hit.y-seat.y):Math.min(len*0.28, 18);
  var maxAlong=Math.max(railAlong+4, len-10);
  var along, x, y, r, k, blocked, best=null, bestScore=1e9, score, pad;
  for(pad=1; pad>=0; pad--){
    for(along=railAlong+2; along<=maxAlong; along+=1){
      x=seat.x+ux*along; y=seat.y+uy*along;
      if(!chipOnFelt(x, y, w, h, felt)) continue;
      r=rectOf(x, y, w, h); blocked=false;
      for(k=0;k<placed.length;k++){ if(hits(r, placed[k], pad)){ blocked=true; break; } }
      if(!blocked) return {x:x, y:y};
    }
  }
  for(along=railAlong+2; along<=maxAlong; along+=1){
    x=seat.x+ux*along; y=seat.y+uy*along;
    r=rectOf(x, y, w, h); score=chipOnFelt(x, y, w, h, felt)?0:40;
    for(k=0;k<placed.length;k++){
      if(!hits(r, placed[k], 0)) continue;
      var ox=Math.min(r.r, placed[k].r)-Math.max(r.l, placed[k].l);
      var oy=Math.min(r.b, placed[k].b)-Math.max(r.t, placed[k].t);
      score+=Math.max(0, ox)*Math.max(0, oy);
    }
    score+=along*0.01;
    if(score<bestScore){ bestScore=score; best={x:x, y:y}; }
  }
  return best||spot;
}
function besideBetSpot(spot, seat, felt, size, placed){
  var dx=felt.cx-seat.x, dy=felt.cy-seat.y, len=Math.hypot(dx, dy)||1;
  var px=-dy/len, py=dx/len, ux=dx/len, uy=dy/len;
  var tries=[], rad, ang, x, y;
  tries.push([spot.x+px*(size*0.5+14), spot.y+py*(size*0.5+14)]);
  tries.push([spot.x-px*(size*0.5+14), spot.y-py*(size*0.5+14)]);
  tries.push([spot.x-ux*16+px*16, spot.y-uy*16+py*16]);
  tries.push([spot.x-ux*16-px*16, spot.y-uy*16-py*16]);
  tries.push([spot.x+ux*14+px*16, spot.y+uy*14+py*16]);
  tries.push([spot.x+ux*14-px*16, spot.y+uy*14-py*16]);
  for(rad=16; rad<=40; rad+=4){
    for(ang=0; ang<16; ang++){
      x=spot.x+Math.cos(ang*Math.PI/8)*rad;
      y=spot.y+Math.sin(ang*Math.PI/8)*rad;
      tries.push([x, y]);
    }
  }
  var i, r, k, nHit, best=null, bestScore=1e9, score, distSeat, distSpot;
  for(i=0;i<tries.length;i++){
    x=tries[i][0]; y=tries[i][1];
    distSpot=Math.hypot(x-spot.x, y-spot.y);
    distSeat=Math.hypot(x-seat.x, y-seat.y);
    if(distSpot>44 || distSeat>len*0.92) continue;
    r=rectOf(x, y, size, size); nHit=0;
    for(k=0;k<placed.length;k++){ if(hits(r, placed[k], 4)) nHit++; }
    score=nHit*1000+distSpot;
    if(nHit===0) return {x:x, y:y};
    if(score<bestScore){ bestScore=score; best={x:x, y:y}; }
  }
  return best||{x:spot.x+px*18, y:spot.y+py*18};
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
  tick.innerHTML=lines.map(function(l){ return '<div>'+esc(showLogLine(l))+'</div>'; }).join('');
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
    function slotBtn(label, cls, act, enabled){
      if(!enabled) return '<button type="button" class="abtn slot" disabled tabindex="-1" aria-hidden="true">'+esc(label||'')+'</button>';
      return '<button type="button" class="'+cls+'" data-act="'+esc(act)+'">'+esc(label)+'</button>';
    }
    function findOpt(kind){
      var j;
      for(j=0;j<w.options.length;j++) if(w.options[j].kind===kind) return w.options[j];
      return null;
    }
    function findQuick(id){
      var j, q=w.quick||[];
      for(j=0;j<q.length;j++) if(q[j].id===id) return q[j];
      return null;
    }
    function optBtn(o, fallback){
      if(!o) return slotBtn(fallback, 'abtn', '', false);
      var c='abtn';
      if(o.kind==='fold'||o.action==='fold') c+=' fold';
      else if(o.kind==='call'||o.kind==='check'||o.action==='call'||o.action==='check') c+=' call';
      else c+=' bet';
      if(o.danger) c+=' danger';
      var act=o.action==='raise'||o.action==='allin'?(o.action==='allin'?'allin':'raise '+(o.to||0)):o.action;
      var label=o.label;
      if(o.kind==='third') label='1/3 '+money(o.to);
      else if(o.kind==='half') label='1/2 '+money(o.to);
      else if(o.kind==='threeq') label='3/4 '+money(o.to);
      else if(o.kind==='pot') label='Pot '+money(o.to);
      else if(o.kind==='open') label='Open '+money(o.to);
      return slotBtn(label, c, act, true);
    }
    var iso=findQuick('iso'), squeeze=findQuick('squeeze'), openQ=findQuick('open');
    var html='';
    var quick=[];
    if(iso && iso.enabled) quick.push(slotBtn(iso.label, 'abtn bet', iso.action==='allin'?'allin':'raise '+(iso.to||0), true));
    else if(openQ && openQ.enabled) quick.push(slotBtn(openQ.label, 'abtn bet', openQ.action==='allin'?'allin':'raise '+(openQ.to||0), true));
    if(squeeze && squeeze.enabled) quick.push(slotBtn(squeeze.label, 'abtn bet'+(squeeze.allin?' danger':''), squeeze.action==='allin'?'allin':'raise '+(squeeze.to||0), true));
    if(quick.length) html+='<div class="quick'+(quick.length===1?' one':'')+'">'+quick.join('')+'</div>';
    var fold=findOpt('fold'), call=findOpt('call'), check=findOpt('check');
    html+='<div class="acts">'+optBtn(fold, 'Fold')+optBtn(call||check, 'Call')+'</div>';
    var sizes=[findOpt('third'), findOpt('half'), findOpt('threeq')].filter(Boolean);
    if(sizes.length) html+='<div class="acts'+(sizes.length===3?' three':sizes.length===1?' one':'')+'">'+sizes.map(function(o){ return optBtn(o, ''); }).join('')+'</div>';
    var main=[findOpt('pot')||findOpt('open'), findOpt('allin')].filter(Boolean);
    if(main.length) html+='<div class="acts'+(main.length===1?' one':'')+'">'+main.map(function(o){ return optBtn(o, ''); }).join('')+'</div>';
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
  lockPlayFrame(false);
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
    lockPlayFrame.cache=null;
    layoutSeats.cache=null;
    if(S && $('play') && !$('play').classList.contains('hidden')){
      lockPlayFrame(true);
      renderTable();
    }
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
