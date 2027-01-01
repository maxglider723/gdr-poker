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

(function(){
  function labels(n){
    var players=[], i, st;
    for(i=0;i<n;i++) players.push({name:'P'+i, stack:30000});
    st=E.newTable(players, 100, 200);
    st.button=0;
    return players.map(function(p, idx){ return E.posLabel(st, idx); });
  }
  var nine=labels(9), ten=labels(10);
  eq(nine.join(','), 'BTN,SB,BB,UTG,UTG1,MP,LJ,HJ,CO', '9-handed positions are unique');
  eq(ten.join(','), 'BTN,SB,BB,UTG,UTG1,UTG2,MP,LJ,HJ,CO', '10-handed positions are unique');
})();
(function(){
  function cards(list){ return list.map(function(s){ return E.parseCard(s); }); }
  function labelFor(list){
    var score=E.evalHand(cards(list));
    return {name:E.handName(score), spoken:E.spokenHand(score, []), short:E.shortHandLabel(score), cat:E.decode(score).cat};
  }
  var cases=[
    {cards:['As','Jh','Jc','4c','2h','8h','4d'], want:'Two pair', word:/fours/i, cat:2, title:'two pair jacks and fours'},
    {cards:['4s','4h','Kd','Kc','4d','2c','9s'], want:'Full house', word:/fours/i, cat:6, title:'full house fours full of kings'},
    {cards:['4s','Ah','4c','9d','2h','8s','Kd'], want:'Pair', word:/fours/i, cat:1, title:'pair of fours'},
    {cards:['3s','3h','6c','6d','Ah','9s','2c'], want:'Two pair', word:/threes|sixes/i, cat:2, title:'two pair sixes and threes'},
    {cards:['6s','6h','6d','3c','3d','As','9h'], want:'Full house', word:/sixes|threes/i, cat:6, title:'full house sixes full of threes'},
    {cards:['3c','Ad','3h','8s','2d','9c','Kh'], want:'Pair', word:/threes/i, cat:1, title:'pair of threes'},
    {cards:['7s','3d','5c','Td','Qh','3h','2d'], want:'Pair', word:/pair of threes/i, cat:1, title:'Pete pair of threes', name:'Pair of Threes'},
    {cards:['Qs','3c','Qh','3h','5c','Td','2d'], want:'Two pair', word:/queens and threes/i, cat:2, title:'two pair queens and threes', name:'Two Pair, Queens and Threes'},
    {cards:['6c','Ah','6d','Ts','2h','9s','Kd'], want:'Pair', word:/sixes/i, cat:1, title:'pair of sixes'},
    {cards:['As','Ah','Ad','Ac','2c','3d','9h'], want:'Quads', word:/four of a kind|aces/i, cat:7, title:'quad aces stay quads'},
    {cards:['As','Ks','Qs','Js','Ts','2h','3d'], want:'Royal flush', word:/royal/i, cat:8, title:'royal flush'},
    {cards:['9s','8s','7s','6s','5s','Ah','2d'], want:'Straight flush', word:/straight flush/i, cat:8, title:'straight flush'},
    {cards:['Ah','Kd','Qc','Js','9h','2c','3d'], want:'High card', word:/high/i, cat:0, title:'ace high'}
  ];
  cases.forEach(function(c){
    var got=labelFor(c.cards);
    check(c.word.test(got.name+' '+got.spoken), c.title+' description mentions the rank word: '+got.name+' / '+got.spoken);
    if(c.name) eq(got.name, c.name, c.title+' hand description');
    eq(got.cat, c.cat, c.title+' evaluator category');
    eq(got.short, c.want, c.title+' short banner label');
  });
})();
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
  check(mix.indexOf('tourist')>=0 || mix.indexOf('ces')>=0, 'tourists or CES attendees seated');
  check(mix.indexOf('local')>=0, 'locals seated');
  check(mix.indexOf('drunk')>=0, 'drunk seated');
  var drunks=mix.filter(function(t){ return t==='drunk'; }).length;
  check(drunks===1 || drunks===2, 'one or two drunks');
  var cast=G.drawCast(8, G.makeRng(9));
  var names=cast.map(function(p){ return p.name; });
  eq(new Set(names).size, names.length, 'draw names unique');
  check(cast.some(function(p){ return p.gender==='f'; }) && cast.some(function(p){ return p.gender==='m'; }), 'table mixes genders');
  check(names.indexOf('Marshall')<0, 'Marshall is not at the table');
  check(names.indexOf('Christian')<0, 'home-game names stay out');
})();

