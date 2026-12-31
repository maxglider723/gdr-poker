/* Vegas cash-game AI.
   Types stay consistent for the session. Tourists limp and call.
   Tight locals raise big with premiums. Solids play a normal mix.
   A maniac opens wide and barrels. Opens sit near $8–$15 at $1/$2,
   scaled by the big blind at $1/$3. */
(function(root){
'use strict';
var E=(typeof GdrVegasEngine!=='undefined')?GdrVegasEngine:require('./engine.js');

var P={
  tourist:{open:4.2, limp:1.2, call:2.2, three:12.5, cbet:.22, barrel:.08, riverGive:.92, missBluff:.02, semi:.04, stab:.04, value:.58, big:.80, raise:.84, valueFreq:.35, respect:.08, callAdj:.16, passive:true, bigOnlyStrong:true},
  local:{open:9.4, limp:99, call:8.2, three:12.8, cbet:.48, barrel:.22, riverGive:.82, missBluff:.02, semi:.08, stab:.06, value:.64, big:.84, raise:.86, valueFreq:.55, respect:.16, callAdj:-.04, passive:false, bigOnlyStrong:true, raiseOnlyStrong:true},
  solid:{open:7.2, limp:99, call:5.6, three:9.4, cbet:.64, barrel:.36, riverGive:.55, missBluff:.12, semi:.28, stab:.18, value:.58, big:.78, raise:.76, valueFreq:.78, respect:.09, callAdj:.02, passive:false},
  maniac:{open:3.4, limp:99, call:3.2, three:6.4, cbet:.82, barrel:.52, riverGive:.38, missBluff:.42, semi:.46, stab:.42, value:.50, big:.70, raise:.66, valueFreq:.88, respect:.03, callAdj:.08, passive:false},
  drunk:{open:2.2, limp:0.4, call:1.2, three:8, cbet:.55, barrel:.4, riverGive:.3, missBluff:.35, semi:.7, stab:.4, value:.45, big:.62, raise:.6, valueFreq:.7, respect:.01, callAdj:.28, passive:false}
};
var K={
  tourist:{d3:7.2, b4:0, pair:.95, draw:.92, flt:.28, ovr:.42, rv:.78},
  local:{d3:11.2, b4:0, pair:.48, draw:.50, flt:.04, ovr:.04, rv:.28},
  solid:{d3:8.4, b4:.03, pair:.62, draw:.74, flt:.16, ovr:.12, rv:.38},
  maniac:{d3:5.2, b4:.08, pair:.78, draw:.88, flt:.32, ovr:.24, rv:.52},
  drunk:{d3:3.5, b4:.12, pair:.98, draw:.98, flt:.55, ovr:.7, rv:.9}
};
var DEFAULT=P.solid, KD=K.solid;

function typeOf(st, i, ctx){
  var p=st.players[i];
  var t=(ctx&&ctx.types&&ctx.types[p.name])||p.type||'solid';
  return t==='ces'?'tourist':t;
}
function inPos(st, i){
  var n=st.players.length, o=function(j){ return (j-st.button-1+n)%n; };
  return st.players.every(function(q){ return q.i===i||!E.inPlay(q)||o(q.i)<o(i); });
}
function chen(h){
  var a=h[0]>>2, b=h[1]>>2, hi=Math.max(a,b), lo=Math.min(a,b);
  var val=function(r){ return r===12?10:r===11?8:r===10?7:r===9?6:(r+2)/2; };
  var s=val(hi);
  if(a===b){ s=Math.max(5, s*2); return s; }
  if((h[0]&3)===(h[1]&3)) s+=2;
  var gap=hi-lo-1;
  s-=gap===0?0:gap===1?1:gap===2?2:gap===3?4:5;
  if(gap<=1&&hi<10) s+=1;
  return Math.ceil(s);
}
function equity(hole, board, nOpp, iters, rng){
  nOpp=Math.max(1, Math.min(nOpp, 5));
  var used={}, rest=[], i;
  hole.concat(board).forEach(function(c){ used[c]=1; });
  for(i=0;i<52;i++) if(!used[i]) rest.push(i);
  var need=5-board.length, win=0, R=rest.length;
  iters=iters||40;
  for(var it=0;it<iters;it++){
    var take=nOpp*2+need;
    for(i=0;i<take;i++){
      var j=i+Math.floor(rng()*(R-i));
      var t=rest[i]; rest[i]=rest[j]; rest[j]=t;
    }
    var b=board.concat(rest.slice(nOpp*2, nOpp*2+need));
    var my=E.evalHand(hole.concat(b)), best=-1, ties=0, o, s;
    for(o=0;o<nOpp;o++){
      s=E.evalHand([rest[o*2], rest[o*2+1]].concat(b));
      if(s>best){ best=s; ties=0; }
      else if(s===best) ties++;
    }
    if(my>best) win+=1;
    else if(my===best) win+=1/(ties+2);
  }
  return win/iters;
}
function drawInfo(hole, board){
  if(board.length<3||board.length>=5) return {flush:false, oesd:false, gut:false, any:false};
  var all=hole.concat(board), sc=[0,0,0,0], bsc=[0,0,0,0];
  all.forEach(function(c){ sc[c&3]++; });
  board.forEach(function(c){ bsc[c&3]++; });
  var flush=false, s;
  for(s=0;s<4;s++) if(sc[s]===4&&bsc[s]<4&&hole.some(function(c){ return (c&3)===s; })) flush=true;
  var mask=0; all.forEach(function(c){ mask|=1<<(c>>2); });
  var outs=0, r;
  if((function(){ var m=(mask<<1)|((mask>>12)&1); for(var h=12;h>=3;h--){ if(((m>>(h-3))&31)===31) return true; } return false; })()) outs=0;
  else {
    for(r=0;r<13;r++){
      if(!((mask>>r)&1)){
        var m2=mask|(1<<r), mm=(m2<<1)|((m2>>12)&1), h;
        for(h=12;h>=3;h--){ if(((mm>>(h-3))&31)===31){ outs++; break; } }
      }
    }
  }
  return {flush:flush, oesd:outs>=2, gut:outs===1, any:flush||outs>=2};
}
function pairInfo(hole, board){
  var sc=E.evalHand(hole.concat(board)), cat=E.decode(sc).cat;
  var bc;
  if(board.length>=5) bc=E.decode(E.evalHand(board)).cat;
  else {
    var rmap={}, m=0;
    board.forEach(function(c){ var r=c>>2; rmap[r]=(rmap[r]||0)+1; if(rmap[r]>m) m=rmap[r]; });
    bc=m>=3?3:m===2?1:0;
  }
  var top=Math.max.apply(null, board.map(function(c){ return c>>2; }));
  var over=hole.every(function(c){ return (c>>2)>top; });
  return {pair:cat>=1&&cat>bc, cat:cat, over:over};
}
function seatDist(st, i){
  var lv=st.players.filter(function(p){ return !p.out&&p.stack+p.bet>0; }).map(function(p){ return p.i; });
  var bi=lv.indexOf(st.button), ii=lv.indexOf(i);
  if(bi<0||ii<0) return {d:0, n:lv.length||2, late:false, early:false, blind:false, bb:false};
  var d=(ii-bi+lv.length)%lv.length, n=lv.length;
  var late=d===0||d===1||d===n-1;
  var bb=n===2?d===1:d===2;
  var early=n>=6&&d>=3&&d<=4;
  return {d:d, n:n, late:late, early:early, blind:d===1||bb, bb:bb, btn:d===0, sb:d===1, co:d===n-1};
}
function sizeTo(st, p, L, to){
  to=E.r10(to);
  if(to<L.minTo) to=L.minTo;
  if(to>L.maxTo) to=L.maxTo;
  if(to>=0.85*L.maxTo) to=L.maxTo;
  return {type:'raise', to:to};
}
function passOrFold(L){ return L.toCall>0?{type:'fold'}:{type:'check'}; }
function liveOpen(bb, rng, limpers, kind){
  var lo=8*(bb/200), hi=15*(bb/200);
  if(kind==='maniac'){ lo=10*(bb/200); hi=18*(bb/200); }
  if(kind==='local'){ lo=10*(bb/200); hi=16*(bb/200); }
  var dollars=Math.round(lo+rng()*(hi-lo));
  var to=dollars*100+Math.max(0, limpers||0)*bb;
  return Math.max(bb*4, to);
}
function profile(kind){ return Object.assign({}, P[kind]||DEFAULT); }

function preflop(st, i, rng, ctx){
  var p=st.players[i], L=E.legal(st, i), pos=seatDist(st, i);
  var bb=st.bbAmt||200;
  var kind=typeOf(st, i, ctx);
  var pr=profile(kind);
  var ch=chen(p.hole);
  var bonus=0;
  if(pos.n>=4){
    if(pos.btn) bonus=1.6;
    else if(pos.co) bonus=1.2;
    else if(pos.d===pos.n-2) bonus=0.5;
    else if(pos.sb) bonus=0.3;
    else if(pos.early) bonus=-0.5;
  } else bonus=1.4;
  var s=ch+bonus+(rng()-0.5)*1.5;
  if(st.streetRaises===0){
    var limpers=st.players.filter(function(q){ return q.inHand&&!q.folded&&q.i!==st.bb&&q.i!==st.sb&&q.bet>=bb; }).length;
    if(s>=pr.open&&L.canRaise) return sizeTo(st, p, L, liveOpen(bb, rng, limpers, kind));
    if(L.toCall===0) return {type:'check'};
    var limpNeed=pr.limp;
    if(kind==='tourist') limpNeed=1.4;
    if(s>=limpNeed||(i===st.sb&&s>=limpNeed-1.2)||(kind==='tourist'&&s>=1)) return {type:'call'};
    return {type:'fold'};
  }
  var raiseBB=st.currentBet/bb;
  var pen=Math.min(6, Math.max(0, Math.log(Math.max(raiseBB, 1)/3)/Math.LN2*1.6));
  var facingShove=L.toCall>=p.stack*0.8||(L.toCall>0&&!L.canRaise);
  if(st.streetRaises===1){
    var raiserLate=false;
    if(st.pfAggressor>=0){
      var rp=seatDist(st, st.pfAggressor);
      raiserLate=rp.late;
    }
    if(s>=pr.three+pen*0.5&&L.canRaise&&!facingShove){
      var m=(pos.sb||pos.bb)?4:3;
      if(kind==='local') m=(pos.sb||pos.bb)?4.2:3.4;
      return sizeTo(st, p, L, st.currentBet*m);
    }
    var defend=0;
    if(pos.bb&&raiserLate) defend=2.0;
    if(kind==='tourist') defend+=2.4;
    if(s>=pr.call+pen-defend) return {type:'call'};
    return passOrFold(L);
  }
  var k=K[kind]||KD, ip=inPos(st, i)?1:0;
  var opener=st.lastPfRaiseTo[i]!==undefined;
  var size=st.currentBet/Math.max(bb, (st.lastPfRaiseTo[i]||bb));
  var pen3=Math.max(0, (size-3)*1.2)+(opener?0:1.5);
  var s3=ch+ip*1.2+(rng()-0.5)*1.4;
  if(kind==='local'&&ch<12) return passOrFold(L);
  if(ch>=13||(ch>=11&&rng()<0.4)){
    if(L.canRaise) return sizeTo(st, p, L, Math.max(L.minTo, st.currentBet*2.3));
    return {type:'call'};
  }
  if(s3>=k.d3+pen3) return {type:'call'};
  if(kind==='tourist'&&s3>=k.d3-1.5) return {type:'call'};
  return passOrFold(L);
}
function postflop(st, i, rng, ctx){
  var p=st.players[i], L=E.legal(st, i);
  var bb=st.bbAmt||200;
  var kind=typeOf(st, i, ctx);
  var pr=profile(kind);
  var opps=st.players.filter(function(q){ return E.inPlay(q)&&q.i!==i; }).length;
  var iters=opps>=3?24:40;
  var eq=equity(p.hole, st.board, opps, iters, rng);
  var pot=L.pot, dr=drawInfo(p.hole, st.board);
  var river=st.street==='river', missed=river&&dr.any===false&&eq<0.35&&st.board.length===5;
  var isPFA=st.pfAggressor===i, wasAgg=st.prevAggressor===i;
  var eqB=Math.pow(eq, 1.25+0.1*Math.max(0, opps-1));
  var strong=eqB>=pr.big, value=eqB>=pr.value;
  if(L.toCall===0){
    var f=0;
    if(strong){ if(rng()<(pr.passive?0.5:0.8)) f=pr.bigOnlyStrong||pr.passive?0.66+rng()*0.28:0.55+rng()*0.3; }
    else if(value){ if(rng()<pr.valueFreq) f=(pr.bigOnlyStrong||pr.passive)?0.33+rng()*0.15:0.4+rng()*0.25; }
    else {
      var cbet=pr.cbet*(opps>=3?0.55:1);
      if(st.street==='flop'&&isPFA&&rng()<cbet) f=0.4+rng()*0.25;
      else if(st.street==='turn'&&wasAgg&&rng()<pr.barrel) f=0.5+rng()*0.25;
      else if(river&&wasAgg&&rng()>pr.riverGive) f=0.6+rng()*0.2;
      else if(missed&&rng()<pr.missBluff) f=0.55+rng()*0.2;
      else if(dr.any&&rng()<pr.semi) f=0.45+rng()*0.2;
      else if(opps===1&&rng()<pr.stab*(river?0.5:1)) f=0.35+rng()*0.15;
    }
    if(f>0&&L.canRaise) return sizeTo(st, p, L, Math.max(bb, pot*f));
    return {type:'check'};
  }
  var potOdds=L.toCall/(pot+L.toCall);
  var priorPot=Math.max(bb, pot-E.betsTotal(st));
  var ratio=L.toCall/priorPot;
  var kx=0.45+pr.respect*4;
  var ex=1+kx*(st.streetRaises*1.0+Math.min(ratio, 2)*0.45)*(river?1.25:1);
  var eqR=Math.pow(eq, ex);
  var adj=pr.callAdj;
  if(dr.any&&!river) adj+=dr.flush?0.06:0.04;
  if(eqR>=pr.raise&&L.canRaise&&st.streetRaises<3&&rng()<(pr.passive?0.45:0.8)){
    return sizeTo(st, p, L, st.currentBet+(pot+L.toCall)*(0.55+rng()*0.3));
  }
  if(!pr.raiseOnlyStrong&&!pr.passive&&dr.any&&st.street==='flop'&&L.canRaise&&st.streetRaises<2&&rng()<pr.semi*0.35)
    return sizeTo(st, p, L, st.currentBet*3);
  if(eqR+adj>=potOdds) return {type:'call'};
  var k=K[kind]||KD, pi=pairInfo(p.hole, st.board), ip=inPos(st, i);
  if(st.streetRaises===1&&!river&&ratio<=1.2){
    if(pi.pair&&rng()<k.pair) return {type:'call'};
    if(dr.any&&rng()<k.draw) return {type:'call'};
    if(st.street==='flop'&&ip&&ratio<=0.8&&rng()<k.flt) return {type:'call'};
    if(st.street==='flop'&&pi.over&&ratio<=0.75&&rng()<k.ovr) return {type:'call'};
  } else if(st.streetRaises===1&&river&&pi.pair&&ratio<=0.85&&rng()<k.rv) return {type:'call'};
  if(kind==='tourist'&&L.toCall<=bb*3&&rng()<0.35) return {type:'call'};
  return {type:'fold'};
}
function drunkAct(st, i, rng){
  var p=st.players[i], L=E.legal(st, i), bb=st.bbAmt||200;
  var dr=st.board.length>=3?drawInfo(p.hole, st.board):{any:false};
  if(rng()<0.1&&L.canRaise){
    var wild=Math.max(L.minTo, E.r10((L.pot||bb)* (1.15+rng()*0.7)));
    return sizeTo(st, p, L, wild);
  }
  if(st.board.length>=3&&rng()<0.08){
    dr={any:rng()<0.5, flush:false, oesd:false, gut:false};
  }
  if(st.street==='preflop'){
    if(st.streetRaises===0){
      if(L.toCall===0) return rng()<0.2&&L.canRaise?sizeTo(st, p, L, bb*4):{type:'check'};
      if(rng()<0.12&&L.canRaise) return sizeTo(st, p, L, Math.max(L.minTo, st.currentBet*3));
      return {type:'call'};
    }
    if(L.toCall<=bb*8||rng()<0.72) return L.toCall?{type:'call'}:{type:'check'};
    return passOrFold(L);
  }
  if(rng()<0.12){
    if(L.canRaise) return sizeTo(st, p, L, Math.max(L.minTo, L.pot));
    return L.toCall?{type:'call'}:{type:'check'};
  }
  if(L.toCall===0){
    if(L.canRaise&&(dr.any||rng()<0.28)) return sizeTo(st, p, L, Math.max(bb, L.pot*(0.65+rng()*0.7)));
    return {type:'check'};
  }
  if(dr.any||L.toCall<=Math.max(bb*2, L.pot*0.5)||rng()<0.68) return {type:'call'};
  return {type:'fold'};
}
function decide(st, i, rng, ctx){
  rng=rng||Math.random;
  ctx=ctx||{};
  try {
    if(typeOf(st, i, ctx)==='drunk') return drunkAct(st, i, rng);
    return st.street==='preflop'?preflop(st, i, rng, ctx):postflop(st, i, rng, ctx);
  }
  catch(e){
    var L=E.legal(st, i);
    return L.toCall>0?{type:'fold'}:{type:'check'};
  }
}

var api={decide:decide, profiles:P, sticky:K, chen:chen, equity:equity, seatDist:seatDist, liveOpen:liveOpen};
if(typeof module!=='undefined'&&module.exports) module.exports=api;
root.GdrVegasAI=api;
if(typeof window!=='undefined') window.GdrVegasAI=api;
})(typeof globalThis!=='undefined'?globalThis:this);
