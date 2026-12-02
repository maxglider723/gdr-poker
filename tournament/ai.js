/* Tournament AI.
   Cash profiles from the GDR app, then stack-depth and ICM adjustments:
   deep (>40 BB), mid (20–40), shallow (12–20), push/fold (<12),
   late-position steals, BB defense, short-stack 3-bet jams,
   and tighter/wider play on the final-table bubble and the money bubble. */
(function(root){
'use strict';
var E=(typeof GdrTournamentEngine!=='undefined')?GdrTournamentEngine:require('./engine.js');

var P={
  'Marshall': {open:8, limp:99, call:8, three:11, cbet:.55, barrel:.25, riverGive:.8, missBluff:0, semi:.10, stab:.10, value:.60, big:.80, raise:.80, valueFreq:.75, respect:.12, callAdj:0, passive:false, bigOnlyStrong:true},
  'Molly': {open:10, limp:5, call:6, three:13, cbet:.30, barrel:.10, riverGive:.9, missBluff:0, semi:.03, stab:.05, value:.62, big:.82, raise:.84, valueFreq:.40, respect:.10, callAdj:0, passive:true, bigOnlyStrong:true},
  'Jimmy': {open:10, limp:1.5, call:1.5, three:11.5, cbet:.40, barrel:.20, riverGive:.7, missBluff:.10, semi:.10, stab:.20, value:.55, big:.78, raise:.82, valueFreq:.60, respect:.02, callAdj:.10, passive:false, raiseOnlyStrong:true},
  'John': {open:9.5, limp:4, call:6, three:12, cbet:.35, barrel:.10, riverGive:.9, missBluff:0, semi:.03, stab:.05, value:.62, big:.80, raise:.80, valueFreq:.40, respect:.10, callAdj:.01, passive:true, raiseOnlyStrong:true},
  'Will': {open:9, limp:6, call:7, three:12, cbet:.40, barrel:.15, riverGive:.85, missBluff:0, semi:.05, stab:.05, value:.60, big:.82, raise:.85, valueFreq:.45, respect:.10, callAdj:0, passive:true, bigPotStubborn:true},
  'Lauren A': {open:6.5, limp:99, call:7, three:10, cbet:.62, barrel:.40, riverGive:.6, missBluff:.15, semi:.30, stab:.25, value:.58, big:.78, raise:.75, valueFreq:.80, respect:.11, callAdj:0, passive:false},
  'Christian': {open:5, limp:3, call:5, three:8.5, cbet:.72, barrel:.45, riverGive:.5, missBluff:.42, semi:.40, stab:.35, value:.55, big:.76, raise:.72, valueFreq:.80, respect:.06, callAdj:.03, passive:false},
  'Mystery': {open:3.5, limp:99, call:5, three:8, cbet:.86, barrel:.35, riverGive:.66, missBluff:.10, semi:.35, stab:.40, value:.56, big:.78, raise:.80, valueFreq:.85, respect:.06, callAdj:.02, passive:false, scareBarrel:.72, xrOnlyStrong:true},
  'Max': {open:7, limp:99, call:5.5, three:10, cbet:.66, barrel:.38, riverGive:.55, missBluff:.14, semi:.30, stab:.20, value:.58, big:.78, raise:.76, valueFreq:.78, respect:.08, callAdj:.02, passive:false},
  'Riley': {open:4.2, limp:99, call:3.5, three:7, cbet:.80, barrel:.55, riverGive:.40, missBluff:.40, semi:.45, stab:.40, value:.52, big:.72, raise:.68, valueFreq:.88, respect:.04, callAdj:.05, passive:false},
  'Dana': {open:11.5, limp:99, call:9.5, three:14.5, cbet:.40, barrel:.08, riverGive:.92, missBluff:0, semi:.02, stab:.01, value:.70, big:.90, raise:.92, valueFreq:.45, respect:.22, callAdj:-.04, passive:false, bigOnlyStrong:true, bubbleNit:true},
  'Sam': {open:3.2, limp:1, call:2, three:6, cbet:.75, barrel:.50, riverGive:.35, missBluff:.50, semi:.50, stab:.45, value:.48, big:.68, raise:.62, valueFreq:.90, respect:.01, callAdj:.15, passive:false, shover:true}
};
var K={
  'Marshall': {d3:9.8, b4:0, pair:.55, draw:.60, flt:.05, ovr:.05, rv:.30},
  'Molly': {d3:10, b4:0, pair:.88, draw:.75, flt:.05, ovr:.10, rv:.60},
  'Jimmy': {d3:8, b4:0, pair:1, draw:1, flt:.50, ovr:.60, rv:.85},
  'John': {d3:10, b4:0, pair:.88, draw:.75, flt:.05, ovr:.10, rv:.55},
  'Will': {d3:10, b4:0, pair:.92, draw:.75, flt:.05, ovr:.08, rv:.60},
  'Lauren A': {d3:8.9, b4:.03, pair:.62, draw:.75, flt:.15, ovr:.12, rv:.35},
  'Christian': {d3:6.4, b4:.05, pair:.75, draw:.85, flt:.22, ovr:.18, rv:.45},
  'Mystery': {d3:5.0, b4:.06, pair:.70, draw:.85, flt:.25, ovr:.18, rv:.35},
  'Max': {d3:8.2, b4:.04, pair:.60, draw:.72, flt:.16, ovr:.12, rv:.38},
  'Riley': {d3:5.5, b4:.08, pair:.60, draw:.80, flt:.30, ovr:.20, rv:.40},
  'Dana': {d3:12, b4:0, pair:.40, draw:.45, flt:0, ovr:0, rv:.20},
  'Sam': {d3:4, b4:.10, pair:.80, draw:.90, flt:.35, ovr:.30, rv:.55}
};
function installAliases(){
  P.Jack=Object.assign({}, P['Lauren A'], {open:8, three:11, missBluff:.1, semi:.3});
  K.Jack=Object.assign({}, K['Lauren A']);
  P.Jake=Object.assign({}, P.Christian, {open:5.5, three:8, call:4.5});
  K.Jake=Object.assign({}, K.Christian);
  P['Lauren Bauer']=Object.assign({}, P.Molly, {open:10.5, limp:7, call:7.5, three:13, missBluff:0, semi:0, stab:.01, valueFreq:.35, passive:true, raiseOnlyStrong:true});
  K['Lauren Bauer']=Object.assign({}, K.Molly, {pair:.65, draw:.75, flt:0, ovr:.02, rv:.40});
  P['Lauren Alamo']=Object.assign({}, P['Lauren A'], {open:4, call:3, limp:2, missBluff:.25, semi:.40, callAdj:.08});
  K['Lauren Alamo']=Object.assign({}, K['Lauren A'], {pair:.85, draw:.95, flt:.25, rv:.55});
  P.Julie=Object.assign({}, P.Will, {open:10, limp:8, call:8, three:13, missBluff:0, semi:0, stab:.02, passive:true, raiseOnlyStrong:true, bigPotStubborn:false});
  K.Julie=Object.assign({}, K.Will, {pair:.60, draw:.90, flt:0, ovr:.02, rv:.35});
  P['Jake Phillips']=Object.assign({}, P.Jake, {open:4.6, three:6.8, call:3.8, cbet:.78, missBluff:.48, semi:.48});
  K['Jake Phillips']=Object.assign({}, K.Jake, {d3:5.6, b4:.1, pair:.7, flt:.28});
}
installAliases();
var DEFAULT=P['Lauren A'];
var KD=K['Lauren A'];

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
function scare(board){
  if(board.length<4) return false;
  var c=board[board.length-1], prev=board.slice(0,-1), r=c>>2;
  var maxPrev=Math.max.apply(null, prev.map(function(x){ return x>>2; }));
  var same=board.filter(function(x){ return (x&3)===(c&3); }).length;
  return (r>maxPrev&&r>=10)||same===3||same===4;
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
  if(to>=0.75*L.maxTo) to=L.maxTo;
  return {type:'raise', to:to};
}
function passOrFold(L){ return L.toCall>0?{type:'fold'}:{type:'check'}; }
function baseProfile(name){ return Object.assign({}, P[name]||DEFAULT); }
function icmShift(name, ctx, stack, bb){
  var left=ctx.playersRemaining||9, paid=ctx.paid||4, avg=ctx.avgStack||stack;
  var stackBB=stack/bb;
  var big=stack>avg*1.75, short=stack<avg*0.55||stackBB<10, medium=!big&&!short;
  var bubble=left===paid+1, ftBubble=left===9, near=left<=paid+3||left===9;
  var open=0, call=0, three=0, shove=0, steal=0;
  if((bubble||ftBubble)&&medium){
    open+=bubble?2.6:1.3;
    call+=bubble?2.2:1.1;
    three+=bubble?1.6:0.8;
    shove+=bubble?1.8:0.7;
  }
  if(near&&big){ steal+=bubble?2.4:1.3; open-=0.3; }
  if((bubble||left<=paid)&&short) shove-=1.4;
  if((P[name]&&P[name].bubbleNit)&&left<=paid+4){ open+=1.8; call+=1.8; shove+=1.4; three+=1.2; }
  if((P[name]&&P[name].shover)&&stackBB<16){ shove-=2.2; open-=1.2; }
  if(ctx.phase==='final'&&medium&&left<=4){ call+=0.8; shove+=0.5; }
  return {open:open, call:call, three:three, shove:shove, steal:steal, big:big, short:short, medium:medium, bubble:bubble, ftBubble:ftBubble};
}
function tuned(name, ctx, stackBB, pos){
  var pr=baseProfile(name);
  var adj=icmShift(name, ctx, stackBB*(ctx.bb||100), ctx.bb||100);
  if(stackBB>40){ if(pos.early) pr.open+=0.8; }
  else if(stackBB>=20){ if(pos.late) pr.open-=1.7; pr.limp=99; }
  else if(stackBB>=12){ if(pos.late) pr.open-=2.3; else pr.open+=1.0; pr.limp=99; }
  pr.open+=adj.open;
  if(pos.late) pr.open-=adj.steal;
  pr.call+=adj.call;
  pr.three+=adj.three;
  pr._shove=adj.shove;
  pr._adj=adj;
  if(adj.bubble&&adj.medium){ pr.respect+=0.08; pr.cbet=Math.max(0.15, pr.cbet-0.1); }
  if(adj.big&&(adj.bubble||adj.ftBubble)){ pr.cbet=Math.min(0.95, pr.cbet+0.12); pr.barrel=Math.min(0.8, pr.barrel+0.1); }
  return pr;
}
function pushFold(st, i, rng, ctx, pr, pos, ch, L){
  var p=st.players[i];
  var bb=ctx.bb||st.bbAmt||100;
  var stackBB=(p.stack+p.bet)/bb;
  if(stackBB>=12) return null;
  var jamAdd=(pr._shove||0)+(stackBB<8?0:1.4);
  var need;
  if(pos.btn) need=5.5;
  else if(pos.sb) need=5;
  else if(pos.co) need=6.5;
  else if(pos.bb) need=4;
  else if(pos.early) need=9;
  else need=8;
  if(pos.n<=4) need-=1.5;
  if(pos.n<=3) need-=0.8;
  need+=jamAdd;
  var s=ch+(rng()-0.5)*1.2;
  if(st.streetRaises===0){
    if(pos.bb&&L.toCall===0){
      if(s>=need+1&&L.canRaise) return {type:'raise', to:L.maxTo};
      return {type:'check'};
    }
    if(s>=need&&L.canRaise) return {type:'raise', to:L.maxTo};
    if(L.toCall===0) return {type:'check'};
    if(pos.bb&&s>=need-2) return {type:'call'};
    return {type:'fold'};
  }
  var price=L.toCall/Math.max(1, L.pot+L.toCall);
  var callNeed=need+1.5+(price>0.4?1.5:0)+(pr._adj&&pr._adj.medium&&pr._adj.bubble?2:0);
  if(pr.shover) callNeed-=1;
  if(ch+(rng()-0.5)>=callNeed) return L.toCall>=p.stack||!L.canRaise?{type:'call'}:{type:'raise', to:L.maxTo};
  if(L.toCall===0) return {type:'check'};
  return {type:'fold'};
}
function preflop(st, i, rng, ctx){
  var p=st.players[i], L=E.legal(st, i), pos=seatDist(st, i);
  var bb=ctx.bb||st.bbAmt||100;
  var stackBB=(p.stack+p.bet)/bb;
  var pr=tuned(p.name, ctx, stackBB, pos);
  var ch=chen(p.hole);
  var jam=pushFold(st, i, rng, ctx, pr, pos, ch, L);
  if(jam) return jam;
  var bonus=0;
  if(pos.n>=4){
    if(pos.btn) bonus=1.5;
    else if(pos.co) bonus=1.2;
    else if(pos.d===pos.n-2) bonus=0.5;
    else if(pos.sb) bonus=0.2;
    else if(pos.early) bonus=-0.6;
  } else bonus=1.5;
  var s=ch+bonus+(rng()-0.5)*1.6;
  if(st.streetRaises===0){
    if(stackBB<20&&pos.late&&s>=pr.open-0.5&&L.canRaise) return {type:'raise', to:L.maxTo};
    var limpers=st.players.filter(function(q){ return q.inHand&&!q.folded&&q.i!==st.bb&&q.i!==st.sb&&q.bet>=bb; }).length;
    if(s>=pr.open&&L.canRaise){
      var mult=stackBB>40?2.3+rng()*0.4:2.2;
      if(p.name==='Christian'||p.name==='Riley'||p.name==='Jake Phillips') mult=2.2+rng()*0.3;
      return sizeTo(st, p, L, bb*mult+limpers*bb);
    }
    if(L.toCall===0) return {type:'check'};
    if(stackBB>=20&&(s>=pr.limp||(i===st.sb&&s>=pr.limp-1.5))) return {type:'call'};
    return {type:'fold'};
  }
  var raiseBB=st.currentBet/bb;
  var pen=Math.min(6, Math.max(0, Math.log(Math.max(raiseBB, 1)/3)/Math.LN2*1.6));
  if(stackBB<=25) pen=Math.max(0, pen-1.2);
  var facingShove=L.toCall>=p.stack*0.8||(L.toCall>0&&!L.canRaise);
  if(st.streetRaises===1){
    var raiserLate=false;
    if(st.pfAggressor>=0){
      var rp=seatDist(st, st.pfAggressor);
      raiserLate=rp.late;
    }
    if(stackBB<=20&&s>=pr.three+pen*0.4+(pr._shove||0)&&L.canRaise) return {type:'raise', to:L.maxTo};
    if(s>=pr.three+pen*0.5&&L.canRaise&&!facingShove){
      var m=(pos.sb||pos.bb)?3.2:2.8;
      return sizeTo(st, p, L, st.currentBet*m);
    }
    var defend=0;
    if(pos.bb&&raiserLate&&stackBB>12) defend=2.2;
    if(pos.bb&&raiserLate&&stackBB<=20) defend=1.2;
    if(s>=pr.call+pen-defend) return {type:'call'};
    return passOrFold(L);
  }
  if(st.streetRaises===2){
    var k=K[p.name]||KD, ip=inPos(st, i)?1:0;
    var opener=st.lastPfRaiseTo[i]!==undefined;
    var size=st.currentBet/Math.max(bb, (st.lastPfRaiseTo[i]||bb));
    var pen3=Math.max(0, (size-3)*1.2)+(opener?0:1.5)+(stackBB<=30?-0.5:0)+(st.currentBet>=0.35*(p.stack+p.bet)?2:0);
    if(pr._adj&&pr._adj.medium&&pr._adj.bubble) pen3+=2;
    var s3=ch+ip*1.2+(rng()-0.5)*1.4;
    if(stackBB<=18&&(ch>=11||s3>=k.d3)&&L.canRaise) return {type:'raise', to:L.maxTo};
    if(ch>=13||(ch>=11&&rng()<0.45)){
      if(L.canRaise&&stackBB>18) return sizeTo(st, p, L, Math.max(L.minTo, st.currentBet*2.3));
      return {type:'call'};
    }
    if(s3>=k.d3+pen3) return {type:'call'};
    return passOrFold(L);
  }
  if(ch>=13||(ch>=12&&rng()<0.55)){
    if(L.canRaise&&stackBB<=18) return {type:'raise', to:L.maxTo};
    if(L.canRaise&&st.streetRaises<4) return sizeTo(st, p, L, st.currentBet*2.3);
    return {type:'call'};
  }
  if(ch+(rng()-0.5)>=Math.max(9, pr.call+2)+pen*0.6+(pr._adj&&pr._adj.bubble&&pr._adj.medium?2:0)) return {type:'call'};
  return passOrFold(L);
}
function postflop(st, i, rng, ctx){
  var p=st.players[i], L=E.legal(st, i), pos=seatDist(st, i);
  var bb=ctx.bb||st.bbAmt||100;
  var stackBB=(p.stack+p.bet)/bb;
  var pr=tuned(p.name, ctx, stackBB, pos);
  var opps=st.players.filter(function(q){ return E.inPlay(q)&&q.i!==i; }).length;
  var iters=opps>=3?24:40;
  var eq=equity(p.hole, st.board, opps, iters, rng);
  var pot=L.pot, dr=drawInfo(p.hole, st.board);
  var river=st.street==='river', missed=river&&dr.any===false&&eq<0.35&&st.board.length===5;
  var isPFA=st.pfAggressor===i, wasAgg=st.prevAggressor===i;
  var eqB=Math.pow(eq, 1.25+0.1*Math.max(0, opps-1));
  var strong=eqB>=pr.big, value=eqB>=pr.value;
  if(stackBB<12&&L.canRaise&&eq>0.55) return {type:'raise', to:L.maxTo};
  if(L.toCall===0){
    var f=0;
    if(strong){ if(rng()<(pr.passive?0.55:0.8)) f=pr.bigOnlyStrong||pr.passive?0.7+rng()*0.3:0.55+rng()*0.35; }
    else if(value){ if(rng()<pr.valueFreq) f=(pr.bigOnlyStrong||pr.passive)?0.33+rng()*0.15:0.4+rng()*0.25; }
    else {
      var cbet=pr.cbet*(opps>=3?0.6:1)*(stackBB<20&&pos.late?1.15:1);
      if(st.street==='flop'&&isPFA&&rng()<cbet) f=0.33+rng()*0.25;
      else if(st.street==='turn'&&wasAgg&&rng()<pr.barrel) f=0.5+rng()*0.25;
      else if(river&&wasAgg&&rng()>pr.riverGive) f=0.6+rng()*0.2;
      else if(missed&&rng()<pr.missBluff) f=0.55+rng()*0.2;
      else if(dr.any&&rng()<pr.semi) f=0.45+rng()*0.2;
      else if(opps===1&&rng()<pr.stab*(river?0.5:1)) f=0.35+rng()*0.15;
    }
    if(f>0&&L.canRaise){
      if(stackBB<14&&rng()<0.45) return {type:'raise', to:L.maxTo};
      return sizeTo(st, p, L, Math.max(bb, pot*f));
    }
    return {type:'check'};
  }
  var potOdds=L.toCall/(pot+L.toCall);
  var priorPot=Math.max(bb, pot-E.betsTotal(st));
  var ratio=L.toCall/priorPot;
  var kx=0.45+pr.respect*4;
  var ex=1+kx*(st.streetRaises*1.0+Math.min(ratio, 2)*0.45)*(river?1.25:1);
  if(pr.bigPotStubborn&&pot>=40*bb) ex=1+(ex-1)*0.6;
  var eqR=Math.pow(eq, ex);
  var adj=pr.callAdj;
  if(pr.bigPotStubborn&&pot>=40*bb) adj+=0.12;
  if(dr.any&&!river) adj+=dr.flush?0.06:0.04;
  if(pr._adj&&pr._adj.medium&&(pr._adj.bubble||pr._adj.ftBubble)) adj-=0.08;
  var raiseThr=pr.raise;
  if(eqR>=raiseThr&&L.canRaise&&st.streetRaises<3&&rng()<(pr.passive?0.55:0.8)){
    if(stackBB<15) return {type:'raise', to:L.maxTo};
    return sizeTo(st, p, L, st.currentBet+(pot+L.toCall)*(0.55+rng()*0.3));
  }
  if(!pr.raiseOnlyStrong&&!pr.passive&&!pr.xrOnlyStrong&&dr.any&&st.street==='flop'&&L.canRaise&&st.streetRaises<2&&rng()<pr.semi*0.35)
    return sizeTo(st, p, L, st.currentBet*3);
  if(eqR+adj>=potOdds) return {type:'call'};
  var k=K[p.name]||KD, pi=pairInfo(p.hole, st.board), ip=inPos(st, i);
  if(st.streetRaises===1&&!river&&ratio<=1.15){
    if(pi.pair&&rng()<k.pair) return {type:'call'};
    if(dr.any&&rng()<k.draw) return {type:'call'};
    if(st.street==='flop'&&ip&&ratio<=0.75&&rng()<k.flt) return {type:'call'};
    if(st.street==='flop'&&pi.over&&ratio<=0.7&&rng()<k.ovr) return {type:'call'};
  } else if(st.streetRaises===1&&river&&pi.pair&&ratio<=0.8&&rng()<k.rv) return {type:'call'};
  return {type:'fold'};
}
function decide(st, i, rng, ctx){
  rng=rng||Math.random;
  var bb=st.bbAmt||100;
  ctx=ctx||{bb:bb, sb:st.sbAmt||50, playersRemaining:E.livePlayers(st).length, paid:4, avgStack:10000, phase:'two-table'};
  ctx.bb=ctx.bb||bb;
  try { return st.street==='preflop'?preflop(st, i, rng, ctx):postflop(st, i, rng, ctx); }
  catch(e){
    var L=E.legal(st, i);
    return L.toCall>0?{type:'fold'}:{type:'check'};
  }
}

var api={decide:decide, profiles:P, sticky:K, chen:chen, equity:equity, seatDist:seatDist, installAliases:installAliases};
if(typeof module!=='undefined'&&module.exports) module.exports=api;
root.GdrTournamentAI=api;
if(typeof window!=='undefined') window.GdrTournamentAI=api;
})(typeof globalThis!=='undefined'?globalThis:this);