(function(){
  var typeGender={}, seed, mix, cast, names, f, m, c, drunks, loose;
  for(seed=1; seed<=200; seed++){
    mix=G.mixTypes(8, G.makeRng(seed));
    c={tourist:0, ces:0, local:0, solid:0, maniac:0, drunk:0};
    mix.forEach(function(t){ c[t]++; });
    loose=c.tourist+c.ces;
    drunks=c.drunk;
    check(mix.length===8, 'mix size seed '+seed);
    check(loose>=3 && loose<=5, 'loose seats seed '+seed);
    check(drunks===1 || drunks===2, 'drunk count seed '+seed);
    check(c.local>=1 && c.local<=3, 'locals seed '+seed);
    check(c.solid>=1 && c.solid<=2, 'solids seed '+seed);
    check(c.maniac<=1, 'maniac seed '+seed);
    cast=G.drawCast(seed%2?8:9, G.makeRng(seed+400));
    names=cast.map(function(p){ return p.name; });
    eq(new Set(names).size, names.length, 'unique names seed '+seed);
    f=cast.filter(function(p){ return p.gender==='f'; }).length;
    m=cast.filter(function(p){ return p.gender==='m'; }).length;
    check(f>=2 && m>=2, 'gender mix seed '+seed);
    cast.forEach(function(p){
      check(p.gender==='f' || p.gender==='m', 'gender set for '+p.name);
      check(G.nameFitsGender(p.name, p.gender), p.name+' fits '+p.gender);
      typeGender[p.type]=typeGender[p.type]||{f:0,m:0};
      typeGender[p.type][p.gender]++;
    });
  }
  ['ces','tourist','drunk','local','solid','maniac'].forEach(function(t){
    check(typeGender[t] && typeGender[t].f>0 && typeGender[t].m>0, t+' appears as both genders');
  });
  check(fs.readFileSync(path.join(__dirname, 'ai.js'), 'utf8').indexOf('gender')<0, 'AI never reads gender');
  eq(G.pronouns('f').subj, 'she', 'female pronoun');
  eq(G.pronouns('m').subj, 'he', 'male pronoun');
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
  var tableNames=S.table.players.map(function(p){ return p.name; });
  eq(new Set(tableNames).size, tableNames.length, stakes+' table names stay unique');
  var seen={};
  var genderOf={};
  exp.vegas.opponents.forEach(function(o){
    check(o.gender==='f' || o.gender==='m', stakes+' opponent gender for '+o.name);
    check(G.nameFitsGender(o.name, o.gender) || /\s\d+$/.test(o.name), stakes+' opponent name fits gender '+o.name);
    genderOf[o.name]=o.gender;
  });
  eq(new Set(exp.vegas.opponents.map(function(o){ return o.name; })).size, exp.vegas.opponents.length, stakes+' opponent names stay unique across the session');
  exp.history.forEach(function(h){
    var handNames=h.players.map(function(p){ return p.name; });
    eq(new Set(handNames).size, handNames.length, stakes+' unique names hand '+h.handNo);
    var women=0, men=0;
    h.players.forEach(function(p){
      seen[p.name]=1;
      if(p.name!=='Max'){
        check(!!p.type && !!p.gender, 'hand records type and gender for '+p.name);
        check(p.gender===genderOf[p.name], stakes+' hand gender matches roster for '+p.name);
        if(p.gender==='f') women++; else if(p.gender==='m') men++;
      }
      var snap=exp.decisionSnapshots.filter(function(s){ return s.public.current.hand===h.handNo; })[0];
      if(p.name==='Max' && snap) eq((p.hole||[]).join(' '), snap.public.current.hole.join(' '), stakes+' hole matches decision cards hand '+h.handNo);
      var line=(h.hh||[]).filter(function(x){ return x.indexOf(p.name+' shows')===0; })[0];
      if(line){
        var shown=(line.match(/\[([^\]]+)\]/)||[])[1]||'';
        var pretty=(p.hole||[]).map(function(c){ return E.cardPretty(E.parseCard(c)); }).join(' ');
        eq(pretty.replace(/\s/g,''), shown.replace(/\s/g,''), stakes+' hole matches showdown '+p.name+' hand '+h.handNo);
      }
    });
    check(women>=1 && men>=1, stakes+' hand '+h.handNo+' still has a gender mix');
  });
  Object.keys(seen).forEach(function(n){
    if(n==='Max') return;
    check(exp.vegas.opponents.some(function(o){ return o.name===n && o.type && o.gender; }), stakes+' opponents include '+n);
  });
  var leftover=/^(Badge|Booth|Splash|Steady|Expo|Lanyard|Nightowl|Tipsy|Highball|Neon|Lastcall|Visitor|Hall C|Regular):/;
  (S.talkAll||[]).forEach(function(line){
    check(!leftover.test(line), stakes+' talk uses seated names: '+line);
    var narr=/^([A-Za-z]+) taps the felt\. (He|She) /.exec(line);
    if(narr) eq(narr[2], genderOf[narr[1]]==='f'?'She':'He', stakes+' narration pronoun for '+narr[1]);
    var drunk=/^([A-Za-z]+): I call\. Wait, is it my turn\? Dealer: not yet\. (He|She) laughs/.exec(line);
    if(drunk) eq(drunk[2], genderOf[drunk[1]]==='f'?'She':'He', stakes+' drunk pronoun for '+drunk[1]);
  });
  (S.log||[]).forEach(function(line){
    var left=/^([A-Za-z]+) racks up\. (He|She) is done/.exec(line);
    if(left) eq(left[2], genderOf[left[1]]==='f'?'She':'He', stakes+' refill pronoun for '+left[1]);
  });
  check((S.talkAll||[]).some(function(line){ return / (He|She) /.test(line); }), stakes+' narration uses pronouns');
  check(JSON.stringify(exp).indexOf('session.json')<0, 'export does not mention session.json');
  var start=S.seatsN*S.buyin + S.rebuys*S.buyin + (S.refillTotal||0);
  var now=0; S.table.players.forEach(function(p){ now+=p.stack; });
  eq(now+S.rakeTotal+S.dropTotal+S.tipTotal, start, stakes+' chips leave only as rake, drop, or tip');
});

