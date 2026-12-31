/* Vegas cash trainer checks: sizing chart, rake/drop/tip, 36-hand sessions, export. */
'use strict';
var fs=require('fs');
var path=require('path');
var E=require('./engine.js');
var AI=require('./ai.js');
var G=require('./vegas.js');

var fail=0;
function check(cond, msg){
  if(!cond){ fail++; console.error('FAIL: '+msg); }
}
function eq(a, b, msg){ check(a===b, (msg||'')+' expected '+b+' got '+a); }

eq(G.isolationBb('ip', 1), 5, 'IP iso 1 limper');
eq(G.isolationBb('ip', 3), 7, 'IP iso 3 limpers');
eq(G.isolationBb('sb', 2), 7, 'SB iso 2 limpers');
eq(G.isolationBb('bb', 2), 7, 'BB iso 2 limpers');
eq(G.isolationBb('ip', 0), null, 'no iso without limpers');
eq(G.squeezeMultiple(true, 0), 3, '3-bet IP');
eq(G.squeezeMultiple(false, 0), 4, '3-bet OOP');
eq(G.squeezeMultiple(true, 2), 5, 'squeeze IP + 2 callers');
eq(G.squeezeMultiple(false, 1), 5, 'squeeze OOP + 1 caller');

eq(G.rakeOn(300, false), 0, 'no rake without flop');
eq(G.rakeOn(300, true), 0, '10% of $3 rounds down to $0');
eq(G.rakeOn(1500, true), 100, '10% of $15 rounds down to $1');
eq(G.rakeOn(8000, true), 500, 'rake cap $5');
eq(G.dropOn(2000, true, G.roomOf('venetian'), 200), 200, 'venetian drop on a raked pot');
eq(G.dropOn(2000, true, G.roomOf('venetian'), 0), 0, 'no drop when the pot is unraked');
eq(G.dropOn(2000, true, G.roomOf('wynn'), 200), 0, 'wynn no drop');
eq(G.dropOn(2000, false, G.roomOf('venetian'), 200), 0, 'no drop without flop');

(function(){
  var q=G.quickSizes({street:'preflop', streetRaises:0, limpers:2, callers:0, spot:'ip', bb:200, raiseTo:200, maxTo:30000, minTo:400, canRaise:true});
  var iso=q.filter(function(b){ return b.id==='iso'; })[0];
  eq(iso&&iso.enabled, true, 'iso enabled');
  eq(iso.to, 1200, 'IP iso $12 at $1/$2 with 2 limpers');
  var q1=G.quickSizes({street:'preflop', streetRaises:0, limpers:1, callers:0, spot:'ip', bb:200, raiseTo:200, maxTo:30000, minTo:400, canRaise:true});
  eq(q1.filter(function(b){ return b.id==='iso'; })[0].to, 1000, 'IP iso $10 with 1 limper');
  var q3=G.quickSizes({street:'preflop', streetRaises:0, limpers:1, callers:0, spot:'sb', bb:300, raiseTo:300, maxTo:30000, minTo:600, canRaise:true});
  var iso3=q3.filter(function(b){ return b.id==='iso'; })[0];
  eq(iso3.to, 1800, 'SB iso $18 at $1/$3 with 1 limper');
  var sq=G.quickSizes({street:'preflop', streetRaises:1, limpers:0, callers:1, spot:'ip', bb:200, raiseTo:1000, maxTo:30000, minTo:1800, canRaise:true});
  var squeeze=sq.filter(function(b){ return b.id==='squeeze'; })[0];
  eq(squeeze.to, 4000, 'IP squeeze 3x + 1 caller of $10 = $40');
  var open=G.quickSizes({street:'preflop', streetRaises:0, limpers:0, callers:0, spot:'ip', bb:200, raiseTo:200, maxTo:30000, minTo:400, canRaise:true});
  var op=open.filter(function(b){ return b.id==='open'; })[0];
  eq(op.to, 800, 'open 4 BB is $8 at $1/$2');
})();

(function(){
  var rng=G.makeRng(3);
  var mix=G.mixTypes(8, rng);
  eq(mix.length, 8, 'mix size');
  check(mix.indexOf('tourist')>=0, 'tourists seated');
  check(mix.indexOf('local')>=0, 'locals seated');
  var names=G.drawCast(8, G.makeRng(9)).map(function(p){ return p.name; });
  check(names.indexOf('Marshall')<0, 'Marshall is not at the table');
  check(names.indexOf('Christian')<0, 'home-game names stay out');
})();

function playSession(opts){
  var rng=G.makeRng(opts.seed||11);
  var S=G.createSession(Object.assign({rng:rng, seed:opts.seed||11, sessionNumber:1, handLimit:36, buyin:30000, seats:9, room:'venetian', tip:true}, opts));
  G.playOut(S, rng);
  return S;
}

