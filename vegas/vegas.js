/* Vegas $1/$2 and $1/$3 cash trainer.
   Local session numbers V001, V002, … Never reads or advances session.json. */
(function(root){
'use strict';
var E=(typeof GdrVegasEngine!=='undefined')?GdrVegasEngine:require('./engine.js');
var AI=(typeof GdrVegasAI!=='undefined')?GdrVegasAI:require('./ai.js');

var EXPORT_SCHEMA='gdr-html-export-v1';
var DEFAULT_HANDS=36;
var DEFAULT_BUYIN=30000;
var MIN_BUYIN=10000;
var MAX_BUYIN=50000;
var RAKE_CAP=500;
var DROP_AMT=200;
var TIP_AMT=100;
var BIG_POT=8000;

var ROOMS={
  venetian:{id:'venetian', label:'Venetian', rakePct:10, rakeCap:500, drop:true, dropAmt:200},
  wynn:{id:'wynn', label:'Wynn', rakePct:10, rakeCap:500, drop:false, dropAmt:0},
  custom:{id:'custom', label:'Custom', rakePct:10, rakeCap:500, drop:false, dropAmt:200}
};

var PERSONA={
  tourist:'Loose and curious. Calls to see the next card.',
  ces:'CES badge still on. Here between booths and happy to limp.',
  local:'Tight local. Big raises usually mean a real hand.',
  solid:'Solid regular. Picks spots and folds the rest.',
  maniac:'Raises light, talks loud, and dares a call.',
  drunk:'A drink or two in. Calls too much and orders another.'
};
var NAMES={
  m:['Dave','Tony','Luis','Omar','Pete','Hank','Marco','Ray','Vince','Jon','Chris','Ned','Andre','Phil','Marcus','Diego','Owen','Brett','Calvin','Hugh','Leon','Nate','Paul','Seth','Troy','Wes'],
  f:['Maria','Jen','Ava','Priya','Nina','Sofia','Kate','Lena','Rosa','Amy','Beth','June','Tasha','Elle','Chloe','Dana','Elena','Faith','Gina','Holly','Iris','Jade','Kara','Lucia','Paige','Quinn']
};
var NICKS={
  m:['Shades','Snap','Boomer','Slim','Ace','Rio','Chip','Lucky','Vegas','Duke','Rex','Tex'],
  f:['Sunny','Dot','Lux','Mimi','Sky','Fizz','Pepper','Nova','Ruby','Goldie','Dice','Charm']
};
var TYPE_TALK={
  ces:[
    'Anyone else just come off a keynote?',
    'These chairs beat the booth stools.',
    'Is the buffet still open?',
    'My badge is still on. Force of habit.'
  ],
  tourist:[
    'First trip to the Strip this year.',
    'Let it ride.',
    'I should have stayed at the buffet.',
    'Good lights in here.'
  ],
  local:[
    'Long night. I live ten minutes from here.',
    'Keep it moving. I have work tomorrow.',
    'Locals know this room.'
  ],
  solid:[
    'Dealer change soon.',
    'I will take the same coffee.',
    'Nice and steady.'
  ],
  maniac:[
    'Come on, somebody look me up.',
    'I came here to play.',
    'Let us make this interesting.'
  ],
  drunk:[
    'This cocktail is doing the thinking.',
    'I am good. Maybe one more.',
    'Dealer, you are a genius. Or the lights are.',
    'Another round, same as the last one.',
    'Woo, deal me in again.'
  ]
};

var TALK={
  dealer:[
    'Dealer: blinds in.',
    'Dealer: action on the button side.',
    'Dealer: check is good.',
    'Dealer: time, please.',
    'Dealer: pot is right.',
    'Dealer: one player at a time.'
  ],
  floor:[
    'Floor: table stays at nine unless we seat a ten.',
    'Floor: cards stay on the felt.',
    'Floor: one player to a hand.',
    'Floor: verbal is binding.'
  ],
  cocktail:[
    'Cocktail: coffee, soda, water?',
    'Cocktail: same as last orbit?',
    'Cocktail: I can swing back after this hand.'
  ]
};

function makeRng(seed){
  var s=(seed>>>0)||1, calls=0;
  function rng(){ calls++; s=(Math.imul(s, 1664525)+1013904223)>>>0; return s/4294967296; }
  rng.seed=(seed>>>0)||1;
  rng.getCalls=function(){ return calls; };
  return rng;
}
function restoreRng(seed, calls){
  var rng=makeRng(seed), n=calls||0, i;
  for(i=0;i<n;i++) rng();
  return rng;
}
function shuffle(a, rng){
  var i, j, t;
  for(i=a.length-1;i>0;i--){ j=Math.floor(rng()*(i+1)); t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function pick(arr, rng){ return arr[Math.floor(rng()*arr.length)]; }
function money(cents){ return E.chipText(cents); }
function pad3(n){ n=Math.max(1, n|0); return 'V'+(n<10?'00':n<100?'0':'')+n; }

function roomOf(id, customDrop, customTip){
  var base=ROOMS[id]||ROOMS.venetian;
  var drop=base.drop, tip=!!customTip;
  if(base.id==='custom') drop=!!customDrop;
  return {id:base.id, label:base.label, rakePct:10, rakeCap:RAKE_CAP, drop:drop, dropAmt:drop?DROP_AMT:0, tip:tip};
}

function mixTypes(nOpp, rng){
  nOpp=Math.max(1, nOpp||8);
  rng();
  var drunks=rng()<0.28?2:1;
  var maniac=rng()<0.36?1:0;
  var solids=rng()<0.45?2:1;
  var locals=1+Math.floor(rng()*3);
  var loose=nOpp-drunks-maniac-solids-locals;
  if(nOpp>=8){
    while(loose<3 && locals>1){ locals--; loose++; }
    while(loose<3 && solids>1){ solids--; loose++; }
    while(loose<3 && maniac>0){ maniac--; loose++; }
    while(loose<3 && drunks>1){ drunks--; loose++; }
    while(loose>5 && locals<3){ locals++; loose--; }
    while(loose>5 && solids<2){ solids++; loose--; }
    while(loose>5 && !maniac){ maniac=1; loose--; }
    if(locals<1){ locals=1; loose--; }
    if(solids<1){ solids=1; loose--; }
    if(drunks<1){ drunks=1; loose--; }
  }
  var types=[], i, ces=Math.ceil(Math.max(0, loose)/2);
  for(i=0;i<loose;i++) types.push(i<ces?'ces':'tourist');
  for(i=0;i<drunks;i++) types.push('drunk');
  for(i=0;i<locals;i++) types.push('local');
  for(i=0;i<solids;i++) types.push('solid');
  for(i=0;i<maniac;i++) types.push('maniac');
  while(types.length<nOpp) types.push(types.length%2?'tourist':'ces');
  while(types.length>nOpp) types.pop();
  return shuffle(types, rng);
}
function pronouns(gender){
  if(gender==='f') return {subj:'she', obj:'her', poss:'her', Subj:'She', Poss:'Her'};
  return {subj:'he', obj:'him', poss:'his', Subj:'He', Poss:'His'};
}
function nameFitsGender(name, gender){
  return (NAMES[gender]||[]).concat(NICKS[gender]||[]).indexOf(name)>=0;
}
function pickName(gender, used, rng){
  var pool=NAMES[gender].concat(NICKS[gender]).filter(function(n){ return !used[n]; });
  if(!pool.length){
    var extra=2, base=NAMES[gender][0], nick=base;
    while(used[nick]){ nick=base+' '+extra; extra++; }
    return nick;
  }
  return pool[Math.floor(rng()*pool.length)];
}
function pickPerson(type, used, rng, gender){
  gender=gender|| (rng()<0.5?'f':'m');
  var name=pickName(gender, used, rng);
  return {nick:name, name:name, persona:PERSONA[type]||PERSONA.tourist, type:type, gender:gender};
}
function genderPlan(n, rng){
  var genders=[], i, women=Math.floor(n/2);
  if(n>=4 && women<2) women=2;
  if(n>=4 && n-women<2) women=n-2;
  for(i=0;i<n;i++) genders.push(i<women?'f':'m');
  return shuffle(genders, rng);
}
function drawCast(nOpp, rng, used){
  used=used||{};
  var types=mixTypes(nOpp, rng);
  var genders=genderPlan(nOpp, rng);
  var seats=[], i, person;
  for(i=0;i<types.length;i++){
    person=pickPerson(types[i], used, rng, genders[i]);
    used[person.nick]=1;
    seats.push(person);
  }
  return seats;
}
function refillType(S, rng){
  var counts={tourist:0, ces:0, local:0, solid:0, maniac:0, drunk:0};
  S.table.players.forEach(function(p){
    if(p.name==='Max'||p.stack<=0) return;
    var seat=S.seats.filter(function(s){ return s.name===p.name; })[0];
    if(seat&&counts[seat.type]!=null) counts[seat.type]++;
  });
  var loose=(counts.tourist||0)+(counts.ces||0);
  if(counts.drunk<1) return 'drunk';
  if(loose<3) return rng()<0.5?'ces':'tourist';
  if(counts.local<1) return 'local';
  if(counts.solid<1) return 'solid';
  if(counts.drunk<2 && rng()<0.22) return 'drunk';
  if(counts.maniac<1 && rng()<0.3) return 'maniac';
  if(loose<5) return rng()<0.5?'ces':'tourist';
  return rng()<0.5?'local':'solid';
}

function isolationBb(spot, limpers){
  limpers=limpers||0;
  if(limpers<1) return null;
  if(spot==='sb'||spot==='bb') return 5+limpers;
  return 4+limpers;
}
function squeezeMultiple(inPosition, callers){
  return (inPosition?3:4)+Math.max(0, callers||0);
}
function threeBetMultiple(inPosition){ return inPosition?3:4; }

function rakeOn(pot, sawFlop){
  if(!sawFlop||pot<=0) return 0;
  var dollars=Math.floor(pot/1000);
  return Math.min(5, dollars)*100;
}
function dropOn(pot, sawFlop, room, rake){
  if(!room||!room.drop||!sawFlop||!rake||pot-rake<DROP_AMT) return 0;
  return DROP_AMT;
}

function takeFromWinners(st, amount){
  var out={taken:0, maxPaid:0};
  if(amount<=0||!st.result) return out;
  var ids=Object.keys(st.result.winnings||{}).map(Number);
  if(!ids.length) return out;
  var left=Math.floor(amount/100), i, share, w, winShare, totalWin=0;
  ids.forEach(function(id){ totalWin+=st.result.winnings[id]||0; });
  ids.sort(function(a,b){ return (st.result.winnings[b]||0)-(st.result.winnings[a]||0); });
  for(i=0;i<ids.length&&left>0;i++){
    w=st.players[ids[i]];
    winShare=st.result.winnings[ids[i]]||0;
    share=i===ids.length-1?left:Math.min(left, Math.floor(Math.floor(amount/100)*winShare/Math.max(1, totalWin)));
    share=Math.min(share, Math.floor(w.stack/100), left);
    w.stack-=share*100; left-=share; out.taken+=share*100;
    if(w.name==='Max') out.maxPaid+=share*100;
  }
  if(left>0){
    for(i=0;i<ids.length&&left>0;i++){
      w=st.players[ids[i]];
      share=Math.min(left, Math.floor(w.stack/100));
      w.stack-=share*100; left-=share; out.taken+=share*100;
      if(w.name==='Max') out.maxPaid+=share*100;
    }
  }
  return out;
}

function applyEconomics(S, st){
  var pot=st.result?st.result.pot:E.potTotal(st);
  var sawFlop=st.board&&st.board.length>=3;
  var rake=rakeOn(pot, sawFlop);
  var drop=dropOn(pot, sawFlop, S.room, rake);
  var rakeTake=takeFromWinners(st, rake);
  var dropTake=takeFromWinners(st, drop);
  var tip=0;
  var maxWon=false;
  if(st.result&&st.result.winnings){
    Object.keys(st.result.winnings).forEach(function(k){
      if(st.players[k]&&st.players[k].name==='Max'&&st.result.winnings[k]>0) maxWon=true;
    });
  }
  var hero=st.players.filter(function(p){ return p.name==='Max'; })[0];
  if(S.room.tip&&maxWon&&hero&&hero.stack>=TIP_AMT){
    hero.stack-=TIP_AMT;
    tip=TIP_AMT;
  }
  S.rakeTotal+=rakeTake.taken;
  S.dropTotal+=dropTake.taken;
  S.tipTotal+=tip;
  S.maxRakeTotal=(S.maxRakeTotal||0)+rakeTake.maxPaid;
  S.maxDropTotal=(S.maxDropTotal||0)+dropTake.maxPaid;
  S.chipsOnTable=chipSum(st);
  st.hh.push('Rake '+money(rakeTake.taken)+(sawFlop?'':' (no flop, no rake)'));
  if(dropTake.taken) st.hh.push('Jackpot drop '+money(dropTake.taken));
  if(tip) st.hh.push('Dealer tip '+money(tip));
  return {pot:pot, sawFlop:sawFlop, rake:rakeTake.taken, drop:dropTake.taken, tip:tip, maxRake:rakeTake.maxPaid, maxDrop:dropTake.maxPaid, maxWon:maxWon};
}

function chipSum(st){
  var t=0;
  st.players.forEach(function(p){ t+=p.stack; });
  return t;
}
function typesMap(S){
  var o={};
  S.seats.forEach(function(p){ o[p.name]=p.type; });
  return o;
}
function hero(st){ return st.players.filter(function(p){ return p.name==='Max'; })[0]; }

function rememberTalk(S, line){
  if(!line) return;
  S.talk.push(line);
  if(!S.talkAll) S.talkAll=[];
  S.talkAll.push(line);
  if(S.talk.length>8) S.talk=S.talk.slice(-8);
}
function chatter(S, st, rng){
  var line=null, roll=rng();
  var seated=S.seats.filter(function(p){ return p.name!=='Max'; });
  var drunks=seated.filter(function(p){ return p.type==='drunk'; });
  if(st.phase==='done'&&st.result&&st.result.pot>=BIG_POT){
    if(drunks.length&&rng()<0.55){
      var cheer=drunks[Math.floor(rng()*drunks.length)];
      line=cheer.name+': lets go, what a pot. Another round.';
    } else line='Dealer: nice pot. Chips stay in the rail.';
  }
  else if(drunks.length&&roll<0.2){
    var drunk=drunks[Math.floor(rng()*drunks.length)];
    var dpr=pronouns(drunk.gender);
    line=drunk.name+': I call. Wait, is it my turn? Dealer: not yet. '+dpr.Subj+' laughs and waits.';
  }
  else if(seated.length&&roll<0.32){
    var who=seated[Math.floor(rng()*seated.length)];
    var wpr=pronouns(who.gender);
    if(rng()<0.55){
      var bits=TYPE_TALK[who.type]||TYPE_TALK.tourist;
      line=who.name+': '+pick(bits, rng);
    } else {
      line=who.name+' taps the felt. '+wpr.Subj+' is watching the next orbit.';
    }
  }
  else if(roll<0.4) line=pick(TALK.dealer, rng);
  else if(roll<0.5) line=pick(TALK.floor, rng);
  else if(roll<0.6) line=pick(TALK.cocktail, rng);
  rememberTalk(S, line);
}

function runUntil(S, st, rng, stop){
  var guard=0;
  while(st.phase!=='done'&&guard++<700){
    if(st.phase==='betting'){
      if(stop&&stop(st)) return 'pause';
      var i=st.toAct;
      if(i<0||!st.players[i]){ st.phase='roundEnd'; continue; }
      var L=E.legal(st, i), a=null;
      try { a=AI.decide(st, i, rng, {types:typesMap(S), bb:st.bbAmt}); } catch(e){ a=null; }
      if(!a) a=L.toCall>0?{type:'fold'}:{type:'check'};
      if(a.type==='raise'){
        if(!L.canRaise) a=L.toCall>0?{type:'call'}:{type:'check'};
        else {
          if(a.to==null) a.to=L.maxTo;
          a.to=E.r10(a.to);
          if(a.to>L.maxTo) a.to=L.maxTo;
          if(a.to<L.minTo) a.to=Math.min(L.maxTo, L.minTo);
        }
      }
      try { E.act(st, i, a); }
      catch(e1){
        try { E.act(st, i, L.canCheck?{type:'check'}:{type:'fold'}); }
        catch(e2){ S.stuck=true; return 'stuck'; }
      }
    } else if(st.phase==='roundEnd'){
      try {
        var boardBefore=st.board.length;
        E.proceed(st);
        if(st.runout){
          S.sawRunout=true;
          if(S.runoutFrom==null) S.runoutFrom=boardBefore;
        }
      }
      catch(e3){ S.stuck=true; return 'stuck'; }
    } else break;
  }
  return st.phase==='done'?'done':'stuck';
}

function usedNames(S){
  var used={Max:1};
  (S.seenOpponents||[]).forEach(function(o){ used[o.name]=1; });
  if(S.table&&S.table.players) S.table.players.forEach(function(q){ used[q.name]=1; });
  (S.seats||[]).forEach(function(s){ used[s.name]=1; });
  return used;
}
function refillOpponents(S, st, rng){
  var i, p, fresh, used=usedNames(S);
  for(i=0;i<st.players.length;i++){
    p=st.players[i];
    if(p.name==='Max'||p.stack>0) continue;
    var old=p.name;
    var oldSeat=seatOf(S, old);
    var women=S.table.players.filter(function(q){ var s=seatOf(S, q.name); return q.name!=='Max'&&q.stack>0&&s&&s.gender==='f'; }).length;
    var men=S.table.players.filter(function(q){ var s=seatOf(S, q.name); return q.name!=='Max'&&q.stack>0&&s&&s.gender==='m'; }).length;
    var gender=women<men?'f':men<women?'m':(rng()<0.5?'f':'m');
    fresh=pickPerson(refillType(S, rng), used, rng, gender);
    used[fresh.nick]=1;
    fresh.name=fresh.nick;
    p.name=fresh.name; p.stack=S.buyin; p.out=false;
    S.refillTotal=(S.refillTotal||0)+S.buyin;
    S.seats=S.seats.filter(function(s){ return s.name!==old; });
    S.seats.push({name:fresh.name, nick:fresh.nick, persona:fresh.persona, type:fresh.type, gender:fresh.gender, stack:S.buyin});
    noteOpponent(S, fresh, i);
    var left=oldSeat?pronouns(oldSeat.gender):null;
    S.log.push(old+' racks up'+(left?('. '+left.Subj+' is done for now'):'')+'. '+fresh.nick+' sits down with '+money(S.buyin)+'.');
  }
}

function seatOf(S, name){
  for(var i=0;i<S.seats.length;i++) if(S.seats[i].name===name) return S.seats[i];
  return null;
}
function noteOpponent(S, person, seat){
  if(!S.seenOpponents) S.seenOpponents=[];
  if(S.seenOpponents.some(function(o){ return o.name===person.name; })) return;
  S.seenOpponents.push({seat:seat, name:person.name, type:person.type, gender:person.gender, persona:person.persona});
}
function holeStrings(S, p){
  if(S.dealtHoles && S.dealtHoles[p.name]) return S.dealtHoles[p.name].slice();
  return (p.hole||[]).map(E.cardStr);
}
function recordHistory(S, st, econ){
  var players=st.players.map(function(p){
    var seat=seatOf(S, p.name)||{};
    return {name:p.name, stack:p.stack, startStack:p.startStack, hole:holeStrings(S, p), inHand:!!p.inHand, seat:p.i, type:p.name==='Max'?'hero':(seat.type||null), gender:p.name==='Max'?null:(seat.gender||null)};
  });
  if(!players.length||players[0].name!=='Max') throw new Error('Max must sit first for the review export');
  S.history.push({
    handNo:S.history.length+1,
    button:st.button, sb:st.sb, bb:st.bb,
    board:st.board.slice(),
    players:players,
    hh:st.hh.slice(),
    result:st.result,
    sentence:E.winSentence(st),
    vegas:{
      rake:econ.rake, drop:econ.drop, tip:econ.tip, maxRake:econ.maxRake, maxDrop:econ.maxDrop,
      sawFlop:econ.sawFlop, pot:econ.pot,
      sb:st.sbAmt, bb:st.bbAmt
    }
  });
}

function capturePending(S, st){
  var w=widget(st);
  if(!w){ S.pendingSnapshot=null; return; }
  var p=st.players[st.toAct], L=E.legal(st, st.toAct);
  S.pendingSnapshot={
    public:{
      narration:[],
      current:{
        hand:S.history.length+1,
        street:st.street,
        pot:L.pot, toCall:L.toCall, stack:p.stack,
        hole:p.hole.map(E.cardStr),
        board:st.board.map(E.cardStr),
        button:st.players[st.button].name,
        smallBlind:st.players[st.sb].name,
        bigBlind:st.players[st.bb].name,
        sb:st.sbAmt, bb:st.bbAmt
      },
      widget:{
        prompt:w.prompt,
        options:w.options.map(function(o){ return {label:o.label, action:o.action==='allin'?'allin':o.action==='raise'?'raise '+o.to:o.action, danger:!!o.danger}; }),
        allowCustom:!!w.allowCustom,
        canRaise:!!w.canRaise,
        toCall:w.toCall,
        pot:w.pot
      },
      complete:false
    },
    private:{}
  };
}

function finishHand(S, st, rng){
  if(st.phase!=='done'){ S.stuck=true; throw new Error('Hand did not finish'); }
  var econ=applyEconomics(S, st);
  recordHistory(S, st, econ);
  S.lastEcon=econ;
  S.lastSentence=E.winSentence(st);
  if(econ.pot>=BIG_POT) S.celebrate=true;
  chatter(S, st, rng);
  S.pendingRefill=true;
  S.awaitingContinue=true;
  var h=hero(st);
  if(h&&h.stack<=0){
    S.status='rebuy';
    S.log.push('Max is felted. Rebuy or cash out.');
    return S;
  }
  if(S.history.length>=S.handLimit){
    S.status='complete';
    S.complete=false;
    S.reason='hand-limit';
    return S;
  }
  S.status='next';
  return S;
}
function releaseHold(S, rng){
  rng=rng||S._rng;
  if(!S||!S.awaitingContinue) return S;
  if(S.pendingRefill){
    refillOpponents(S, S.table, rng||makeRng(S.seed||1));
    S.pendingRefill=false;
  }
  S.awaitingContinue=false;
  S.sawRunout=false;
  S.runoutFrom=null;
  if(S.status==='complete') S.complete=true;
  return S;
}

function openHand(S, rng){
  var st=S.table;
  E.rotateToName(st, 'Max');
  st.handNo=S.history.length;
  if(!E.startHand(st, rng)){
    S.status='complete'; S.complete=true; S.reason='table-broke';
    return S;
  }
  S.dealtHoles={};
  st.players.forEach(function(p){ S.dealtHoles[p.name]=(p.hole||[]).map(E.cardStr); });
  S.celebrate=false;
  S.sawRunout=false;
  S.runoutFrom=null;
  S.awaitingContinue=false;
  S.pendingRefill=false;
  chatter(S, st, rng);
  var stop=function(s){ return s.phase==='betting'&&s.players[s.toAct]&&s.players[s.toAct].name==='Max'; };
  var how=runUntil(S, st, rng, stop);
  if(how==='stuck') throw new Error('Hand stuck');
  if(how==='pause'){ capturePending(S, st); S.status='hero'; return S; }
  return finishHand(S, st, rng);
}

function createSession(opts){
  opts=opts||{};
  var seed=(opts.seed!=null)?((opts.seed>>>0)||1):((Math.floor(Math.random()*0x7fffffff)||1)>>>0);
  var rng=opts.rng||makeRng(seed);
  if(!rng.seed) rng.seed=seed;
  var seatsN=opts.seats===10?10:9;
  var bb=opts.bb===300?300:200;
  var sb=bb===300?100:100;
  if(opts.sb===100&&opts.bb===300){ sb=100; bb=300; }
  if(opts.stakes==='1/3'){ sb=100; bb=300; }
  var buyin=Math.round(opts.buyin!=null?opts.buyin:DEFAULT_BUYIN);
  if(buyin<MIN_BUYIN) buyin=MIN_BUYIN;
  if(buyin>MAX_BUYIN) buyin=MAX_BUYIN;
  buyin=Math.round(buyin/100)*100;
  var hands=opts.handLimit||DEFAULT_HANDS;
  var room=roomOf(opts.room||'venetian', opts.customDrop, opts.tip);
  var cast=drawCast(seatsN-1, rng, {Max:1});
  var entries=[{name:'Max', stack:buyin}].concat(cast.map(function(c){ return {name:c.name, stack:buyin}; }));
  var st=E.newTable(entries, sb, bb);
  st.button=Math.floor(rng()*entries.length);
  var n=opts.sessionNumber||1;
  var S={
    seed:rng.seed,
    session:opts.session||pad3(n),
    sessionNumber:n,
    mode:'vegas',
    stakes:bb===300?'$1/$3':'$1/$2',
    sb:sb, bb:bb, buyin:buyin, handLimit:hands, seatsN:seatsN,
    room:room, tip:!!opts.tip,
    seats:[{name:'Max', nick:'Max', persona:'Hero', type:'hero', gender:null}].concat(cast),
    seenOpponents:[],
    table:st,
    history:[], decisions:[], decisionSnapshots:[], pendingSnapshot:null,
    status:'hero', complete:false, reason:null, awaitingContinue:false, pendingRefill:false, sawRunout:false, runoutFrom:null,
    rakeTotal:0, dropTotal:0, tipTotal:0, maxRakeTotal:0, maxDropTotal:0, rebuys:0, refillTotal:0, moneyIn:buyin,
    talk:[], talkAll:[], log:[], stuck:false, celebrate:false, lastEcon:null, lastSentence:'',
    created:Date.now(), chipsOnTable:seatsN*buyin
  };
  S.room.tip=!!opts.tip;
  cast.forEach(function(c, idx){ noteOpponent(S, c, idx+1); });
  S.log.push(S.stakes+' · '+money(buyin)+' buy-in · '+seatsN+'-handed · '+hands+' hands.');
  S.log.push(room.label+(room.drop?' · $2 jackpot drop':' · no drop')+(S.room.tip?' · $1 tip on wins':''));
  openHand(S, rng);
  S._rng=rng;
  return S;
}

function normalize(action){
  if(typeof action==='string'){
    var s=action.trim().toLowerCase();
    if(s==='all-in'||s==='allin') return {type:'allin'};
    if(s==='fold'||s==='check'||s==='call') return {type:s};
    var m=/^(?:bet|raise)\s+\$?([0-9,]+(?:\.[0-9]+)?)$/.exec(s);
    if(m){
      var raw=m[1].replace(/,/g,'');
      var n=Number(raw);
      var cents=raw.indexOf('.')>=0?Math.round(n*100):(n%100===0&&n>=100?n:Math.round(n*100));
      return {type:'raise', to:cents};
    }
    throw new Error('Unknown action');
  }
  return action||{type:'check'};
}
function engineAction(input, st){
  var i=st.toAct, L=E.legal(st, i);
  if(input.type==='allin') return L.canRaise?{type:'raise', to:L.maxTo}:(L.toCall>0?{type:'call'}:{type:'check'});
  if(input.type==='raise'||input.type==='bet'){
    var to=E.r10(input.to);
    if(!L.canRaise) return L.toCall>0?{type:'call'}:{type:'check'};
    if(to>L.maxTo) to=L.maxTo;
    if(to<L.minTo) to=L.minTo;
    return {type:'raise', to:to};
  }
  if(input.type==='call'&&L.toCall===0) return {type:'check'};
  if(input.type==='check'&&L.toCall>0) return {type:'fold'};
  return {type:input.type};
}

function heroAct(S, rng, action){
  rng=rng||S._rng;
  if(S.status!=='hero') throw new Error('Max is not facing a decision');
  var st=S.table;
  if(st.phase!=='betting'||!st.players[st.toAct]||st.players[st.toAct].name!=='Max') throw new Error('Not Max to act');
  var input=normalize(action);
  var snap=S.pendingSnapshot;
  var ev=engineAction(input, st);
  E.act(st, st.toAct, ev);
  if(snap){
    S.decisionSnapshots.push(snap);
    S.decisions.push({
      hand:snap.public.current.hand,
      street:snap.public.current.street,
      action:input, engine:ev,
      pot:snap.public.current.pot,
      toCall:snap.public.current.toCall,
      stack:snap.public.current.stack,
      sb:snap.public.current.sb, bb:snap.public.current.bb
    });
    S.pendingSnapshot=null;
  }
  var folded=hero(st);
  if(folded && folded.folded && st.phase!=='done'){
    S.status='watch';
    S.pendingSnapshot=null;
    return S;
  }
  var stop=function(s){ return s.phase==='betting'&&s.players[s.toAct]&&s.players[s.toAct].name==='Max'; };
  var how=runUntil(S, st, rng, stop);
  if(how==='stuck') throw new Error('Hand stuck after Max acted');
  if(how==='pause'){ capturePending(S, st); S.status='hero'; return S; }
  return finishHand(S, st, rng);
}
function stepWatch(S, rng){
  rng=rng||S._rng;
  if(!S || S.status!=='watch') throw new Error('No folded hand to watch');
  var st=S.table;
  if(st.phase==='betting'){
    var i=st.toAct;
    if(i<0||!st.players[i]) st.phase='roundEnd';
    else {
      var L=E.legal(st, i), a=null;
      try { a=AI.decide(st, i, rng, {types:typesMap(S), bb:st.bbAmt}); } catch(e){ a=null; }
      if(!a) a=L.toCall>0?{type:'fold'}:{type:'check'};
      if(a.type==='raise'){
        if(!L.canRaise) a=L.toCall>0?{type:'call'}:{type:'check'};
        else {
          if(a.to==null) a.to=L.maxTo;
          a.to=E.r10(a.to);
          if(a.to>L.maxTo) a.to=L.maxTo;
          if(a.to<L.minTo) a.to=Math.min(L.maxTo, L.minTo);
        }
      }
      try { E.act(st, i, a); }
      catch(e1){
        try { E.act(st, i, L.canCheck?{type:'check'}:{type:'fold'}); }
        catch(e2){ S.stuck=true; throw new Error('Hand stuck after Max folded'); }
      }
    }
  } else if(st.phase==='roundEnd'){
    try {
      var boardBefore=st.board.length;
      E.proceed(st);
      if(st.runout){
        S.sawRunout=true;
        if(S.runoutFrom==null) S.runoutFrom=boardBefore;
      }
    } catch(e3){ S.stuck=true; throw new Error('Hand stuck after Max folded'); }
  }
  if(st.phase==='done') return finishHand(S, st, rng);
  var h=hero(st);
  if(h && !h.folded && st.phase==='betting' && st.players[st.toAct] && st.players[st.toAct].name==='Max'){
    capturePending(S, st);
    S.status='hero';
    return S;
  }
  S.status='watch';
  return S;
}
function finishWatch(S, rng){
  rng=rng||S._rng;
  var guard=0;
  while(S && S.status==='watch' && guard++<800) stepWatch(S, rng);
  return S;
}
function nextHand(S, rng){
  rng=rng||S._rng;
  if(S.awaitingContinue) releaseHold(S, rng);
  if(S.status!=='next') throw new Error('The current hand is still in play');
  return openHand(S, rng);
}
function rebuy(S, rng){
  rng=rng||S._rng;
  if(S.awaitingContinue) releaseHold(S, rng);
  if(S.status!=='rebuy') throw new Error('No rebuy pending');
  var st=S.table, h=hero(st);
  h.stack=S.buyin; h.out=false;
  S.rebuys++;
  S.moneyIn+=S.buyin;
  S.chipsOnTable=chipSum(st);
  S.log.push('Max rebuys for '+money(S.buyin)+'.');
  if(S.history.length>=S.handLimit){
    S.status='complete'; S.complete=true; S.reason='hand-limit';
    return S;
  }
  S.status='next';
  return openHand(S, rng);
}
function cashOut(S){
  if(S.status!=='rebuy'&&S.status!=='next'&&S.status!=='hero'&&S.status!=='watch') throw new Error('Cannot cash out now');
  S.status='complete'; S.complete=true; S.reason=S.status==='complete'?'cash-out':(hero(S.table).stack<=0?'busted':'cash-out');
  S.reason=hero(S.table)&&hero(S.table).stack<=0?'busted':'cash-out';
  return S;
}

function quickSizes(o){
  o=o||{};
  if(o.street!=='preflop') return [];
  var bb=o.bb||200, buttons=[];
  function finish(id, title, raw, applies){
    if(!applies||!o.canRaise){
      buttons.push({id:id, label:title, enabled:false, to:null, allin:false, action:null});
      return;
    }
    var to=E.r10(raw);
    if(to>o.maxTo) to=o.maxTo;
    if(o.minTo!=null&&to<o.minTo) to=Math.min(o.maxTo, o.minTo);
    to=E.r10(to);
    if(to>o.maxTo) to=o.maxTo;
    var allin=to>=o.maxTo;
    if(allin) to=o.maxTo;
    buttons.push({
      id:id,
      label:allin?('All-in '+money(to)):(title+' '+money(to)),
      enabled:true, to:to, allin:allin, action:allin?'allin':'raise'
    });
  }
  var isoBb=isolationBb(o.spot, o.limpers);
  finish('iso', 'Raise over limpers', isoBb==null?0:bb*isoBb, isoBb!=null&&o.streetRaises===0);
  var facing=o.streetRaises===1&&o.raiseTo>0;
  var ip=o.spot==='ip';
  var callers=o.callers||0;
  var squeezeTitle=callers>0?'Squeeze':'3-bet';
  finish('squeeze', squeezeTitle, facing?o.raiseTo*squeezeMultiple(ip, callers):0, !!facing);
  if(o.streetRaises===0&&!(o.limpers>0)) finish('open', 'Open 4 BB', bb*4, true);
  return buttons;
}
function quickFromState(st){
  var i=st.toAct, p=st.players[i], bb=st.bbAmt||200, L=E.legal(st, i);
  var spot=i===st.bb?'bb':i===st.sb?'sb':'ip';
  var limpers=0, callers=0, q;
  if(st.street==='preflop'&&st.streetRaises===0){
    for(q=0;q<st.players.length;q++){
      var lp=st.players[q];
      if(lp.i!==i&&lp.inHand&&!lp.folded&&lp.i!==st.bb&&lp.bet>=bb) limpers++;
    }
  }
  if(st.street==='preflop'&&st.streetRaises===1){
    for(q=0;q<st.players.length;q++){
      var c=st.players[q];
      if(c.i!==i&&c.inHand&&!c.folded&&c.i!==st.streetAggressor&&c.bet>=st.currentBet) callers++;
    }
  }
  return quickSizes({
    street:st.street, streetRaises:st.streetRaises, limpers:limpers, callers:callers,
    spot:spot, bb:bb, raiseTo:st.currentBet, stackChips:p.stack+p.bet,
    maxTo:L.maxTo, minTo:L.minTo, canRaise:L.canRaise
  });
}

function widget(st){
  if(!st||st.phase!=='betting'||st.toAct<0) return null;
  var i=st.toAct, p=st.players[i];
  if(!p||p.name!=='Max') return null;
  var L=E.legal(st, i), opts=[], bb=st.bbAmt;
  if(L.toCall>0){
    opts.push({label:'Fold', action:'fold', kind:'fold'});
    var callAll=L.toCall>=p.stack;
    opts.push({label:(callAll?'Call all-in ':'Call ')+money(L.toCall), action:'call', kind:'call', danger:callAll});
  } else opts.push({label:'Check', action:'check', kind:'check'});
  if(L.canRaise){
    var verb=st.currentBet===0?'Bet ':'Raise to ';
    function add(to, label, kind){
      to=E.r10(to);
      if(to<L.minTo||to>=L.maxTo) return;
      if(opts.some(function(o){ return o.to===to; })) return;
      opts.push({label:label, action:'raise', to:to, kind:kind});
    }
    if(st.street==='preflop'&&st.streetRaises===0&&!(st.players.some(function(q){ return q.inHand&&!q.folded&&q.i!==st.bb&&q.bet>=bb&&q.i!==i; }))){
      add(bb*4, 'Open to '+money(bb*4)+' (4 BB)', 'open');
    } else if(st.street==='preflop'&&st.streetRaises===0){
      add(bb*4, verb+money(bb*4), 'open');
    }
    var pot=L.pot;
    var third=E.r10(Math.max(L.minTo, st.currentBet+Math.max(bb, Math.round(pot/3))));
    var half=E.r10(Math.max(L.minTo, st.currentBet+Math.max(bb, Math.round(pot/2))));
    var threeQ=E.r10(Math.max(L.minTo, st.currentBet+Math.max(bb, Math.round(pot*0.75))));
    var potTo=E.r10(st.currentBet+L.pot+L.toCall);
    if(st.street!=='preflop'||st.streetRaises>0){
      add(third, verb+money(third)+' (~1/3)', 'third');
      add(half, verb+money(half)+' (~1/2)', 'half');
      add(threeQ, verb+money(threeQ)+' (~3/4)', 'threeq');
      if(potTo<L.maxTo&&potTo>=L.minTo) add(potTo, verb+money(potTo)+' (pot)', 'pot');
    }
    function dropFiller(){
      var order=L.toCall>0?['pot','open','threeq','third','half']:['open','pot','threeq','third','half'];
      for(var k=0;k<order.length;k++){
        var idx=-1, j;
        for(j=0;j<opts.length;j++) if(opts[j].kind===order[k]){ idx=j; break; }
        if(idx>=0){ opts.splice(idx,1); return true; }
      }
      return false;
    }
    while(opts.length>5){ if(!dropFiller()) break; }
    opts.push({label:'All-in '+money(p.stack), action:'allin', to:L.maxTo, kind:'allin', danger:true});
  }
  return {
    prompt:(L.toCall?money(L.toCall)+' to call · ':'')+'Pot '+money(L.pot)+' · '+E.bbText(p.stack, bb),
    options:opts.slice(0, 6),
    allowCustom:!!L.canRaise,
    minRaiseTo:L.canRaise?L.minTo:null,
    maxRaiseTo:L.canRaise?L.maxTo:null,
    canRaise:!!L.canRaise,
    toCall:L.toCall, pot:L.pot,
    quick:quickFromState(st)
  };
}

function cents(n){ return Math.round(n); }
function moneyStr(c){ return (c/100).toFixed(2); }

function buildExport(S){
  var st=S.table;
  var names=['Max'].concat(S.seats.filter(function(p){ return p.name!=='Max'; }).map(function(p){ return p.name; }));
  var doneHands=S.history.length;
  var snaps=S.decisionSnapshots.filter(function(s){ return s.public.current.hand<=doneHands; });
  var decisions=S.decisions.filter(function(d){ return d.hand<=doneHands; });
  var history=S.history.map(function(h){
    return {
      handNo:h.handNo, button:h.button, sb:h.sb, bb:h.bb,
      board:h.board.slice(),
      hh:h.hh.slice(),
      players:h.players.map(function(p){
        return {name:p.name, stack:cents(p.stack), startStack:cents(p.startStack), hole:(p.hole||[]).map(function(c){ return typeof c==='number'?E.cardStr(c):c; }), seat:p.seat, type:p.type||null, gender:p.gender||null};
      }),
      vegas:h.vegas,
      sentence:h.sentence||null
    };
  });
  snaps=snaps.map(function(s, i){
    var cur=JSON.parse(JSON.stringify(s.public.current));
    cur.pot=moneyStr(cur.pot);
    cur.toCall=moneyStr(cur.toCall);
    cur.stack=moneyStr(cur.stack);
    return {
      commandSequence:i+1,
      public:{narration:s.public.narration||[], current:cur, widget:s.public.widget, complete:false},
      private:{commandSequence:i+1}
    };
  });
  var h=hero(st);
  var cashout=h?h.stack:0;
  var profit=cashout-S.moneyIn;
  return {
    schema:EXPORT_SCHEMA,
    format:'gdr',
    mode:'vegas',
    session:S.session,
    sessionLabel:S.session,
    handLimit:S.handLimit,
    blinds:{sb:S.sb, bb:S.bb},
    buyin:S.buyin,
    names:st.players.map(function(p){ return p.name; }),
    initialButton:history.length?history[0].button:0,
    totalCents:S.seatsN*S.buyin,
    deals:[],
    hands:history,
    history:history,
    decisions:JSON.parse(JSON.stringify(decisions)),
    decisionSnapshots:snaps,
    stages:[],
    audit:[],
    engine:{players:st.players.map(function(p){ return {name:p.name, stack:p.stack, startStack:p.startStack, hole:[], bet:0, contrib:0}; }), handNo:history.length, phase:S.complete?'done':'betting', button:st.button, sb:st.sb, bb:st.bb, board:[], hh:[], street:''},
    focus:[],
    complete:!!S.complete,
    reason:S.reason||null,
    commandSequence:snaps.length+1,
    cashout:cashout,
    profit:profit,
    cashoutMoney:money(cashout),
    profitMoney:(profit>=0?'+':'-')+money(Math.abs(profit)).replace('$','$'),
    source:'html-player',
    created:S.created,
    exportedAt:Date.now(),
    vegas:{
      mode:'vegas',
      stakes:S.stakes,
      sb:S.sb, bb:S.bb,
      buyin:S.buyin,
      buyinMoney:money(S.buyin),
      room:S.room.id,
      roomLabel:S.room.label,
      seats:S.seatsN,
      handLimit:S.handLimit,
      rakeTotal:S.rakeTotal,
      dropTotal:S.dropTotal,
      tipTotal:S.tipTotal,
      maxRake:S.maxRakeTotal||0,
      maxDrop:S.maxDropTotal||0,
      rakeMoney:money(S.rakeTotal),
      dropMoney:money(S.dropTotal),
      tipMoney:money(S.tipTotal),
      maxRakeMoney:money(S.maxRakeTotal||0),
      maxDropMoney:money(S.maxDropTotal||0),
      rebuys:S.rebuys,
      moneyIn:S.moneyIn,
      net:profit,
      netMoney:(profit>=0?'+':'-')+'$'+(Math.abs(profit)/100).toFixed(2),
      jackpotDrop:!!S.room.drop,
      dealerTip:!!S.room.tip,
      sessionLabel:S.session,
      opponents:(S.seenOpponents||[]).slice()
    }
  };
}
function exportFilename(S){
  if(S&&S.session) return 'gdr-vegas-'+S.session+'-hand-history.json';
  return 'gdr-vegas-hand-history.json';
}
function publicView(S){
  var st=S.table, h=hero(st);
  return {
    status:S.status, hand:S.history.length+(st.phase==='done'?0:1),
    handLimit:S.handLimit, stakes:S.stakes,
    stack:h?h.stack:0, widget:S.status==='hero'?widget(st):null,
    sentence:st.phase==='done'?E.winSentence(st):'',
    talk:S.talk.slice(), log:S.log.slice(-8)
  };
}
function playOut(S, rng, heroDecide){
  rng=rng||S._rng;
  var guard=0;
  while(!S.complete&&guard++<4000){
    if(S.awaitingContinue){ releaseHold(S, rng); continue; }
    if(S.status==='complete') break;
    if(S.status==='watch'){ finishWatch(S, rng); continue; }
    if(S.status==='hero'){
      var st=S.table;
      var a=heroDecide?heroDecide(st, rng):AI.decide(st, st.toAct, rng, {types:typesMap(S)});
      heroAct(S, rng, a);
    } else if(S.status==='next') nextHand(S, rng);
    else if(S.status==='rebuy') rebuy(S, rng);
    else break;
  }
  return S;
}

var api={
  EXPORT_SCHEMA:EXPORT_SCHEMA, DEFAULT_HANDS:DEFAULT_HANDS,
  DEFAULT_BUYIN:DEFAULT_BUYIN, MIN_BUYIN:MIN_BUYIN, MAX_BUYIN:MAX_BUYIN,
  RAKE_CAP:RAKE_CAP, DROP_AMT:DROP_AMT, TIP_AMT:TIP_AMT, BIG_POT:BIG_POT, ROOMS:ROOMS, NAMES:NAMES, NICKS:NICKS,
  makeRng:makeRng, restoreRng:restoreRng, pad3:pad3, money:money, roomOf:roomOf,
  mixTypes:mixTypes, drawCast:drawCast, pronouns:pronouns, nameFitsGender:nameFitsGender,
  isolationBb:isolationBb, squeezeMultiple:squeezeMultiple, threeBetMultiple:threeBetMultiple,
  rakeOn:rakeOn, dropOn:dropOn, quickSizes:quickSizes, widget:widget,
  createSession:createSession, heroAct:heroAct, stepWatch:stepWatch, finishWatch:finishWatch, nextHand:nextHand, rebuy:rebuy, cashOut:cashOut, releaseHold:releaseHold,
  buildExport:buildExport, exportFilename:exportFilename, publicView:publicView, playOut:playOut
};
if(typeof module!=='undefined'&&module.exports) module.exports=api;
root.GdrVegas=api;
if(typeof window!=='undefined') window.GdrVegas=api;
})(typeof globalThis!=='undefined'?globalThis:this);
