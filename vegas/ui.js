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
function show(id, on){
  var el=$(id); if(el) el.classList.toggle('hidden', !on);
  if(id==='play'){
    var app=$('app');
    if(app) app.classList.toggle('playing', !!on);
  }
}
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
    if(el.children[i].classList.contains('shown')) continue;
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
function shortHand(hand){
  var score=hand && typeof hand.score==='number' ? hand.score : (typeof hand==='number' ? hand : null);
  if(score==null) return 'Hand';
  return E.shortHandLabel(score);
}
function shortBannerText(st){
  var res=st&&st.result;
  if(!res||res.type!=='showdown') return bannerText(st);
  var pots=res.pots||[], hands=res.hands||{}, parts=[], pi, pt, ws, label, hand='';
  for(pi=0;pi<pots.length;pi++){
    pt=pots[pi]; ws=pt.winners||[]; if(!ws.length) continue;
    label=pots.length>1?(String(pt.label||'pot').toLowerCase().indexOf('side')===0?'side':'main'):'';
    if(ws.length>1) parts.push('Split'+(label&&label!=='main'?' '+label:'')+' '+bannerMoney(pt.amount));
    else parts.push(st.players[ws[0]].name+(label?' '+label:'')+' '+bannerMoney(pt.amount));
    if(!hand&&hands[ws[0]]) hand=shortHand(hands[ws[0]]);
  }
  if(!parts.length) return bannerText(st);
  return parts.join(' · ')+(hand?' · '+hand:'');
}
function textOverflows(el){
  if(!el) return false;
  return el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1;
}
function fitFont(el, start, min){
  var size=start;
  if(!el) return size;
  el.style.fontSize=size+'px';
  while(size>min && textOverflows(el)){
    size=Math.max(min, Math.round((size-0.5)*10)/10);
    el.style.fontSize=size+'px';
  }
  return size;
}
function shortenLine(text){
  return String(text||'')
    .replace(/\n/g, ' ')
    .replace(/\b[\w]+(?:, [\w]+)* and [\w]+ split the main pot\b/g, 'Split')
    .replace(/\bsplit the main pot\b/g, 'Split')
    .replace(/\b([\w]+) wins the side pot\b/g, '$1 side')
    .replace(/Full house[^·\n]*/g, 'Full house')
    .replace(/Straight,[^·\n]*/g, 'Straight')
    .replace(/\s+·\s+/g, ' · ')
    .trim();
}
function plainResult(text){
  return String(text||'').replace(/\s+/g, ' ').trim();
}
function joinedResult(text){
  return String(text||'').split(/\n+/).map(function(line){ return plainResult(line); }).filter(Boolean).join(' · ');
}
function stackShortBanner(text){
  var raw=String(text||'');
  var parts=raw.indexOf('\n')>=0
    ? raw.split(/\n+/).map(function(line){ return plainResult(line); }).filter(Boolean)
    : joinedResult(raw).split(' · ').filter(Boolean);
  if(parts.length<2) return joinedResult(raw);
  return parts.slice(0, -1).join(' · ')+'\n'+parts[parts.length-1];
}
function resultLines(el){
  var cs=getComputedStyle(el);
  var lineH=parseFloat(cs.lineHeight)||((parseFloat(cs.fontSize)||15)*1.2);
  var pad=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
  return Math.max(1, Math.round((el.scrollHeight-pad)/Math.max(1, lineH)));
}
function fitResultBoxes(){
  var pot=$('potBox');
  if(pot && pot.classList.contains('result')){
    var start=window.innerHeight<=700?15:16;
    var live=(S && S.table)?bannerText(S.table):'';
    fitFont(pot, start, 11);
    var size=parseFloat(getComputedStyle(pot).fontSize)||start;
    while(size>11 && (textOverflows(pot) || resultLines(pot)>2)){
      size=Math.max(11, Math.round((size-0.5)*10)/10);
      pot.style.fontSize=size+'px';
    }
    if(textOverflows(pot) || resultLines(pot)>2){
      var current=joinedResult(pot.textContent);
      pot.textContent=(S && S.table && S.table.result && current===plainResult(live))?shortBannerText(S.table):shortenLine(current);
      fitFont(pot, 15, 11);
      size=parseFloat(getComputedStyle(pot).fontSize)||15;
      while(size>11 && (textOverflows(pot) || resultLines(pot)>2)){
        size=Math.max(11, Math.round((size-0.5)*10)/10);
        pot.style.fontSize=size+'px';
      }
      if(textOverflows(pot) || resultLines(pot)>2){
        pot.textContent=stackShortBanner(pot.textContent);
        fitFont(pot, 13, 11);
      }
    }
    if(joinedResult(pot.textContent).length<=48 && resultLines(pot)>1 && pot.textContent.indexOf('\n')<0){
      pot.textContent=stackShortBanner(pot.textContent);
      fitFont(pot, parseFloat(getComputedStyle(pot).fontSize)||13, 11);
    }
  }
  var sum=document.querySelector('#controls .showsum');
  if(sum){
    fitFont(sum, window.innerHeight<=700?15:16, 11);
    if(textOverflows(sum)){
      var win=sum.querySelector('.winline');
      var liveWin=(S && S.table)?bannerText(S.table):'';
      win.textContent=(S && S.table && S.table.result && win.textContent===liveWin)?shortBannerText(S.table):shortenLine(win.textContent);
      fitFont(sum, 11, 11);
    }
  }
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
      var heroFolded=!!(p.inHand&&p.folded&&p.hole&&p.hole.length);
      var hc=(p.hole&&p.hole.length)?p.hole.map(function(c){ return cardHTML(c, (!heroFolded&&win)?' win':''); }).join(''):'';
      var hn=heroFolded?'Folded':heroLabel(p.hole, st.board);
      inner='<div class="hole hero-cards">'+hc+'</div><div class="hero-col"><div class="plate">'+
        '<div class="hero-hand">'+esc(hn)+'</div><div class="nm">Max</div>'+
        '<div class="meta"><span class="pos">'+esc(pos)+'</span><span class="stk">'+stackHTML(p.stack, bb)+'</span></div></div>'+
        '<div class="tag win'+(win?'':' slot')+'">'+(win?'Wins':'')+'</div></div>';
    } else {
      var info=seatInfo(p.name)||{};
      if(faceUp){
        inner+='<div class="plate show"><div class="hole shown">'+p.hole.map(function(c){ return cardHTML(c, win?'win':''); }).join('')+'</div>'+
          '<div class="stk">'+stackHTML(p.stack, bb)+'</div></div>';
      } else {
        if(p.inHand&&!p.folded) inner+='<div class="hole mini">'+cardHTML(null)+cardHTML(null)+'</div>';
        else inner+='<div class="hole empty"></div>';
        inner+='<div class="plate"><div class="posrow"><div class="pos">'+esc(pos)+'</div><div class="who"><span class="avatar" aria-hidden="true">'+avatarSVG(info.gender)+'</span><button type="button" class="tbadge" data-legend="1" aria-label="Player type">'+svgIcon(info.type)+'</button></div></div><div class="nm" title="'+esc(p.name)+'">'+esc(p.name)+'</div>'+
          '<div class="stk">'+stackHTML(p.stack, bb)+'</div></div>';
      }
      if(win) inner+='<div class="tag win">Wins</div>';
      else if(verb && p.inHand && st.phase!=='done') inner+='<div class="tag'+(verb==='All-in'?' allin':verb==='Raise'||verb==='Bet'?' agg':'')+'">'+esc(verb)+'</div>';
      else inner+='<div class="tag slot"></div>';
    }
    html+='<div class="'+cls+'" data-i="'+p.i+'" data-pos="'+esc(pos)+'">'+inner+'</div>';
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
    pot.style.width='';
    pot.style.maxWidth='';
    pot.textContent=sent||'Hand complete';
    fitResultBoxes();
  } else {
    pot.className='';
    pot.style.fontSize='';
    pot.textContent='Pot '+money(E.potTotal(st));
  }
  var bhtml='';
  for(var i=0;i<5;i++) bhtml+=i<boardN?cardHTML(st.board[i]):'<div class="slot"></div>';
  $('board').innerHTML=bhtml;
  var logo=$('feltLogo');
  if(logo) logo.textContent=S.stakes+'  '+S.seatsN+'-handed';
  layoutSeats(st, order);
  clearDealerFromPlates($('tableWrap'));
  fitResultBoxes();
  clearHeroCardsFromPot($('tableWrap'));
  clearBannerFromPlates($('tableWrap'));
  separatePlates($('tableWrap'));
  separateChipStacks($('tableWrap'));
  clearChipsFromPot($('tableWrap'));
  clearChipsFromSeats($('tableWrap'));
  settleTable($('tableWrap'));
}
function clearDealerFromPlates(wrap){
  var dealer=wrap && wrap.querySelector(':scope > .dbtn');
  if(!dealer) return;
  var felt=feltEllipse(wrap);
  var guard=0;
  while(guard++<16){
    var dr=dealer.getBoundingClientRect(), hit=false;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, :scope > .chip, #potBox, #board'), function(plate){
      var pr=plate.getBoundingClientRect();
      if(pr.width<1||pr.height<1) return;
      var pad=plate.closest && plate.closest('.seat.hero')?6:3;
      if(dr.left<pr.right+pad && pr.left<dr.right+pad && dr.top<pr.bottom+pad && pr.top<dr.bottom+pad) hit=true;
    });
    if(!hit) return;
    var x=parseFloat(dealer.style.left)||0, y=parseFloat(dealer.style.top)||0;
    var best=null, bestScore=1e9, rad, ang, tx, ty;
    for(rad=4; rad<=72 && !best; rad+=4){
      for(ang=0; ang<12; ang++){
        tx=x+Math.cos(ang*Math.PI/6)*rad;
        ty=y+Math.sin(ang*Math.PI/6)*rad;
        dealer.style.left=Math.round(tx)+'px';
        dealer.style.top=Math.round(ty)+'px';
        dr=dealer.getBoundingClientRect();
        var clash=false;
        Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, :scope > .chip, #potBox, #board'), function(plate){
          var pr=plate.getBoundingClientRect();
          if(pr.width<1||pr.height<1) return;
          var pad=plate.closest && plate.closest('.seat.hero')?6:3;
          if(dr.left<pr.right+pad && pr.left<dr.right+pad && dr.top<pr.bottom+pad && pr.top<dr.bottom+pad) clash=true;
        });
        if(!clash){
          var score=rad+Math.hypot(tx-felt.cx, ty-felt.cy)*0.01;
          if(score<bestScore){ bestScore=score; best={x:tx, y:ty}; }
        }
      }
      if(best) break;
    }
    if(best){
      dealer.style.left=Math.round(best.x)+'px';
      dealer.style.top=Math.round(best.y)+'px';
    } else {
      var vx=felt.cx-x, vy=felt.cy-y, len=Math.hypot(vx, vy)||1;
      dealer.style.left=Math.round(x+vx/len*4)+'px';
      dealer.style.top=Math.round(y+vy/len*4)+'px';
    }
    var dw=dealer.offsetWidth||22, dh=dealer.offsetHeight||22;
    dealer.style.left=Math.max(dw/2+2, Math.min(wrap.clientWidth-dw/2-2, parseFloat(dealer.style.left)||0))+'px';
    dealer.style.top=Math.max(dh/2+2, Math.min(wrap.clientHeight-dh/2-2, parseFloat(dealer.style.top)||0))+'px';
    if(best && !dealerHitsHeroPlate(wrap, dealer)) return;
  }
  parkDealerInGap(wrap);
  placeDealerOffHeroPlate(wrap);
  keepDealerNearButton(wrap);
  var rail=wrap.getBoundingClientRect().bottom-19;
  var placed=dealer.getBoundingClientRect();
  if(placed.bottom>rail) dealer.style.top=Math.round((parseFloat(dealer.style.top)||0)-(placed.bottom-rail))+'px';
}
function keepDealerOnFelt(wrap){
  var dealer=wrap && wrap.querySelector(':scope > .dbtn');
  if(!dealer) return;
  var feltEl=document.getElementById('felt');
  if(!feltEl) return;
  var felt=feltEl.getBoundingClientRect();
  var puck=dealer.getBoundingClientRect();
  var chipHit=false;
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip){
    var cr=chip.getBoundingClientRect();
    if(puck.left<cr.right-1 && cr.left<puck.right-1 && puck.top<cr.bottom-1 && cr.top<puck.bottom-1) chipHit=true;
  });
  var rail=wrap.getBoundingClientRect().bottom-19;
  if(!chipHit && puck.bottom<=rail && puck.left>=felt.left-0.5 && puck.right<=felt.right+0.5 && puck.top>=felt.top-0.5 && puck.bottom<=felt.bottom+0.5) return;
  var wrapBox=wrap.getBoundingClientRect();
  var dw=dealer.offsetWidth||22, dh=dealer.offsetHeight||22;
  var seat=wrap.querySelectorAll('.seat')[Number(dealer.getAttribute('data-seat'))];
  var plate=seat && seat.querySelector('.plate');
  if(!plate) return;
  var pr=plate.getBoundingClientRect();
  var ax=(pr.left+pr.right)/2-wrapBox.left, ay=(pr.top+pr.bottom)/2-wrapBox.top;
  var limit=Math.min(felt.width, felt.height)*0.55;
  var cx=felt.left-wrapBox.left+felt.width/2, cy=felt.top-wrapBox.top+felt.height/2;
  var best=null, bestScore=1e9, rad, ang, gx, gy;
  for(rad=6; rad<=limit; rad+=1){
    for(ang=0; ang<36; ang++){
      gx=ax+Math.cos(ang*Math.PI/18)*rad;
      gy=ay+Math.sin(ang*Math.PI/18)*rad;
      var left=wrapBox.left+gx-dw/2, right=wrapBox.left+gx+dw/2, top=wrapBox.top+gy-dh/2, bottom=wrapBox.top+gy+dh/2;
      if(left<felt.left-1 || right>felt.right+1 || top<felt.top-1 || bottom>felt.bottom+1) continue;
      var nx=(gx-cx)/Math.max(1, felt.width/2), ny=(gy-cy)/Math.max(1, felt.height/2);
      if(nx*nx+ny*ny>1) continue;
      var hit=false;
      Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .chip'), function(el){
        var r=el.getBoundingClientRect();
        if(r.width<1||r.height<1) return;
        if(left<r.right+1 && r.left<right+1 && top<r.bottom+1 && r.top<bottom+1) hit=true;
      });
      if(hit) continue;
      var score=Math.hypot(gx-ax, gy-ay);
      if(score<bestScore){ bestScore=score; best={x:gx, y:gy}; }
    }
    if(best) break;
  }
  if(best){
    dealer.style.left=Math.round(best.x)+'px';
    dealer.style.top=Math.round(best.y)+'px';
  }
}
function keepDealerNearButton(wrap){
  var dealer=wrap && wrap.querySelector(':scope > .dbtn');
  if(!dealer) return;
  var feltEl=$('felt');
  var feltBox=feltEl?feltEl.getBoundingClientRect():wrap.getBoundingClientRect();
  var limit=Math.min(feltBox.width, feltBox.height)*0.48;
  var seatIndex=Number(dealer.getAttribute('data-seat'));
  var seat=wrap.querySelectorAll('.seat')[seatIndex];
  var plate=seat && seat.querySelector('.plate');
  if(!plate) return;
  var wrapBox=wrap.getBoundingClientRect();
  var pr=plate.getBoundingClientRect();
  var ax=(pr.left+pr.right)/2, ay=(pr.top+pr.bottom)/2;
  var dr=dealer.getBoundingClientRect();
  var dx=(dr.left+dr.right)/2-ax, dy=(dr.top+dr.bottom)/2-ay;
  if(Math.hypot(dx, dy)<=limit) return;
  var boxes=dealerObstacleBoxes(wrap, 2);
  var dw=dealer.offsetWidth||22, dh=dealer.offsetHeight||22;
  var best=null, bestScore=1e9, rad, ang, gx, gy;
  var axw=ax-wrapBox.left, ayw=ay-wrapBox.top;
  for(rad=8; rad<=limit; rad+=3){
    for(ang=0; ang<16; ang++){
      gx=axw+Math.cos(ang*Math.PI/8)*rad;
      gy=ayw+Math.sin(ang*Math.PI/8)*rad;
      if(gx<dw/2+2 || gy<dh/2+2 || gx>wrap.clientWidth-dw/2-2 || gy>wrap.clientHeight-dh/2-2) continue;
      if(dealerBoxHits(gx, gy, dw, dh, boxes)) continue;
      var score=Math.hypot(gx-axw, gy-ayw);
      if(score<bestScore){ bestScore=score; best={x:gx, y:gy}; }
    }
    if(best) break;
  }
  if(best){
    dealer.style.left=Math.round(best.x)+'px';
    dealer.style.top=Math.round(best.y)+'px';
  }
}
function dealerHitsHeroPlate(wrap, dealer){
  var hero=wrap && wrap.querySelector('.seat.hero .plate');
  if(!hero || !dealer) return false;
  var dr=dealer.getBoundingClientRect(), pr=hero.getBoundingClientRect();
  return dr.left<pr.right+3 && pr.left<dr.right+3 && dr.top<pr.bottom+3 && pr.top<dr.bottom+3;
}
function placeDealerOffHeroPlate(wrap){
  var dealer=wrap && wrap.querySelector(':scope > .dbtn');
  if(!dealer || !dealerHitsHeroPlate(wrap, dealer)) return;
  var hero=wrap.querySelector('.seat.hero');
  var plate=hero && hero.querySelector('.plate');
  if(!plate) return;
  var wrapBox=wrap.getBoundingClientRect();
  var pr=plate.getBoundingClientRect();
  var cards=[].slice.call(hero.querySelectorAll('.hole .card')).map(function(card){ return card.getBoundingClientRect(); }).filter(function(r){ return r.height>1; });
  var dw=dealer.offsetWidth||22, dh=dealer.offsetHeight||22;
  var cardLeft=cards.length?Math.min.apply(null, cards.map(function(r){ return r.left; })):pr.left;
  var cardRight=cards.length?Math.max.apply(null, cards.map(function(r){ return r.right; })):pr.right;
  var spots=[
    {x:cardLeft-wrapBox.left-dw/2-4, y:pr.top-wrapBox.top-dh/2-3},
    {x:cardRight-wrapBox.left+dw/2+4, y:pr.top-wrapBox.top-dh/2-3},
    {x:pr.left-wrapBox.left-dw/2-4, y:(pr.top+pr.bottom)/2-wrapBox.top},
    {x:pr.right-wrapBox.left+dw/2+4, y:(pr.top+pr.bottom)/2-wrapBox.top},
    {x:(pr.left+pr.right)/2-wrapBox.left, y:pr.top-wrapBox.top-dh/2-4}
  ];
  var boxes=dealerObstacleBoxes(wrap, 3);
  var i;
  for(i=0;i<spots.length;i++){
    var x=spots[i].x, y=spots[i].y;
    if(x<dw/2+2 || y<dh/2+2 || x>wrap.clientWidth-dw/2-2 || y>wrap.clientHeight-dh/2-2) continue;
    if(dealerBoxHits(x, y, dw, dh, boxes)) continue;
    dealer.style.left=Math.round(x)+'px';
    dealer.style.top=Math.round(y)+'px';
    return;
  }
  parkDealerInGap(wrap);
}
function dealerObstacleBoxes(wrap, pad){
  var wrapBox=wrap.getBoundingClientRect(), boxes=[];
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, :scope > .chip, #potBox, #board'), function(plate){
    var pr=plate.getBoundingClientRect();
    if(pr.width<1||pr.height<1) return;
    var extra=plate.closest && plate.closest('.seat.hero')?Math.max(pad, 4):pad;
    boxes.push({l:pr.left-wrapBox.left-extra, t:pr.top-wrapBox.top-extra, r:pr.right-wrapBox.left+extra, b:pr.bottom-wrapBox.top+extra});
  });
  return boxes;
}
function dealerBoxHits(x, y, dw, dh, boxes){
  var l=x-dw/2, t=y-dh/2, r=x+dw/2, b=y+dh/2, i;
  for(i=0;i<boxes.length;i++){
    if(l<boxes[i].r && boxes[i].l<r && t<boxes[i].b && boxes[i].t<b) return true;
  }
  return false;
}
function parkDealerInGap(wrap){
  var dealer=wrap && wrap.querySelector(':scope > .dbtn');
  if(!dealer) return;
  var boxes=dealerObstacleBoxes(wrap, 3);
  var wrapBox=wrap.getBoundingClientRect();
  var dr=dealer.getBoundingClientRect();
  var cx=(dr.left+dr.right)/2-wrapBox.left, cy=(dr.top+dr.bottom)/2-wrapBox.top;
  var dw=dealer.offsetWidth||22, dh=dealer.offsetHeight||22;
  if(!dealerBoxHits(cx, cy, dw, dh, boxes)) return;
  var seatIndex=Number(dealer.getAttribute('data-seat'));
  var seat=wrap.querySelectorAll('.seat')[seatIndex];
  var plate=seat && seat.querySelector('.plate');
  var anchor=plate?plate.getBoundingClientRect():wrapBox;
  var ax=(anchor.left+anchor.right)/2-wrapBox.left;
  var ay=(anchor.top+anchor.bottom)/2-wrapBox.top;
  var best=null, bestScore=1e9, rad, ang, gx, gy;
  for(rad=8; rad<=96; rad+=4){
    for(ang=0; ang<16; ang++){
      gx=ax+Math.cos(ang*Math.PI/8)*rad;
      gy=ay+Math.sin(ang*Math.PI/8)*rad;
      if(gx<dw/2+2 || gy<dh/2+2 || gx>wrap.clientWidth-dw/2-2 || gy>wrap.clientHeight-dh/2-2) continue;
      if(dealerBoxHits(gx, gy, dw, dh, boxes)) continue;
      var score=Math.hypot(gx-ax, gy-ay);
      if(score<bestScore){ bestScore=score; best={x:gx, y:gy}; }
    }
    if(best) break;
  }
  if(best){
    dealer.style.left=Math.round(best.x)+'px';
    dealer.style.top=Math.round(best.y)+'px';
  }
  var rail=wrap.getBoundingClientRect().bottom-19;
  var placed=dealer.getBoundingClientRect();
  if(placed.bottom>rail) dealer.style.top=Math.round((parseFloat(dealer.style.top)||0)-(placed.bottom-rail))+'px';
}
function layoutSeats(st, order){
  var wrap=$('tableWrap'); if(!wrap) return;
  wrap.style.removeProperty('--hw');
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat.hero .hole'), function(hole){ hole.style.transform=''; });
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
  wrap.classList.toggle('ten', n>=10);
  var sizes=seats.map(seatSize);
  var centers=seatCenters(n, TW, TH, sizes);
  if(!wrap.classList.contains('tight') && !layoutSeats.retry){
    var need=false, a, b;
    for(a=0;a<n&&!need;a++) for(b=a+1;b<n;b++){
      if(hits(rectOf(centers[a].x,centers[a].y,sizes[a].w,sizes[a].h), rectOf(centers[b].x,centers[b].y,sizes[b].w,sizes[b].h), 0)){ need=true; break; }
    }
    if(need){ wrap.classList.add('tight'); layoutSeats.retry=true; try{ renderTable(); } finally { layoutSeats.retry=false; } return; }
  }
  separateSeatRing(centers, sizes, TW, TH);
  seats.forEach(function(el, k){
    var w=sizes[k].w, h=sizes[k].h, c=centers[k];
    el.style.left=(c.x-w/2)+'px';
    el.style.top=(c.y-h/2)+'px';
  });
  (function nudgeHeroNeighbors(){
    var hero=seats[0] && seats[0].querySelector('.plate');
    if(!hero) return;
    var guard=0, k, hp, np, el;
    while(guard++<12){
      var moved=false;
      hp=hero.getBoundingClientRect();
      for(k=1;k<seats.length;k++){
        el=seats[k];
        np=el.getBoundingClientRect();
        var kids=el.children, ki, kr;
        for(ki=0;ki<kids.length;ki++){
          kr=kids[ki].getBoundingClientRect();
          if(!kr.width && !kr.height) continue;
          np={left:Math.min(np.left, kr.left), top:Math.min(np.top, kr.top), right:Math.max(np.right, kr.right), bottom:Math.max(np.bottom, kr.bottom), width:0, height:0};
        }
        np.width=np.right-np.left; np.height=np.bottom-np.top;
        if(!(hp.left<np.right+2 && np.left<hp.right+2 && hp.top<np.bottom+2 && np.top<hp.bottom+2)) continue;
        moved=true;
        var left=parseFloat(el.style.left)||0;
        var top=parseFloat(el.style.top)||0;
        if(np.left+np.width/2<hp.left+hp.width/2) left-=6; else left+=6;
        if(np.top+np.height/2<hp.top+hp.height/2) top-=4;
        el.style.left=Math.max(2, left)+'px';
        el.style.top=Math.max(2, top)+'px';
        centers[k].x=left+sizes[k].w/2;
        centers[k].y=top+sizes[k].h/2;
      }
      if(!moved) break;
    }
  })();
  var seatKey=[TW, TH, n, S&&S.table?S.table.handNo:0].join(':');
  var wrapBoxSeat=wrap.getBoundingClientRect();
  if(st.phase!=='done' && !wrap.classList.contains('showdown')){
    layoutSeats.seatKey=seatKey;
    layoutSeats.seatPos=seats.map(function(el){
      var plate=el.querySelector('.plate');
      var r=(plate||el).getBoundingClientRect();
      return {left:el.style.left, top:el.style.top, pl:r.left-wrapBoxSeat.left, pt:r.top-wrapBoxSeat.top};
    });
  } else if(layoutSeats.seatKey===seatKey && layoutSeats.seatPos && layoutSeats.seatPos.length===n){
    seats.forEach(function(el, k){
      var plate=el.querySelector('.plate');
      if(!plate || !layoutSeats.seatPos[k]) return;
      var r=plate.getBoundingClientRect();
      var dx=layoutSeats.seatPos[k].pl-(r.left-wrapBoxSeat.left);
      var dy=layoutSeats.seatPos[k].pt-(r.top-wrapBoxSeat.top);
      el.style.left=((parseFloat(el.style.left)||0)+dx)+'px';
      el.style.top=((parseFloat(el.style.top)||0)+dy)+'px';
      centers[k].x+=dx;
      centers[k].y+=dy;
      var cards=el.querySelectorAll('.hole .card');
      for(var ci=0; ci<cards.length; ci++){
        var cr=cards[ci].getBoundingClientRect();
        if(cr.height<1) continue;
        var sx=0, sy=0;
        if(cr.top<wrapBoxSeat.top+1) sy=wrapBoxSeat.top+1-cr.top;
        if(cr.bottom>wrapBoxSeat.bottom-16) sy=wrapBoxSeat.bottom-16-cr.bottom;
        if(cr.left<wrapBoxSeat.left+1) sx=wrapBoxSeat.left+1-cr.left;
        if(cr.right>wrapBoxSeat.right-1) sx=wrapBoxSeat.right-1-cr.right;
        if(sx || sy){
          el.style.left=((parseFloat(el.style.left)||0)+sx)+'px';
          el.style.top=((parseFloat(el.style.top)||0)+sy)+'px';
          centers[k].x+=sx;
          centers[k].y+=sy;
        }
      }
    });
    for(var pass=0; pass<8; pass++){
      var moved=false;
      for(var a=1;a<seats.length;a++){
        var hole=seats[a].querySelector('.hole');
        if(!hole) continue;
        var hr=hole.getBoundingClientRect();
        if(hr.width<1 || hr.height<1) continue;
        for(var b=0;b<seats.length;b++){
          if(a===b) continue;
          var plate=seats[b].querySelector('.plate');
          if(!plate) continue;
          var pr=plate.getBoundingClientRect();
          if(!(hr.left<pr.right-0.5 && pr.left<hr.right-0.5 && hr.top<pr.bottom-0.5 && pr.top<hr.bottom-0.5)) continue;
          var oy=Math.min(hr.bottom, pr.bottom)-Math.max(hr.top, pr.top)+2;
          var ox=Math.min(hr.right, pr.right)-Math.max(hr.left, pr.left)+2;
          var dy=0, dx=0;
          if(oy<=ox) dy=hr.top+hr.height/2<pr.top+pr.height/2 ? -Math.min(6, oy) : Math.min(6, oy);
          else dx=hr.left+hr.width/2<pr.left+pr.width/2 ? -Math.min(6, ox) : Math.min(6, ox);
          seats[a].style.left=((parseFloat(seats[a].style.left)||0)+dx)+'px';
          seats[a].style.top=((parseFloat(seats[a].style.top)||0)+dy)+'px';
          centers[a].x+=dx;
          centers[a].y+=dy;
          moved=true;
        }
      }
      if(!moved) break;
    }
    seats.forEach(function(el, k){
      var hole=el.querySelector('.hole');
      if(!hole) return;
      var hr=hole.getBoundingClientRect();
      if(hr.width<1 || hr.height<1) return;
      var sx=0, sy=0;
      if(hr.top<wrapBoxSeat.top+1) sy=wrapBoxSeat.top+1-hr.top;
      if(hr.bottom>wrapBoxSeat.bottom-16) sy=wrapBoxSeat.bottom-16-hr.bottom;
      if(hr.left<wrapBoxSeat.left+1) sx=wrapBoxSeat.left+1-hr.left;
      if(hr.right>wrapBoxSeat.right-1) sx=wrapBoxSeat.right-1-hr.right;
      if(sx || sy){
        el.style.left=((parseFloat(el.style.left)||0)+sx)+'px';
        el.style.top=((parseFloat(el.style.top)||0)+sy)+'px';
        centers[k].x+=sx;
        centers[k].y+=sy;
      }
    });
  }
  var felt=feltEllipse(wrap);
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
  var pot=$('potBox'), board=$('board');
  var ring=seatCenters.ring||{cx:TW/2, cy:TH/2, rx:TW*0.32, ry:TH*0.32, sw:64, sh:58};
  fitFeltToRing(wrap, ring);
  var feltNow=feltEllipse(wrap);
  var channel=Math.max(80, feltNow.rx*1.15);
  pot.style.maxWidth=Math.round(channel)+'px';
  pot.style.width=pot.classList.contains('result')?Math.round(Math.min(channel, feltNow.rx*1.2))+'px':'';
  wrap.style.removeProperty('--bw');
  var sample=board.querySelector('.card, .slot');
  var wantBw=sample?sample.getBoundingClientRect().width:20;
  var bh=board.offsetHeight||36, ph=Math.max(28, pot.offsetHeight||28);
  var fit=Math.max(channel-4, feltNow.rx*2-28);
  var bw=board.offsetWidth||120;
  if(bw>fit){
    var scale=fit/bw;
    wrap.style.setProperty('--bw', Math.max(14, Math.floor(wantBw*scale))+'px');
    bh=board.offsetHeight||bh;
    feltNow=feltEllipse(wrap);
  }
  var stack=bh+8+ph;
  var boardCy=feltNow.cy-stack/2+bh/2;
  var potCy=boardCy+bh/2+8+ph/2;
  board.style.left=Math.round(feltNow.cx)+'px';
  board.style.top=Math.round(boardCy)+'px';
  pot.style.left=Math.round(feltNow.cx)+'px';
  pot.style.top=Math.round(potCy)+'px';
  packShortCenter(wrap);
  clearHeroCardsFromPot(wrap);
  felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var placed=[];
  function addBox(el){
    if(!el) return;
    var r=el.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    placed.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
  }
  addBox(pot); addBox(board);
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .hole, .seat .tag, #board .card, .seat .hole .card'), addBox);
  var plateCenters=seats.map(function(el, k){
    var plate=el.querySelector('.plate');
    if(!plate) return centers[k];
    var pr=plate.getBoundingClientRect();
    return {x:pr.left-wrapBox.left+pr.width/2, y:pr.top-wrapBox.top+pr.height/2};
  });
  var betSpots=[];
  order.forEach(function(p, k){
    betSpots[k]=betSpotOnFelt(plateCenters[k], felt, 36, 22);
  });
  order.forEach(function(p, k){
    if(p.bet>0 && st.phase!=='done'){
      var chipEl=document.createElement('div');
      var agg=st.streetAggressor===p.i && st.phase==='betting';
      chipEl.className='chip'+(agg?' agg':'');
      chipEl.innerHTML='<span class="caschip '+chipClass(p.bet)+'"></span><span class="betamt">'+money(p.bet)+'</span>';
      wrap.appendChild(chipEl);
      var cw=chipEl.offsetWidth||54, ch=chipEl.offsetHeight||22;
      var cs=clearBetSpot(betSpotOnFelt(plateCenters[k], felt, cw, ch), plateCenters[k], felt, cw, ch, placed);
      chipEl.style.left=Math.round(cs.x)+'px'; chipEl.style.top=Math.round(cs.y)+'px';
      chipEl.setAttribute('data-seat', String(k));
      placed.push(rectOf(cs.x, cs.y, cw, ch));
      betSpots[k]=cs;
    }
  });
  order.forEach(function(p, k){
    if(p.i===st.button && st.phase!=='done'){
      var d=document.createElement('div');
      d.className='dbtn'; d.title='Dealer button'; d.textContent='D';
      wrap.appendChild(d);
      var dw=d.offsetWidth||22, dh=d.offsetHeight||22;
      var spot=betSpots[k]||betSpotOnFelt(plateCenters[k], felt, dw, dh);
      var puck=besideBetSpot(spot, plateCenters[k], felt, Math.max(dw, dh), placed);
      var seat=plateCenters[k];
      var pdx=puck.x-seat.x, pdy=puck.y-seat.y, pd=Math.hypot(pdx, pdy)||1;
      var maxD=Math.min(felt.rx, felt.ry)*2*0.5;
      if(pd>maxD) puck={x:seat.x+pdx/pd*maxD, y:seat.y+pdy/pd*maxD};
      d.style.left=Math.round(puck.x)+'px'; d.style.top=Math.round(puck.y)+'px';
      d.setAttribute('data-seat', String(k));
      placed.push(rectOf(puck.x, puck.y, dw, dh));
    }
  });
  separateChipsFromTable(wrap, plateCenters, felt);
  separatePlates(wrap);
  clearHeroCardHits(wrap);
  packShortCenter(wrap);
  clearHeroCardsFromPot(wrap);
  separatePlates(wrap);
  separateChipsFromTable(wrap, plateCenters, felt);
  clearChipsFromSeats(wrap);
  separateChipStacks(wrap);
  clearChipsFromSeats(wrap);
  clearChipsFromPot(wrap);
  clearChipsFromSeats(wrap);
  separateChipStacks(wrap);
  clearChipsFromPot(wrap);
  clearChipsFromSeats(wrap);
  separatePlates(wrap);
  clearChipsFromSeats(wrap);
  separateChipStacks(wrap);
  clearChipsFromPot(wrap);
  clearChipsFromSeats(wrap);
  clearBannerFromPlates(wrap);
  clearShowdownCards(wrap);
  clearDealerFromPlates(wrap);
  separatePlates(wrap);
  clearChipsFromPot(wrap);
  clearChipsFromSeats(wrap);
  separateChipStacks(wrap);
  clearChipsFromPot(wrap);
  clearChipsFromSeats(wrap);
  settleTable(wrap);
  runTableAnims(st, order, centers);
}
function packShortCenter(wrap){
  if(!wrap || wrap.clientHeight>=230) return;
  var board=$('board'), pot=$('potBox'), hero=wrap.querySelector('.seat.hero');
  if(!board || !pot) return;
  var wrapBox=wrap.getBoundingClientRect();
  var topLimit=4;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
    var r=seat.getBoundingClientRect();
    var cy=(r.top+r.bottom)/2-wrapBox.top;
    if(cy<wrap.clientHeight*0.38) topLimit=Math.max(topLimit, r.bottom-wrapBox.top+2);
  });
  var bh=board.offsetHeight||24, ph=pot.offsetHeight||28;
  var boardTop=Math.min(topLimit, Math.max(4, wrap.clientHeight-bh-ph-78));
  board.style.top=Math.round(boardTop+bh/2)+'px';
  pot.style.top=Math.round(boardTop+bh+3+ph/2)+'px';
  if(!hero) return;
  var potBottom=pot.getBoundingClientRect().bottom;
  var cards=hero.querySelectorAll('.hole .card');
  var cardTop=Infinity;
  Array.prototype.forEach.call(cards, function(card){
    var cr=card.getBoundingClientRect();
    if(cr.height>1) cardTop=Math.min(cardTop, cr.top);
  });
  if(isFinite(cardTop) && cardTop<potBottom+3){
    var dy=potBottom+3-cardTop;
    var plateNow=hero.querySelector('.plate');
    var room=plateNow?Math.max(0, wrapBox.bottom-19-plateNow.getBoundingClientRect().bottom):0;
    if(room>0) hero.style.top=((parseFloat(hero.style.top)||0)+Math.min(dy, room))+'px';
  }
  var heroCards=[].slice.call(hero.querySelectorAll('.hole .card'));
  heroCards.forEach(function(card){
    var cr=card.getBoundingClientRect(), pr=pot.getBoundingClientRect();
    if(cr.height>1 && cr.left<pr.right+2 && pr.left<cr.right+2 && cr.top<pr.bottom+2 && pr.top<cr.bottom+2){
      var plateNow=hero.querySelector('.plate');
      var room=plateNow?Math.max(0, wrapBox.bottom-19-plateNow.getBoundingClientRect().bottom):0;
      if(room>0) hero.style.top=((parseFloat(hero.style.top)||0)+Math.min(pr.bottom-cr.top+4, room))+'px';
    }
  });
  var plate=hero.querySelector('.plate');
  if(plate){
    var pr=plate.getBoundingClientRect();
    if(pr.bottom>wrapBox.bottom-19){
      hero.style.top=((parseFloat(hero.style.top)||0)-(pr.bottom-wrapBox.bottom+19))+'px';
    }
  }
}
function chipHitsAny(chip, nodes, pad){
  var cr=chip.getBoundingClientRect(), i, r;
  pad=pad==null?1:pad;
  for(i=0;i<nodes.length;i++){
    r=nodes[i].getBoundingClientRect();
    if(r.width<1||r.height<1) continue;
    if(cr.left<r.right+pad && r.left<cr.right+pad && cr.top<r.bottom+pad && r.top<cr.bottom+pad) return true;
  }
  return false;
}
function clearHeroCardsFromPot(wrap){
  var pot=$('potBox'), board=$('board'), hero=wrap && wrap.querySelector('.seat.hero');
  if(!pot || !hero) return;
  var cards=[].slice.call(hero.querySelectorAll('.hole .card')).filter(function(card){ return card.getBoundingClientRect().height>1; });
  if(!cards.length) return;
  var guard=0;
  while(guard++<16){
    var hit=false;
    cards.forEach(function(card){
      var cr=card.getBoundingClientRect();
      [pot, board].forEach(function(el){
        if(!el) return;
        var r=el.getBoundingClientRect();
        if(r.width<1||r.height<1) return;
        if(cr.left<r.right+3 && r.left<cr.right+3 && cr.top<r.bottom+3 && r.top<cr.bottom+3) hit=true;
      });
    });
    if(!hit) return;
    var potTop=parseFloat(pot.style.top)||0;
    var boardTop=board?(parseFloat(board.style.top)||0):0;
    var wrap=hero.parentNode;
    var wrapBox=wrap?wrap.getBoundingClientRect():null;
    var topPlate=wrapBox?wrapBox.top+2:0;
    if(wrap){
      Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate'), function(plate){
        var r=plate.getBoundingClientRect();
        if(r.height>1 && (r.top+r.bottom)/2<wrapBox.top+wrap.clientHeight*0.46) topPlate=Math.max(topPlate, r.bottom+3);
      });
    }
    var boardBox=board?board.getBoundingClientRect():null;
    var canLift=boardBox && boardBox.top-4>=topPlate;
    var heroPlate=hero.querySelector('.plate');
    var plateBottom=heroPlate?heroPlate.getBoundingClientRect().bottom:0;
    var canDrop=wrapBox && plateBottom+4<=wrapBox.bottom-19;
    if(canLift && potTop>22){
      pot.style.top=Math.round(potTop-4)+'px';
      if(board) board.style.top=Math.round(boardTop-4)+'px';
    } else if(canDrop){
      hero.style.top=((parseFloat(hero.style.top)||0)+4)+'px';
    } else return;
  }
}
function settleCenter(wrap){
  var board=$('board'), pot=$('potBox'), hero=wrap && wrap.querySelector('.seat.hero');
  if(!wrap || !board || !pot) return;
  var wrapBox=wrap.getBoundingClientRect();
  var felt=document.getElementById('felt');
  var feltBox=felt?felt.getBoundingClientRect():wrapBox;
  var topLimit=Math.max(2, feltBox.top-wrapBox.top+1);
  var bottomLimit=Math.min(wrap.clientHeight-2, feltBox.bottom-wrapBox.top-1);
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate, .seat:not(.hero) .hole .card'), function(bit){
    var r=bit.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    var cy=(r.top+r.bottom)/2-wrapBox.top;
    if(cy<wrap.clientHeight*0.46) topLimit=Math.max(topLimit, r.bottom-wrapBox.top+3);
  });
  if(hero){
    Array.prototype.forEach.call(hero.querySelectorAll('.hole .card, .plate'), function(bit){
      var r=bit.getBoundingClientRect();
      if(r.height>1) bottomLimit=Math.min(bottomLimit, r.top-wrapBox.top-3);
    });
  }
  var guard=0;
  while(guard++<4){
    var bh=board.offsetHeight||22, ph=pot.offsetHeight||28;
    if(bottomLimit-topLimit>=bh+ph+6) break;
    var cur=parseFloat(getComputedStyle(wrap).getPropertyValue('--bw'))||18;
    if(cur<=14) break;
    wrap.style.setProperty('--bw', Math.max(14, Math.floor(cur-2))+'px');
  }
  var bh2=board.offsetHeight||22, ph2=pot.offsetHeight||28;
  var room=bottomLimit-topLimit;
  if(room<bh2+6+ph2){
    var shrink=0;
    while(shrink++<6 && bottomLimit-topLimit<bh2+4+ph2){
      var now=parseFloat(getComputedStyle(wrap).getPropertyValue('--bw'))||18;
      if(now<=12) break;
      wrap.style.setProperty('--bw', Math.max(12, Math.floor(now-2))+'px');
      bh2=board.offsetHeight||bh2;
    }
  }
  var boardTop=topLimit;
  if(boardTop+bh2+4+ph2>bottomLimit && hero){
    var need=boardTop+bh2+4+ph2-bottomLimit;
    var heroTop=parseFloat(hero.style.top)||0;
    var plate=hero.querySelector('.plate');
    var plateBottom=plate?plate.getBoundingClientRect().bottom-wrapBox.top:heroTop;
    var slack=Math.max(0, wrap.clientHeight-2-plateBottom);
    if(slack>0){
      var drop=Math.min(need, slack);
      hero.style.top=Math.round(heroTop+drop)+'px';
      bottomLimit+=drop;
    }
  }
  if(boardTop+bh2+4+ph2>bottomLimit) boardTop=Math.max(topLimit, bottomLimit-bh2-4-ph2);
  if(boardTop<topLimit) boardTop=topLimit;
  if(boardTop<2) boardTop=2;
  board.style.left=Math.round(wrap.clientWidth/2)+'px';
  board.style.top=Math.round(boardTop+bh2/2)+'px';
  pot.style.left=Math.round(wrap.clientWidth/2)+'px';
  pot.style.top=Math.round(boardTop+bh2+6+ph2/2)+'px';
  var nudge=0;
  while(nudge++<8){
    var br=board.getBoundingClientRect(), pr=pot.getBoundingClientRect();
    var moved=false;
    if(br.bottom>pr.top-6 && br.top>topLimit+2){
      var up=Math.min(br.bottom-pr.top+6, br.top-topLimit);
      if(up>0){
        board.style.top=Math.round((parseFloat(board.style.top)||0)-up)+'px';
        moved=true;
      }
    }
    if(hero){
      var cardTop=Infinity;
      Array.prototype.forEach.call(hero.querySelectorAll('.hole .card'), function(card){
        var cr=card.getBoundingClientRect();
        if(cr.height>1) cardTop=Math.min(cardTop, cr.top);
      });
      pr=pot.getBoundingClientRect();
      if(isFinite(cardTop) && pr.bottom>cardTop-6){
        var overlap=pr.bottom-cardTop+6;
        var heroPlate=hero.querySelector('.plate');
        var plateBottom=heroPlate?heroPlate.getBoundingClientRect().bottom:wrapBox.bottom;
        var slack=Math.max(0, wrapBox.bottom-19-plateBottom);
        if(slack>0){
          hero.style.top=((parseFloat(hero.style.top)||0)+Math.min(overlap, slack))+'px';
        } else {
          var potTop=parseFloat(pot.style.top)||0;
          var boardTopNow=parseFloat(board.style.top)||0;
          var boardBox=board.getBoundingClientRect();
          var roomUp=Math.max(0, boardBox.top-(wrapBox.top+topLimit));
          var shift=Math.min(overlap, roomUp);
          if(shift>0){
            pot.style.top=Math.round(potTop-shift)+'px';
            board.style.top=Math.round(boardTopNow-shift)+'px';
          }
        }
        moved=true;
      }
    }
    if(!moved) break;
  }
  if(hero){
    var plate=hero.querySelector('.plate');
    if(plate){
      var heroPlate=plate.getBoundingClientRect();
      if(heroPlate.bottom>wrapBox.bottom-19) hero.style.top=((parseFloat(hero.style.top)||0)-(heroPlate.bottom-wrapBox.bottom+19))+'px';
    }
  }
}
function chipBetLine(chip, wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var k=Number(chip.getAttribute('data-seat'));
  var seat=wrap.querySelectorAll('.seat')[k];
  var plate=seat && (seat.querySelector('.plate')||seat);
  var cr=chip.getBoundingClientRect();
  var cx=cr.left-wrapBox.left+cr.width/2, cy=cr.top-wrapBox.top+cr.height/2;
  if(!plate) return {along:0.5, off:0, cx:cx, cy:cy, felt:felt};
  var sr=plate.getBoundingClientRect();
  var sx=sr.left-wrapBox.left+sr.width/2, sy=sr.top-wrapBox.top+sr.height/2;
  var vx=felt.cx-sx, vy=felt.cy-sy, len=Math.hypot(vx, vy)||1;
  return {
    along:((cx-sx)*vx+(cy-sy)*vy)/(len*len),
    off:Math.abs((cx-sx)*vy-(cy-sy)*vx)/len,
    cx:cx, cy:cy, sx:sx, sy:sy, len:len, felt:felt
  };
}
function chipSpotLegal(chip, wrap){
  var line=chipBetLine(chip, wrap);
  var felt=line.felt;
  var nx=(line.cx-felt.cx)/Math.max(1, felt.rx), ny=(line.cy-felt.cy)/Math.max(1, felt.ry);
  var wrapBox=wrap.getBoundingClientRect();
  var cr=chip.getBoundingClientRect();
  if(line.off>22 || line.along<0.05 || line.along>0.95) return false;
  if(nx*nx+ny*ny>1) return false;
  if(cr.bottom>wrapBox.bottom-18 || cr.top<wrapBox.top+1) return false;
  return true;
}
function tryMoveChip(chip, wrap, x, y){
  var ox=chip.style.left, oy=chip.style.top;
  chip.style.left=Math.round(x)+'px';
  chip.style.top=Math.round(y)+'px';
  if(chipSpotLegal(chip, wrap)) return true;
  chip.style.left=ox;
  chip.style.top=oy;
  return false;
}
function parkChips(wrap){
  if(!wrap) return;
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var chips=[].slice.call(wrap.querySelectorAll(':scope > .chip'));
  var pass=0;
  while(pass++<4){
    var moved=false;
    chips.forEach(function(chip){
      var obstacles=[].slice.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .dbtn'));
      var heroBits=[].slice.call(wrap.querySelectorAll('.seat.hero .hole .card, .seat.hero .plate'));
      var others=chips.filter(function(other){ return other!==chip; });
      if(chipSpotLegal(chip, wrap) && !chipHitsAny(chip, obstacles, 4) && !chipHitsAny(chip, heroBits, 8) && !chipHitsAny(chip, others, 3)) return;
      var origin={x:parseFloat(chip.style.left)||0, y:parseFloat(chip.style.top)||0};
      var k=Number(chip.getAttribute('data-seat'));
      var seat=wrap.querySelectorAll('.seat')[k];
      var plate=seat && seat.querySelector('.plate');
      var pr=plate?plate.getBoundingClientRect():null;
      var sx=pr?pr.left-wrapBox.left+pr.width/2:felt.cx;
      var sy=pr?pr.top-wrapBox.top+pr.height/2:felt.cy;
      var best=null, bestScore=1e9, step, side;
      var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
      var ux=dx/len, uy=dy/len, px=-uy, py=ux;
      function consider(x, y, heroPad, hardPad){
        chip.style.left=Math.round(x)+'px';
        chip.style.top=Math.round(y)+'px';
        if(!chipSpotLegal(chip, wrap)) return;
        if(chipHitsAny(chip, obstacles, hardPad) || chipHitsAny(chip, heroBits, heroPad) || chipHitsAny(chip, others, 3)) return;
        var score=Math.hypot(x-origin.x, y-origin.y)+Math.abs(x-(sx+ux*len*0.42))*0.15;
        if(score<bestScore){ bestScore=score; best={x:Math.round(x), y:Math.round(y)}; }
      }
      for(step=Math.max(10, len*0.12); step<=len*0.9; step+=2){
        for(side=0; side<=16; side+=4){
          var signs=side===0?[0]:[-1, 1];
          for(var si=0; si<signs.length; si++){
            consider(sx+ux*step+px*side*signs[si], sy+uy*step+py*side*signs[si], 8, 4);
          }
        }
      }
      if(best){
        chip.style.left=best.x+'px';
        chip.style.top=best.y+'px';
        moved=true;
      } else {
        chip.style.left=Math.round(origin.x)+'px';
        chip.style.top=Math.round(origin.y)+'px';
      }
    });
    if(!moved) break;
  }
  snapChipsToBetSpots(wrap);
}
function keepBettingCardsClear(wrap){
  var pot=$('potBox'), board=$('board'), hero=wrap && wrap.querySelector('.seat.hero');
  if(!wrap || !pot || !board || !hero || pot.classList.contains('result')) return;
  var guard=0;
  while(guard++<10){
    var cards=heroCardNodes(wrap);
    if(!cards.length) return;
    var potBox=pot.getBoundingClientRect();
    var cardTop=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
    if(cardTop>=potBox.bottom+6) return;
    var need=potBox.bottom+6-cardTop;
    var wrapBox=wrap.getBoundingClientRect();
    var boardBox=board.getBoundingClientRect();
    var topLimit=wrapBox.top+2;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate'), function(plate){
      var r=plate.getBoundingClientRect();
      if(r.height>1 && r.bottom<=boardBox.top+1) topLimit=Math.max(topLimit, r.bottom+3);
    });
    var room=Math.max(0, boardBox.top-topLimit);
    if(room>=1){
      var shift=Math.min(need, room);
      board.style.top=Math.round((parseFloat(board.style.top)||0)-shift)+'px';
      pot.style.top=Math.round((parseFloat(pot.style.top)||0)-shift)+'px';
      continue;
    }
    var plate=hero.querySelector('.plate');
    var slack=plate?Math.max(0, wrapBox.bottom-18-plate.getBoundingClientRect().bottom):0;
    if(slack>=1){
      hero.style.top=((parseFloat(hero.style.top)||0)+Math.min(need, slack))+'px';
      continue;
    }
    var hw=parseFloat(getComputedStyle(wrap).getPropertyValue('--hw'))||20;
    if(hw>14) wrap.style.setProperty('--hw', Math.max(14, Math.floor(hw-1))+'px');
    else return;
  }
}
function clearResultStack(wrap){
  var pot=$('potBox'), board=$('board'), hero=wrap && wrap.querySelector('.seat.hero');
  if(!wrap || !pot || !board || !hero || !pot.classList.contains('result')) return;
  var hole=hero.querySelector('.hole');
  if(hole) hole.style.transform='';
  var guard=0;
  while(guard++<16){
    var wrapBox=wrap.getBoundingClientRect();
    var topLimit=wrapBox.top+2;
    var boardMid=board.getBoundingClientRect().top+((board.offsetHeight||16)/2);
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate'), function(other){
      var r=other.getBoundingClientRect();
      if(r.height>1 && r.bottom<=boardMid && r.bottom>topLimit) topLimit=r.bottom+3;
    });
    var bw=parseFloat(getComputedStyle(wrap).getPropertyValue('--bw'))||18;
    var hw=parseFloat(getComputedStyle(wrap).getPropertyValue('--hw'))||20;
    if(pot.offsetHeight>36){
      pot.style.height='36px';
      pot.style.minHeight='36px';
      pot.style.maxHeight='36px';
    }
    var bh=board.offsetHeight||16, ph=Math.min(36, pot.offsetHeight||36);
    var boardTop=topLimit-wrapBox.top;
    board.style.left=Math.round(wrap.clientWidth/2)+'px';
    board.style.top=Math.round(boardTop+bh/2)+'px';
    pot.style.left=Math.round(wrap.clientWidth/2)+'px';
    pot.style.top=Math.round(boardTop+bh+5+ph/2)+'px';
    shrinkBannerOffPlates(wrap);
    fitResultBoxes();
    var cards=heroCardNodes(wrap);
    var plate=hero.querySelector('.plate');
    if(!cards.length || !plate) return;
    var potBottom=pot.getBoundingClientRect().bottom;
    var cardTop=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
    var cardH=Math.max.apply(null, cards.map(function(card){ return card.getBoundingClientRect().height; }));
    var plateBox=plate.getBoundingClientRect();
    var wantCardTop=potBottom+8;
    var wantPlateTop=wantCardTop+cardH+3;
    var plateH=plateBox.height;
    if(wantPlateTop+plateH>wrapBox.bottom-18){
      wantPlateTop=wrapBox.bottom-18-plateH;
      wantCardTop=Math.min(wantCardTop, wantPlateTop-3-cardH);
    }
    var heroShift=wantCardTop-cardTop;
    if(Math.abs(heroShift)>0.5) hero.style.top=((parseFloat(hero.style.top)||0)+heroShift)+'px';
    plateBox=plate.getBoundingClientRect();
    cardTop=Math.min.apply(null, heroCardNodes(wrap).map(function(card){ return card.getBoundingClientRect().top; }));
    potBottom=pot.getBoundingClientRect().bottom;
    if(cardTop>=potBottom+5 && plateBox.top>=cardTop+cardH+1 && plateBox.bottom<=wrapBox.bottom-17) {
      Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
        var other=seat.querySelector('.plate');
        if(!other) return;
        var r=other.getBoundingClientRect(), b=pot.getBoundingClientRect();
        if(!(r.left<b.right+4 && b.left<r.right+4 && r.top<b.bottom+4 && b.top<r.bottom+4)) return;
        var left=parseFloat(seat.style.left)||0;
        var dir=(r.left+r.right)/2 < (b.left+b.right)/2 ? -1 : 1;
        var next=left+dir*Math.ceil(Math.min(r.right, b.right)-Math.max(r.left, b.left)+6);
        var maxLeft=Math.max(2, wrap.clientWidth-(seat.offsetWidth||50)-2);
        if(next>=2 && next<=maxLeft) seat.style.left=Math.round(next)+'px';
      });
      separatePlates(wrap);
      shrinkBannerOffPlates(wrap);
      fitResultBoxes();
      return;
    }
    if(bw>11) wrap.style.setProperty('--bw', Math.max(11, Math.floor(bw-1))+'px');
    else if(hw>11) wrap.style.setProperty('--hw', Math.max(11, Math.floor(hw-1))+'px');
    else if(plateH>28){
      plate.style.minHeight='28px';
      plate.style.height='28px';
      plate.style.paddingTop='0px';
      plate.style.paddingBottom='0px';
    } else return;
  }
}
function placeHeroChipInGap(wrap){
  var chip=wrap && wrap.querySelector(':scope > .chip[data-seat="0"]');
  var pot=$('potBox');
  var cards=wrap?heroCardNodes(wrap):[];
  if(!chip || !pot || !cards.length) return;
  var cardTop=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
  var potBottom=pot.getBoundingClientRect().bottom;
  if(cardTop-potBottom < (chip.offsetHeight||14)+4) return;
  var wrapBox=wrap.getBoundingClientRect();
  var line=chipBetLine(chip, wrap);
  var felt=line.felt;
  var y=((potBottom+cardTop)/2)-wrapBox.top;
  var x=line.sx!=null ? line.sx+(felt.cx-line.sx)*(((y-line.sy)/((felt.cy-line.sy)||1))) : felt.cx;
  chip.style.left=Math.round(x)+'px';
  chip.style.top=Math.round(y)+'px';
}
function snapChipsToBetSpots(wrap){
  if(!wrap) return;
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(chip){
    if(chipSpotLegal(chip, wrap) && !chipHitsBoardOrPot(chip, 2)) return;
    var origin={x:parseFloat(chip.style.left)||felt.cx, y:parseFloat(chip.style.top)||felt.cy};
    var k=Number(chip.getAttribute('data-seat'));
    var seat=wrap.querySelectorAll('.seat')[k];
    var plate=seat && seat.querySelector('.plate');
    var pr=plate?plate.getBoundingClientRect():null;
    var sx=pr?pr.left-wrapBox.left+pr.width/2:felt.cx;
    var sy=pr?pr.top-wrapBox.top+pr.height/2:felt.cy;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var obstacles=[].slice.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .dbtn'));
    var best=null, bestScore=1e9, step, side;
    function consider(x, y, strict){
      chip.style.left=Math.round(x)+'px';
      chip.style.top=Math.round(y)+'px';
      if(!chipSpotLegal(chip, wrap)) return;
      if(chipHitsAny(chip, obstacles, 2) || chipHitsBoardOrPot(chip, 2) || chipHitsAny(chip, heroCardNodes(wrap), 4)) return;
      var score=Math.hypot(x-origin.x, y-origin.y)+(strict?0:40);
      if(score<bestScore){ bestScore=score; best={x:Math.round(x), y:Math.round(y)}; }
    }
    for(step=Math.max(8, len*0.06); step<=len*0.94; step+=2){
      for(side=0; side<=20; side+=4){
        var signs=side===0?[0]:[-1, 1];
        for(var si=0; si<signs.length; si++) consider(sx+ux*step+px*side*signs[si], sy+uy*step+py*side*signs[si], true);
      }
    }
    if(!best){
      for(step=Math.max(8, len*0.06); step<=len*0.94; step+=2){
        for(side=0; side<=20; side+=4){
          var loose=side===0?[0]:[-1, 1];
          for(var li=0; li<loose.length; li++) consider(sx+ux*step+px*side*loose[li], sy+uy*step+py*side*loose[li], false);
        }
      }
    }
    if(best){
      chip.style.left=best.x+'px';
      chip.style.top=best.y+'px';
    } else {
      chip.style.left=Math.round(origin.x)+'px';
      chip.style.top=Math.round(origin.y)+'px';
    }
  });
}
function unstickChips(wrap){
  if(!wrap) return;
  var felt=feltEllipse(wrap);
  var chips=[].slice.call(wrap.querySelectorAll(':scope > .chip'));
  chips.forEach(function(chip){
    var obstacles=[].slice.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .dbtn'));
    var others=chips.filter(function(other){ return other!==chip; });
    var guard=0;
    while(guard++<16 && (chipHitsAny(chip, obstacles, 2) || chipHitsAny(chip, others, 2))){
      var x=parseFloat(chip.style.left)||felt.cx;
      var y=parseFloat(chip.style.top)||felt.cy;
      if(!tryMoveChip(chip, wrap, x+(felt.cx-x)*0.18, y+(felt.cy-y)*0.18)) break;
    }
  });
}
function settleTable(wrap){
  if(!wrap) return;
  settleCenter(wrap);
  separatePlates(wrap);
  settleCenter(wrap);
  parkChips(wrap);
  clearHeroCardsFromPot(wrap);
  parkChips(wrap);
  clearDealerFromPlates(wrap);
  parkChips(wrap);
  clearChipsFromHeroCards(wrap);
  parkChips(wrap);
  if($('potBox') && $('potBox').classList.contains('result')){
    clearBannerFromPlates(wrap);
    separatePlates(wrap);
    settleCenter(wrap);
    separatePlates(wrap);
    clearHeroCardsFromPot(wrap);
    parkChips(wrap);
    clearDealerFromPlates(wrap);
    fitResultBoxes();
    settleCenter(wrap);
    separatePlates(wrap);
    settleCenter(wrap);
    parkChips(wrap);
    clearDealerFromPlates(wrap);
    fitResultBoxes();
    fitHeroHand(wrap);
  }
  clearChipsFromHeroCards(wrap);
  keepHeroCardsBelowBanner(wrap);
  clearDealerFromPlates(wrap);
  clearChipsFromHeroCards(wrap);
  clearChipsFromBoard(wrap);
  fitHeroHand(wrap);
  clearFinalCollisions(wrap);
  clearChipsFromBoard(wrap);
  reserveHeroBetGap(wrap);
  snapChipsToBetSpots(wrap);
  liftPlatesOffRail(wrap);
  easeSeatSpacing(wrap);
  reserveHeroBetGap(wrap);
  placeHeroChipInGap(wrap);
  snapChipsToBetSpots(wrap);
  keepBettingCardsClear(wrap);
  placeHeroChipInGap(wrap);
  clearResultStack(wrap);
  separateChipStacks(wrap);
  snapChipsToBetSpots(wrap);
  clearChipsFromHeroCards(wrap);
  clearDealerFromPlates(wrap);
  keepDealerNearButton(wrap);
  clearDealerFromPlates(wrap);
  liftHeroOffRail(wrap);
  unclipHeroPlate(wrap);
  keepDealerOnFelt(wrap);
  fitHeroHand(wrap);
}
function heroCardNodes(wrap){
  return [].slice.call(wrap.querySelectorAll('.seat.hero .hole .card')).filter(function(card){
    return card.getBoundingClientRect().height>1;
  });
}
function boxesClash(a, b, pad){
  pad=pad||0;
  return a.width>1 && a.height>1 && b.width>1 && b.height>1 && a.left<b.right+pad && b.left<a.right+pad && a.top<b.bottom+pad && b.top<a.bottom+pad;
}
function heroCardsCrowded(wrap, pad){
  var cards=heroCardNodes(wrap);
  var pot=$('potBox'), board=$('board');
  var i, j, cr;
  for(i=0;i<cards.length;i++){
    cr=cards[i].getBoundingClientRect();
    if(pot && boxesClash(cr, pot.getBoundingClientRect(), pad)) return true;
    if(board && board.querySelector('.card, .slot') && boxesClash(cr, board.getBoundingClientRect(), pad)) return true;
    var plates=wrap.querySelectorAll('.seat:not(.hero) .plate, .seat:not(.hero) .tag');
    for(j=0;j<plates.length;j++){
      if(plates[j].classList.contains('tag') && !plates[j].textContent.trim()) continue;
      if(boxesClash(cr, plates[j].getBoundingClientRect(), pad)) return true;
    }
  }
  return false;
}
function moveSeatAwayFromHeroCards(wrap){
  var cards=heroCardNodes(wrap);
  if(!cards.length) return;
  var hero=wrap.querySelector('.seat.hero');
  var heroBox=hero.getBoundingClientRect();
  var hx=(heroBox.left+heroBox.right)/2;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
    var plate=seat.querySelector('.plate');
    if(!plate) return;
    var guard=0;
    while(guard++<16){
      var pr=plate.getBoundingClientRect();
      var tag=seat.querySelector('.tag');
      var hit=cards.some(function(card){ return boxesClash(card.getBoundingClientRect(), pr, 3); });
      if(!hit && tag && tag.textContent.trim()) hit=cards.some(function(card){ return boxesClash(card.getBoundingClientRect(), tag.getBoundingClientRect(), 2); });
      if(!hit) return;
      var left=parseFloat(seat.style.left)||0;
      var top=parseFloat(seat.style.top)||0;
      var dir=((pr.left+pr.right)/2<hx)?-1:1;
      var next=left+dir*4;
      var maxLeft=Math.max(2, wrap.clientWidth-(seat.offsetWidth||plate.offsetWidth||50)-2);
      if(next>=2 && next<=maxLeft) seat.style.left=Math.round(next)+'px';
      else if(top>2) seat.style.top=Math.round(Math.max(2, top-3))+'px';
      else return;
    }
  });
}
function fitShowdownStack(wrap){
  if(!wrap || !$('potBox') || !$('potBox').classList.contains('result')) return;
  var board=$('board'), pot=$('potBox'), hero=wrap.querySelector('.seat.hero');
  var cards=heroCardNodes(wrap);
  if(!board || !pot || !hero || !cards.length) return;
  var guard=0;
  while(guard++<10){
    var wrapBox=wrap.getBoundingClientRect();
    var topLimit=2;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate, .seat:not(.hero) .hole .card'), function(bit){
      var r=bit.getBoundingClientRect();
      if(r.width<1 || r.height<1) return;
      if((r.top+r.bottom)/2 < wrapBox.top+wrap.clientHeight*0.45) topLimit=Math.max(topLimit, r.bottom-wrapBox.top+3);
    });
    var plate=hero.querySelector('.plate');
    var plateH=plate?plate.getBoundingClientRect().height:36;
    var cardH=0;
    cards.forEach(function(card){ cardH=Math.max(cardH, card.getBoundingClientRect().height); });
    var bh=board.offsetHeight||18, ph=pot.offsetHeight||44;
    var room=wrap.clientHeight-2-topLimit;
    var cardTopNow=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
    var gapNow=cardTopNow-pot.getBoundingClientRect().bottom;
    if(gapNow>=6 && pot.getBoundingClientRect().top>=board.getBoundingClientRect().bottom+3 && board.getBoundingClientRect().top>=wrapBox.top+topLimit-1) break;
    if(bh+4+ph+4+cardH+2+plateH<=room){
      var boardTop=topLimit;
      board.style.left=Math.round(wrap.clientWidth/2)+'px';
      board.style.top=Math.round(boardTop+bh/2)+'px';
      pot.style.left=Math.round(wrap.clientWidth/2)+'px';
      pot.style.top=Math.round(boardTop+bh+4+ph/2)+'px';
      var potBottom=pot.getBoundingClientRect().bottom;
      var cardTop=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
      if(cardTop<potBottom+6) hero.style.top=Math.round((parseFloat(hero.style.top)||0)+(potBottom+6-cardTop))+'px';
      if(plate){
        var plateBottom=plate.getBoundingClientRect().bottom;
        if(plateBottom>wrapBox.bottom-19) hero.style.top=Math.round((parseFloat(hero.style.top)||0)-(plateBottom-wrapBox.bottom+19))+'px';
      }
      cardTop=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
      if(cardTop>=pot.getBoundingClientRect().bottom+6) break;
    }
    var bw=parseFloat(getComputedStyle(wrap).getPropertyValue('--bw'))||16;
    var hw=parseFloat(getComputedStyle(wrap).getPropertyValue('--hw'))||20;
    if(hw>12) wrap.style.setProperty('--hw', Math.max(12, Math.floor(hw-1))+'px');
    else if(bw>12) wrap.style.setProperty('--bw', Math.max(12, Math.floor(bw-1))+'px');
    else break;
  }
  keepHeroCardsBelowBanner(wrap);
  clearBannerFromPlates(wrap);
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
    var plate=seat.querySelector('.plate');
    if(!plate) return;
    var guard=0;
    while(guard++<8){
      var r=plate.getBoundingClientRect(), pr=pot.getBoundingClientRect();
      var dx=Math.max(0, Math.max(r.left, pr.left)-Math.min(r.right, pr.right));
      var dy=Math.max(0, Math.max(r.top, pr.top)-Math.min(r.bottom, pr.bottom));
      var overlap=r.left<pr.right && pr.left<r.right && r.top<pr.bottom && pr.top<r.bottom;
      if(!overlap && Math.hypot(dx, dy)>=8) return;
      var left=parseFloat(seat.style.left)||0;
      var dir=(r.left+r.right)/2 < (pr.left+pr.right)/2 ? -4 : 4;
      var next=left+dir;
      if(next<2 || next>wrap.clientWidth-(seat.offsetWidth||50)-2) return;
      seat.style.left=Math.round(next)+'px';
    }
  });
}
function clearFinalCollisions(wrap){
  if(!wrap) return;
  var pass=0;
  while(pass++<4){
    moveSeatAwayFromHeroCards(wrap);
    if($('potBox') && $('potBox').classList.contains('result')) fitShowdownStack(wrap);
    else {
      keepHeroCardsBelowBanner(wrap);
      clearHeroCardsFromPot(wrap);
    }
    if(heroCardsCrowded(wrap, 2)){
      var hw=parseFloat(getComputedStyle(wrap).getPropertyValue('--hw'))||20;
      if(hw>14) wrap.style.setProperty('--hw', Math.max(14, Math.floor(hw-1))+'px');
    }
    clearDealerFromPlates(wrap);
    parkChips(wrap);
    clearChipsFromHeroCards(wrap);
    clearDealerFromPlates(wrap);
    if(!heroCardsCrowded(wrap, 2)) break;
  }
  moveSeatAwayFromHeroCards(wrap);
  if($('potBox') && $('potBox').classList.contains('result')){
    fitShowdownStack(wrap);
    clearBannerFromPlates(wrap);
    separatePlates(wrap);
    shrinkBannerOffPlates(wrap);
    separatePlates(wrap);
    shrinkBannerOffPlates(wrap);
    keepHeroCardsBelowBanner(wrap);
  } else keepHeroCardsBelowBanner(wrap);
  clearDealerFromPlates(wrap);
  parkChips(wrap);
  clearChipsFromHeroCards(wrap);
  pushChipsOffHeroCards(wrap);
  clearChipPlateGaps(wrap);
  clearChipsFromBoard(wrap);
  reserveHeroBetGap(wrap);
  snapChipsToBetSpots(wrap);
  liftPlatesOffRail(wrap);
  easeSeatSpacing(wrap);
  reserveHeroBetGap(wrap);
  snapChipsToBetSpots(wrap);
  keepBettingCardsClear(wrap);
  placeHeroChipInGap(wrap);
  clearResultStack(wrap);
  separateChipStacks(wrap);
  snapChipsToBetSpots(wrap);
  clearChipsFromHeroCards(wrap);
  clearDealerFromPlates(wrap);
  keepDealerNearButton(wrap);
  clearDealerFromPlates(wrap);
  liftHeroOffRail(wrap);
  unclipHeroPlate(wrap);
  keepDealerOnFelt(wrap);
}
function reserveHeroBetGap(wrap){
  var hero=wrap && wrap.querySelector('.seat.hero');
  var pot=$('potBox'), board=$('board');
  var chip=wrap && wrap.querySelector(':scope > .chip[data-seat="0"]');
  if(!wrap || !hero || !pot || !board || !chip) return;
  var need=Math.max(20, (chip.offsetHeight||16)+6);
  var guard=0;
  while(guard++<16){
    var cards=heroCardNodes(wrap);
    if(!cards.length) return;
    var cardTop=Math.min.apply(null, cards.map(function(card){ return card.getBoundingClientRect().top; }));
    var potBox=pot.getBoundingClientRect();
    if(cardTop-potBox.bottom>=need) return;
    var deficit=need-(cardTop-potBox.bottom);
    var wrapBox=wrap.getBoundingClientRect();
    var topLimit=wrapBox.top+3;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate'), function(plate){
      var r=plate.getBoundingClientRect();
      if(r.height>1 && (r.top+r.bottom)/2<wrapBox.top+wrap.clientHeight*0.42) topLimit=Math.max(topLimit, r.bottom+3);
    });
    var boardBox=board.getBoundingClientRect();
    var room=Math.max(0, boardBox.top-topLimit);
    if(room>=1){
      var shift=Math.max(1, Math.min(deficit, room, 8));
      board.style.top=Math.round((parseFloat(board.style.top)||0)-shift)+'px';
      pot.style.top=Math.round((parseFloat(pot.style.top)||0)-shift)+'px';
      continue;
    }
    var hw=parseFloat(getComputedStyle(wrap).getPropertyValue('--hw'))||20;
    if(hw>15){
      wrap.style.setProperty('--hw', Math.max(15, Math.floor(hw-1))+'px');
      continue;
    }
    var bw=parseFloat(getComputedStyle(wrap).getPropertyValue('--bw'))||18;
    if(bw>16){
      wrap.style.setProperty('--bw', Math.max(16, Math.floor(bw-1))+'px');
      var bh=board.offsetHeight||18;
      var boardTop=Math.max(topLimit-wrapBox.top, (parseFloat(board.style.top)||0)-bh/2-1);
      board.style.top=Math.round(boardTop+bh/2)+'px';
      pot.style.top=Math.round(boardTop+bh+4+(pot.offsetHeight||28)/2)+'px';
      continue;
    }
    return;
  }
}
function liftHeroOffRail(wrap){
  if(!wrap) return;
  var hero=wrap.querySelector('.seat.hero');
  if(!hero) return;
  var plate=hero.querySelector('.plate')||hero;
  var limit=wrap.getBoundingClientRect().bottom-22;
  var r=plate.getBoundingClientRect();
  if(r.height>1 && r.bottom>limit) hero.style.top=((parseFloat(hero.style.top)||0)-(r.bottom-limit))+'px';
}
function unclipHeroPlate(wrap){
  if(!wrap || !wrap.classList.contains('showdown')) return;
  var plate=wrap.querySelector('.seat.hero .plate');
  if(!plate) return;
  if(plate.scrollHeight>plate.clientHeight+1 || (plate.getBoundingClientRect().height||0)<36){
    plate.style.height='auto';
    plate.style.minHeight=Math.max(40, plate.scrollHeight)+'px';
    plate.style.paddingTop='';
    plate.style.paddingBottom='';
  }
  liftHeroOffRail(wrap);
}
function liftPlatesOffRail(wrap){
  if(!wrap) return;
  var limit=wrap.getBoundingClientRect().bottom-19;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat'), function(seat){
    var plate=seat.querySelector('.plate')||seat;
    var r=plate.getBoundingClientRect();
    if(r.height>1 && r.bottom>limit) seat.style.top=((parseFloat(seat.style.top)||0)-(r.bottom-limit))+'px';
  });
}
function easeSeatSpacing(wrap){
  if(!wrap) return;
  var seats=[].slice.call(wrap.querySelectorAll('.seat'));
  if(seats.length<3) return;
  var guard=0;
  while(guard++<16){
    var box=wrap.getBoundingClientRect();
    var cx=box.left+box.width/2, cy=box.top+box.height/2;
    var pts=seats.map(function(seat){
      var plate=seat.querySelector('.plate')||seat;
      var r=plate.getBoundingClientRect();
      return {seat:seat, x:(r.left+r.right)/2, y:(r.top+r.bottom)/2};
    }).sort(function(a, b){ return Math.atan2(a.y-cy, a.x-cx)-Math.atan2(b.y-cy, b.x-cx); });
    var gaps=[], i, maxI=0;
    for(i=0;i<pts.length;i++){
      var n=pts[(i+1)%pts.length];
      gaps.push(Math.hypot(n.x-pts[i].x, n.y-pts[i].y));
      if(gaps[i]>gaps[maxI]) maxI=i;
    }
    var minGap=Math.min.apply(null, gaps), maxGap=gaps[maxI];
    if(!(minGap>0) || maxGap<=minGap*1.55) return;
    var a=pts[maxI], b=pts[(maxI+1)%pts.length];
    var dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx, dy)||1;
    var aLeft=parseFloat(a.seat.style.left)||0, bLeft=parseFloat(b.seat.style.left)||0;
    a.seat.style.left=Math.round(aLeft+dx/len*2)+'px';
    b.seat.style.left=Math.round(bLeft-dx/len*2)+'px';
  }
}
function chipHitsBoardOrPot(chip, pad){
  var board=$('board'), pot=$('potBox'), nodes=[];
  if(board) nodes.push(board);
  if(pot) nodes.push(pot);
  return chipHitsAny(chip, nodes, pad==null?4:pad);
}
function pushChipsOffHeroCards(wrap){
  var cards=heroCardNodes(wrap);
  if(!wrap || !cards.length) return;
  var felt=feltEllipse(wrap);
  var pot=$('potBox');
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip){
    var guard=0;
    while(guard++<18 && (chipHitsAny(chip, cards, 10) || (pot && chipHitsAny(chip, [pot], 4)))){
      var x=parseFloat(chip.style.left)||felt.cx;
      var y=parseFloat(chip.style.top)||felt.cy;
      var dx=felt.cx-x, dy=felt.cy-y, len=Math.hypot(dx, dy)||1;
      var nx=x+dx/len*3, ny=y+dy/len*3;
      if(!tryMoveChip(chip, wrap, nx, ny) || chipHitsBoardOrPot(chip, 4)){
        chip.style.left=Math.round(x)+'px';
        chip.style.top=Math.round(y)+'px';
        break;
      }
    }
  });
}
function clearChipsFromBoard(wrap){
  if(!wrap) return;
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var chips=[].slice.call(wrap.querySelectorAll(':scope > .chip'));
  chips.forEach(function(chip){
    if(!chipHitsBoardOrPot(chip, 4) && !chipHitsAny(chip, heroCardNodes(wrap), 8)) return;
    var origin={x:parseFloat(chip.style.left)||felt.cx, y:parseFloat(chip.style.top)||felt.cy};
    var obstacles=[].slice.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board, #potBox, :scope > .dbtn'));
    var others=chips.filter(function(other){ return other!==chip; });
    var k=Number(chip.getAttribute('data-seat'));
    var seat=wrap.querySelectorAll('.seat')[k];
    var plate=seat && seat.querySelector('.plate');
    var pr=plate?plate.getBoundingClientRect():null;
    var sx=pr?pr.left-wrapBox.left+pr.width/2:origin.x;
    var sy=pr?pr.top-wrapBox.top+pr.height/2:origin.y;
    var best=null, bestScore=1e9, step, side;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    function consider(x, y){
      chip.style.left=Math.round(x)+'px';
      chip.style.top=Math.round(y)+'px';
      if(!chipSpotLegal(chip, wrap)) return;
      if(chipHitsAny(chip, obstacles, 4) || chipHitsAny(chip, heroCardNodes(wrap), 8) || chipHitsAny(chip, others, 3)) return;
      var score=Math.hypot(x-origin.x, y-origin.y);
      if(score<bestScore){ bestScore=score; best={x:Math.round(x), y:Math.round(y)}; }
    }
    for(step=Math.max(10, len*0.1); step<=len*0.9; step+=2){
      for(side=0; side<=16; side+=4){
        var signs=side===0?[0]:[-1, 1];
        for(var si=0; si<signs.length; si++) consider(sx+ux*step+px*side*signs[si], sy+uy*step+py*side*signs[si]);
      }
    }
    if(best){
      chip.style.left=best.x+'px';
      chip.style.top=best.y+'px';
    } else {
      chip.style.left=Math.round(origin.x)+'px';
      chip.style.top=Math.round(origin.y)+'px';
    }
  });
}
function keepHeroCardsBelowBanner(wrap){
  var pot=$('potBox'), board=$('board'), hero=wrap && wrap.querySelector('.seat.hero');
  if(!wrap || !pot || !hero) return;
  var cards=[].slice.call(hero.querySelectorAll('.hole .card')).filter(function(card){ return card.getBoundingClientRect().height>1; });
  if(!cards.length) return;
  var guard=0;
  while(guard++<12){
    var potBox=pot.getBoundingClientRect();
    var cardTop=Infinity;
    cards.forEach(function(card){
      var r=card.getBoundingClientRect();
      if(r.height>1) cardTop=Math.min(cardTop, r.top);
    });
    if(!isFinite(cardTop) || cardTop>=potBox.bottom+6) return;
    var need=potBox.bottom+6-cardTop;
    var plate=hero.querySelector('.plate');
    var wrapBox=wrap.getBoundingClientRect();
    var plateBottom=plate?plate.getBoundingClientRect().bottom:wrapBox.bottom;
    var slack=Math.max(0, wrapBox.bottom-19-plateBottom);
    if(slack>0){
      hero.style.top=((parseFloat(hero.style.top)||0)+Math.min(need, slack))+'px';
      continue;
    }
    var topLimit=wrapBox.top+2;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate'), function(other){
      var r=other.getBoundingClientRect();
      if(r.height>1 && (r.top+r.bottom)/2<wrapBox.top+wrap.clientHeight*0.46) topLimit=Math.max(topLimit, r.bottom+3);
    });
    var boardBox=board?board.getBoundingClientRect():null;
    var room=boardBox?Math.max(0, boardBox.top-topLimit):0;
    if(room<=0) return;
    var shift=Math.min(need, room);
    pot.style.top=Math.round((parseFloat(pot.style.top)||0)-shift)+'px';
    if(board) board.style.top=Math.round((parseFloat(board.style.top)||0)-shift)+'px';
  }
}
function clearChipsFromHeroCards(wrap){
  if(!wrap) return;
  var cards=[].slice.call(wrap.querySelectorAll('.seat.hero .hole .card')).filter(function(card){ return card.getBoundingClientRect().height>1; });
  if(!cards.length) return;
  var felt=feltEllipse(wrap);
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip){
    var guard=0;
    while(guard++<16 && chipHitsAny(chip, cards, 10)){
      var cr=chip.getBoundingClientRect();
      var cx=(cr.left+cr.right)/2, cy=(cr.top+cr.bottom)/2;
      var nearest=cards[0].getBoundingClientRect(), best=1e9;
      cards.forEach(function(card){
        var r=card.getBoundingClientRect();
        var d=Math.hypot((r.left+r.right)/2-cx, (r.top+r.bottom)/2-cy);
        if(d<best){ best=d; nearest=r; }
      });
      var dx=cx-(nearest.left+nearest.right)/2, dy=cy-(nearest.top+nearest.bottom)/2;
      if(Math.abs(dx)<2) dx=cx<felt.cx?-1:1;
      var len=Math.hypot(dx, dy)||1;
      var x=parseFloat(chip.style.left)||0, y=parseFloat(chip.style.top)||0;
      if(!tryMoveChip(chip, wrap, x+dx/len*5, y+dy/len*3) || chipHitsBoardOrPot(chip, 4)){
        chip.style.left=Math.round(x)+'px';
        chip.style.top=Math.round(y)+'px';
        break;
      }
    }
  });
}
function fitHeroHand(wrap){
  var hand=wrap && wrap.querySelector('.seat.hero .hero-hand');
  if(!hand || !hand.textContent) return;
  hand.style.fontSize='';
  var size=parseFloat(getComputedStyle(hand).fontSize)||11;
  var guard=0;
  while(guard++<8 && hand.scrollWidth>hand.clientWidth+1 && size>8){
    size-=0.5;
    hand.style.fontSize=size+'px';
  }
}
function clearChipsFromSeats(wrap){
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var seats=[].slice.call(wrap.querySelectorAll('.seat'));
  var obstacles=[].slice.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #board .card, #board .slot, #potBox'));
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip){
    var others=[].slice.call(wrap.querySelectorAll(':scope > .chip')).filter(function(other){ return other!==chip; });
    if(!chipHitsAny(chip, obstacles) && !chipHitsAny(chip, others)) return;
    var k=Number(chip.getAttribute('data-seat'));
    var seat=seats[k];
    var plate=seat && seat.querySelector('.plate');
    var pr=plate?plate.getBoundingClientRect():null;
    var sx=pr?pr.left-wrapBox.left+pr.width/2:felt.cx;
    var sy=pr?pr.top-wrapBox.top+pr.height/2:felt.cy;
    var dx=felt.cx-sx, dy=felt.cy-sy, len=Math.hypot(dx, dy)||1;
    var ux=dx/len, uy=dy/len, px=-uy, py=ux;
    var start=Math.max(10, Math.hypot((parseFloat(chip.style.left)||sx)-sx, (parseFloat(chip.style.top)||sy)-sy));
    var along, side, tx, ty, best=null;
    for(along=start; along<=len-8; along+=2){
      for(side=0; side<=12; side+=4){
        var signs=side===0?[0]:[-1, 1];
        for(var si=0; si<signs.length; si++){
          tx=sx+ux*along+px*side*signs[si];
          ty=sy+uy*along+py*side*signs[si];
          chip.style.left=Math.round(tx)+'px';
          chip.style.top=Math.round(ty)+'px';
          if(!chipHitsAny(chip, obstacles) && !chipHitsAny(chip, others)){
            best={x:tx, y:ty};
            break;
          }
        }
        if(best) break;
      }
      if(best) break;
    }
    if(best){
      chip.style.left=Math.round(best.x)+'px';
      chip.style.top=Math.round(best.y)+'px';
    }
  });
}
function separateChipStacks(wrap){
  var chips=[].slice.call(wrap.querySelectorAll(':scope > .chip'));
  var guard=0, i, j;
  while(guard++<24){
    var moved=false;
    for(i=0;i<chips.length;i++) for(j=i+1;j<chips.length;j++){
      var a=chips[i].getBoundingClientRect(), b=chips[j].getBoundingClientRect();
      if(!(a.left<b.right+3 && b.left<a.right+3 && a.top<b.bottom+3 && b.top<a.bottom+3)) continue;
      moved=true;
      var ax=parseFloat(chips[i].style.left)||0, ay=parseFloat(chips[i].style.top)||0;
      var bx=parseFloat(chips[j].style.left)||0, by=parseFloat(chips[j].style.top)||0;
      var dx=bx-ax, dy=by-ay, len=Math.hypot(dx, dy);
      if(len<1){ dx=1; dy=0; len=1; }
      var need=Math.max(a.width, b.width)/2+Math.max(a.height, b.height)/2+4;
      var push=Math.max(6, (need-len)/2+1);
      chips[i].style.left=Math.round(ax-dx/len*push)+'px';
      chips[i].style.top=Math.round(ay-dy/len*push)+'px';
      chips[j].style.left=Math.round(bx+dx/len*push)+'px';
      chips[j].style.top=Math.round(by+dy/len*push)+'px';
    }
    if(!moved) break;
  }
}
function separatePlates(wrap){
  var seats=Array.prototype.slice.call(wrap.querySelectorAll('.seat'));
  var W=wrap.clientWidth, H=wrap.clientHeight;
  var guard=0, a, b;
  function place(seat, left, top){
    var plate=seat.querySelector('.plate');
    var w=(plate&&plate.offsetWidth)||seat.offsetWidth||50;
    var h=(plate&&plate.offsetHeight)||40;
    left=Math.min(Math.max(2, left), Math.max(2, W-w-2));
    top=Math.min(Math.max(2, top), Math.max(2, H-h-19));
    seat.style.left=left+'px';
    seat.style.top=top+'px';
  }
  while(guard++<24){
    var moved=false;
    for(a=0;a<seats.length;a++) for(b=a+1;b<seats.length;b++){
      var pa=seats[a].querySelector('.plate'), pb=seats[b].querySelector('.plate');
      if(!pa||!pb) continue;
      var ra=pa.getBoundingClientRect(), rb=pb.getBoundingClientRect();
      if(!(ra.left<rb.right+2 && rb.left<ra.right+2 && ra.top<rb.bottom+2 && rb.top<ra.bottom+2)) continue;
      var move=a===0?seats[b]:(b===0?seats[a]:((parseFloat(seats[a].style.left)||0)<(parseFloat(seats[b].style.left)||0)?seats[a]:seats[b]));
      var stay=move===seats[a]?seats[b]:seats[a];
      var mine=move.querySelector('.plate').getBoundingClientRect();
      var other=stay.querySelector('.plate').getBoundingClientRect();
      var left=parseFloat(move.style.left)||0, top=parseFloat(move.style.top)||0;
      var mcx=(mine.left+mine.right)/2, mcy=(mine.top+mine.bottom)/2;
      var ocx=(other.left+other.right)/2, ocy=(other.top+other.bottom)/2;
      var overlapX=Math.max(0, Math.min(mine.right, other.right)-Math.max(mine.left, other.left));
      var overlapY=Math.max(0, Math.min(mine.bottom, other.bottom)-Math.max(mine.top, other.top));
      if(overlapX<=overlapY){
        var dirX=mcx<ocx?-1:1;
        var roomX=dirX<0?left-2:(W-(move.querySelector('.plate').offsetWidth||50)-2-left);
        if(roomX>=overlapX+3) place(move, left+dirX*(overlapX+3), top);
        else place(move, left, top+(mcy<ocy?-1:1)*(overlapY+3));
      } else {
        var dirY=mcy<ocy?-1:1;
        place(move, left, top+dirY*(overlapY+3));
      }
      moved=true;
    }
    if(!moved) break;
  }
  var hero=seats[0] && seats[0].querySelector('.plate');
  if(!hero) return;
  var guardHero=0;
  while(guardHero++<8){
    var hp=hero.getBoundingClientRect(), shifted=false;
    for(a=1;a<seats.length;a++){
      var plate=seats[a].querySelector('.plate');
      if(!plate) continue;
      var rp=plate.getBoundingClientRect();
      if(!(hp.left<rp.right+2 && rp.left<hp.right+2 && hp.top<rp.bottom+2 && rp.top<hp.bottom+2)) continue;
      var left=parseFloat(seats[a].style.left)||0;
      left += (rp.left+rp.right)/2 < (hp.left+hp.right)/2 ? -6 : 6;
      place(seats[a], left, parseFloat(seats[a].style.top)||0);
      shifted=true;
    }
    if(!shifted) break;
  }
}
function clearHeroCardHits(wrap){
  var cards=[].slice.call(wrap.querySelectorAll('.seat.hero .hole .card'));
  if(!cards.length) return;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
    var plate=seat.querySelector('.plate');
    if(!plate) return;
    var guard=0;
    while(guard++<10){
      var pr=plate.getBoundingClientRect(), hit=false;
      cards.forEach(function(card){
        var cr=card.getBoundingClientRect();
        if(cr.width>1 && pr.left<cr.right+2 && cr.left<pr.right+2 && pr.top<cr.bottom+2 && cr.top<pr.bottom+2) hit=true;
      });
      if(!hit) return;
      var left=parseFloat(seat.style.left)||0;
      var hero=wrap.querySelector('.seat.hero .plate').getBoundingClientRect();
      left+= (pr.left+pr.right)/2 < (hero.left+hero.right)/2 ? -5 : 5;
      seat.style.left=Math.max(2, left)+'px';
    }
  });
}
function shrinkBannerOffPlates(wrap){
  var pot=$('potBox');
  if(!wrap || !pot || !pot.classList.contains('result')) return;
  var band=pot.getBoundingClientRect();
  var leftLimit=6, rightLimit=wrap.clientWidth-6;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate, .seat:not(.hero) .hole .card'), function(bit){
    var r=bit.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    if(r.bottom<band.top-2 || r.top>band.bottom+2) return;
    var mid=(r.left+r.right)/2;
    if(mid < (band.left+band.right)/2) leftLimit=Math.max(leftLimit, r.right+8);
    else rightLimit=Math.min(rightLimit, r.left-8);
  });
  var mid=wrap.clientWidth/2;
  var half=Math.min(mid-leftLimit, rightLimit-mid);
  var room=Math.floor(half*2);
  if(room>=108 && (pot.offsetWidth>room+1 || band.left<mid-room/2-1 || band.right>mid+room/2+1)){
    pot.style.width=room+'px';
    pot.style.maxWidth=room+'px';
    pot.style.left=Math.round(mid)+'px';
    fitResultBoxes();
  }
}
function clearBannerFromPlates(wrap){
  var pot=$('potBox');
  if(!pot || !pot.classList.contains('result')) return;
  shrinkBannerOffPlates(wrap);
  var guard=0;
  while(guard++<16){
    var pr=pot.getBoundingClientRect(), hit=false;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero)'), function(seat){
      var plate=seat.querySelector('.plate');
      if(!plate) return;
      var r=plate.getBoundingClientRect();
      Array.prototype.forEach.call(seat.querySelectorAll('.hole .card'), function(card){
        var cr=card.getBoundingClientRect();
        if(cr.width<1||cr.height<1) return;
        r={left:Math.min(r.left, cr.left), right:Math.max(r.right, cr.right), top:Math.min(r.top, cr.top), bottom:Math.max(r.bottom, cr.bottom)};
      });
      if(!(r.left<pr.right+8 && pr.left<r.right+8 && r.top<pr.bottom+8 && pr.top<r.bottom+8)) return;
      hit=true;
      var left=parseFloat(seat.style.left)||0;
      var top=parseFloat(seat.style.top)||0;
      var shift=(r.left+r.right)/2 < (pr.left+pr.right)/2 ? -8 : 8;
      var next=left+shift;
      if(next>=2 && next<=wrap.clientWidth-(plate.offsetWidth||50)-2) seat.style.left=next+'px';
      else seat.style.top=Math.max(2, top+((r.top+r.bottom)/2 < (pr.top+pr.bottom)/2 ? -6 : 6))+'px';
    });
    if(!hit) break;
  }
  var band=pot.getBoundingClientRect();
  var leftLimit=6, rightLimit=wrap.clientWidth-6;
  Array.prototype.forEach.call(wrap.querySelectorAll('.seat:not(.hero) .plate, .seat:not(.hero) .hole .card'), function(bit){
    var r=bit.getBoundingClientRect();
    if(r.width<1 || r.height<1) return;
    if(r.bottom<band.top-2 || r.top>band.bottom+2) return;
    var mid=(r.left+r.right)/2;
    if(mid < (band.left+band.right)/2) leftLimit=Math.max(leftLimit, r.right+8);
    else rightLimit=Math.min(rightLimit, r.left-8);
  });
  var room=rightLimit-leftLimit;
  if(room>=108 && pot.offsetWidth>room){
    pot.style.width=Math.round(room)+'px';
    pot.style.maxWidth=Math.round(room)+'px';
    pot.style.left=Math.round(leftLimit+room/2)+'px';
  }
  var hero=wrap.querySelector('.seat.hero .plate');
  if(hero){
    var hr=hero.getBoundingClientRect(), pr=pot.getBoundingClientRect();
    if(pr.bottom>hr.top-3){
      var top=parseFloat(pot.style.top)||pr.top;
      pot.style.top=Math.round(top-(pr.bottom-hr.top+4))+'px';
    }
  }
  var board=$('board');
  if(board){
    var br=board.getBoundingClientRect(), pr2=pot.getBoundingClientRect();
    if(br.bottom>pr2.top-3){
      var boardTop=parseFloat(board.style.top)||br.top;
      board.style.top=Math.round(boardTop-(br.bottom-pr2.top+4))+'px';
    }
  }
  fitResultBoxes();
}
function clearChipsFromPot(wrap){
  var pot=$('potBox');
  if(!pot) return;
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip'), function(chip){
    var guard=0;
    while(guard++<10){
      var cr=chip.getBoundingClientRect(), pr=pot.getBoundingClientRect();
      if(!(cr.left<pr.right+2 && pr.left<cr.right+2 && cr.top<pr.bottom+2 && pr.top<cr.bottom+2)) return;
      var x=parseFloat(chip.style.left)||0, y=parseFloat(chip.style.top)||0;
      var obstacles=[].slice.call(wrap.querySelectorAll('.seat .plate, .seat .tag, .seat .hole .card, #potBox'));
      var rad, ang, tx, ty, placed=false;
      for(rad=3; rad<=22 && !placed; rad+=3){
        for(ang=0; ang<12; ang++){
          tx=x+Math.cos(ang*Math.PI/6)*rad;
          ty=y+Math.sin(ang*Math.PI/6)*rad;
          chip.style.left=Math.round(tx)+'px';
          chip.style.top=Math.round(ty)+'px';
          if(!chipHitsAny(chip, obstacles)){ placed=true; break; }
        }
      }
      if(!placed){
        chip.style.left=Math.round(x)+'px';
        chip.style.top=Math.round(y-4)+'px';
      }
    }
  });
}
function clearShowdownCards(wrap){
  if(!wrap||!wrap.classList.contains('showdown')) return;
  var felt=feltEllipse(wrap);
  var wrapBox=wrap.getBoundingClientRect();
  var seats=Array.prototype.slice.call(wrap.querySelectorAll('.seat'));
  var pot=$('potBox');
  seats.forEach(function(seat){
    var hole=seat.querySelector('.hole.shown, .hole.hero-cards');
    if(!hole||!hole.querySelector('.card')) return;
    if(hole.parentNode && hole.parentNode.classList.contains('plate')) return;
    var plate=seat.querySelector('.plate');
    hole.style.transform='';
    hole.style.left='';
    hole.style.top='';
    hole.style.bottom='';
    function holeHits(){
      var hr=hole.getBoundingClientRect();
      if(hr.left<wrapBox.left+1 || hr.top<wrapBox.top+1 || hr.right>wrapBox.right-1 || hr.bottom>wrapBox.bottom-1) return true;
      var blocked=false;
      seats.forEach(function(other){
        if(blocked) return;
        var bits=other.querySelectorAll(other===seat?'.plate, .tag':'.plate, .hole, .tag');
        Array.prototype.forEach.call(bits, function(bit){
          if(blocked) return;
          var br=bit.getBoundingClientRect();
          if(br.width<1||br.height<1) return;
          if(hr.left<br.right-1 && br.left<hr.right-1 && hr.top<br.bottom-1 && br.top<hr.bottom-1) blocked=true;
        });
      });
      if(!blocked && pot){
        var pr=pot.getBoundingClientRect();
        if(hr.left<pr.right-1 && pr.left<hr.right-1 && hr.top<pr.bottom-1 && pr.top<hr.bottom-1) blocked=true;
      }
      var board=$('board');
      if(!blocked && board){
        var bd=board.getBoundingClientRect();
        if(hr.left<bd.right+1 && bd.left<hr.right+1 && hr.top<bd.bottom+1 && bd.top<hr.bottom+1) blocked=true;
      }
      return blocked;
    }
    if(plate && hole.classList.contains('shown')){
      var pb=plate.getBoundingClientRect();
      var pcx=pb.left+pb.width/2-wrapBox.left, pcy=pb.top+pb.height/2-wrapBox.top;
      var hw=hole.offsetWidth||28, hh=hole.offsetHeight||18;
      var base=Math.atan2(felt.cy-pcy, felt.cx-pcx);
      var placedHole=false, step, ang, dist, px, py;
      for(step=0; step<8 && !placedHole; step++){
        dist=Math.max(pb.width, pb.height)*0.42+Math.max(hw, hh)*0.55+4+step*4;
        for(ang=0; ang<12 && !placedHole; ang++){
          var a=base+(ang%2?1:-1)*Math.ceil(ang/2)*Math.PI/8;
          px=pcx+Math.cos(a)*dist;
          py=pcy+Math.sin(a)*dist;
          hole.style.left=Math.round(px-pb.left+wrapBox.left)+'px';
          hole.style.top=Math.round(py-pb.top+wrapBox.top-hh/2)+'px';
          hole.style.bottom='auto';
          hole.style.transform='translate(-50%,0)';
          if(!holeHits()) placedHole=true;
        }
      }
      if(!placedHole){
        hole.style.left='50%';
        hole.style.top='';
        hole.style.bottom='100%';
        hole.style.transform='translate(-50%,-2px)';
      }
    } else if(holeHits()){
      var guard=0;
      while(guard++<8 && holeHits()){
        var hr=hole.getBoundingClientRect();
        var hcx=hr.left+hr.width/2-wrapBox.left, hcy=hr.top+hr.height/2-wrapBox.top;
        var hx=felt.cx-hcx, hy=felt.cy-hcy, hlen=Math.hypot(hx, hy)||1;
        hole.style.transform='translate('+Math.round(hx/hlen*guard*3)+'px,'+Math.round(hy/hlen*guard*3)+'px)';
      }
    }
  });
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
      var nx=(cx-felt.cx)/Math.max(1, felt.rx-2), ny=(cy-felt.cy)/Math.max(1, felt.ry-2);
      if(nx*nx+ny*ny>1.02) continue;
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
            var nx3=(cx3-felt.cx)/Math.max(1, felt.rx-2), ny3=(cy3-felt.cy)/Math.max(1, felt.ry-2);
            if(nx3*nx3+ny3*ny3>1.02) continue;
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
      if(!tooClose(el)){ found=true; break; }
    }
    if(!found){
      for(trial=along-1; trial>=8; trial-=1){
        el.style.left=Math.round(seat.x+ux*trial)+'px';
        el.style.top=Math.round(seat.y+uy*trial)+'px';
        if(!tooClose(el)){ found=true; break; }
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
            if(!tooClose(el)){ found=true; break; }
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
  dealer=wrap.querySelector(':scope > .dbtn');
  if(dealer){
    var dk=Number(dealer.getAttribute('data-seat'));
    var dseatEl=wrap.querySelectorAll('.seat')[dk];
    var dplate=dseatEl && (dseatEl.querySelector('.plate')||dseatEl);
    var dw=dealer.offsetWidth||22, dh=dealer.offsetHeight||22;
    var pad=dw/2+1;
    var x0=parseFloat(dealer.style.left)||0, y0=parseFloat(dealer.style.top)||0;
    var blockers=[];
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate, .seat .hole .card, .seat .tag, #board, #potBox, :scope > .chip'), function(el){
      var r=el.getBoundingClientRect();
      if(r.width<1||r.height<1) return;
      blockers.push({l:r.left-wrapBox.left, t:r.top-wrapBox.top, r:r.right-wrapBox.left, b:r.bottom-wrapBox.top});
    });
    var seatPt=dplate?{x:dplate.getBoundingClientRect().left-wrapBox.left+dplate.getBoundingClientRect().width/2, y:dplate.getBoundingClientRect().top-wrapBox.top+dplate.getBoundingClientRect().height/2}:null;
    var maxD=Math.min(felt.rx, felt.ry)*2*0.52;
    function ok(px, py){
      if(px<pad || py<pad || px>wrap.clientWidth-pad || py>wrap.clientHeight-pad) return false;
      if(seatPt && Math.hypot(px-seatPt.x, py-seatPt.y)>maxD) return false;
      var box=rectOf(px, py, dw, dh), i;
      for(i=0;i<blockers.length;i++) if(hits(box, blockers[i], 1)) return false;
      return true;
    }
    if(!ok(x0, y0)){
      var found=false, rad, ang, px, py;
      for(rad=2; rad<=36 && !found; rad+=2){
        for(ang=0; ang<16 && !found; ang++){
          px=x0+Math.cos(ang*Math.PI/8)*rad;
          py=y0+Math.sin(ang*Math.PI/8)*rad;
          if(ok(px, py)){ x0=px; y0=py; found=true; }
        }
      }
      if(!found && seatPt){
        for(rad=16; rad<=maxD && !found; rad+=3){
          for(ang=0; ang<20 && !found; ang++){
            px=seatPt.x+Math.cos(ang*Math.PI/10)*rad;
            py=seatPt.y+Math.sin(ang*Math.PI/10)*rad;
            if(ok(px, py)){ x0=px; y0=py; found=true; }
          }
        }
      }
    }
    dealer.style.left=Math.round(Math.min(Math.max(x0, pad), wrap.clientWidth-pad))+'px';
    dealer.style.top=Math.round(Math.min(Math.max(y0, pad), wrap.clientHeight-pad))+'px';
  }
  clearChipPlateGaps(wrap);
}
function clearChipPlateGaps(wrap){
  var felt=feltEllipse(wrap);
  function gapOf(a, b){
    var dx=Math.max(0, Math.max(a.left-b.right, b.left-a.right));
    var dy=Math.max(0, Math.max(a.top-b.bottom, b.top-a.bottom));
    if(dx===0 && dy===0) return -1;
    return Math.hypot(dx, dy);
  }
  function hitsPlate(el){
    var cr=el.getBoundingClientRect(), hit=false;
    Array.prototype.forEach.call(wrap.querySelectorAll('.seat .plate'), function(plate){
      if(gapOf(cr, plate.getBoundingClientRect())<6) hit=true;
    });
    return hit;
  }
  function hitsFixed(el){
    var cr=el.getBoundingClientRect(), hit=false;
    Array.prototype.forEach.call(wrap.querySelectorAll('#board, #potBox, .seat .hole .card'), function(bit){
      var br=bit.getBoundingClientRect();
      if(br.width<1 || br.height<1) return;
      if(gapOf(cr, br)<(bit.closest && bit.closest('.seat.hero')?10:4)) hit=true;
    });
    return hit;
  }
  Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .chip[data-seat]'), function(el){
    if(!hitsPlate(el) && !hitsFixed(el)) return;
    var x0=parseFloat(el.style.left)||0, y0=parseFloat(el.style.top)||0;
    var vx=felt.cx-x0, vy=felt.cy-y0, len=Math.hypot(vx, vy)||1;
    var ux=vx/len, uy=vy/len, px=-uy, py=ux;
    var step, side, moved=false;
    for(step=2; step<=28 && !moved; step+=2){
      for(side=0; side<3 && !moved; side++){
        var ox=side===0?ux:side===1?px:-px;
        var oy=side===0?uy:side===1?py:-py;
        el.style.left=Math.round(x0+ox*step)+'px';
        el.style.top=Math.round(y0+oy*step)+'px';
        if(!hitsPlate(el) && !hitsFixed(el)) moved=true;
      }
    }
    if(!moved){
      el.style.left=Math.round(x0)+'px';
      el.style.top=Math.round(y0)+'px';
    }
  });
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
function fitFeltToRing(wrap, ring){
  var feltEl=$('felt');
  if(!feltEl||!wrap||!ring) return;
  var key=[wrap.clientWidth, wrap.clientHeight, S&&S.table?S.table.handNo:0, S&&S.seatsN].join(':');
  if(feltEl.dataset.key===key && feltEl.style.left) return;
  var insetX=Math.max(28, ring.sw*0.62);
  var insetY=Math.max(26, ring.sh*0.55);
  var rx=Math.max(48, ring.rx-insetX);
  var ry=Math.max(48, ring.ry-insetY);
  feltEl.style.left=Math.round(ring.cx-rx)+'px';
  feltEl.style.right=Math.round(wrap.clientWidth-(ring.cx+rx))+'px';
  feltEl.style.top=Math.round(ring.cy-ry)+'px';
  feltEl.style.bottom=Math.round(wrap.clientHeight-(ring.cy+ry))+'px';
  feltEl.dataset.key=key;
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
  var nx=(x-felt.cx)/Math.max(1, felt.rx-2), ny=(y-felt.cy)/Math.max(1, felt.ry-2);
  return nx*nx+ny*ny<=1;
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
function wholeDollars(line){
  return String(line||'').replace(/\$([0-9,]+)\.00\b/g, '$$$1');
}
function showdownSummaryHTML(){
  var st=S&&S.table, res=st&&st.result, econ=S&&S.lastEcon||{}, lines=[], i, p, hand, cards;
  if(!st) return '';
  lines.push('<div class="winline">'+esc(bannerText(st)||S.lastSentence||'Hand complete')+'</div>');
  lines.push('<div>Pot '+esc(money(res&&res.pot||E.potTotal(st)))+' · rake '+esc(money(econ.rake||0))+' · drop '+esc(money(econ.drop||0))+'</div>');
  if(res&&res.type==='showdown'){
    for(i=0;i<st.players.length;i++){
      p=st.players[i];
      if(!p||!p.inHand||p.folded||!p.hole||p.hole.length<2) continue;
      hand=res.hands&&res.hands[p.i];
      cards=p.hole.map(function(c){ return E.cardPretty?E.cardPretty(c):''; }).join(' ');
      if(!cards.trim()) cards=p.hole.map(function(c){ var r=E.RANKS[c>>2]; return (r==='T'?'10':r)+E.SYM[c&3]; }).join(' ');
      lines.push('<div>'+esc(p.name)+' · '+esc(cards)+(hand?' · '+esc(compactHand(hand.score)):'')+'</div>');
    }
  }
  return '<div class="showsum">'+lines.join('')+'</div>';
}
function renderTicker(){
  var st=S.table, lines=[];
  if(S.talk&&S.talk.length) lines.push(S.talk[S.talk.length-1]);
  if(st&&st.hh) lines=lines.concat(st.hh.slice(-3));
  if(S.lastEcon&&st.phase==='done'){
    lines.push('Rake '+money(S.lastEcon.rake)+' · drop '+money(S.lastEcon.drop)+' · tip '+money(S.lastEcon.tip));
  }
  var tick=$('ticker');
  lines=lines.slice(-2);
  tick.innerHTML=lines.map(function(l){ return '<div>'+esc(wholeDollars(l))+'</div>'; }).join('');
  tick.scrollTop=0;
}
function renderControls(){
  var box=$('controls'), prompt=$('prompt');
  if(box) box.classList.remove('idle');
  flash('');
  if(S.status==='watch'){
    prompt.textContent='You folded. Watching the rest of the hand.';
    box.innerHTML='<div class="acts one"><button type="button" class="abtn" id="btnSkipWatch">Skip to end</button></div>';
    $('btnSkipWatch').onclick=skipWatch;
    return;
  }
  if(S.status==='hero'){
    var w=G.widget(S.table);
    if(!w){ box.innerHTML=''; prompt.textContent=''; return; }
    prompt.textContent=w.prompt;
    var html='';
    function optBtn(o){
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
      return '<button type="button" class="'+c+'" data-act="'+esc(act)+'">'+esc(label)+'</button>';
    }
    function findKind(kind){
      var j;
      for(j=0;j<w.options.length;j++) if(w.options[j].kind===kind) return w.options[j];
      return null;
    }
    if(w.quick&&w.quick.length){
      var quick='';
      w.quick.forEach(function(q){
        if(!q.enabled) return;
        var act=q.action==='allin'?'allin':'raise '+(q.to||0);
        quick+='<button type="button" class="abtn bet'+(q.allin?' danger':'')+'" data-act="'+esc(act)+'">'+esc(q.label)+'</button>';
      });
      if(quick) html+='<div class="quick'+(w.quick.filter(function(q){ return q.enabled; }).length===1?' one':'')+'">'+quick+'</div>';
    }
    var fold=findKind('fold'), call=findKind('call')||findKind('check');
    var face='';
    if(fold) face+=optBtn(fold);
    if(call) face+=optBtn(call);
    if(face) html+='<div class="acts'+(fold&&call?'':' one')+'">'+face+'</div>';
    var sizes=[findKind('third'), findKind('half'), findKind('threeq')].filter(Boolean);
    if(sizes.length) html+='<div class="acts'+(sizes.length===3?' three':sizes.length===1?' one':'')+'">'+sizes.map(optBtn).join('')+'</div>';
    var main=[findKind('pot')||findKind('open'), findKind('allin')].filter(Boolean);
    if(main.length) html+='<div class="acts'+(main.length===1?' one':'')+'">'+main.map(optBtn).join('')+'</div>';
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
    bindAdvanceButton(S.status==='next');
    fitResultBoxes();
    return;
  }
  if(S.status==='next'){
    prompt.textContent=bannerText(S.table)||S.lastSentence||'Hand complete.';
    box.classList.add('idle');
    bindAdvanceButton(true);
    fitResultBoxes();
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
function visibleHeight(){
  var vv=window.visualViewport;
  var h=vv&&vv.height?vv.height:window.innerHeight;
  return Math.round(h);
}
function syncAppHeight(){
  var app=$('app'), h=visibleHeight();
  if(app) app.style.height=h+'px';
  return h;
}
function measureTallestPanel(){
  var controls=$('controls');
  if(!controls) return 252;
  var probe=document.createElement('div');
  var cs=getComputedStyle(controls);
  probe.style.cssText='position:absolute;left:-9999px;top:0;visibility:hidden;width:'+Math.max(controls.clientWidth, 280)+'px;display:flex;flex-direction:column;gap:'+cs.gap+';padding:'+cs.padding+';box-sizing:border-box';
  probe.innerHTML='<div class="quick one"><button type="button" class="abtn bet">3-bet $40</button></div>'+
    '<div class="acts"><button type="button" class="abtn fold">Fold</button><button type="button" class="abtn call">Call $10</button></div>'+
    '<div class="acts three"><button type="button" class="abtn bet">1/3 $18</button><button type="button" class="abtn bet">1/2 $22</button><button type="button" class="abtn bet">3/4 $28</button></div>'+
    '<div class="acts"><button type="button" class="abtn bet">Pot $33</button><button type="button" class="abtn danger">All-in $200</button></div>'+
    '<div class="custom"><input aria-label="Raise to"><button type="button">Go</button></div>';
  document.body.appendChild(probe);
  var h=Math.ceil(probe.getBoundingClientRect().height);
  probe.remove();
  return Math.max(h, 180);
}
function lockPlayFrame(force){
  var play=$('play'), wrap=$('tableWrap'), controls=$('controls'), app=$('app');
  if(!play||play.classList.contains('hidden')||!wrap||!controls||!app) return;
  var vh=syncAppHeight();
  var width=window.innerWidth;
  if(!force && lockPlayFrame.h && lockPlayFrame.w===width && Math.abs(vh-(lockPlayFrame.vh||0))<=80){
    play.classList.add('framed');
    app.style.setProperty('--table-h', lockPlayFrame.h+'px');
    wrap.classList.toggle('short', lockPlayFrame.h<230);
    return;
  }
  var header=play.querySelector('header');
  var ticker=$('ticker'), prompt=$('prompt'), err=$('err');
  var panel=measureTallestPanel();
  controls.style.minHeight=panel+'px';
  var tickStyle=ticker?getComputedStyle(ticker):null;
  var tickMargin=tickStyle?(parseFloat(tickStyle.marginTop)||0)+(parseFloat(tickStyle.marginBottom)||0):0;
  var used=(header?header.offsetHeight:0)+(ticker?ticker.offsetHeight:0)+tickMargin+(prompt?prompt.offsetHeight:0)+(err?err.offsetHeight:0)+panel;
  var appStyle=getComputedStyle(app);
  var pad=(parseFloat(appStyle.paddingTop)||0)+(parseFloat(appStyle.paddingBottom)||0);
  var h=Math.floor(app.clientHeight-pad-used);
  if(h<80) return;
  lockPlayFrame.w=width;
  lockPlayFrame.vh=vh;
  lockPlayFrame.h=h;
  play.classList.add('framed');
  app.style.setProperty('--table-h', h+'px');
  wrap.classList.toggle('short', h<230);
}
function renderPlay(){
  show('start', false); show('rebuyScreen', false); show('endScreen', false); show('play', true);
  renderMeta(); renderTicker(); renderControls();
  lockPlayFrame(false);
  renderTable();
  lockPage();
}
function renderRebuy(){
  show('start', false); show('play', false); show('endScreen', false); show('rebuyScreen', true);
  if($('controls')) $('controls').innerHTML='';
  if($('prompt')) $('prompt').textContent='';
  $('rebuyScreen').innerHTML=
    '<div class="row"><button type="button" class="hbtn primary" id="btnRebuy">Rebuy '+money(S.buyin)+'</button>'+
    '<button type="button" class="hbtn" id="btnCashOut">Cash out</button>'+
    '<button type="button" class="hbtn" id="btnExportR">Export</button></div>'+
    '<h1 class="neon">Felted</h1>'+
    '<p class="mut">You can rebuy for '+money(S.buyin)+' and keep the session going, or cash out.</p>';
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
    '<div class="row"><button type="button" class="hbtn primary" id="btnShare3">Export</button><button type="button" class="hbtn" id="btnCopy3">Copy</button><button type="button" class="hbtn" id="btnSelect3">Select JSON</button></div>'+
    '<div class="row"><button type="button" class="hbtn" id="btnNew">New session</button><a class="hbtn" id="btnVegasHome" href="./">Back to Vegas setup</a></div>'+
    '<h1 class="neon">Session '+esc(S.session)+'</h1>'+
    '<p class="mut">'+esc(S.reason==='busted'?'Cashed out after a bust.':'Session complete.')+'</p>'+
    '<p data-export-status class="ok"></p>'+
    summaryHTML()+
    '<textarea class="export" readonly spellcheck="false" aria-label="Hand history JSON"></textarea>';
  fillExport(JSON.stringify(exp, null, 2));
  $('btnShare3').onclick=shareOrDownload;
  $('btnCopy3').onclick=function(){ copyText(exportText()); };
  $('btnSelect3').onclick=function(){
    var ta=document.querySelector('#endScreen textarea.export');
    if(!ta) return;
    try{ ta.focus({preventScroll:true}); }catch(e){ ta.focus(); }
    ta.select();
  };
  $('btnNew').onclick=function(){
    if(!confirm('Start a new Vegas session? Export this one first if you still need it.')) return;
    goVegasHome();
  };
  $('btnVegasHome').onclick=function(ev){ ev.preventDefault(); goVegasHome(); };
}
function vegasSetupUrl(){
  var path=location.pathname||'/';
  var at=path.indexOf('/vegas');
  if(at>=0) return path.slice(0, at)+'/vegas/';
  return path.replace(/\/[^/]*$/, '/')+'vegas/';
}
function sessionFinished(){
  if(!S) return false;
  if(S.complete || S.status==='complete') return true;
  if(S.history && S.handLimit && S.history.length>=S.handLimit && S.status!=='hero' && S.status!=='rebuy') return true;
  return false;
}
function goVegasHome(){
  clearSave();
  S=null; rng=null;
  location.replace(vegasSetupUrl());
}
function leaveVegasTable(){
  location.replace(vegasSetupUrl());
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
  if(S.status==='watch') armWatch();
}
var watchTimer=null;
function clearWatch(){
  if(watchTimer){ clearTimeout(watchTimer); watchTimer=null; }
}
function armWatch(){
  clearWatch();
  if(!S || S.status!=='watch') return;
  watchTimer=setTimeout(function(){
    watchTimer=null;
    if(!S || S.status!=='watch') return;
    try{ G.stepWatch(S, rng); save(); render(); }
    catch(e){ flash(e.message||String(e)); }
  }, reducedMotion()?40:420);
}
function skipWatch(){
  clearWatch();
  if(!S || S.status!=='watch') return;
  try{ G.finishWatch(S, rng); save(); render(); }
  catch(e){ flash(e.message||String(e)); }
}
function showStart(){
  show('play', false); show('rebuyScreen', false); show('endScreen', false); show('start', true);
  var saved=loadSaved();
  $('btnResume').classList.toggle('hidden', !saved);
  var hint=$('sessHint');
  if(hint) hint.textContent='Next Vegas session: '+G.pad3(nextNumber())+'. This counter stays on this device.';
  syncCustom();
}
var advancing=false;
function bindAdvanceButton(nextHand){
  var box=$('controls');
  var id=nextHand?'btnNext':'btnContinue';
  var other=nextHand?'btnContinue':'btnNext';
  if(!$(id) || $(other)){
    box.innerHTML=showdownSummaryHTML()+'<button type="button" class="abtn next" id="'+id+'">'+(nextHand?'Next hand':'Continue')+'</button>';
  }
  $(id).onclick=advanceFromResult;
}
function advanceFromResult(ev){
  if(ev){ ev.preventDefault(); ev.stopPropagation(); }
  if(!S || advancing) return;
  advancing=true;
  if(!motionOff()) finishAnims();
  clearHoldTimers();
  try{
    if(S.awaitingContinue){
      holdView=null;
      G.releaseHold(S, rng);
    }
    if(S.status==='next') G.nextHand(S, rng);
    save();
    render();
  }catch(e){ flash(e.message||String(e)); }
  advancing=false;
}
function goNext(){
  advanceFromResult();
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
    if(sessionFinished()){ goVegasHome(); return; }
    if(S&&!confirm('Leave this Vegas session? It stays saved on this device.')) return;
    leaveVegasTable();
  };
  if($('room')) $('room').onchange=syncCustom;
  var play=$('play');
  if(play) play.addEventListener('pointerdown', function(ev){
    var target=ev.target;
    if(target && target.closest && target.closest('button, a, input, textarea, select')) return;
    if(S && S.status==='watch'){ skipWatch(); return; }
    if(!motionOff()) finishAnims();
  }, true);
  showStart();
  window.addEventListener('scroll', lockPage, {passive:true});
  function onViewportMaybeRelock(){
    var vh=visibleHeight();
    var width=window.innerWidth;
    if(lockPlayFrame.h && lockPlayFrame.w===width && Math.abs(vh-(lockPlayFrame.vh||0))<=80) return;
    var wrap=$('tableWrap');
    if(wrap) wrap.classList.remove('tight');
    lockPlayFrame.h=0;
    if(S && $('play') && !$('play').classList.contains('hidden')){
      renderControls();
      lockPlayFrame(true);
      renderTable();
    }
  }
  window.addEventListener('resize', onViewportMaybeRelock);
  window.addEventListener('orientationchange', function(){
    lockPlayFrame.h=0;
    onViewportMaybeRelock();
  });
  if(window.visualViewport) window.visualViewport.addEventListener('resize', onViewportMaybeRelock);
}
window.__fitVegasResults=fitResultBoxes;
window.__clearVegasResult=function(){
  var wrap=$('tableWrap');
  if(!wrap) return;
  fitResultBoxes();
  settleTable(wrap);
  fitResultBoxes();
  settleTable(wrap);
};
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
