/* Tournament trainer checks: full 16-player runs, chip conservation,
   blind schedule, break and final table, and the GDR review importer. */
'use strict';
var fs=require('fs');
var path=require('path');
var assert=require('assert');
var child=require('child_process');
var E=require('./engine.js');
var AI=require('./ai.js');
var G=require('./tournament.js');

var fail=0;
function check(cond, msg){
  if(!cond){ fail++; console.error('FAIL: '+msg); }
}
function eq(a, b, msg){ check(a===b, (msg||'')+' expected '+b+' got '+a); }

var CASH=['Max','Christian','Marshall','Molly','Lauren Alamo','Jack','Jimmy','Lauren Bauer','Will','Julie','John','Jake','Jake Phillips'];
var GENERATED=['Riley','Dana','Sam'];
var names=G.ROSTER.map(function(p){ return p.name; });
eq(names.length, 16, 'roster size');
eq(new Set(names).size, 16, 'unique names');
CASH.forEach(function(n){ check(names.indexOf(n)>=0, 'missing cash player '+n); });
GENERATED.forEach(function(n){ check(names.indexOf(n)>=0, 'missing generated player '+n); });

var stacks=G.ROSTER.map(function(p){ return p.stack; }).sort(function(a,b){ return b-a; });
function seat(name){ return G.ROSTER.filter(function(p){ return p.name===name; })[0]; }
eq(seat('Jack').seed, 1, 'Jack is the season champion');
eq(seat('Jack').stack, 15000, 'Jack chip lead');
eq(seat('Max').seed, 2, 'Max seed');
eq(seat('Max').stack, 13000, 'Max stack');
eq(seat('Christian').seed, 4, 'Christian seed');
eq(seat('Christian').stack, 11500, 'Christian stack');
eq(stacks[0], 15000, 'chip lead');
eq(stacks[1], 13000, 'second stack is Max');
check(stacks.every(function(s){ return s%500===0; }), 'stacks are clean denominations');
eq(stacks.reduce(function(a,b){ return a+b; }, 0), 155000, 'chip pool');
eq(G.totalChips(), 155000, 'totalChips');

eq(G.BLINDS[0].sb, 50, 'first sb');
eq(G.BLINDS[0].bb, 100, 'first bb');
eq(G.BLINDS[0].ante, 0, 'no ante');
eq(G.BLINDS[0].hands, 9, 'first level length');
var prev=0;
G.BLINDS.forEach(function(b){
  check(b.sb*2===b.bb, 'bb is 2x sb at level '+b.level);
  check(b.sb%50===0&&b.bb%50===0, 'blind denomination '+b.level);
  check(b.bb>prev, 'blinds escalate');
  check(b.hands===0||b.hands===8||b.hands===9, 'level length');
  prev=b.bb;
});
eq(G.PAYOUTS.reduce(function(s,p){ return s+p.amount; }, 0), 320, 'payouts sum to pool');
eq(G.PRIZE, 320, 'pool');

/* A moved-in player posts the big blind. */
(function(){
  var rng=function(){ return 0.2; };
  var st=E.newTable(['A','B','C','D','E','F'].map(function(n){ return {name:n, stack:5000}; }), 50, 100);
  st.button=0;
  E.startHand(st, rng);
  var g=0;
  while(st.phase!=='done'&&g++<80){
    if(st.phase==='betting'){
      var L=E.legal(st, st.toAct);
      E.act(st, st.toAct, L.toCall?{type:'fold'}:{type:'check'});
    } else E.proceed(st);
  }
  E.insertAsNextBB(st, {name:'Z', stack:4000});
  E.startHand(st, rng);
  eq(st.players[st.bb].name, 'Z', 'balanced player posts BB');
  eq(E.chipTotal(st), 34000, 'chips after the move');
})();

