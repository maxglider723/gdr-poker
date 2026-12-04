/* 16-player, two-table home tournament.
   Max is the 2nd-place season seed and starts with the second-largest stack.
   The other table is dealt in the background. At 8 players the tournament
   pauses on a break, then plays the final table to a winner. */
(function(root){
'use strict';
var E=(typeof GdrTournamentEngine!=='undefined')?GdrTournamentEngine:require('./engine.js');
var AI=(typeof GdrTournamentAI!=='undefined')?GdrTournamentAI:require('./ai.js');

var EXPORT_SCHEMA='gdr-html-export-v1';
var CHIP_SCALE=100;
var HAND_LIMIT_SLOT=24;
var PAID=4;
var BUYIN=20;
var PRIZE=320;

var PAYOUTS=[
  {place:1, label:'1st', pct:50, amount:160},
  {place:2, label:'2nd', pct:25, amount:80},
  {place:3, label:'3rd', pct:15, amount:48},
  {place:4, label:'4th', pct:10, amount:32}
];

/* Season seeds. 1st has the chip lead. Max finished 2nd. */
var ROSTER=[
  {name:'Jack', seed:1, stack:15000, style:'Tight-aggressive', note:'Season champion. Selective opens, real raises, respects big bets.'},
  {name:'Max', seed:2, stack:13000, style:'Hero', note:'2nd in the season. Second-largest starting stack.'},
  {name:'Lauren Alamo', seed:3, stack:12000, style:'Loose and sticky', note:'Sees a lot of flops and does not like to let go.'},
  {name:'Christian', seed:4, stack:11500, style:'Loose-aggressive', note:'Wide opens, barrels, and pressure.'},
  {name:'Molly', seed:5, stack:11000, style:'Loose-passive', note:'Limps and calls. Shows up with hands at showdown.'},
  {name:'Marshall', seed:6, stack:10500, style:'Tight value', note:'Few bluffs. When he raises, it is usually strong.'},
  {name:'Jimmy', seed:7, stack:10000, style:'Calling station', note:'Calls too often. Do not bluff him off a pair.'},
  {name:'Lauren Bauer', seed:8, stack:10000, style:'Tight-passive', note:'Plays few hands and rarely raises.'},
  {name:'Will', seed:9, stack:9500, style:'Sticky passive', note:'Calls down in big pots with made hands.'},
  {name:'Julie', seed:10, stack:9000, style:'Tight-passive', note:'Folds a lot preflop and checks it down.'},
  {name:'John', seed:11, stack:8500, style:'Tight-passive', note:'Straightforward. Raises mean a real hand.'},
  {name:'Jake', seed:12, stack:8000, style:'Loose-aggressive', note:'Active, especially in position.'},
  {name:'Jake Phillips', seed:13, stack:7500, style:'3-bet happy', note:'A looser Jake. Light 3-bets and floats.'},
  {name:'Riley', seed:14, stack:7000, style:'Loose-aggressive', note:'Home-game regular. Steals and barrels.'},
  {name:'Dana', seed:15, stack:6500, style:'ICM nit', note:'Folds to pressure, especially near the bubbles.'},
  {name:'Sam', seed:16, stack:6000, style:'Short-stack shover', note:'Looks for a spot to stick the chips in.'}
];

var BLINDS=[
  {level:1, sb:50, bb:100, ante:0, hands:9},
  {level:2, sb:100, bb:200, ante:0, hands:9},
  {level:3, sb:150, bb:300, ante:0, hands:9},
  {level:4, sb:200, bb:400, ante:0, hands:9},
  {level:5, sb:300, bb:600, ante:0, hands:8},
  {level:6, sb:400, bb:800, ante:0, hands:8},
  {level:7, sb:500, bb:1000, ante:0, hands:8},
  {level:8, sb:600, bb:1200, ante:0, hands:8},
  {level:9, sb:800, bb:1600, ante:0, hands:8},
  {level:10, sb:1000, bb:2000, ante:0, hands:8},
  {level:11, sb:1500, bb:3000, ante:0, hands:8},
  {level:12, sb:2000, bb:4000, ante:0, hands:8},
  {level:13, sb:3000, bb:6000, ante:0, hands:8},
  {level:14, sb:4000, bb:8000, ante:0, hands:8},
  {level:15, sb:5000, bb:10000, ante:0, hands:8},
  {level:16, sb:8000, bb:16000, ante:0, hands:8},
  {level:17, sb:10000, bb:20000, ante:0, hands:8},
  {level:18, sb:15000, bb:30000, ante:0, hands:0}
];

function totalChips(){
  var t=0; ROSTER.forEach(function(p){ t+=p.stack; }); return t;
}
function makeRng(seed){
  var s=(seed>>>0)||1;
  var calls=0;
  function rng(){
    calls++;
    s=(Math.imul(s, 1664525)+1013904223)>>>0;
    return s/4294967296;
  }
  rng.seed=s===0?1:(seed>>>0)||1;
  rng.getCalls=function(){ return calls; };
  return rng;
}
function restoreRng(seed, calls){
  var rng=makeRng(seed);
  var n=calls||0, i;
  for(i=0;i<n;i++) rng();
  return rng;
}
function shuffle(a, rng){
  var i, j, t;
  for(i=a.length-1;i>0;i--){ j=Math.floor(rng()*(i+1)); t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function ordinal(n){
  var s=['th','st','nd','rd'], v=n%100;
  return n+(s[(v-20)%10]||s[v]||s[0]);
}
function rosterBy(T, name){
  for(var i=0;i<T.roster.length;i++) if(T.roster[i].name===name) return T.roster[i];
  return null;
}
function fieldLeft(T){
  var n=0;
  T.roster.forEach(function(p){ if(p.stack>0) n++; });
  return n;
}
function currentBlinds(T){ return BLINDS[Math.min(T.blindLevel, BLINDS.length-1)]; }
function peekBlinds(T){
  var spec=currentBlinds(T);
  if(spec.hands&&T.handsThisLevel>=spec.hands&&T.blindLevel<BLINDS.length-1) return BLINDS[T.blindLevel+1];
  return spec;
}
function handsUntil(T){
  var spec=currentBlinds(T);
  if(!spec.hands) return null;
  return Math.max(0, spec.hands-T.handsThisLevel);
}
function heroTable(T){ return T.tables[T.heroTable]||T.tables[0]; }
function otherTable(T){
  if(T.phase!=='two-table') return null;
  return T.tables[T.heroTable===0?1:0];
}
function tableOf(T, name){
  for(var t=0;t<T.tables.length;t++){
    var st=T.tables[t]; if(!st) continue;
    for(var i=0;i<st.players.length;i++) if(st.players[i].name===name&&(st.players[i].stack>0||st.players[i].inHand)) return t;
  }
  return -1;
}
function maxAlive(T){ var m=rosterBy(T,'Max'); return !!(m&&m.stack>0); }
function syncStacks(T){
  T.tables.forEach(function(st){
    if(!st) return;
    st.players.forEach(function(p){
      var r=rosterBy(T, p.name);
      if(r) r.stack=p.stack;
    });
  });
}
function chipsNow(T, name){
  for(var ti=0;ti<T.tables.length;ti++){
    var st=T.tables[ti]; if(!st) continue;
    for(var i=0;i<st.players.length;i++){
      var p=st.players[i];
      if(p.name!==name) continue;
      if(st.phase==='done'||st.phase==='idle'||st.phase==='over') return p.stack;
      return p.stack+p.contrib;
    }
  }
  var r=rosterBy(T, name);
  return r?r.stack:0;
}
function chipSum(T){
  var s=0, seen={};
  T.tables.forEach(function(st){
    if(!st) return;
    s+=E.chipTotal(st);
    st.players.forEach(function(p){ seen[p.name]=1; });
  });
  T.roster.forEach(function(p){ if(!seen[p.name]) s+=p.stack; });
  return s;
}
function assertChips(T){
  var s=chipSum(T);
  if(s!==T.totalChips){
    T.stuck=true;
    throw new Error('Chip conservation failed: '+s+' vs '+T.totalChips);
  }
}
function ctx(T, st){
  var b=currentBlinds(T);
  var left=Math.max(1, fieldLeft(T));
  return {bb:(st&&st.bbAmt)||b.bb, sb:(st&&st.sbAmt)||b.sb, playersRemaining:left, paid:PAID, avgStack:T.totalChips/left, phase:T.phase==='final'?'final':T.phase};
}
function maybeAdvance(T){
  var spec=currentBlinds(T);
  if(spec.hands&&T.handsThisLevel>=spec.hands&&T.blindLevel<BLINDS.length-1){
    T.blindLevel++;
    T.handsThisLevel=0;
    T.log.push('Blinds up to '+BLINDS[T.blindLevel].sb+'/'+BLINDS[T.blindLevel].bb);
  }
}
function applyBlinds(st, T){
  var b=currentBlinds(T);
  E.setBlinds(st, b.sb, b.bb);
}
function runUntil(st, rng, T, stop){
  var guard=0;
  while(st.phase!=='done'&&guard++<600){
    if(st.phase==='betting'){
      if(stop&&stop(st)) return 'pause';
      var i=st.toAct;
      if(i<0||!st.players[i]){ st.phase='roundEnd'; continue; }
      var L=E.legal(st, i), a=null;
      try { a=AI.decide(st, i, rng, ctx(T, st)); } catch(e){ a=null; }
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
        catch(e2){ T.stuck=true; return 'stuck'; }
      }
    } else if(st.phase==='roundEnd'){
      try { E.proceed(st); }
      catch(e3){ T.stuck=true; return 'stuck'; }
    } else { T.stuck=true; return 'stuck'; }
  }
  if(st.phase!=='done'){ T.stuck=true; return 'stuck'; }
  return 'done';
}
function bustsFrom(st, T){
  var out=[];
  st.players.forEach(function(p){
    if(p.inHand&&p.stack===0&&!T.places[p.name]) out.push({name:p.name, startStack:p.startStack});
  });
  return out;
}
function awardPlaces(T, busts){
  busts=busts.filter(function(b){ return !T.places[b.name]; });
  if(!busts.length) return;
  var before=fieldLeft(T)+busts.length;
  busts.sort(function(a,b){
    if(a.startStack!==b.startStack) return a.startStack-b.startStack;
    return a.name<b.name?-1:a.name>b.name?1:0;
  });
  busts.forEach(function(b, k){
    var place=before-k;
    T.places[b.name]=place;
    var r=rosterBy(T, b.name); if(r) r.place=place;
    T.eliminated.push({name:b.name, place:place, startStack:b.startStack});
    T.log.push(b.name+' finishes '+ordinal(place));
  });
}
function checkWinner(T){
  var live=T.roster.filter(function(p){ return p.stack>0; });
  if(live.length!==1) return false;
  var w=live[0];
  T.places[w.name]=1; w.place=1; T.winner=w.name;
  T.phase='complete'; T.status='complete'; T.breakPending=false;
  if(!T.maxFinish&&T.places.Max) T.maxFinish=T.places.Max;
  T.log.push(w.name+' wins the tournament');
  return true;
}
function markMax(T){
  if(!maxAlive(T)&&T.places.Max&&!T.maxFinish) T.maxFinish=T.places.Max;
}
function roundToChips(n){ return Math.round(n/10)*10; }
/* Isolation raise, in big blinds. IP 4+1 per limper, SB 5+1 per limper,
   BB 6+1 per limper after the first. No size when nobody has limped. */
function isolationBb(spot, limpers){
  limpers=limpers||0;
  if(limpers<1) return null;
  if(spot==='bb') return 6+Math.max(0, limpers-1);
  if(spot==='sb') return 5+limpers;
  return 4+limpers;
}
/* 3-bet / squeeze multiple of the open. IP 3x, blinds 4x, plus 1x per caller. */
function squeezeMultiple(inPosition, callers){
  return (inPosition?3:4)+Math.max(0, callers||0);
}
function quickSizes(o){
  o=o||{};
  if(o.street!=='preflop') return [];
  var bb=o.bb||100, buttons=[];
  var stackBB=(o.stackChips||0)/bb;
  var short=stackBB<=15;
  function finish(id, title, raw, applies){
    if(!applies||!o.canRaise){
      buttons.push({id:id, label:title, enabled:false, to:null, allin:false, action:null});
      return;
    }
    var to=short?o.maxTo:roundToChips(raw);
    if(!short){
      if(to>o.maxTo) to=o.maxTo;
      if(o.minTo!=null&&to<o.minTo) to=Math.min(o.maxTo, o.minTo);
      to=roundToChips(to);
      if(to>o.maxTo) to=o.maxTo;
    }
    var allin=!!short||to>=o.maxTo;
    if(allin) to=o.maxTo;
    buttons.push({
      id:id,
      label:allin?('All-in '+E.chipText(to)):(title+' '+E.chipText(to)),
      enabled:true,
      to:to,
      allin:allin,
      action:allin?'allin':'raise'
    });
  }
  var isoBb=isolationBb(o.spot, o.limpers);
  finish('iso', 'Raise over limpers', isoBb==null?0:bb*isoBb, isoBb!=null&&o.streetRaises===0);
  var facing=o.streetRaises===1&&o.raiseTo>0;
  finish('squeeze', 'Squeeze / 3-bet', facing?o.raiseTo*squeezeMultiple(o.spot==='ip', o.callers):0, !!facing);
  if(o.streetRaises===0&&!(o.limpers>0)) finish('open', 'Open 2.5x', bb*2.5, true);
  return buttons;
}
function quickFromState(st){
  var i=st.toAct, p=st.players[i], bb=st.bbAmt||100, L=E.legal(st, i);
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
    opts.push({label:(callAll?'Call all-in ':'Call ')+E.chipText(L.toCall), action:'call', kind:'call', danger:callAll});
  } else opts.push({label:'Check', action:'check', kind:'check'});
  if(L.canRaise){
    var verb=st.currentBet===0?'Bet ':'Raise to ';
    function add(to, label, kind){
      to=E.r10(to);
      if(to<L.minTo||to>=L.maxTo) return;
      if(opts.some(function(o){ return o.to===to; })) return;
      opts.push({label:label, action:'raise', to:to, kind:kind});
    }
    if(st.street==='preflop'&&st.streetRaises===0){
      add(Math.max(L.minTo, E.r10(bb*2.5)), verb+E.chipText(E.r10(Math.max(L.minTo, bb*2.5))), 'open');
      add(Math.max(L.minTo, E.r10(bb*3)), verb+E.chipText(E.r10(Math.max(L.minTo, bb*3))), 'three');
    } else if(st.currentBet>0){
      add(L.minTo, 'Raise to '+E.chipText(L.minTo)+' (min)', 'min');
      add(E.r10(st.currentBet*3), 'Raise to '+E.chipText(E.r10(st.currentBet*3)), '3x');
    } else {
      add(L.minTo, 'Bet '+E.chipText(L.minTo)+' (min)', 'min');
      var twoThird=E.r10(Math.max(L.minTo, L.pot*0.66));
      add(twoThird, 'Bet '+E.chipText(twoThird)+' (2/3)', 'twothird');
    }
    var potTo=E.r10(st.currentBet+L.pot+L.toCall);
    if(potTo<L.maxTo&&potTo>=L.minTo) add(potTo, verb+E.chipText(potTo)+' (pot)', 'pot');
    opts.push({label:'All-in '+E.chipText(p.stack), action:'allin', to:L.maxTo, kind:'allin', danger:true});
  }
  return {
    prompt:(L.toCall?E.chipText(L.toCall)+' to call · ':'')+'Pot '+E.chipText(L.pot)+' · '+E.bbText(p.stack, bb),
    options:opts.slice(0, 6),
    allowCustom:!!L.canRaise,
    minRaiseTo:L.canRaise?L.minTo:null,
    maxRaiseTo:L.canRaise?L.maxTo:null,
    canRaise:!!L.canRaise,
    toCall:L.toCall,
    pot:L.pot,
    quick:quickFromState(st)
  };
}
function capturePending(T, st){
  var w=widget(st);
  if(!w) { T.pendingSnapshot=null; return; }
  var p=st.players[st.toAct];
  var L=E.legal(st, st.toAct);
  T.pendingSnapshot={
    public:{
      narration:[],
      current:{
        hand:T.history.length+1,
        street:st.street,
        pot:L.pot,
        toCall:L.toCall,
        stack:p.stack,
        hole:p.hole.map(E.cardStr),
        board:st.board.map(E.cardStr),
        button:st.players[st.button].name,
        smallBlind:st.players[st.sb].name,
        bigBlind:st.players[st.bb].name,
        playersRemaining:fieldLeft(T),
        tablePhase:T.phase,
        sb:st.sbAmt,
        bb:st.bbAmt,
        ante:0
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
function normalize(action, st){
  if(typeof action==='string'){
    var s=action.trim().toLowerCase();
    if(s==='all-in'||s==='allin') return {type:'allin'};
    if(s==='fold'||s==='check'||s==='call') return {type:s};
    var m=/^(?:bet|raise)\s+([0-9,]+)$/.exec(s);
    if(m) return {type:'raise', to:parseInt(m[1].replace(/,/g,''), 10)};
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
function recordHistory(T, st){
  var seen={}, players=[];
  st.players.forEach(function(p){
    seen[p.name]=1;
    players.push({name:p.name, stack:p.stack, startStack:p.startStack, hole:p.hole.slice(), inHand:!!p.inHand});
  });
  T.roster.forEach(function(r){
    if(seen[r.name]) return;
    players.push({name:r.name, stack:r.stack, startStack:r.stack, hole:[], inHand:false});
  });
  if(!players.length||players[0].name!=='Max') throw new Error('Max must be first at his table for the review export');
  var folds=[];
  players.forEach(function(p){
    if(p.startStack>0&&!p.inHand) folds.push(p.name+': folds');
  });
  var b=currentBlinds(T);
  T.history.push({
    handNo:T.history.length+1,
    button:st.button, sb:st.sb, bb:st.bb,
    board:st.board.slice(),
    players:players,
    hh:folds.concat(st.hh),
    result:st.result,
    sentence:E.winSentence(st),
    tournament:{
      sb:st.sbAmt, bb:st.bbAmt, ante:0,
      level:b.level,
      playersRemaining:fieldLeft(T),
      tablePhase:T.phase,
      table:T.heroTable+1
    }
  });
}
function nextBBName(st){
  if(!st||!st.players.length) return null;
  if(st.bb<0){
    var lv=E.livePlayers(st);
    return lv.length?lv[0].name:null;
  }
  var i=E.nextLive(st, st.bb);
  return i>=0?st.players[i].name:null;
}
function movePlayer(from, to, name){
  var p=E.removePlayer(from, name);
  if(!p) return null;
  return E.insertAsNextBB(to, {name:p.name, stack:p.stack});
}
function balance(T){
  if(T.phase!=='two-table') return;
  var a=T.tables[0], b=T.tables[1];
  if(!a||!b) return;
  var guard=0;
  while(guard++<10){
    var c1=E.livePlayers(a).length, c2=E.livePlayers(b).length;
    if(c1<2||c2<2){
      var src=c1<=c2?a:b, dst=src===a?b:a;
      E.livePlayers(src).map(function(p){ return p.name; }).forEach(function(name){
        movePlayer(src, dst, name);
        T.log.push(name+' is moved as the table breaks');
      });
      break;
    }
    if(Math.abs(c1-c2)<2) break;
    var big=c1>c2?a:b, small=big===a?b:a;
    var name=nextBBName(big);
    if(!name) break;
    movePlayer(big, small, name);
    T.log.push(name+' changes tables (balance)');
  }
  var ht=tableOf(T, 'Max');
  if(ht>=0) T.heroTable=ht;
  var hero=heroTable(T);
  if(hero&&maxAlive(T)) E.rotateToName(hero, 'Max');
  syncStacks(T);
}
function mergeFinal(T){
  var live=[];
  T.tables.forEach(function(st){
    if(!st) return;
    st.players.forEach(function(p){ if(p.stack>0) live.push({name:p.name, stack:p.stack}); });
  });
  live.sort(function(a,b){
    if(a.name==='Max') return -1;
    if(b.name==='Max') return 1;
    return b.stack-a.stack;
  });
  var b=currentBlinds(T);
  var st=E.newTable(live, b.sb, b.bb);
  st.button=live.length?live.length-1:-1;
  if(live.some(function(p){ return p.name==='Max'; })) E.rotateToName(st, 'Max');
  T.tables=[st, null];
  T.heroTable=0;
  syncStacks(T);
}
function enterBreak(T){
  mergeFinal(T);
  T.phase='break';
  T.breakPending=false;
  T.status='break';
  T.sawBreak=true;
  T.log.push('Break. Final table of '+fieldLeft(T)+'.');
}
function seatInitial(T, rng){
  var others=T.roster.filter(function(p){ return p.name!=='Max'; }).map(function(p){ return {name:p.name, stack:p.stack}; });
  shuffle(others, rng);
  var t1=[{name:'Max', stack:rosterBy(T,'Max').stack}].concat(others.slice(0, 7));
  var t2=others.slice(7);
  var b=currentBlinds(T);
  T.tables[0]=E.newTable(t1, b.sb, b.bb);
  T.tables[1]=E.newTable(t2, b.sb, b.bb);
  T.tables[0].button=Math.floor(rng()*t1.length);
  T.tables[1].button=Math.floor(rng()*t2.length);
  T.heroTable=0;
  T.openingTables=[t1.length, t2.length];
  T.roster.forEach(function(p){
    p.table=p.name==='Max'||t1.some(function(x){ return x.name===p.name; })?1:2;
  });
}
function dealOne(st, rng, T, stop){
  applyBlinds(st, T);
  if(st.players.some(function(p){ return p.name==='Max'&&p.stack>0; })) E.rotateToName(st, 'Max');
  st.handNo=T.history.length;
  if(!E.startHand(st, rng)) return 'nodeal';
  return runUntil(st, rng, T, stop);
}
function finishHeroHand(T, rng){
  var st=heroTable(T);
  if(st.phase!=='done'){ T.stuck=true; throw new Error('Hero hand did not finish'); }
  var busts=bustsFrom(st, T);
  syncStacks(T);
  if(st.players.some(function(p){ return p.name==='Max'&&p.hole&&p.hole.length===2; })) recordHistory(T, st);
  awardPlaces(T, busts);
  if(st.result) T.log.push(E.winSentence(st)||('Hand '+T.history.length+' complete'));
  assertChips(T);
  markMax(T);
  if(checkWinner(T)) return T;
  if(fieldLeft(T)<=8&&T.phase==='two-table'){
    T.breakPending=true;
    T.status=maxAlive(T)?'next':'eliminated';
    return T;
  }
  var other=otherTable(T);
  if(other&&E.livePlayers(other).length>=2&&fieldLeft(T)>8){
    var br=dealOne(other, rng, T, null);
    if(br==='stuck') throw new Error('Background hand stuck');
    if(br==='done'){
      var bb=bustsFrom(other, T);
      syncStacks(T);
      awardPlaces(T, bb);
      var sent=E.winSentence(other);
      if(sent) T.log.push('Other table: '+sent);
      assertChips(T);
    }
  }
  if(checkWinner(T)) return T;
  if(fieldLeft(T)<=8&&T.phase==='two-table') T.breakPending=true;
  else balance(T);
  assertChips(T);
  markMax(T);
  if(checkWinner(T)) return T;
  T.status=maxAlive(T)?'next':'eliminated';
  return T;
}
function openHand(T, rng){
  if(T.phase==='complete'||T.status==='complete'){ T.status='complete'; return T; }
  if(T.breakPending){ enterBreak(T); return T; }
  if(T.phase==='break'){ T.status='break'; return T; }
  if(!maxAlive(T)){ T.status=T.winner?'complete':'eliminated'; return T; }
  maybeAdvance(T);
  var st=heroTable(T);
  if(!st||E.livePlayers(st).length<2){
    balance(T);
    st=heroTable(T);
  }
  var stop=function(s){ return s.phase==='betting'&&s.players[s.toAct]&&s.players[s.toAct].name==='Max'; };
  var how=dealOne(st, rng, T, stop);
  if(how==='stuck') throw new Error('Hand stuck');
  if(how==='nodeal'){ T.status=maxAlive(T)?'next':'eliminated'; return T; }
  T.handsThisLevel++;
  if(how==='pause'){ capturePending(T, st); T.status='hero'; return T; }
  return finishHeroHand(T, rng);
}
function createTournament(opts){
  opts=opts||{};
  var seed=(opts.seed!=null)?((opts.seed>>>0)||1):((Math.floor(Math.random()*0x7fffffff)||1)>>>0);
  var rng=opts.rng||makeRng(seed);
  if(!rng.seed) rng.seed=seed;
  var T={
    seed:rng.seed, session:opts.session||null,
    roster:ROSTER.map(function(p){ return {name:p.name, seed:p.seed, stack:p.stack, startStack:p.stack, style:p.style, note:p.note, place:null, table:null}; }),
    tables:[null, null], heroTable:0,
    phase:'two-table', blindLevel:0, handsThisLevel:0,
    status:'hero', history:[], decisions:[], decisionSnapshots:[], pendingSnapshot:null,
    places:{}, eliminated:[], breakPending:false, maxFinish:null, winner:null,
    log:[], stuck:false, sawBreak:false, totalChips:totalChips(), created:Date.now()
  };
  seatInitial(T, rng);
  T.log.push('16 players. Two tables of eight. No rebuys.');
  T.log.push('Max starts with '+E.chipText(rosterBy(T,'Max').stack)+' (2nd in the season).');
  openHand(T, rng);
  T._rng=rng;
  return T;
}
function heroAct(T, rng, action){
  rng=rng||T._rng;
  if(T.status!=='hero') throw new Error('Max is not facing a decision');
  var st=heroTable(T);
  if(st.phase!=='betting'||!st.players[st.toAct]||st.players[st.toAct].name!=='Max') throw new Error('Not Max to act');
  var input=normalize(action, st);
  var snap=T.pendingSnapshot;
  var ev=engineAction(input, st);
  E.act(st, st.toAct, ev);
  if(snap){
    T.decisionSnapshots.push(snap);
    T.decisions.push({
      hand:snap.public.current.hand,
      street:snap.public.current.street,
      action:input,
      engine:ev,
      pot:snap.public.current.pot,
      toCall:snap.public.current.toCall,
      stack:snap.public.current.stack,
      playersRemaining:snap.public.current.playersRemaining,
      sb:snap.public.current.sb,
      bb:snap.public.current.bb,
      ante:0,
      tablePhase:snap.public.current.tablePhase
    });
    T.pendingSnapshot=null;
  }
  var stop=function(s){ return s.phase==='betting'&&s.players[s.toAct]&&s.players[s.toAct].name==='Max'; };
  var how=runUntil(st, rng, T, stop);
  if(how==='stuck') throw new Error('Hand stuck after Max acted');
  if(how==='pause'){ capturePending(T, st); T.status='hero'; return T; }
  return finishHeroHand(T, rng);
}
function nextHand(T, rng){
  rng=rng||T._rng;
  if(T.breakPending) return enterBreak(T), T;
  if(T.status==='break') return T;
  if(T.status!=='next') throw new Error('The current hand is still in play');
  return openHand(T, rng);
}
function continueFromBreak(T, rng){
  rng=rng||T._rng;
  if(T.phase!=='break'&&T.status!=='break') throw new Error('Not on break');
  T.phase='final';
  T.status='next';
  T.log.push('Final table. '+currentBlinds(T).sb+'/'+currentBlinds(T).bb+'.');
  return openHand(T, rng);
}
function simRest(T, rng){
  rng=rng||T._rng;
  var guard=0;
  while(fieldLeft(T)>1&&guard++<3000){
    if(T.breakPending||T.phase==='break'){
      enterBreak(T);
      T.phase='final';
      T.status='next';
    }
    if(T.phase==='two-table'&&fieldLeft(T)<=8){ T.breakPending=true; continue; }
    maybeAdvance(T);
    var tables=T.tables.filter(function(st){ return st&&E.livePlayers(st).length>=2; });
    if(!tables.length){
      balance(T);
      if(fieldLeft(T)<=8&&T.phase==='two-table'){ mergeFinal(T); T.phase='final'; }
      tables=T.tables.filter(function(st){ return st&&E.livePlayers(st).length>=2; });
      if(!tables.length) break;
    }
    var played=false;
    for(var ti=0;ti<tables.length;ti++){
      var st=tables[ti];
      if(E.livePlayers(st).length<2) continue;
      var how=dealOne(st, rng, T, null);
      if(how==='stuck') throw new Error('Sim hand stuck');
      if(how!=='done') continue;
      played=true;
      if(st===heroTable(T)||(st.players[0]&&st.players[0].name==='Max')) T.handsThisLevel++;
      else if(T.phase!=='two-table') T.handsThisLevel++;
      var busts=bustsFrom(st, T);
      syncStacks(T);
      if(st.players[0]&&st.players[0].name==='Max'&&st.players[0].hole&&st.players[0].hole.length===2) recordHistory(T, st);
      awardPlaces(T, busts);
      assertChips(T);
      if(checkWinner(T)) return T;
    }
    if(T.phase==='two-table'){
      if(fieldLeft(T)<=8) T.breakPending=true;
      else balance(T);
    }
    if(!played) break;
  }
  checkWinner(T);
  if(!T.winner) throw new Error('Could not play the tournament out');
  T.status='complete';
  return T;
}
function playOut(T, rng, limit){
  rng=rng||T._rng;
  var guard=0, lim=limit||4000;
  while(T.status!=='complete'&&guard++<lim){
    if(T.stuck) throw new Error('Tournament stuck');
    if(T.status==='hero'){
      var st=heroTable(T);
      var a=AI.decide(st, st.toAct, rng, ctx(T, st));
      heroAct(T, rng, a);
    } else if(T.status==='next') nextHand(T, rng);
    else if(T.status==='break') continueFromBreak(T, rng);
    else if(T.status==='eliminated') simRest(T, rng);
    else break;
  }
  if(T.status!=='complete') throw new Error('Tournament did not finish ('+T.status+', '+fieldLeft(T)+' left, hands '+T.history.length+')');
  return T;
}
function payoutFor(place){
  for(var i=0;i<PAYOUTS.length;i++) if(PAYOUTS[i].place===place) return PAYOUTS[i];
  return {place:place, label:ordinal(place||0), pct:0, amount:0};
}
function standings(T){
  var rows=T.roster.map(function(p){
    var b=currentBlinds(T);
    return {
      name:p.name, seed:p.seed, stack:p.stack, startStack:p.startStack,
      bb:b.bb?Math.round((p.stack/b.bb)*10)/10:0,
      place:T.places[p.name]||null, style:p.style, note:p.note,
      table:p.stack>0?tableOf(T, p.name)+1:null,
      alive:p.stack>0
    };
  });
  rows.sort(function(a,b){
    if(a.alive!==b.alive) return a.alive?-1:1;
    if(a.alive&&a.stack!==b.stack) return b.stack-a.stack;
    if(!a.alive&&a.place!==b.place) return (a.place||99)-(b.place||99);
    return a.seed-b.seed;
  });
  return rows;
}
function moneyStr(chips){ return '$'+Number(chips).toFixed(2); }
function cents(chips){ return Math.round(Number(chips)*CHIP_SCALE); }
function exportNames(){
  return ['Max'].concat(ROSTER.filter(function(p){ return p.name!=='Max'; }).sort(function(a,b){ return a.seed-b.seed; }).map(function(p){ return p.name; }));
}
function reasonFor(T){
  if(T.winner==='Max') return 'Max won the tournament';
  if(T.places.Max&&(T.status==='complete'||T.status==='eliminated')) return 'Max finished '+ordinal(T.places.Max);
  if(T.winner) return T.winner+' won the tournament';
  return null;
}
function buildExport(T){
  var names=exportNames();
  var by={};
  T.roster.forEach(function(p){ by[p.name]=p; });
  var doneHands=T.history.length;
  var snaps=T.decisionSnapshots.filter(function(s){ return s.public.current.hand<=doneHands; });
  var decisions=T.decisions.filter(function(d){ return d.hand<=doneHands; });
  var enginePlayers=names.map(function(n){
    var p=by[n];
    return {name:n, stack:cents(chipsNow(T, n)), startStack:cents(p?p.startStack:0), hole:[], bet:0, contrib:0};
  });
  var history=T.history.map(function(h){
    return {
      handNo:h.handNo, button:h.button, sb:h.sb, bb:h.bb,
      board:h.board.slice(),
      hh:h.hh.slice(),
      players:h.players.map(function(p){
        return {name:p.name, stack:cents(p.stack), startStack:cents(p.startStack), hole:(p.hole||[]).slice(), stackChips:p.stack, startStackChips:p.startStack};
      }),
      tournament:{
        mode:'tournament',
        sb:h.tournament.sb, bb:h.tournament.bb, ante:0,
        level:h.tournament.level,
        playersRemaining:h.tournament.playersRemaining,
        tablePhase:h.tournament.tablePhase,
        finishPlace:T.places.Max||null,
        sentence:h.sentence||null
      }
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
  var b=currentBlinds(T);
  var nextB=peekBlinds(T);
  var place=T.places.Max||null;
  var pay=place?payoutFor(place):null;
  var done=T.status==='complete'||T.status==='eliminated';
  return {
    schema:EXPORT_SCHEMA,
    format:'gdr',
    mode:'tournament',
    session:T.session||null,
    handLimit:HAND_LIMIT_SLOT,
    names:names,
    initialButton:history.length?history[0].button:0,
    totalCents:cents(T.totalChips),
    deals:[],
    hands:history,
    history:history,
    decisions:JSON.parse(JSON.stringify(decisions)),
    decisionSnapshots:snaps,
    stages:[],
    audit:[],
    engine:{players:enginePlayers, handNo:history.length, phase:done?'done':'betting', button:0, sb:0, bb:0, board:[], hh:[], street:''},
    focus:[],
    complete:!!done,
    reason:reasonFor(T),
    commandSequence:snaps.length+1,
    source:'html-player',
    tournament:{
      mode:'tournament',
      field:16,
      tables:2,
      noRebuys:true,
      chipDenominations:[25, 100, 500, 1000, 5000],
      chipScale:CHIP_SCALE,
      unitNote:'Hand-history dollar amounts are chip counts ($1.00 = 1 chip). Stack integers and totalCents are chips times 100 so the review importer prints the chip count.',
      nominalBuyin:BUYIN,
      prizePool:PRIZE,
      payouts:PAYOUTS,
      paid:PAID,
      startingStack:13000,
      startingStacks:ROSTER.reduce(function(o, p){ o[p.name]=p.stack; return o; }, {}),
      seeds:ROSTER.map(function(p){ return {seed:p.seed, name:p.name, stack:p.stack, style:p.style}; }),
      blindSchedule:BLINDS,
      sb:b.sb, bb:b.bb, ante:0,
      blindLevel:b.level,
      nextBlind:nextB,
      handsThisLevel:T.handsThisLevel,
      handsUntilNextLevel:handsUntil(T),
      playersRemaining:fieldLeft(T),
      tablePhase:T.phase,
      finishPlace:place,
      payout:pay,
      winner:T.winner,
      places:Object.assign({}, T.places),
      maxFinish:T.maxFinish
    }
  };
}
function exportFilename(T){
  if(T&&T.session) return 'gdr'+T.session+'-tournament-hand-history.json';
  return 'gdr-tournament-hand-history.json';
}
function publicView(T){
  var st=heroTable(T);
  var b=currentBlinds(T);
  var max=rosterBy(T, 'Max');
  return {
    status:T.status, phase:T.phase, breakPending:!!T.breakPending,
    blinds:b, nextBlinds:peekBlinds(T), handsUntilNextLevel:handsUntil(T),
    playersRemaining:fieldLeft(T),
    max:{stack:max?max.stack:0, bb:max&&b.bb?max.stack/b.bb:0, place:T.places.Max||null, payout:T.places.Max?payoutFor(T.places.Max):null},
    winner:T.winner, standings:standings(T),
    hand:st&&st.handNo||0,
    sentence:st&&st.phase==='done'?E.winSentence(st):'',
    widget:T.status==='hero'?widget(st):null,
    log:T.log.slice(-12)
  };
}

var api={
  ROSTER:ROSTER, BLINDS:BLINDS, PAYOUTS:PAYOUTS, PAID:PAID, BUYIN:BUYIN, PRIZE:PRIZE,
  EXPORT_SCHEMA:EXPORT_SCHEMA, CHIP_SCALE:CHIP_SCALE, HAND_LIMIT_SLOT:HAND_LIMIT_SLOT,
  totalChips:totalChips, makeRng:makeRng, restoreRng:restoreRng,
  createTournament:createTournament, heroAct:heroAct, nextHand:nextHand,
  continueFromBreak:continueFromBreak, playOut:playOut, simRest:simRest,
  buildExport:buildExport, exportFilename:exportFilename, publicView:publicView,
  standings:standings, fieldLeft:fieldLeft, currentBlinds:currentBlinds, peekBlinds:peekBlinds,
  handsUntilNextLevel:handsUntil,
  payoutFor:payoutFor, ordinal:ordinal, widget:widget, chipSum:chipSum,
  roundToChips:roundToChips, isolationBb:isolationBb, squeezeMultiple:squeezeMultiple, quickSizes:quickSizes
};
if(typeof module!=='undefined'&&module.exports) module.exports=api;
root.GdrTournament=api;
if(typeof window!=='undefined') window.GdrTournament=api;
})(typeof globalThis!=='undefined'?globalThis:this);