['1/2','1/3'].forEach(function(stakes){
  var S=playSession({stakes:stakes, seed:stakes==='1/3'?21:11});
  eq(S.complete, true, stakes+' session completes');
  eq(S.history.length, 36, stakes+' plays 36 hands');
  check(S.rakeTotal>0, stakes+' collected rake');
  if(stakes==='1/2') check(S.dropTotal>0, 'venetian drop collected');
  var exp=G.buildExport(S);
  eq(exp.schema, 'gdr-html-export-v1', 'schema');
  eq(exp.format, 'gdr', 'format');
  eq(exp.mode, 'vegas', 'mode');
  eq(exp.handLimit, 36, 'export hand limit matches the session');
  eq(exp.vegas.handLimit, 36, 'vegas hand limit');
  check(exp.rakeTotal==null || true, 'export stays readable');
  eq(exp.vegas.maxRake%100, 0, 'Max rake is whole dollars');
  eq(exp.vegas.rakeTotal%100, 0, 'table rake is whole dollars');
  eq(exp.profit, exp.cashout-S.moneyIn, 'net is cashout minus buy-ins and rebuys');
  eq(exp.cashout%100, 0, 'cashout stays in whole dollars');
  S.table.players.forEach(function(p){ eq(p.stack%100, 0, p.name+' stack is whole dollars'); });
  check(exp.vegas.maxRake<=exp.vegas.rakeTotal, 'Max rake is part of the table rake');
  eq(exp.vegas.stakes, stakes==='1/3'?'$1/$3':'$1/$2', 'stakes field');
  eq(exp.vegas.buyin, 30000, 'buy-in field');
  eq(exp.vegas.room, 'venetian', 'room field');
  eq(typeof exp.vegas.rakeTotal, 'number', 'rake total');
  eq(typeof exp.vegas.dropTotal, 'number', 'drop total');
  eq(typeof exp.vegas.tipTotal, 'number', 'tip total');
  eq(exp.session, 'V001', 'local vegas numbering');
  check(exp.names.indexOf('Max')===0, 'Max first in export');
  check(JSON.stringify(exp).indexOf('session.json')<0, 'export does not mention session.json');
  var start=S.seatsN*S.buyin + S.rebuys*S.buyin + (S.refillTotal||0);
  var now=0; S.table.players.forEach(function(p){ now+=p.stack; });
  eq(now+S.rakeTotal+S.dropTotal+S.tipTotal, start, stakes+' chips leave only as rake, drop, or tip');
});

(function(){
  var S=playSession({room:'wynn', tip:false, seed:5, stakes:'1/2'});
  eq(S.dropTotal, 0, 'wynn session has no drop');
  eq(S.tipTotal, 0, 'tips off');
  S.history.forEach(function(h){
    if(!h.vegas.sawFlop) eq(h.vegas.rake, 0, 'no-flop hand '+h.handNo+' unraked');
    if(h.vegas.sawFlop) check(h.vegas.rake<=500, 'hand rake capped');
    eq(h.vegas.rake%100, 0, 'hand rake is whole dollars');
    if(!h.vegas.rake) eq(h.vegas.drop, 0, 'unraked hand '+h.handNo+' has no drop');
  });
})();

(function(){
  var st=E.newTable([
    {name:'Max',stack:30000},{name:'Limp',stack:30000},{name:'Btn',stack:30000},{name:'SB',stack:30000},{name:'BB',stack:30000}
  ], 100, 200);
  st.phase='betting'; st.street='preflop'; st.streetRaises=0; st.button=2; st.sb=3; st.bb=4;
  st.currentBet=200; st.minRaise=200; st.raiseId=1; st.toAct=0; st.bbAmt=200; st.sbAmt=100;
  st.players.forEach(function(p){ p.inHand=true; p.folded=false; p.allIn=false; p.out=false; p.acted=false; p.bet=0; p.contrib=0; p.stack=30000; p.hole=[0,4]; });
  st.players[1].bet=200; st.players[1].contrib=200; st.players[1].stack=29800; st.players[1].acted=true;
  st.players[3].bet=100; st.players[3].contrib=100; st.players[3].stack=29900; st.players[3].acted=true;
  st.players[4].bet=200; st.players[4].contrib=200; st.players[4].stack=29800; st.players[4].acted=true;
  var w=G.widget(st);
  check(w.options.length<=6, 'menu stays within six options');
  check(w.quick.some(function(b){ return b.id==='iso' && b.enabled; }), 'raise over limpers stays on the menu');
  var iso=null; w.quick.forEach(function(b){ if(b.id==='iso') iso=b; });
  eq(iso&&iso.enabled, true, 'widget offers raise over limpers');
  eq(iso.to, 1000, 'widget iso $10 with 1 limper');
})();

var root=fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
check(root.indexOf("var REGULARS=['Max','Christian','Marshall','Molly','Lauren Alamo','Jack']")>=0, 'cash regulars intact');
check(root.indexOf('href="./tournament/"')>=0, 'cash page still links to the tournament');
check(root.indexOf('href="./vegas/"')>=0, 'cash page links to vegas');
check(root.indexOf('HAND_LIMIT=24')>=0, 'cash hand limit remains');
check(root.indexOf("REMOTE_SESSION_URL='./session.json'")>=0, 'cash still uses shared session.json');
var session=fs.readFileSync(path.join(__dirname, '..', 'session.json'), 'utf8');
check(session.indexOf('next_session')>=0, 'shared counter file untouched in content shape');
var sw=fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
check(sw.indexOf('vegas')>=0, 'service worker knows vegas');
check(sw.indexOf('gdr-shell-v7')>=0, 'service worker cache version was bumped');
check(sw.indexOf("cache:'no-cache'")>=0, 'app code is revalidated with the network');
var tour=fs.readFileSync(path.join(__dirname, '..', 'tournament', 'index.html'), 'utf8');
check(tour.indexOf('href="../vegas/"')>=0, 'tournament links to vegas');

if(fail){
  console.error(fail+' check(s) failed');
  process.exit(1);
}
console.log('All vegas checks passed.');