/* Spoken showdown name. */
(function(){
  var flush=E.evalHand(E.parseCard?[]:[]);
  var cards=['Ah','Kh','2h','9h','4h','7c','3d'].map(function(s){ return E.parseCard(s); });
  var score=E.evalHand(cards);
  eq(E.spokenHand(score, []), 'a flush, ace high', 'flush name');
  var trips=['Kd','Kh','Kc','2s','9c','3d','4h'].map(function(s){ return E.parseCard(s); });
  check(E.spokenHand(E.evalHand(trips), []).indexOf('three of a kind')===0, 'trips name');
})();

var importer=process.env.GDR_IMPORTER||'/home/ubuntu/.cursor/projects/workspace/uploads/import_html_session_3acd.py';
function runImport(exp, args){
  var file=path.join('/tmp', 'gdr-t-'+process.pid+'-'+Math.random().toString(16).slice(2)+'.json');
  fs.writeFileSync(file, JSON.stringify(exp));
  var r=child.spawnSync('python3', [importer, '--export', file, '--session', '1'].concat(args||[]), {encoding:'utf8'});
  fs.unlinkSync(file);
  return r;
}

var seeds=[1, 2, 7, 11];
seeds.forEach(function(seed){
  var rng=G.makeRng(seed);
  var t=G.createTournament({rng:rng, seed:seed, session:seed});
  eq(t.openingTables[0], 8, 'table 1 starts with 8');
  eq(t.openingTables[1], 8, 'table 2 starts with 8');
  eq(G.chipSum(t), 155000, 'chips at the start');
  function step(){
    if(t.status==='hero'){
      var st=t.tables[t.heroTable];
      var left=Math.max(1, G.fieldLeft(t));
      G.heroAct(t, rng, AI.decide(st, st.toAct, rng, {bb:st.bbAmt, sb:st.sbAmt, playersRemaining:left, paid:4, avgStack:t.totalChips/left, phase:t.phase}));
    } else if(t.status==='next') G.nextHand(t, rng);
    else if(t.status==='break') G.continueFromBreak(t, rng);
  }
  var guard=0;
  while(t.status!=='eliminated'&&t.status!=='complete'&&t.history.length<4&&guard++<40) step();
  var settle=0;
  while(t.status==='hero'&&settle++<12) step();
  check(t.history.length>=1, 'played a hand before the boundary export');
  if(t.status!=='complete'){
    var mid=G.buildExport(t);
    eq(mid.complete, t.status==='eliminated', 'mid-tournament complete flag');
    eq(mid.mode, 'tournament', 'mode');
    eq(mid.schema, 'gdr-html-export-v1', 'schema');
    eq(mid.format, 'gdr', 'format');
    eq(mid.handLimit, 24, 'review hand-limit slot');
    var midRun=runImport(mid, ['--dry-run', '--allow-incomplete']);
    var midOut=(midRun.stdout||'')+(midRun.stderr||'');
    check(midRun.status===0, 'incomplete import seed '+seed+'\n'+midOut);
    check(midOut.indexOf('chips conserved: True')>=0, 'incomplete chips seed '+seed);
    check(midOut.indexOf('snapshot reconciliation mismatches: 0')>=0, 'incomplete snapshots seed '+seed+'\n'+midOut);
  }
  G.playOut(t, rng);
  eq(t.status, 'complete', 'finished seed '+seed);
  eq(t.stuck, false, 'not stuck seed '+seed);
  eq(t.sawBreak, true, 'break happened seed '+seed);
  eq(G.fieldLeft(t), 1, 'one player left');
  eq(G.chipSum(t), 155000, 'chips at the end');
  var winner=t.roster.filter(function(p){ return p.name===t.winner; })[0];
  eq(winner.stack, 155000, 'winner has every chip');
  eq(winner.place, 1, 'winner is 1st');
  var places=t.roster.map(function(p){ return p.place; }).sort(function(a,b){ return a-b; });
  eq(places.join(','), '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16', 'places 1 through 16');
  check(t.roster.every(function(p){ return p.place===1||p.stack===0; }), 'no rebuys');
  var bb=0, levelHands={};
  t.history.forEach(function(h, i){
    check(h.players[0].name==='Max', 'Max is first');
    check(h.players[0].hole.length===2, 'Max was dealt');
    check(h.tournament.ante===0, 'ante 0');
    check(h.tournament.bb>=bb, 'blinds do not go down');
    bb=h.tournament.bb;
    eq(h.players.reduce(function(s,p){ return s+p.stack; }, 0), 155000, 'hand chip sum '+h.handNo);
    eq(h.players.length, 16, 'full field on the hand');
    if(h.tournament.sentence&&h.result&&h.result.type==='showdown'){
      check(h.tournament.sentence.indexOf('with ')>=0, 'showdown names the hand');
    }
    levelHands[h.tournament.level]=(levelHands[h.tournament.level]||0)+1;
  });
  eq(t.history[0].tournament.sb, 50, 'open at 50/100');
  eq(t.history[0].tournament.bb, 100, 'open bb');
  eq(t.history[8].tournament.bb, 100, 'ninth hand still level 1');
  if(t.history.length>9) eq(t.history[9].tournament.bb, 200, 'tenth hand is level 2');
  var ft=t.history.filter(function(h){ return h.tournament.tablePhase==='final'; });
  if(t.places.Max<=8) check(ft.length>=1, 'Max played the final table');
  else check(t.log.some(function(l){ return l.indexOf('Final table')>=0; }), 'final table was played after Max busted');
  check(t.history.some(function(h){ return h.tournament.tablePhase==='two-table'; }), 'two-table hands');
  check(t.log.some(function(l){ return l.indexOf('Break')>=0; }), 'break log');
  check(t.log.some(function(l){ return l.indexOf('Final table')>=0; }), 'final table log');
  var exp=G.buildExport(t);
  eq(exp.mode, 'tournament', 'export mode');
  eq(exp.names[0], 'Max', 'export hero');
  eq(exp.names.length, 16, 'export names');
  eq(exp.tournament.startingStack, 13000, 'metadata starting stack');
  eq(exp.tournament.finishPlace, t.places.Max, 'finish place');
  eq(exp.tournament.ante, 0, 'metadata ante');
  eq(exp.tournament.noRebuys, true, 'no rebuys flag');
  eq(exp.tournament.payouts.length, 4, 'top 4');
  eq(exp.decisionSnapshots.length, t.decisions.length, 'snapshot per decision');
  eq(exp.commandSequence, exp.decisionSnapshots.length+1, 'command sequence');
  eq(exp.engine.players.reduce(function(s,p){ return s+p.stack; }, 0), exp.totalCents, 'engine chips');
  var run=runImport(exp, ['--dry-run']);
  check(run.status===0, 'import seed '+seed+'\n'+(run.stdout||'')+(run.stderr||''));
  check((run.stdout||'').indexOf('RESULT: PASS')>=0, 'PASS seed '+seed);
  check((run.stdout||'').indexOf('snapshot reconciliation mismatches: 0')>=0, 'no snapshot mismatches');
  console.log('seed '+seed+': winner '+t.winner+', Max '+G.ordinal(t.places.Max)+', '+t.history.length+' hands, '+t.decisions.length+' decisions, break ok');
});

var root=fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
check(root.indexOf("var REGULARS=['Max','Christian','Marshall','Molly','Lauren Alamo','Jack']")>=0, 'cash regulars intact');
check(root.indexOf('href="./tournament/"')>=0, 'cash page links to the tournament');
check(root.indexOf('HAND_LIMIT')>=0, 'cash hand limit remains');
var sw=fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
check(sw.indexOf("c.put('./index.html'")<0, 'service worker does not store every navigation as index.html');
check(sw.indexOf('tournament')>=0, 'service worker knows the tournament');
check(sw.indexOf('gdr-shell-v4')>=0, 'service worker cache version was bumped');
check(sw.indexOf("cache:'no-cache'")>=0, 'app code is revalidated with the network');
check(sw.indexOf('isCode')>=0, 'scripts are not stuck on the first cached copy');

if(fail){
  console.error(fail+' check(s) failed');
  process.exit(1);
}
console.log('All tournament checks passed.');