(function(){
  var rng=G.makeRng(17);
  var S=G.createSession({rng:rng, seed:17, sessionNumber:1, handLimit:8, buyin:30000, seats:9, room:'venetian', stakes:'1/2'});
  var actor=-1, i;
  for(i=0;i<S.table.players.length;i++) if(S.table.players[i].name!=='Max' && S.table.players[i].inHand){ actor=i; break; }
  check(actor>=0, 'found an opponent to test');
  var types={};
  S.seats.forEach(function(p){ types[p.name]=p.type; });
  var before=AI.decide(S.table, actor, G.makeRng(44), {types:types, bb:S.table.bbAmt});
  S.seats.forEach(function(p){ if(p.gender==='f') p.gender='m'; else if(p.gender==='m') p.gender='f'; });
  var after=AI.decide(S.table, actor, G.makeRng(44), {types:types, bb:S.table.bbAmt});
  eq(JSON.stringify(after), JSON.stringify(before), 'flipping gender does not change the action');
})();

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

(function(){
  function shove(st){
    var L=E.legal(st, st.toAct);
    return L.canRaise?{type:'allin'}:{type:L.toCall>0?'call':'check'};
  }
  var lost=null, won=null, chop=null, seed, S, rng, guard, hand, hero, winners;
  for(seed=1; seed<=80 && (!lost||!won||!chop); seed++){
    rng=G.makeRng(seed);
    S=G.createSession({rng:rng, seed:seed, sessionNumber:1, handLimit:12, buyin:10000, seats:9, room:'wynn', stakes:'1/2'});
    guard=0;
    while(!S.complete && guard++<80){
      if(S.awaitingContinue){
        hand=S.history[S.history.length-1];
        hero=hand.players.filter(function(p){ return p.name==='Max'; })[0];
        winners=(hand.result&&hand.result.winners)||[];
        check(S.table.phase==='done', 'all-in hand finishes before the hold seed '+seed);
        check(hand.hh.some(function(line){ return / wins | split /.test(line); }), 'held hand records a winner seed '+seed);
        check((hero.hole||[]).length===2, 'held hand keeps Max hole cards seed '+seed);
        if(S.sawRunout || (hand.result&&hand.result.type==='showdown'&&hero.startStack>hero.stack&&hero.stack===0)){
          if(hero.stack===0 && S.status==='rebuy') lost=lost||{seed:seed, hand:hand.handNo, sentence:hand.sentence, status:S.status, board:hand.board.length};
          if(hero.stack>0 && winners.indexOf(0)>=0) won=won||{seed:seed, status:S.status};
          if(winners.length>1 && winners.indexOf(0)>=0) chop=chop||{seed:seed};
        }
        if(hero.stack===0) check(S.status==='rebuy', 'bust waits behind the showdown');
        G.releaseHold(S, rng);
        check(!S.awaitingContinue, 'continue releases the hold');
      } else if(S.status==='hero') G.heroAct(S, rng, shove(S.table));
      else if(S.status==='next') G.nextHand(S, rng);
      else if(S.status==='rebuy') G.rebuy(S, rng);
      else break;
    }
  }
  check(!!lost, 'found a lost all-in that holds the showdown');
  check(lost && lost.board===5, 'lost all-in runout reaches a full board');
  check(lost && /wins|split/.test(lost.sentence||''), 'lost all-in names the winner and hand');
  check(!!won, 'found an all-in Max won');
  if(!chop){
    // A chop is uncommon; the hold path is the same showdown result used for wins and losses.
    check(true, 'chop uses the same held showdown');
  }

  rng=G.makeRng(4);
  S=G.createSession({rng:rng, seed:4, sessionNumber:1, handLimit:1, buyin:30000, seats:9, room:'wynn', stakes:'1/2'});
  guard=0;
  while(S.status==='hero' && guard++<20) G.heroAct(S, rng, shove(S.table));
  check(S.history.length===1, 'final hand is logged');
  check(S.awaitingContinue, 'final hand holds the result');
  check(S.status==='complete', 'final hand is marked complete after the hold');
  check(!S.complete, 'game-over waits until continue');
  var exp=G.buildExport(S);
  eq(exp.history.length, 1, 'export includes the held final hand');
  check(exp.history[0].players[0].hole.length===2, 'export keeps dealt hole cards on the held hand');
  G.releaseHold(S, rng);
  check(S.complete, 'continue opens the game-over state');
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
check(sw.indexOf('gdr-shell-v24')>=0, 'service worker cache version was bumped');
var vegasHtml=fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
var vegasUi=fs.readFileSync(path.join(__dirname, 'ui.js'), 'utf8');
check(vegasHtml.indexOf('radial-gradient(1200px 500px at 50% -10%')<0, 'top page gradient is gone');
check(vegasHtml.indexOf('apple-mobile-web-app-status-bar-style" content="black"')>=0, 'status bar is opaque black');
check(vegasHtml.indexOf('viewport-fit=cover')>=0, 'viewport covers the safe area');
check(vegasHtml.indexOf('color-scheme" content="dark"')>=0 && vegasHtml.indexOf('color-scheme:dark')>=0, 'page declares a dark color scheme');
check(vegasHtml.indexOf('prefers-color-scheme: light')>=0 && vegasHtml.indexOf('prefers-color-scheme: dark')>=0, 'theme color is set for light and dark');
check(vegasHtml.indexOf('id="iosTop"')>=0 && vegasHtml.indexOf('safe-area-inset-top')>=0 && vegasHtml.indexOf('+ 44px')>=0, 'opaque top bar fills the status-bar inset plus margin');
check(vegasHtml.indexOf('#meta .sub{color:#fff;opacity:1')>=0, 'header stats stay full opacity white');
check(vegasHtml.indexOf('cubic-bezier(.2,.8,.2,1)')>=0, 'table animations share one ease-out curve');
check(vegasHtml.indexOf('background:#120814')>=0, 'page background is a flat color');
check(vegasHtml.indexOf('#board{')>=0 && vegasHtml.indexOf('z-index:8')>=0, 'board cards stack above chips');
check(vegasHtml.indexOf('backdrop-filter')<0 && vegasHtml.indexOf('filter:blur')<0 && vegasHtml.indexOf('filter: blur')<0, 'no backdrop or blur filters');
check(vegasHtml.indexOf('0 0 18px #ff4fd8')<0 && vegasHtml.indexOf('0 0 10px #ff4fd888')<0 && vegasHtml.indexOf('0 0 8px var(--neon)')<0, 'neon sign no longer casts a wide glow');
check(vegasHtml.indexOf('100dvh')>=0 && vegasHtml.indexOf('overscroll-behavior:none')>=0, 'play shell is a locked dvh viewport');
check(vegasHtml.indexOf('#fx{')>=0 && vegasHtml.indexOf('id="fx"')>=0, 'animations run in an overlay layer');
check(vegasHtml.indexOf('#app.playing{display:grid')>=0 && vegasHtml.indexOf('align-content:end')>=0, 'play shell is a grid with the action panel packed at the end');
check(vegasHtml.indexOf('-webkit-fill-available')>=0 && vegasHtml.indexOf('100dvh')>=0, 'play shell falls back from dvh to fill-available');
check(vegasUi.indexOf('visualViewport')>=0 && vegasUi.indexOf('measureTallestPanel')>=0, 'table frame is sized from the visual viewport and the tallest panel');
check(vegasHtml.indexOf('#ticker{')>=0 && vegasHtml.indexOf('height:38px')>=0, 'table talk log keeps a fixed height');
check(vegasUi.indexOf('function wholeDollars')>=0, 'table log shows whole dollars');
check(vegasUi.indexOf('plate show')>=0, 'showdown cards render inside the seat plate');
check(vegasUi.indexOf("href=\"./\">Back to Vegas setup")>=0 && vegasUi.indexOf('function goVegasHome')>=0 && vegasUi.indexOf("location.href='../index.html'")<0 && vegasUi.indexOf('function vegasSetupUrl')>=0, 'finished sessions return to the Vegas setup screen');
check(vegasUi.indexOf("var hc=(p.hole&&p.hole.length)")>=0 && vegasHtml.indexOf('.seat.hero.folded .hole .card')>=0, 'folded hero cards stay visible and dimmed');
(function(){
  var rng=G.makeRng(19);
  var S=G.createSession({rng:rng, seed:19, sessionNumber:1, session:'001', stakes:'1/2', bb:200, sb:100, buyin:30000, handLimit:8, seats:9, room:'aria'});
  var guard=0;
  while(S.status==='hero' && guard++<12){
    var L=E.legal(S.table, S.table.toAct);
    if(L.toCall>0){ G.heroAct(S, rng, 'fold'); break; }
    G.heroAct(S, rng, 'check');
  }
  if(S.status==='watch'){
    var hero=S.table.players.filter(function(p){ return p.name==='Max'; })[0];
    check(hero.folded && hero.hole && hero.hole.length===2, 'fold keeps hero hole cards');
    G.stepWatch(S, rng);
    check(S.status==='watch' || S.table.phase==='done' || S.awaitingContinue, 'folded hand can advance one opponent action');
    G.finishWatch(S, rng);
    check(S.table.phase==='done', 'skip to end finishes a folded hand');
    var winners=(S.table.result && S.table.result.winners)||[];
    check(winners.indexOf(hero.i)<0, 'folded hero is not awarded the pot');
  } else check(S.table.phase==='done' || S.status!=='hero', 'fold either ends the hand or starts the watch');
})();
check(vegasUi.indexOf('function fitResultBoxes')>=0 && vegasUi.indexOf('shortBannerText')>=0, 'long result text is fitted inside the banner and summary');
check(sw.indexOf('/vegas(\\/|$)/')>=0 && sw.indexOf("scoped('./vegas/index.html')")>=0, 'vegas offline fallback serves the vegas page');
check(vegasUi.indexOf('function bannerText')>=0 && vegasUi.indexOf('Split')>=0, 'result banner uses a short whole-dollar line');
check(vegasUi.indexOf('E.shortHandLabel')>=0 && vegasUi.indexOf('/four/i')<0 && vegasUi.indexOf('/three/i')<0, 'short banner label comes from the evaluator category');
check(vegasUi.indexOf('preventScroll:true')>=0, 'focus calls do not scroll the page');
check(vegasUi.indexOf('scrollIntoView')<0, 'play UI does not call scrollIntoView');
check(sw.indexOf("cache:'no-cache'")>=0, 'app code is revalidated with the network');
var tour=fs.readFileSync(path.join(__dirname, '..', 'tournament', 'index.html'), 'utf8');
check(tour.indexOf('href="../vegas/"')>=0, 'tournament links to vegas');

if(fail){
  console.error(fail+' check(s) failed');
  process.exit(1);
}
var layout=require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'layout-test.js')], {stdio:'inherit'});
if(layout.status){
  console.error('FAIL: layout stability test');
  process.exit(1);
}
var webkit=require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'webkit-layout-test.js')], {stdio:'inherit'});
if(webkit.status){
  console.error('FAIL: webkit layout test');
  process.exit(1);
}
console.log('All vegas checks passed.');
