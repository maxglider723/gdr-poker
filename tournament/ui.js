/* Tournament table UI. Cash rehearsal is a different page. */
(function(){
'use strict';
if(typeof document==='undefined') return;
var E=GdrTournamentEngine, G=GdrTournament;
var KEY='gdrTournament.v1';
var T=null, rng=null;

function $(id){ return document.getElementById(id); }
function esc(s){
  return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; });
}
function show(id, on){ var el=$(id); if(el) el.classList.toggle('hidden', !on); }
function chip(n){ return E.chipText(n); }
function compact(n){
  n=Math.round(n);
  if(Math.abs(n)>=1000){
    var k=Math.round(n/100)/10;
    return (k%1?k.toFixed(1):String(k))+'k';
  }
  return String(n);
}
function moneyLine(line){
  return String(line).replace(/\$(\d+)\.00/g, function(_, n){ return chip(parseInt(n, 10)); });
}
function cardHTML(c){
  if(c==null) return '<div class="card back"></div>';
  var r=E.RANKS[c>>2], s=c&3, red=(s===1||s===2);
  return '<div class="card'+(red?' red':'')+'"><span class="r">'+(r==='T'?'10':r)+'</span><span class="s">'+E.SYM[s]+'</span></div>';
}
function ios(){
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
}

function save(){
  if(!T||!rng) return;
  try{
    var copy=JSON.parse(JSON.stringify(T, function(k, v){ return k==='_rng'?undefined:v; }));
    localStorage.setItem(KEY, JSON.stringify({seed:T.seed, calls:rng.getCalls?rng.getCalls():0, state:copy}));
  }catch(e){}
}
function loadSaved(){
  try{
    var raw=localStorage.getItem(KEY);
    if(!raw) return null;
    var o=JSON.parse(raw);
    if(!o||!o.state||!o.state.roster) return null;
    return o;
  }catch(e){ return null; }
}
function clearSave(){ try{ localStorage.removeItem(KEY); }catch(e){} }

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

function visiblePlayers(st){
  return st.players.filter(function(p){
    if(p.name==='Max') return false;
    return p.stack>0||p.inHand;
  });
}
function oppPoint(i, n){
  var slots={
    1:[{x:50,y:14}],
    2:[{x:30,y:18},{x:70,y:18}],
    3:[{x:18,y:30},{x:50,y:12},{x:82,y:30}],
    4:[{x:16,y:36},{x:38,y:14},{x:62,y:14},{x:84,y:36}],
    5:[{x:14,y:42},{x:30,y:20},{x:50,y:10},{x:70,y:20},{x:86,y:42}],
    6:[{x:13,y:48},{x:28,y:28},{x:42,y:12},{x:58,y:12},{x:72,y:28},{x:87,y:48}],
    7:[{x:13,y:54},{x:24,y:36},{x:30,y:16},{x:50,y:5},{x:70,y:16},{x:76,y:36},{x:87,y:54}]
  };
  var row=slots[n]||slots[7];
  return row[Math.min(i, row.length-1)];
}
function renderTable(){
  var st=T.tables[T.heroTable];
  var board=$('board'), seats=$('seats');
  if(!st){ board.innerHTML=''; seats.innerHTML=''; return; }
  var cards='';
  for(var i=0;i<5;i++) cards+=st.board[i]!=null?cardHTML(st.board[i]):'<div class="slot"></div>';
  board.innerHTML=cards;
  var pot=$('potBox');
  if(st.phase==='done'&&st.result){
    var sent=E.winSentence(st);
    pot.className=st.result.type==='showdown'?'result':'result noshow';
    pot.textContent=sent||'Hand complete';
  } else {
    pot.className='';
    pot.textContent='Pot '+chip(E.potTotal(st));
  }
  var logo=$('feltLogo');
  if(logo) logo.textContent=T.phase==='final'?'FINAL TABLE':T.phase==='break'?'BREAK':'TABLE '+(T.heroTable+1);
  var opp=visiblePlayers(st);
  var html='';
  opp.forEach(function(p, idx){
    var pt=oppPoint(idx, opp.length);
    var pos=E.posLabel(st, p.i);
    var shown=p.shown||(st.phase==='done'&&st.result&&st.result.type==='showdown'&&!p.folded&&p.inHand);
    var cardsH=shown&&p.hole&&p.hole.length?'<div class="cards shown">'+p.hole.map(cardHTML).join('')+'</div>':'';
    var win=st.result&&st.result.winners&&st.result.winners.indexOf(p.i)>=0;
    var allin=p.allIn||(p.stack===0&&p.inHand&&!p.folded);
    var cls='seat'+(p.folded?' folded':'')+(st.toAct===p.i&&st.phase==='betting'?' active':'')+(win?' winner':'')+(allin?' allin':'');
    var dealer=st.button===p.i?'<div class="d">D</div>':'';
    var flag=(win?'WIN':allin?'ALL-IN':pos)+(p.bet>0?' '+chip(p.bet):'');
    html+='<div class="'+cls+'" style="left:'+pt.x+'%;top:'+pt.y+'%">'+dealer+cardsH+
      '<div class="plate"><div class="nm">'+esc(p.name)+'</div><div class="pos'+(p.bet>0?' betline':'')+'">'+esc(flag)+'</div>'+
      '<div class="stk">'+compact(p.stack)+' · '+E.bbText(p.stack, st.bbAmt).replace(' BB','bb')+'</div></div></div>';
  });
  seats.innerHTML=html;
  var max=st.players.filter(function(p){ return p.name==='Max'; })[0];
  var bar=$('heroBar');
  if(!max){ bar.innerHTML=''; return; }
  var hand='';
  if(max.hole&&max.hole.length===2&&st.board.length>=1){
    try{ hand=E.spokenHand(E.evalHand(max.hole.concat(st.board)), []); }catch(e){ hand=''; }
  }
  bar.classList.toggle('active', st.phase==='betting'&&st.toAct===max.i);
  bar.innerHTML='<div class="cards">'+(max.hole||[]).map(cardHTML).join('')+'</div><div><div class="who">Max · '+esc(E.posLabel(st, max.i)||'')+'</div>'+
    '<div class="stk">'+chip(max.stack)+' · '+E.bbText(max.stack, st.bbAmt)+'</div>'+
    '<div class="hand">'+esc(hand)+'</div></div>';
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
    var n=w.options.length;
    var cls=n<=1?'one':n===3||n>=5?'three':'';
    var html='<div class="acts '+cls+'">';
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
  renderMeta(); renderTable(); renderTicker(); renderControls();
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
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', bind);
else bind();

if('serviceWorker' in navigator){
  var ok=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
  if(ok) window.addEventListener('load', function(){
    navigator.serviceWorker.register('../sw.js').catch(function(){});
  });
}
})();
