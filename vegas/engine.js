/* Vegas cash NLHE engine.
   Chip unit is cents, matching the GDR cash rehearsal. Bets stay on whole dollars.
   Hand-history amounts are written as $1.00 so the review importer reads real money. */
(function(root){
'use strict';
var RANKS='23456789TJQKA', SUITS='shdc', SYM=['\u2660','\u2665','\u2666','\u2663'];
var RN=['Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Jack','Queen','King','Ace'];
var RNP=['Twos','Threes','Fours','Fives','Sixes','Sevens','Eights','Nines','Tens','Jacks','Queens','Kings','Aces'];

function rankOf(c){return c>>2;}
function suitOf(c){return c&3;}
function cardStr(c){return RANKS[c>>2]+SUITS[c&3];}
function cardPretty(c){var r=RANKS[c>>2];return (r==='T'?'10':r)+SYM[c&3];}
function parseCard(s){return RANKS.indexOf(s[0].toUpperCase())*4+SUITS.indexOf(s[1].toLowerCase());}
function r10(x){return Math.round(x/100)*100;}
function hhMoney(cents){return '$'+(Number(cents)/100).toFixed(2);}
function chipText(n){
  n=Math.round(n);
  var sign=n<0?'-':'', abs=Math.abs(n), dollars=Math.floor(abs/100), rem=abs%100;
  var s=String(dollars), out='', i;
  for(i=0;i<s.length;i++){ if(i&&(s.length-i)%3===0) out+=','; out+=s.charAt(i); }
  return sign+'$'+out+(rem?'.'+(rem<10?'0':'')+rem:'');
}
function bbText(stack, bb){
  if(!bb) return '0 BB';
  var v=stack/bb;
  if(v>=20) return Math.round(v)+' BB';
  return (Math.round(v*10)/10).toFixed(1).replace(/\.0$/,'')+' BB';
}

function straightHigh(mask){
  var m=(mask<<1)|((mask>>12)&1), h;
  for(h=12;h>=3;h--){ if(((m>>(h-3))&31)===31) return h; }
  return -1;
}
function mk(cat, ks){
  var s=cat, i;
  for(i=0;i<5;i++){ var k=ks[i]; s=s*16+(k===undefined||k<0?0:k); }
  return s;
}
function evalHand(cs){
  var rc=[0,0,0,0,0,0,0,0,0,0,0,0,0], sc=[0,0,0,0], sm=[0,0,0,0], rm=0, i, r, s;
  for(i=0;i<cs.length;i++){ r=cs[i]>>2; s=cs[i]&3; rc[r]++; sc[s]++; sm[s]|=1<<r; rm|=1<<r; }
  var fs=-1; for(s=0;s<4;s++) if(sc[s]>=5) fs=s;
  if(fs>=0){ var sf=straightHigh(sm[fs]); if(sf>=0) return mk(8,[sf]); }
  var q=-1, trips=[], pairs=[];
  for(r=12;r>=0;r--){
    if(rc[r]===4){ if(q<0) q=r; }
    else if(rc[r]===3) trips.push(r);
    else if(rc[r]===2) pairs.push(r);
  }
  var ks, k;
  if(q>=0){ k=-1; for(r=12;r>=0;r--) if(r!==q&&rc[r]>0){ k=r; break; } return mk(7,[q,k]); }
  if(trips.length&&(trips.length>1||pairs.length)){
    var p=Math.max(trips.length>1?trips[1]:-1, pairs.length?pairs[0]:-1);
    return mk(6,[trips[0],p]);
  }
  if(fs>=0){ ks=[]; for(r=12;r>=0&&ks.length<5;r--) if((sm[fs]>>r)&1) ks.push(r); return mk(5,ks); }
  var stH=straightHigh(rm); if(stH>=0) return mk(4,[stH]);
  if(trips.length){ ks=[trips[0]]; for(r=12;r>=0&&ks.length<3;r--) if(r!==trips[0]&&rc[r]>0) ks.push(r); return mk(3,ks); }
  if(pairs.length>=2){ k=-1; for(r=12;r>=0;r--) if(r!==pairs[0]&&r!==pairs[1]&&rc[r]>0){ k=r; break; } return mk(2,[pairs[0],pairs[1],k]); }
  if(pairs.length===1){ ks=[pairs[0]]; for(r=12;r>=0&&ks.length<4;r--) if(r!==pairs[0]&&rc[r]>0) ks.push(r); return mk(1,ks); }
  ks=[]; for(r=12;r>=0&&ks.length<5;r--) if(rc[r]>0) ks.push(r); return mk(0,ks);
}
function decode(sc){ var ks=[], i; for(i=0;i<5;i++){ ks.unshift(sc%16); sc=Math.floor(sc/16); } return {cat:sc, ks:ks}; }
function handName(score){
  var d=decode(score), k=d.ks;
  switch(d.cat){
    case 8: return k[0]===12?'Royal Flush':'Straight Flush, '+RN[k[0]]+'-high';
    case 7: return 'Four of a Kind, '+RNP[k[0]];
    case 6: return 'Full House, '+RNP[k[0]]+' full of '+RNP[k[1]];
    case 5: return 'Flush, '+RN[k[0]]+'-high';
    case 4: return 'Straight, '+RN[k[0]]+'-high';
    case 3: return 'Three of a Kind, '+RNP[k[0]];
    case 2: return 'Two Pair, '+RNP[k[0]]+' and '+RNP[k[1]];
    case 1: return 'Pair of '+RNP[k[0]];
    default: return RN[k[0]]+'-high';
  }
}
function shortHandLabel(score){
  var d=decode(score), k=d.ks;
  if(d.cat===8) return k[0]===12?'Royal flush':'Straight flush';
  if(d.cat===7) return 'Quads';
  if(d.cat===6) return 'Full house';
  if(d.cat===5) return 'Flush';
  if(d.cat===4) return 'Straight';
  if(d.cat===3) return 'Trips';
  if(d.cat===2) return 'Two pair';
  if(d.cat===1) return 'Pair';
  return 'High card';
}
function decideIdx(score, rivals){
  var d=decode(score), at=-1;
  (rivals||[]).forEach(function(rv){
    if(rv==null||rv===score) return;
    var o=decode(rv); if(o.cat!==d.cat||rv>score) return;
    for(var i=0;i<5;i++){ if(d.ks[i]!==o.ks[i]){ if(i>at) at=i; break; } }
  });
  return at;
}
function spokenHand(score, rivals){
  var d=decode(score), k=d.ks, at=decideIdx(score, rivals);
  var kick=function(n){ return at<n?'':', '+RN[k[at]].toLowerCase()+' kicker'; };
  var highRun=function(){
    var n=Math.max(0, at), parts=[], i;
    for(i=0;i<=n;i++) parts.push(RN[k[i]].toLowerCase());
    return parts.join('-')+' high';
  };
  switch(d.cat){
    case 8: return k[0]===12?'a royal flush':'a straight flush, '+RN[k[0]].toLowerCase()+' high';
    case 7: return 'four of a kind, '+RNP[k[0]].toLowerCase()+kick(1);
    case 6: return 'a full house, '+RNP[k[0]].toLowerCase()+' full of '+RNP[k[1]].toLowerCase();
    case 5: return 'a flush, '+highRun();
    case 4: return 'a straight, '+RN[k[0]].toLowerCase()+' high';
    case 3: return 'three of a kind, '+RNP[k[0]].toLowerCase()+kick(1);
    case 2: return 'two pair, '+RNP[k[0]].toLowerCase()+' and '+RNP[k[1]].toLowerCase()+kick(2);
    case 1: return 'a pair of '+RNP[k[0]].toLowerCase()+kick(1);
    default: return highRun();
  }
}
function joinNames(ns){
  if(ns.length<=1) return ns[0]||'';
  return ns.slice(0,-1).join(', ')+' and '+ns[ns.length-1];
}

function shuffledDeck(rng){
  var d=[], i, j, t;
  for(i=0;i<52;i++) d.push(i);
  for(i=51;i>0;i--){ j=Math.floor(rng()*(i+1)); t=d[i]; d[i]=d[j]; d[j]=t; }
  return d;
}
function newPlayer(name, stack, i){
  return {name:name, i:i, stack:stack, hole:[], folded:false, allIn:false, bet:0, contrib:0,
    acted:false, seenRaise:-1, out:stack<=0, inHand:false, startStack:stack, shown:false, last:''};
}
function newTable(entries, sb, bb){
  var players=entries.map(function(e,i){ return newPlayer(e.name, e.stack, i); });
  return {
    players:players, button:-1, sb:-1, bb:-1, handNo:0, phase:'idle', street:'',
    board:[], deck:[], currentBet:0, minRaise:bb||100, raiseId:0, toAct:-1,
    streetRaises:0, pfAggressor:-1, lastPfRaiseTo:{}, streetAggressor:-1, prevAggressor:-1,
    runout:false, revealed:false, result:null, hh:[], sbAmt:sb||50, bbAmt:bb||100
  };
}
function setBlinds(st, sb, bb){ st.sbAmt=sb; st.bbAmt=bb; }
function reindex(st){ st.players.forEach(function(p,i){ p.i=i; }); }
function nextIdx(st, from, pred){
  var n=st.players.length, k, j;
  for(k=1;k<=n;k++){ j=(from+k)%n; if(pred(st.players[j])) return j; }
  return -1;
}
function isLive(p){ return !p.out && p.stack>0; }
function inPlay(p){ return p.inHand&&!p.folded; }
function actionable(p){ return p.inHand&&!p.folded&&!p.allIn; }
function needsToAct(st, p){ return actionable(p)&&(!p.acted||p.bet<st.currentBet); }
function potTotal(st){ var t=0; st.players.forEach(function(p){ t+=p.contrib; }); return t; }
function betsTotal(st){ var t=0; st.players.forEach(function(p){ t+=p.bet; }); return t; }
function chipTotal(st){
  var t=0, done=st.phase==='done';
  st.players.forEach(function(p){ t+=p.stack+(done?0:p.contrib); });
  return t;
}
function put(p, x){
  x=Math.min(x, p.stack);
  p.stack-=x; p.bet+=x; p.contrib+=x;
  if(p.stack===0) p.allIn=true;
  return x;
}
function hh(st, line){ st.hh.push(line); }
function nextToAct(st, from){ return nextIdx(st, from, function(p){ return needsToAct(st, p); }); }
function roundComplete(st){
  var ip=st.players.filter(inPlay);
  if(ip.length<=1) return true;
  var acts=st.players.filter(actionable);
  if(!acts.some(function(p){ return needsToAct(st, p); })) return true;
  var maxBet=0;
  ip.forEach(function(q){ if(q.bet>maxBet) maxBet=q.bet; });
  if(acts.length<=1&&acts.every(function(p){ return p.bet>=maxBet; })) return true;
  return false;
}
function legal(st, i){
  var p=st.players[i];
  var maxBet=0;
  st.players.forEach(function(q){ if(inPlay(q)&&q.bet>maxBet) maxBet=q.bet; });
  var others=false;
  st.players.forEach(function(q){ if(q!==p&&actionable(q)) others=true; });
  var target=others?st.currentBet:maxBet;
  var toCall=Math.min(Math.max(0, target-p.bet), p.stack);
  var maxTo=p.bet+p.stack;
  var canRaise=p.stack>toCall&&(!p.acted||p.seenRaise!==st.raiseId||st.currentBet-p.bet>=st.minRaise)&&others;
  var minTo=st.currentBet===0?Math.min(st.bbAmt, maxTo):Math.min(st.currentBet+st.minRaise, maxTo);
  return {toCall:toCall, canCheck:toCall===0, canRaise:canRaise, minTo:minTo, maxTo:maxTo, currentBet:st.currentBet, pot:potTotal(st)};
}
function act(st, i, a){
  if(st.phase!=='betting'||st.toAct!==i) throw new Error('Not your turn');
  var p=st.players[i], L=legal(st, i), type=a.type;
  if(type==='check'&&L.toCall>0) throw new Error('Cannot check facing a bet');
  if(type==='raise'&&!L.canRaise) type=L.toCall>0?'call':'check';
  if(type==='call'&&L.toCall===0) type='check';
  if(type==='fold'){
    p.folded=true; p.last='Fold'; hh(st, p.name+': folds');
  } else if(type==='check'){
    p.last='Check'; hh(st, p.name+': checks');
  } else if(type==='call'){
    var x=put(p, L.toCall);
    p.last=p.allIn?'All-in':'Call '+chipText(p.bet);
    hh(st, p.name+': calls '+hhMoney(x)+(p.allIn?' (all-in)':''));
  } else if(type==='raise'){
    var to=r10(a.to);
    if(to>L.maxTo) to=L.maxTo;
    if(to<L.minTo) to=Math.min(L.maxTo, L.minTo);
    var wasBet=st.currentBet===0;
    put(p, to-p.bet);
    var by=to-st.currentBet;
    if(by>=st.minRaise){ st.minRaise=by; st.raiseId++; }
    st.currentBet=Math.max(st.currentBet, to);
    st.streetRaises++; st.streetAggressor=i;
    if(st.street==='preflop'){ st.lastPfRaiseTo[i]=to; st.pfAggressor=i; }
    p.last=p.allIn?'All-in':(wasBet?'Bet ':'Raise ')+chipText(to);
    hh(st, p.name+': '+(wasBet?'bets '+hhMoney(to):'raises to '+hhMoney(to))+(p.allIn?' (all-in)':''));
  } else throw new Error('Bad action '+type);
  p.acted=true; p.seenRaise=st.raiseId;
  if(roundComplete(st)){ st.phase='roundEnd'; st.toAct=-1; }
  else st.toAct=nextToAct(st, i);
  return {type:type, name:p.name, i:i};
}
function returnUncalled(st){
  var ps=[], top=null, i;
  for(i=0;i<st.players.length;i++) if(st.players[i].inHand) ps.push(st.players[i]);
  ps.forEach(function(p){ if(!top||p.bet>top.bet) top=p; });
  if(!top||top.bet===0) return null;
  var second=0;
  ps.forEach(function(p){ if(p!==top&&p.bet>second) second=p.bet; });
  var d=top.bet-second;
  if(d>0){
    top.bet-=d; top.contrib-=d; top.stack+=d;
    if(top.stack>0) top.allIn=false;
    hh(st, 'Uncalled bet ('+hhMoney(d)+') returned to '+top.name);
    return {i:top.i, amt:d, name:top.name};
  }
  return null;
}
function maybeReveal(st){
  var ip=st.players.filter(inPlay);
  if(ip.length<2||st.revealed) return;
  var acts=st.players.filter(actionable);
  if(acts.length>1) return;
  st.revealed=true;
  ip.forEach(function(p){ p.shown=true; });
  hh(st, 'Cards shown: '+ip.map(function(p){ return p.name+' ['+p.hole.map(cardPretty).join(' ')+']'; }).join(', '));
}
var NEXT={preflop:'flop', flop:'turn', turn:'river'};
function resultLines(st){
  var res=st.result; if(!res) return [];
  var lines=[];
  if(res.type!=='showdown'){
    var wi=res.winners&&res.winners[0];
    var w=wi!=null?st.players[wi]:null;
    if(!w) return [];
    lines.push(w.name+' wins '+hhMoney(res.pot||0)+' (no showdown)');
    return lines;
  }
  var pots=res.pots||[], hands=res.hands||{};
  var allW=[];
  pots.forEach(function(pt){ (pt.winners||[]).forEach(function(i){ if(allW.indexOf(i)<0) allW.push(i); }); });
  function rivalsOf(pt){
    return (pt.eligible||[]).filter(function(i){ return (pt.winners||[]).indexOf(i)<0 && hands[i]; }).map(function(i){ return hands[i].score; });
  }
  if(allW.length===1 && pots.every(function(pt){ return pt.winners&&pt.winners.length===1; })){
    var wi1=allW[0], riv=[];
    pots.forEach(function(pt){ riv=riv.concat(rivalsOf(pt)); });
    var amt=(res.winnings&&res.winnings[wi1])||res.pot||0;
    lines.push(st.players[wi1].name+' wins '+hhMoney(amt)+' with '+spokenHand(hands[wi1].score, riv));
    return lines;
  }
  pots.forEach(function(pt){
    var ws=pt.winners||[]; if(!ws.length) return;
    var hand=spokenHand(hands[ws[0]].score, rivalsOf(pt));
    var label='';
    if(pots.length>1){
      var lab=String(pt.label||'pot').toLowerCase();
      label=(lab.indexOf('main')===0?'the main pot':lab.indexOf('side')===0?'the side pot':lab)+' ';
    }
    if(ws.length>1) lines.push(joinNames(ws.map(function(i){ return st.players[i].name; }))+' split '+label+hhMoney(pt.amount)+' with '+hand);
    else lines.push(st.players[ws[0]].name+' wins '+label+hhMoney(pt.amount)+' with '+hand);
  });
  return lines;
}
function winSentence(st){
  var lines=resultLines(st);
  if(!lines.length) return '';
  return lines.join('. ');
}
function showdown(st){
  var cont=st.players.filter(inPlay), hands={};
  cont.forEach(function(p){
    var s=evalHand(p.hole.concat(st.board));
    hands[p.i]={score:s, name:handName(s)};
    p.shown=true;
    hh(st, p.name+' shows ['+p.hole.map(cardPretty).join(' ')+'] ('+hands[p.i].name+')');
  });
  var pots=computePots(st), winnings={}, n=st.players.length;
  pots.forEach(function(pt, idx){
    var best=-1;
    pt.eligible.forEach(function(i){ if(hands[i].score>best) best=hands[i].score; });
    var ws=pt.eligible.filter(function(i){ return hands[i].score===best; });
    ws.sort(function(a,b){ return ((a-st.button-1+n)%n)-((b-st.button-1+n)%n); });
    var dollars=Math.floor(pt.amount/100), leftover=pt.amount-dollars*100;
    var each=Math.floor(dollars/ws.length), rem=dollars-each*ws.length;
    ws.forEach(function(i, k){
      var amt=(each+(k<rem?1:0))*100+(k===0?leftover:0);
      winnings[i]=(winnings[i]||0)+amt;
      st.players[i].stack+=amt;
    });
    pt.winners=ws.slice();
    pt.label=pots.length===1?'Pot':(idx===0?'Main pot':'Side pot '+idx);
  });
  st.result={type:'showdown', pot:potTotal(st), pots:pots, winnings:winnings, hands:hands,
    board:st.board.slice(), winners:Object.keys(winnings).map(Number)};
  resultLines(st).forEach(function(line){ hh(st, line); });
  finishHand(st);
}
function computePots(st){
  var c=st.players.map(function(p){ return p.contrib; });
  var cont=st.players.filter(inPlay), pots=[];
  for(;;){
    var lv=cont.filter(function(p){ return c[p.i]>0; });
    if(!lv.length) break;
    var level=Math.min.apply(null, lv.map(function(p){ return c[p.i]; })), amt=0;
    st.players.forEach(function(q){ var x=Math.min(c[q.i], level); amt+=x; c[q.i]-=x; });
    pots.push({amount:amt, eligible:lv.map(function(p){ return p.i; })});
  }
  var left=c.reduce(function(a,b){ return a+b; }, 0);
  if(left>0&&pots.length) pots[pots.length-1].amount+=left;
  var m=[];
  pots.forEach(function(pt){
    var l=m[m.length-1];
    if(l&&l.eligible.join()===pt.eligible.join()) l.amount+=pt.amount;
    else m.push(pt);
  });
  return m;
}
function finishHand(st){
  st.phase='done'; st.toAct=-1;
  st.players.forEach(function(p){
    if(p.inHand&&p.stack===0) hh(st, p.name+' is busted');
  });
}
function proceed(st){
  if(st.phase!=='roundEnd') throw new Error('proceed in phase '+st.phase);
  returnUncalled(st);
  maybeReveal(st);
  st.players.forEach(function(p){ p.bet=0; });
  var ip=st.players.filter(inPlay);
  if(ip.length===1){
    var w=ip[0], tot=potTotal(st);
    w.stack+=tot;
    st.result={type:'fold', pot:tot, winners:[w.i], winnings:(function(){ var o={}; o[w.i]=tot; return o; })(),
      pots:[{amount:tot, winners:[w.i], label:'Pot'}], hands:{}, board:st.board.slice()};
    resultLines(st).forEach(function(line){ hh(st, line); });
    finishHand(st);
    return {type:'award'};
  }
  if(st.street==='river'){ showdown(st); return {type:'showdown'}; }
  st.deck.shift();
  var nx=NEXT[st.street], n=nx==='flop'?3:1, k;
  for(k=0;k<n;k++) st.board.push(st.deck.shift());
  st.street=nx; st.currentBet=0; st.minRaise=st.bbAmt; st.raiseId++; st.streetRaises=0;
  st.prevAggressor=st.street==='flop'?st.pfAggressor:st.streetAggressor;
  st.streetAggressor=-1;
  st.players.forEach(function(p){
    if(actionable(p)) p.acted=false;
    p.last=p.folded?'Fold':(p.allIn?'All-in':'');
  });
  hh(st, '*** '+nx.toUpperCase()+' *** ['+st.board.map(cardPretty).join(' ')+'] pot '+hhMoney(potTotal(st)));
  if(roundComplete(st)){ st.phase='roundEnd'; st.toAct=-1; st.runout=true; maybeReveal(st); }
  else { st.phase='betting'; st.toAct=nextToAct(st, st.button); }
  return {type:'street', street:nx};
}
function startHand(st, rng){
  rng=rng||Math.random;
  st.players.forEach(function(p){ if(p.stack<=0){ p.stack=0; p.out=true; } else p.out=false; });
  var lv=st.players.filter(isLive);
  if(lv.length<2){ st.phase='over'; return false; }
  st.handNo++;
  if(st.button<0||!st.players[st.button]) st.button=lv[Math.floor(rng()*lv.length)].i;
  else st.button=nextIdx(st, st.button, isLive);
  st.players.forEach(function(p){
    p.hole=[]; p.folded=false; p.allIn=false; p.bet=0; p.contrib=0; p.acted=false;
    p.seenRaise=-1; p.inHand=!p.out; p.startStack=p.stack; p.shown=false; p.last='';
  });
  var heads=lv.length===2;
  st.sb=heads?st.button:nextIdx(st, st.button, isLive);
  st.bb=nextIdx(st, st.sb, isLive);
  st.deck=shuffledDeck(rng);
  st.board=[]; st.street='preflop'; st.currentBet=0; st.minRaise=st.bbAmt; st.raiseId=1; st.streetRaises=0;
  st.pfAggressor=-1; st.lastPfRaiseTo={}; st.streetAggressor=-1; st.prevAggressor=-1;
  st.runout=false; st.revealed=false; st.result=null; st.hh=[];
  var j=st.sb, rd, k, c;
  for(rd=0;rd<2;rd++){
    j=st.sb;
    for(k=0;k<lv.length;k++){ st.players[j].hole.push(st.deck.shift()); j=nextIdx(st, j, isLive); }
  }
  var sbP=st.players[st.sb], bbP=st.players[st.bb];
  hh(st, 'Hand #'+st.handNo+' \u2014 NLHE '+hhMoney(st.sbAmt)+'/'+hhMoney(st.bbAmt));
  hh(st, 'Button: '+st.players[st.button].name+(heads?' (heads-up)':''));
  var s1=put(sbP, st.sbAmt), b1=put(bbP, st.bbAmt);
  hh(st, sbP.name+' posts SB '+hhMoney(s1)+(sbP.allIn?' (all-in)':''));
  hh(st, bbP.name+' posts BB '+hhMoney(b1)+(bbP.allIn?' (all-in)':''));
  st.currentBet=Math.max(s1, b1);
  st.phase='betting';
  st.toAct=nextToAct(st, st.bb);
  if(roundComplete(st)){ st.phase='roundEnd'; st.toAct=-1; }
  return true;
}
function rotateToName(st, name){
  var i=st.players.findIndex(function(p){ return p.name===name; });
  if(i<=0) return;
  var n=st.players.length;
  st.players=st.players.slice(i).concat(st.players.slice(0, i));
  if(st.button>=0) st.button=(st.button-i+n)%n;
  if(st.sb>=0) st.sb=(st.sb-i+n)%n;
  if(st.bb>=0) st.bb=(st.bb-i+n)%n;
  reindex(st);
}
function removePlayer(st, name){
  var i=st.players.findIndex(function(p){ return p.name===name; });
  if(i<0) return null;
  var p=st.players.splice(i, 1)[0];
  var n=st.players.length;
  if(!n){ st.button=st.sb=st.bb=-1; reindex(st); return p; }
  ['button','sb','bb'].forEach(function(k){
    if(st[k]>i) st[k]--;
    else if(st[k]===i) st[k]=(i-1+n)%n;
  });
  reindex(st);
  return p;
}
function nextLive(st, from){ return nextIdx(st, from, function(p){ return p.stack>0&&!p.out; }); }
function insertAsNextBB(st, src){
  var player=newPlayer(src.name, src.stack, st.players.length);
  if(!st.players.length||st.bb<0){
    st.players.push(player); reindex(st); return player;
  }
  var at=nextLive(st, st.bb);
  if(at<0){ st.players.push(player); reindex(st); return player; }
  st.players.splice(at, 0, player);
  if(st.button>=at) st.button++;
  if(st.sb>=at) st.sb++;
  if(st.bb>=at) st.bb++;
  reindex(st);
  return player;
}
function livePlayers(st){ return st.players.filter(function(p){ return p.stack>0&&!p.out; }); }
function posLabel(st, i){
  var lv=st.players.filter(function(p){ return !p.out; });
  var n=lv.length, idx=lv.findIndex(function(p){ return p.i===i; });
  if(idx<0||st.button<0) return '';
  var bi=lv.findIndex(function(p){ return p.i===st.button; });
  var d=(idx-bi+n)%n;
  if(n===2) return d===0?'BTN/SB':'BB';
  if(d===0) return 'BTN';
  if(d===1) return 'SB';
  if(d===2) return 'BB';
  if(d===n-1) return 'CO';
  if(n>=6&&d===n-2) return 'HJ';
  if(d===3) return 'UTG';
  if(d===4) return 'UTG1';
  if(n>=10 && d===5) return 'UTG2';
  if(n>=10 && d===6) return 'MP';
  if(n===9 && d===5) return 'MP';
  if(n===9 && d===6) return 'LJ';
  if(n>=10 && d===7) return 'LJ';
  if(n<=8 && d===5) return 'MP';
  return 'MP';
}

var api={
  RANKS:RANKS, SUITS:SUITS, SYM:SYM, RN:RN, RNP:RNP,
  rankOf:rankOf, suitOf:suitOf, cardStr:cardStr, cardPretty:cardPretty, parseCard:parseCard,
  r10:r10, hhMoney:hhMoney, chipText:chipText, bbText:bbText,
  evalHand:evalHand, handName:handName, shortHandLabel:shortHandLabel, decode:decode, spokenHand:spokenHand, winSentence:winSentence,
  shuffledDeck:shuffledDeck, newTable:newTable, newPlayer:newPlayer, setBlinds:setBlinds, reindex:reindex,
  startHand:startHand, legal:legal, act:act, proceed:proceed, potTotal:potTotal, betsTotal:betsTotal,
  chipTotal:chipTotal, computePots:computePots, inPlay:inPlay, actionable:actionable, isLive:isLive,
  nextIdx:nextIdx, roundComplete:roundComplete, returnUncalled:returnUncalled,
  rotateToName:rotateToName, removePlayer:removePlayer, insertAsNextBB:insertAsNextBB,
  livePlayers:livePlayers, posLabel:posLabel, nextLive:nextLive
};
if(typeof module!=='undefined'&&module.exports) module.exports=api;
root.GdrVegasEngine=api;
if(typeof window!=='undefined') window.GdrVegasEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
