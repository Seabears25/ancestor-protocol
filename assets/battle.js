/* Ancestor Protocol — Battle mode engine + CPU + UI (classic script) */
(function () {
"use strict";
var RES_NAME = {"onna-musha":"Mark","norse":"Shield","agojie":"Burning","mexica":"Tribute","mongol":"Momentum","roman":"Formation","egyptian":"Rebirth","maori":"Mana","persian":"Blind","inca":"Knots"};
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function clsOf(card){return (card.cls||"").split("•")[0].trim();}
function lineOf(card){var m=(card.cls||"").match(/Front|Back|Flex/);return m?m[0]:"Flex";}
function baseName(card){
  var m=(card.ability||"").match(/Evolves from ([^.]+)\./); if(m) return m[1].trim();
  m=(card.ability||"").match(/Rank Up ([^ ]+(?: [^ ]+)*?) for 8 Core/); if(m) return m[1].trim();
  return card.name.split(",")[0].trim();
}
function toolBuff(card){
  var a=card.ability||"", atk=0,hp=0,m;
  m=a.match(/\+(\d+)\/\+(\d+)/); if(m){atk=+m[1];hp=+m[2];}
  else { m=a.match(/\+(\d+) ATK/); if(m)atk=+m[1]; m=a.match(/\+0\/\+(\d+)/); if(m)hp=+m[1]; }
  return {atk:atk,hp:hp,battery:/Survive lethal/.test(a)};
}
function createGame(FACTIONS, youIdx, cpuIdx, seed){
  var rng = seed!=null?mulberry(seed):Math.random, uid=1;
  function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(rng()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
  function makeSide(fi,label){
    var f=FACTIONS[fi], deck=[];
    f.cards.forEach(function(c){ if(c.type==="Commander"||c.type==="Ancestor")return;
      for(var i=0;i<c.copies;i++) deck.push({uid:uid++,card:c}); });
    shuffle(deck);
    var cmdCard=f.cards.filter(function(c){return c.type==="Commander";})[0];
    var side={faction:f,label:label,deck:deck,hand:[],discard:[],factionInPlay:0,core:0,resource:0,
      life:cmdCard.hp+44,maxLife:cmdCard.hp+44,front:[null,null,null],back:[null,null,null],
      ancestors:f.cards.filter(function(c){return c.type==="Ancestor";}).map(function(c){return{card:c,used:false};}),
      factionDeployedThisTurn:0,coreDefendUsed:false,coreAttackUsed:false,freeMoveUsed:false,
      interceptUsed:false,rebirths:0,turnsTaken:0,setupDone:false,guardCore:3,setupFactionDone:false,setupCount:0,kos:0};
    var line=lineOf(cmdCard)==="Back"?"back":"front";
    var u=makeUnit(side,cmdCard,true); u.deployedTurn=-1;
    side[line][1]=u; side.commander=u;
    return side;
  }
  function makeUnit(side,card,isCmd){
    return {uid:uid++,card:card,base:baseName(card),cls:clsOf(card),isCommander:!!isCmd,
      damage:0,shield:0,tool:null,toolUsed:false,acted:false,channelCooldown:0,deployedTurn:0,
      marked:false,burning:false,blind:0,curse:0,frozen:false,diveUsed:false,chargeTurn:false,
      breakUsed:false,tempAtk:0,extraAtk:0,side:side};
  }
  var G={rng:rng,makeUnit:makeUnit,round:1,turnSide:0,phase:"setup",winner:null,log:[],actions:0,drawSeq:0,lastDraw:null,logTotal:0,
    sides:[makeSide(youIdx,"You"),makeSide(cpuIdx,"CPU")],firstSide:(rng()<0.5?0:1)};
  G.sides[0].opp=G.sides[1]; G.sides[1].opp=G.sides[0];
  function log(msg){G.log.push(msg); G.logTotal++; if(G.log.length>300)G.log.shift();}
  G.logFn=log;
  G.sides.forEach(function(s){
    draw(s,7,true);
    var r1=s.hand.filter(function(h){return h.card.type==="Rank 1";}).length;
    var fa=s.hand.filter(function(h){return h.card.type==="Faction";}).length;
    if(r1<2||fa<1){ s.deck=s.deck.concat(s.hand); s.hand=[]; shuffle(s.deck); draw(s,7,true);
      log(s.label+" ("+s.faction.name+") failed the Guard check ("+r1+" Rank 1, "+fa+" Faction) — shuffled back and redrew 7."); }
    else log(s.label+" ("+s.faction.name+") passed the Guard check: "+r1+" Rank 1, "+fa+" Faction in opening 7.");
  });
  log("🪙 Coin flip: "+G.sides[G.firstSide].label+" ("+G.sides[G.firstSide].faction.name+") goes first. "
    +(G.firstSide===0?"CPU draws 2 on its first turn as compensation.":"You draw 2 on your first turn as compensation."));
  log("Opening Guard Draw: deploy 1 Faction, then up to 2 Rank 1 protectors with 3 Guard Core. No Turn 1 attacks. Commander life = printed HP + 44.");
  G._draw=draw;
  return G;
  function draw(s,n,silent,source){
    /* No hand limit: a draw is never blocked by hand size. Only an empty
       deck stops it, at 1 Commander damage per missed draw. */
    var drawn=[],missed=0;
    for(var i=0;i<n;i++){
      if(!s.deck.length){ missed++; s.life-=1;
        log("⚠️ "+s.label+" couldn't draw — deck is empty! Commander takes 1 damage ("+Math.max(0,s.life)+" life left).");
        checkWin(G); }
      else { var h=s.deck.pop(); s.hand.push(h); drawn.push(h); }
    }
    if(!silent){
      if(drawn.length){
        if(s.label==="You") log("🃏 You drew "+drawn.map(function(h){return h.card.name;}).join(", ")
          +" (hand "+s.hand.length+", deck "+s.deck.length+").");
        else log("🃏 "+s.label+" draws "+drawn.length+" (hand "+s.hand.length+", deck "+s.deck.length+").");
      }
      G.lastDraw={seq:++G.drawSeq,label:s.label,missed:missed,life:s.life,
        uids:drawn.map(function(h){return h.uid;}),
        names:drawn.map(function(h){return h.card.name;}),
        thumbs:drawn.map(function(h){return h.card.thumb;}),
        hand:s.hand.length,deck:s.deck.length,source:source||"effect"};
    }
    return drawn;
  }
}
function allUnits(s){return s.front.concat(s.back).filter(Boolean);}
function unitPos(s,u){var i=s.front.indexOf(u); if(i>=0)return{line:"front",col:i}; i=s.back.indexOf(u); return i>=0?{line:"back",col:i}:null;}
function formationBonus(s,u){
  if(s.faction.id!=="roman")return{atk:0,hp:0};
  var p=unitPos(s,u); if(!p)return{atk:0,hp:0};
  if(!(s.front[p.col]&&s.back[p.col]))return{atk:0,hp:0};
  var big=u.card.type==="Ancestor"||/Imperator|Eternal Testudo/.test(u.card.name)||allUnits(s).some(function(x){return /Imperator|Eternal Testudo/.test(x.card.name);});
  return big?{atk:2,hp:2}:{atk:1,hp:1};
}
function maxHp(s,u){
  if(u.isCommander)return s.maxLife;
  var hp=u.card.hp+(u.tool?toolBuff(u.tool).hp:0)+formationBonus(s,u).hp;
  if(s.faction.id==="onna-musha"&&u.base==="Banner Spearwoman")hp+=1;
  if(s.faction.id==="roman"&&u.base==="Legionary"){var p=unitPos(s,u); if(p&&s.back[p.col])hp+=1;}
  if(s.faction.id==="inca"&&u.base==="Terrace Guard"){var q=unitPos(s,u); if(q&&s.back[q.col])hp+=1;}
  return hp;
}
function curHp(s,u){return u.isCommander?s.life:maxHp(s,u)-u.damage;}
function atkOf(s,u){
  var a=u.card.atk+(u.tool?toolBuff(u.tool).atk:0)+formationBonus(s,u).atk+u.tempAtk+u.extraAtk-u.blind-u.curse;
  if(s.faction.id==="roman"&&u.cls==="Marksman"){var p=unitPos(s,u); if(p&&s.front[p.col])a+=1;}
  return Math.max(0,a);
}
function checkWin(G){
  G.sides.forEach(function(s,i){ if(s.life<=0&&G.winner==null){G.winner=1-i;G.phase="over";
    G.logFn("🏆 "+G.sides[1-i].label+" ("+G.sides[1-i].faction.name+") wins — "+s.label+"'s Commander has fallen!");}});
}
function smiths(s){return allUnits(s).filter(function(u){return u.cls==="Artificer";});}
function toolDiscount(s){var d=0;smiths(s).forEach(function(u){ if(u.card.type==="Rank 2")d=Math.max(d,/Forge Mother/.test(u.card.name)&&s.faction.id==="agojie"?2:1);
  else if(/Tools cost 1 less/.test(u.card.ability))d=Math.max(d,1);});return d;}
function extraFaction(s){return smiths(s).some(function(u){return /extra Faction/.test(u.card.ability);});}
function canAfford(s,card){
  var cost=card.cost; if(card.type==="Tool")cost=Math.max(0,cost-toolDiscount(s));
  return s.core>=cost && s.factionInPlay>=(card.pips||0);
}
function payCost(s,card){var cost=card.cost; if(card.type==="Tool")cost=Math.max(0,cost-toolDiscount(s)); s.core-=cost; return cost;}
function deploySlots(s,card){
  var line=lineOf(card), out=[];
  ["front","back"].forEach(function(L){
    if(line==="Front"&&L!=="front")return; if(line==="Back"&&L!=="back")return;
    for(var c=0;c<3;c++) if(!s[L][c]) out.push({line:L,col:c});
  }); return out;
}
function nameOnBoard(s,card){var b=baseName(card);return allUnits(s).some(function(u){return u.base===b;});}
function placeUnit(G,s,card,slot){
  var u=G.makeUnit(s,card,false); u.deployedTurn=G.round*2+G.turnSide;
  if(/Enters with Shield 1/.test(card.ability))u.shield=1;
  s[slot.line][slot.col]=u; return u;
}
function removeFromHand(s,uid){var i=s.hand.findIndex(function(h){return h.uid===uid;});return i>=0?s.hand.splice(i,1)[0]:null;}
function doDeployFaction(G,s,handUid){
  var h=s.hand.find(function(x){return x.uid===handUid;}); if(!h||h.card.type!=="Faction")return false;
  var limit=1+(extraFaction(s)?1:0);
  if(G.phase!=="setup"&&s.factionDeployedThisTurn>=limit)return false;
  if(G.phase==="setup"&&s.setupFactionDone)return false;
  removeFromHand(s,handUid); s.factionInPlay++; s.factionDeployedThisTurn++;
  if(G.phase==="setup")s.setupFactionDone=true;
  G.logFn(s.label+" deploys Faction "+h.card.name+" ("+s.factionInPlay+" in play → "+Math.min(10,s.factionInPlay)+" Core/turn).");
  if(G.phase!=="setup"){s.core=Math.min(10,s.core+1);
    G.logFn("  Faction deployed: +1 Core this turn ("+s.core+").");}
  if(s.faction.id==="inca"){s.resource++;G.logFn("  Quipu: +1 Knot ("+s.resource+").");}
  if(G.phase!=="setup"&&smiths(s).length&&!s._rampUsed){s._rampUsed=true;s.core=Math.min(10,s.core+1);
    G.logFn("  Artificer ramp: +1 temporary Core ("+s.core+").");}
  return true;
}
function doDeployRank1(G,s,handUid,slot){
  var h=s.hand.find(function(x){return x.uid===handUid;}); if(!h||h.card.type!=="Rank 1")return false;
  if(nameOnBoard(s,h.card))return false;
  if(!deploySlots(s,h.card).some(function(x){return x.line===slot.line&&x.col===slot.col;}))return false;
  if(G.phase==="setup"){
    if(s.setupCount>=2||h.card.cost>s.guardCore)return false;
    s.guardCore-=h.card.cost; s.setupCount++;
  } else { if(!canAfford(s,h.card))return false; payCost(s,h.card); }
  removeFromHand(s,handUid);
  var u=placeUnit(G,s,h.card,slot);
  if(G.phase==="setup")u.deployedTurn=-1;
  G.logFn(s.label+" deploys "+h.card.name+" to "+slot.line+" column "+(slot.col+1)+" ("+atkOf(s,u)+"/"+curHp(s,u)+").");
  return u;
}
function toolLegal(s,card,u){
  if(u.tool)return false; var c=card.cls||"";
  if(/^General/.test(c))return true;
  var m=c.match(/^Signature:\s*(.+?)\s+only/); if(m)return u.base===m[1].trim();
  m=c.match(/^Class:\s*(.+)/); if(m)return m[1].split("/").map(function(x){return x.trim();}).indexOf(u.cls)>=0;
  return false;
}
function doEquip(G,s,handUid,u){
  var h=s.hand.find(function(x){return x.uid===handUid;}); if(!h||h.card.type!=="Tool")return false;
  if(!toolLegal(s,h.card,u)||!canAfford(s,h.card))return false;
  payCost(s,h.card); removeFromHand(s,handUid); u.tool=h.card; u.toolUsed=false;
  var b=toolBuff(h.card); if(b.hp&&!u.isCommander){/* maxHp includes it */}
  G.logFn(s.label+" equips "+h.card.name+" on "+u.card.name+" (now "+atkOf(s,u)+" ATK).");
  return true;
}
function rankUpTarget(s,card){var b=baseName(card);return allUnits(s).find(function(u){return u.base===b;})||null;}
function doRankUp(G,s,handUid){
  var h=s.hand.find(function(x){return x.uid===handUid;}); if(!h||h.card.type!=="Rank 2")return false;
  var u=rankUpTarget(s,h.card); if(!u)return false;
  if(u.deployedTurn===G.round*2+G.turnSide)return false;
  if(!canAfford(s,h.card))return false;
  payCost(s,h.card); removeFromHand(s,handUid);
  var old=u.card.name; u.card=h.card; u.cls=clsOf(h.card);
  u.marked=false;u.burning=false;u.blind=0;u.curse=0;u.frozen=false;
  if(u.isCommander){s.maxLife+=4;s.life+=4;}
  else if(curHp(s,u)<1)u.damage=maxHp(s,u)-1;
  G.logFn(s.label+" Rank Ups "+old+" → "+h.card.name+" ("+atkOf(s,u)+"/"+curHp(s,u)+"; damage & Tool stay, status clears).");
  return u;
}
function ancestorOptions(G,s,anc){
  var card=anc.card, vessel=rankUpTarget(s,card), opts=[];
  if(vessel&&vessel.deployedTurn!==G.round*2+G.turnSide)opts.push({kind:"vessel",unit:vessel});
  var line=lineOf(card)==="Back"?"back":"front";
  allUnits(s).forEach(function(u){var p=unitPos(s,u);
    if(!u.isCommander&&p.line===line&&u!==vessel)opts.push({kind:"sacrifice",unit:u});});
  return opts;
}
function doAncestor(G,s,anc,opt){
  if(anc.used||!canAfford(s,anc.card))return false;
  payCost(s,anc.card); anc.used=true;
  var u=opt.unit, p=unitPos(s,u), old=u.card.name;
  if(opt.kind==="sacrifice"){ s.discard.push({uid:u.uid,card:u.card}); if(u.tool)s.discard.push({uid:-u.uid,card:u.tool});
    var nu=G.makeUnit(s,anc.card,false); nu.deployedTurn=G.round*2+G.turnSide; s[p.line][p.col]=nu; u=nu;
    G.logFn(s.label+" brings in ANCESTOR "+anc.card.name+" for 8 Core, sacrificing "+old+"!");
  } else { u.card=anc.card;u.cls=clsOf(anc.card);u.marked=false;u.burning=false;u.blind=0;u.curse=0;u.frozen=false;
    if(curHp(s,u)<1)u.damage=maxHp(s,u)-1;
    G.logFn(s.label+" Rank Ups "+old+" → ANCESTOR "+anc.card.name+" for 8 Core ("+atkOf(s,u)+"/"+curHp(s,u)+")!"); }
  return u;
}
function doRedeploy(G,s,discardUid,slot){
  var i=s.discard.findIndex(function(h){return h.uid===discardUid;}); if(i<0)return false;
  var h=s.discard[i]; if(h.card.type!=="Rank 1"||nameOnBoard(s,h.card))return false;
  if(s.core<h.card.cost+1||s.factionInPlay<(h.card.pips||0))return false;
  if(!deploySlots(s,h.card).some(function(x){return x.line===slot.line&&x.col===slot.col;}))return false;
  s.core-=h.card.cost+1; s.discard.splice(i,1);
  var u=placeUnit(G,s,h.card,slot);
  G.logFn(s.label+" redeploys fallen "+h.card.name+" for "+(h.card.cost+1)+" Core (printed +1).");
  return u;
}
function canTargetBack(s,u){
  if(u.cls==="Marksman")return true;
  if(u.cls==="Duelist"&&(u.card.type!=="Rank 1"||!u.diveUsed||(u.tool&&/DIVE\/CHARGE every|DIVE every/.test(u.tool.ability))))return true;
  if(u.cls==="Rider"&&(u.deployedTurn===u._now||u.card.type!=="Rank 1"||(u.tool&&/CHARGE every/.test(u.tool.ability))))return true;
  if(/VOLLEY/.test(u.card.ability))return true;
  return false;
}
function backProtected(s){return allUnits(s).some(function(u){return /Back Line cannot be targeted/.test(u.card.ability);});}
function legalTargets(G,s,u){
  var opp=s.opp, out=[];
  if(G.round===1)return out; /* no Turn 1 attacks */
  u._now=G.round*2+G.turnSide;
  var reachBack=canTargetBack(s,u);
  var ap=unitPos(s,u);
  var volley=u.cls==="Marksman"||/VOLLEY/.test(u.card.ability);
  function inReach(col){return !ap||(volley?Math.abs(col-ap.col)<=1:col===ap.col);}
  allUnits(opp).forEach(function(t){
    var p=unitPos(opp,t);
    if(t.isCommander&&G.round===1)return;
    if(!inReach(p.col))return; /* attacks stay in your column; Volley reaches adjacent columns */
    if(p.line==="back"){
      if(backProtected(opp)&&!t.isCommander)return;
      if(!reachBack&&opp.front[p.col])return; /* melee only through empty column */
    } else {
      /* melee/volley into Front: Guard must be targeted first by melee */
      if(!reachBack||u.cls!=="Marksman"){
        var guards=opp.front.filter(function(x){return x&&/GUARD/.test(x.card.ability)&&inReach(unitPos(opp,x).col);});
        if(guards.length&&guards.indexOf(t)<0&&!(u.cls==="Marksman"))return;
      }
    }
    out.push(t);
  });
  return out;
}
function hasCoreBreak(s,u){
  var p=unitPos(s,u); if(!p||p.line!=="front")return false;
  return /CORE BREAK/.test(u.card.ability)||u.isCommander||u.card.type==="Ancestor";
}
function breakDefender(G,defSide,target){
  var p=unitPos(defSide,target); if(!p||p.line!=="back")return null;
  var d=defSide.front[p.col];
  if(!d||!hasCoreBreak(defSide,d)||d.breakUsed)return null;
  var free=d.card.type==="Ancestor"&&!d._freeBreakUsed;
  if(!free&&defSide.core<1)return null;
  return {defender:d,free:free};
}
function applyDamage(G,srcSide,defSide,target,amount,opts){
  opts=opts||{}; if(amount<=0||G.winner!=null)return 0;
  var dmg=amount;
  if(target.marked&&!opts.noMark){var bonus=srcSide.faction.id==="onna-musha"?(allUnits(srcSide).some(function(u){return /Ascendant/.test(u.card.name);})?3:2):1;
    dmg+=bonus; G.logFn("  Marked: +"+bonus+" damage.");}
  if(target.blind>0&&srcSide.faction.id==="persian"&&smiths(srcSide).length){dmg+=1;G.logFn("  Blinded target takes +1 (Fire Smith).");}
  /* Onna Intercept */
  if(defSide.faction.id==="onna-musha"&&!target.isCommander&&!defSide.interceptUsed&&dmg>=3){
    var prevent=allUnits(defSide).some(function(u){return /Ascendant|Thousand Crane Wall/.test(u.card.name);})?4:3;
    if(allUnits(defSide).some(function(u){return u.base==="Crane Commander"||u.card.type==="Ancestor";})){
      defSide.interceptUsed=true; dmg=Math.max(0,dmg-prevent);
      G.logFn("  Intercept drone prevents "+prevent+" damage to "+target.card.name+"."); if(!dmg)return 0; }
  }
  if(defSide.faction.id==="inca"&&allUnits(defSide).some(function(u){return u.card.type==="Ancestor"&&unitPos(defSide,u).line==="front";})){
    var tp=unitPos(defSide,target); if(tp&&tp.line==="front"&&dmg>1){dmg-=1;G.logFn("  Stone Ancestor: Front damage reduction 1.");}}
  var pierce=opts.pierce, dealt=0;
  if(target.shield>0&&!pierce){var absorbed=Math.min(target.shield,dmg);target.shield-=absorbed;dmg-=absorbed;
    if(absorbed)G.logFn("  Shield absorbs "+absorbed+" ("+target.shield+" Shield left).");}
  if(dmg>0){
    if(target.isCommander){defSide.life-=dmg;dealt=dmg;
      G.logFn("  "+target.card.name+" takes "+dmg+" — "+defSide.label+" at "+Math.max(0,defSide.life)+" life.");}
    else{target.damage+=dmg;dealt=dmg;
      G.logFn("  "+target.card.name+" takes "+dmg+" ("+Math.max(0,curHp(defSide,target))+"/"+maxHp(defSide,target)+" HP).");}
  }
  if(dealt>0){
    if(defSide.faction.id==="maori"&&curHp(defSide,target)>0){defSide.resource++;G.logFn("  Mana: ally survived damage (+1, "+defSide.resource+").");}
    if(defSide.faction.id==="mexica"&&allUnits(defSide).some(function(u){return u.card.type==="Ancestor"&&unitPos(defSide,u).line==="front";})&&unitPos(defSide,target)&&unitPos(defSide,target).line==="front"&&curHp(defSide,target)>0){defSide.resource++;}
    if(opts.burning&&!target.isCommander)target.burning=true;
    if(opts.blind&&!target.isCommander)target.blind=Math.max(target.blind,opts.blind);
    if(opts.curse&&!target.isCommander)target.curse=Math.max(target.curse,1);
    if(opts.mark&&!target.isCommander)target.marked=true;
  }
  if(!target.isCommander&&curHp(defSide,target)<=0)koUnit(G,srcSide,defSide,target,opts.attacker);
  checkWin(G);
  return dealt;
}
function koUnit(G,srcSide,defSide,u,killer){
  var p=unitPos(defSide,u); if(!p)return;
  if(u.tool&&toolBuff(u.tool).battery&&!u.toolUsed){u.toolUsed=true;u.damage=maxHp(defSide,u)-1;
    G.logFn("  "+u.card.name+"'s Battery saves it at 1 HP!");return;}
  if(srcSide&&srcSide!==defSide)srcSide.kos=(srcSide.kos||0)+1; /* recap stat; Rebirth still counts as a KO */
  defSide[p.line][p.col]=null;
  G.logFn("  💀 "+u.card.name+" is knocked out"+(u.tool?" (Tool "+u.tool.name+" discarded)":"")+".");
  if(/Curse: killer takes (\d)/.test(u.card.ability)&&killer&&!killer.isCommander){
    var cd=+u.card.ability.match(/Curse: killer takes (\d)/)[1];
    G.logFn("  Curse: killer takes "+cd+"."); applyDamage(G,defSide,srcSide,killer,cd,{noMark:true});}
  if(srcSide&&killer){
    if(srcSide.faction.id==="mexica"&&/Tribute on kill/.test(killer.card.ability)){srcSide.resource++;G.logFn("  +1 Tribute on kill.");}
    if(srcSide.faction.id==="mongol"&&/Momentum on kill/.test(killer.card.ability)){srcSide.resource++;G.logFn("  +1 Momentum on kill.");}
    if(srcSide.faction.id==="inca"&&killer.tool&&/Knot on kill/.test(killer.tool.ability)){srcSide.resource++;}
    if(/gain Shield 2/.test(killer.card.ability))killer.shield+=2;
    if(/heal 1 on kill/.test(killer.card.ability)&&!killer.isCommander)killer.damage=Math.max(0,killer.damage-1);
    if(/Heal Commander 1 on kill/.test(killer.card.ability))srcSide.life=Math.min(srcSide.maxLife,srcSide.life+1);
    if(/Draw on kill/.test(killer.card.ability))G._draw(srcSide,1);
  }
  /* Egyptian Rebirth */
  if(defSide.faction.id==="egyptian"&&defSide.rebirths<6&&(!defSide._rebirthThisTurn||/Living God/.test(defSide.commander.card.name))){
    defSide._rebirthThisTurn=true;defSide.rebirths++;
    var ru=G.makeUnit(defSide,u.card.type==="Ancestor"?defSide.faction.cards.find(function(c){return c.name===u.base;}):u.card,false);
    ru.deployedTurn=-1; ru.damage=maxHp(defSide,ru)-(/Anubis Gate/.test(allUnits(defSide).map(function(x){return x.card.name;}).join())?Math.ceil(maxHp(defSide,ru)/2):1);
    if(/Rebirth returns with Shield 1/.test(ru.card.ability))ru.shield=1;
    defSide[p.line][p.col]=ru;
    G.logFn("  ♻️ Rebirth ("+defSide.rebirths+"/6): "+ru.card.name+" returns at "+curHp(defSide,ru)+" HP.");
    return;
  }
  defSide.discard.push({uid:u.uid,card:u.card.type==="Ancestor"?defSide.faction.cards.find(function(c){return c.name===u.base;}):u.card});
  if(u.tool)defSide.discard.push({uid:-u.uid,card:u.tool});
}
function doAttack(G,s,u,target,useBreak){
  if(G.winner!=null||u.acted||u.frozen||s.core<1)return false;
  if(legalTargets(G,s,u).indexOf(target)<0)return false;
  s.core-=1; u.acted=true; G.actions++;
  var opp=s.opp, tp=unitPos(opp,target);
  if(u.cls==="Duelist"&&tp.line==="back")u.diveUsed=true;
  G.logFn((s.label==="You"?"Your":s.label+"'s")+" "+u.card.name+" attacks "+target.card.name+" (1 Core, "+s.core+" left).");
  var bd=breakDefender(G,opp,target);
  if(bd&&useBreak){
    if(bd.free)bd.defender._freeBreakUsed=true; else opp.core-=1;
    bd.defender.breakUsed=true; bd.defender.shield+=1;
    G.logFn("  🛡️ CORE BREAK by "+bd.defender.card.name+(bd.free?" (Ancestor: first break free)":" (1 Core)")+" — attack negated, +1 Shield.");
    breakVariant(G,opp,s,bd.defender,u);
    return true;
  }
  var dmg=atkOf(s,u);
  if(u.cls==="Rider"&&tp.line==="back")dmg+=/Sun Ascendant/.test(u.card.name)?2:(s.faction.id==="agojie"&&u.isCommander?1:0);
  if(/EXECUTE/.test(u.card.ability)&&(target.marked||target.burning||curHp(opp,target)<=Math.ceil(maxHp(opp,target)/2)))dmg+=2;
  if(u.tool&&/EXECUTE finishes/.test(u.tool.ability)&&curHp(opp,target)<=dmg+2)dmg+=2;
  /* Persian Radiance: attackers blinded */
  var blindAfter=0;
  if(opp.faction.id==="persian"&&(tp.line==="front"||target.isCommander)){
    blindAfter=allUnits(opp).some(function(x){return /Sun Wall/.test(x.card.name);})?2:1;
    if(allUnits(opp).some(function(x){return /Sun Eternal/.test(x.card.name);}))dmg=Math.max(0,dmg-1);
    else if(opp.commander&&unitPos(opp,opp.commander))dmg=Math.max(0,dmg- (opp.commander.card.type==="Rank 2"?1:0));
  }
  var opts={pierce:u.cls==="Duelist"||/PIERCE/.test(u.card.ability),attacker:u,
    burning:s.faction.id==="agojie"&&(/Burning/.test(u.card.ability)||(u.tool&&/Burning/.test(u.tool.ability))),
    blind:s.faction.id==="persian"&&(/Blind/.test(u.card.ability)||(u.tool&&/Blind/.test(u.tool.ability)))?(/Blind -2|Blind target -2/.test(u.card.ability+(u.tool?u.tool.ability:""))?2:1):0,
    curse:s.faction.id==="egyptian"&&(/Curse/.test(u.card.ability)||(u.tool&&/Curse/.test(u.tool.ability))),
    mark:s.faction.id==="roman"&&u.tool&&/marks target/.test(u.tool.ability)};
  var beforeHp=curHp(opp,target), beforeShield=target.shield;
  var dealt=applyDamage(G,s,opp,target,dmg,opts);
  if(blindAfter&&!u.isCommander){u.blind=Math.max(u.blind,blindAfter);G.logFn("  Radiance: "+u.card.name+" is Blinded -"+blindAfter+" ATK.");}
  if(s.faction.id==="agojie"&&/Leopard deals 1/.test(u.card.ability)&&unitPos(opp,target))applyDamage(G,s,opp,target,1,{noMark:true,attacker:u});
  if(s.faction.id==="mexica"&&target.isCommander&&/Tribute if she hits Commander/.test(u.card.ability)){s.resource++;G.logFn("  +1 Tribute for hitting the Commander.");}
  if(s.faction.id==="inca"&&/Knot on hit/.test(u.card.ability)){s.resource++;G.logFn("  +1 Knot on hit.");}
  if(s.faction.id==="maori"&&u.tool&&/Mana on hit/.test(u.tool.ability))s.resource++;
  if(s.faction.id==="mongol"&&u.tool&&/gain Momentum/.test(u.tool.ability))s.resource++;
  /* Cleave */
  if(/CLEAVE/.test(u.card.ability)&&tp.line==="front"){
    [tp.col-1,tp.col+1].forEach(function(c){var adj=opp.front[c];if(adj&&adj!==target){
      G.logFn("  Cleave hits "+adj.card.name+".");applyDamage(G,s,opp,adj,Math.ceil(dmg/2),{attacker:u});}});
  }
  /* Crush overflow */
  if(u.cls==="Bruiser"&&tp.line==="front"){
    var overflow=dmg-(beforeShield+beforeHp);
    if(overflow>0){var behind=opp.back[tp.col];
      if(/overflow doubles/.test(u.card.ability))overflow*=2;
      if(behind){G.logFn("  Crush overflow "+overflow+" hits "+behind.card.name+" behind.");applyDamage(G,s,opp,behind,overflow,{attacker:u});}}
  }
  /* Volley splash / pierce-behind */
  if(u.cls==="Marksman"&&(/adjacent/.test(u.card.ability))){
    [tp.col-1,tp.col+1].forEach(function(c){var adj=opp[tp.line][c];if(adj){G.logFn("  Volley splashes "+adj.card.name+".");applyDamage(G,s,opp,adj,Math.ceil(dmg/2),{attacker:u});}});
  }
  if(/VOLLEY pierces|VOLLEY hits target and Warrior behind/.test(u.card.ability)&&tp.line==="front"&&opp.back[tp.col]){
    G.logFn("  Volley pierces to "+opp.back[tp.col].card.name+".");applyDamage(G,s,opp,opp.back[tp.col],Math.ceil(dmg/2),{attacker:u});}
  if(/VOLLEY hits all enemies in/.test(u.card.ability)){
    allUnits(opp).filter(function(t){return t!==target&&unitPos(opp,t).line===tp.line;}).forEach(function(t){
      G.logFn("  Volley also hits "+t.card.name+".");applyDamage(G,s,opp,t,Math.ceil(dmg/2),{attacker:u});});}
  if(/freezes target/.test(u.card.ability)&&unitPos(opp,target))target.frozen=true;
  if(/cannot change Lines/.test(u.card.ability)&&unitPos(opp,target))target._rooted=true;
  if(s.faction.id==="agojie"&&u.cls==="Marksman"&&unitPos(opp,target))target.burning=true;
  return true;
}
function breakVariant(G,defSide,atkSide,defender,attacker){
  var id=defSide.faction.id, big=defender.card.type==="Ancestor";
  if(id==="onna-musha"){attacker.marked=true;G.logFn("  Crane Mark: attacker is Marked.");}
  else if(id==="norse"){var p=unitPos(defSide,defender);if(defSide.back[p.col])defSide.back[p.col].shield+=1;G.logFn("  Norse column gains Shield.");}
  else if(id==="agojie"){attacker.burning=true;G.logFn("  Attacker gains Burning.");}
  else if(id==="mexica"){defSide.resource+=big?2:1;G.logFn("  +"+(big?2:1)+" Tribute.");}
  else if(id==="mongol"){defSide.resource+=1;G.logFn("  +1 Momentum.");}
  else if(id==="egyptian"){attacker.curse=Math.max(attacker.curse,1);G.logFn("  Attacker is Cursed -1 ATK.");}
  else if(id==="maori"){defSide.resource+=big?2:1;G.logFn("  +"+(big?2:1)+" Mana.");}
  else if(id==="persian"){attacker.blind=Math.max(attacker.blind,1);G.logFn("  Attacker is Blinded.");}
  else if(id==="inca"){defSide.resource+=big?2:1;G.logFn("  +"+(big?2:1)+" Knot(s).");}
}
function channelReady(G,s,u){
  if(u.cls!=="Oracle"||u.acted||s.core<2||G.round===1)return false;
  if(u.card.type==="Rank 1"&&u.channelCooldown>0)return false;
  return true;
}
function doChannel(G,s,u){
  if(!channelReady(G,s,u))return false;
  s.core-=2;u.acted=true; if(u.card.type==="Rank 1")u.channelCooldown=2;
  var opp=s.opp, anc=u.card.type==="Ancestor", id=s.faction.id;
  G.logFn((s.label==="You"?"Your":s.label+"'s")+" "+u.card.name+" CHANNELS (2 Core).");
  function dmgAll(n,filter){allUnits(opp).slice().forEach(function(t){if(!filter||filter(t))applyDamage(G,s,opp,t,n,{attacker:u,noMark:false});});}
  function healCmd(n){s.life=Math.min(s.maxLife,s.life+n);G.logFn("  Commander healed "+n+" ("+s.life+" life).");}
  if(id==="onna-musha"){allUnits(opp).forEach(function(t){if(!t.isCommander){t.marked=true;t._rooted=true;}});G.logFn("  All enemies Marked, cannot change Lines.");
    if(anc){dmgAll(2,function(t){return t.marked;});healCmd(2);}}
  else if(id==="norse"){allUnits(s).forEach(function(t){t.shield+=anc?3:2;});healCmd(anc?2:1);
    if(anc)allUnits(s).forEach(function(t){t.marked=false;});G.logFn("  All allies gain Shield "+(anc?3:2)+".");}
  else if(id==="agojie"){if(anc){dmgAll(3);allUnits(opp).forEach(function(t){if(!t.isCommander)t.burning=true;});healCmd(2);}
    else{dmgAll(2,function(t){return t.burning||t.marked;});healCmd(1);}}
  else if(id==="mexica"){s.resource+=anc?4:3;G.logFn("  +"+(anc?4:3)+" Tribute ("+s.resource+").");dmgAll(anc?2:1);if(anc)healCmd(2);}
  else if(id==="mongol"){s.resource+=anc?4:3;G.logFn("  +"+(anc?4:3)+" Momentum ("+s.resource+").");
    if(anc)allUnits(s).forEach(function(t){if(t!==u)t.acted=false;});}
  else if(id==="roman"){allUnits(s).forEach(function(t){t.shield+=anc?3:2;if(anc)t.tempAtk+=1;});
    if(anc)allUnits(opp).forEach(function(t){if(!t.isCommander)t.marked=true;});
    else{var t=allUnits(opp).filter(function(x){return !x.isCommander;}).sort(function(a,b){return atkOf(opp,b)-atkOf(opp,a);})[0];if(t)t.marked=true;}
    G.logFn("  All allies Shield "+(anc?3:2)+(anc?", +1 ATK, all enemies Marked.":", an enemy Marked."));}
  else if(id==="egyptian"){allUnits(opp).forEach(function(t){if(!t.isCommander)t.curse=Math.max(t.curse,1);});
    G.logFn("  All enemies Cursed -1 ATK.");
    var fallen=s.discard.filter(function(h){return h.card.type==="Rank 1"&&!nameOnBoard(s,h.card);});
    var n=anc?fallen.length:Math.min(1,fallen.length);
    for(var i=0;i<n;i++){var h=fallen[i],slots=deploySlots(s,h.card);if(!slots.length)break;
      s.discard.splice(s.discard.indexOf(h),1);var ru=placeUnit(G,s,h.card,slots[0]);ru.deployedTurn=-1;
      ru.damage=maxHp(s,ru)-Math.ceil(maxHp(s,ru)/2);G.logFn("  ♻️ "+h.card.name+" returns at half HP.");}}
  else if(id==="maori"){allUnits(s).forEach(function(t){if(!t.isCommander)t.damage=Math.max(0,t.damage-(anc?3:2));if(anc)t.tempAtk+=2;});
    s.resource+=anc?4:3;G.logFn("  Allies healed "+(anc?3:2)+(anc?", +2 ATK":"")+", +"+(anc?4:3)+" Mana.");}
  else if(id==="persian"){allUnits(opp).forEach(function(t){if(!t.isCommander)t.blind=Math.max(t.blind,anc?3:2);});
    G.logFn("  All enemies Blinded -"+(anc?3:2)+" ATK.");
    if(anc){dmgAll(2,function(t){return t.blind>0;});healCmd(2);}
    else allUnits(s).forEach(function(t){if(!t.isCommander)t.damage=Math.max(0,t.damage-1);});}
  else if(id==="inca"){s.resource+=anc?6:4;G.logFn("  +"+(anc?6:4)+" Knots ("+s.resource+").");healCmd(anc?3:2);dmgAll(anc?3:1);}
  if(u.tool&&/gains 1 Tribute|gains Momentum|gains Mana|gains Knot/.test(u.tool.ability))s.resource++;
  if(u.tool&&/Shield 1/.test(u.tool.ability)){var low=allUnits(s).sort(function(a,b){return curHp(s,a)-curHp(s,b);})[0];if(low)low.shield+=1;}
  return true;
}
function doMove(G,s,u,slot){
  var p=unitPos(s,u); if(!p||s[slot.line][slot.col])return false;
  if(u._rooted)return false;
  var free=(s.faction.id==="mongol"||s.faction.id==="maori")&&!s.freeMoveUsed;
  if(smiths(s).some(function(x){return /repositioning costs 0/.test(x.card.ability);}))free=true;
  if(!free&&s.core<1)return false;
  if(free)s.freeMoveUsed=true; else s.core-=1;
  s[p.line][p.col]=null;s[slot.line][slot.col]=u;
  G.logFn(s.label+" moves "+u.card.name+" to "+slot.line+" column "+(slot.col+1)+(free?" (free)":" (1 Core)")+".");
  if(s.faction.id==="mongol"){s.resource++;G.logFn("  Momentum +1 ("+s.resource+").");}
  if(/Momentum if she changes Lines/.test(u.card.ability))s.resource++;
  /* Overwatch */
  var opp=s.opp, shots=0;
  allUnits(opp).forEach(function(t){if(t.cls==="Marksman"&&/OVERWATCH/.test(t.card.ability)&&shots<1){shots++;
    G.logFn("  Overwatch: "+t.card.name+" shoots "+u.card.name+" for 1.");applyDamage(G,opp,s,u,1,{attacker:t,noMark:true});}});
  return true;
}
function doCoreDefend(G,s,u){var p=unitPos(s,u);
  if(s.coreDefendUsed||s.core<1||!p||p.line!=="front")return false;
  s.core-=1;s.coreDefendUsed=true;var n=u.card.type==="Ancestor"?2:1;u.shield+=n;
  G.logFn(s.label+" Core Defend: "+u.card.name+" +"+n+" Shield.");return true;}
function doCoreAttack(G,s,u){var p=unitPos(s,u);
  if(s.coreAttackUsed||s.core<1||!p||p.line!=="back")return false;
  s.core-=1;s.coreAttackUsed=true;u.tempAtk+=1;
  G.logFn(s.label+" Core Attack: "+u.card.name+" +1 ATK this turn.");return true;}
function doResource(G,s,target,mode){
  var id=s.faction.id;
  if(id==="mexica"||id==="maori"){
    if(mode==="archer"){ /* Obsidian Archer: spend 1 Tribute, +2 ATK this shot */
      if(s.resource<1||!target||target.base!=="Obsidian Archer")return false;
      s.resource-=1;target.tempAtk+=2;
      G.logFn(s.label+" spends 1 Tribute: "+target.card.name+" +2 ATK this turn.");return true;}
    if(mode==="patu"){ /* Patu Duelist: spend 1 Mana, +1 ATK */
      if(s.resource<1||!target||target.base!=="Patu Duelist")return false;
      s.resource-=1;target.tempAtk+=1;
      G.logFn(s.label+" spends 1 Mana: "+target.card.name+" +1 ATK this turn.");return true;}
    if(mode==="waka"){ /* Waka Archer: spend 2 Mana, volley again at -1 ATK */
      if(s.resource<2||!target||target.base!=="Waka Archer"||!target.acted)return false;
      s.resource-=2;target.acted=false;target.tempAtk-=1;
      G.logFn(s.label+" spends 2 Mana: "+target.card.name+" may volley again at -1 ATK.");return true;}
    if(s.resource<2)return false;s.resource-=2;s.commander.tempAtk+=2;
    G.logFn(s.label+" spends 2 "+RES_NAME[id]+": Commander +2 ATK this turn.");return true;}
  if(id==="inca"){
    if(mode==="heal"){if(s.resource<2||!target||target.isCommander)return false;
      s.resource-=2;target.damage=Math.max(0,target.damage-2);
      G.logFn(s.label+" spends 2 Knots: heal "+target.card.name+" 2 ("+curHp(s,target)+" HP).");return true;}
    if(mode==="atk"){ /* Slinger / Child of Sun: spend 1 Knot, ally +1 ATK */
      var ok=allUnits(s).some(function(u){return u.base==="Slinger"||/Child of Sun/.test(u.card.name);});
      if(s.resource<1||!target||!ok)return false;
      s.resource-=1;target.tempAtk+=1;
      G.logFn(s.label+" spends 1 Knot: "+target.card.name+" +1 ATK this turn.");return true;}
    if(s.resource<2)return false;s.resource-=2;G.logFn(s.label+" spends 2 Knots to draw 1.");G._draw(s,1);return true;}
  if(id==="mongol"){if(s.resource<1||!target||!target.acted)return false;s.resource-=1;target.acted=false;
    G.logFn(s.label+" spends 1 Momentum: "+target.card.name+" may attack again.");return true;}
  return false;
}
function startTurn(G,sideIdx){
  var s=G.sides[sideIdx]; G.turnSide=sideIdx; G.phase="main"; s.turnsTaken++;
  s.core=Math.min(10,s.factionInPlay); s.factionDeployedThisTurn=0;
  s.coreDefendUsed=false;s.coreAttackUsed=false;s.freeMoveUsed=false;s.interceptUsed=false;s._rampUsed=false;s._rebirthThisTurn=false;
  allUnits(s).forEach(function(u){u.acted=false;u.breakUsed=false;u._freeBreakUsed=false;u.tempAtk=0;u.extraAtk=0;
    if(u.channelCooldown>0)u.channelCooldown--;});
  G.logFn("— Round "+G.round+", "+s.label+" ("+s.faction.name+") turn: "+s.core+" Core ("+s.factionInPlay+" Faction in play), "+s.life+" life —");
  /* Burning ticks through Shield at start of victim's turn */
  allUnits(s).slice().forEach(function(u){if(u.burning&&!u.isCommander){G.logFn("  🔥 Burning ticks 1 on "+u.card.name+" (through Shield).");
    u.damage+=1; if(curHp(s,u)<=0)koUnit(G,s.opp,s,u,null);}});
  if(G.winner!=null)return;
  var draws=s.turnsTaken===1?(sideIdx===G.firstSide?1:2):1;
  G._draw(s,draws,false,"turn");
  /* start-of-turn faction passives */
  var opp=s.opp,id=s.faction.id;
  function backEnemy(){return opp.back.filter(Boolean).filter(function(t){return !t.isCommander;})
    .sort(function(a,b){return curHp(opp,a)-curHp(opp,b);})[0]||opp.back.filter(Boolean)[0];}
  function anyEnemy(){return allUnits(opp).filter(function(t){return !t.isCommander;})
    .sort(function(a,b){return curHp(opp,a)-curHp(opp,b);})[0];}
  if(id==="onna-musha"){var t=allUnits(opp).filter(function(x){return !x.isCommander;}).sort(function(a,b){return atkOf(opp,b)-atkOf(opp,a);})[0];
    if(t){t.marked=true;G.logFn("  Crane Mark: "+t.card.name+" is Marked.");}}
  else if(id==="norse"){var n=allUnits(s).some(function(u){return /Aurora Wall/.test(u.card.name);})?3:
    allUnits(s).some(function(u){return /Aurora Bastion/.test(u.card.name);})?2:1;
    s.front.filter(Boolean).forEach(function(u){u.shield=Math.min(8,u.shield+n);});
    G.logFn("  Hold the Line: Front Line +"+n+" Shield.");}
  else if(id==="agojie"){var be=backEnemy();var dn=allUnits(s).some(function(u){return /Sun Ascendant|Pride Wall/.test(u.card.name);})?2:1;
    if(be){G.logFn("  Leopard Flank deals "+dn+" to "+be.card.name+".");applyDamage(G,s,opp,be,dn,{noMark:true});}}
  else if(id==="mexica"){s.resource+=1+(s.commander.tool&&/extra Tribute/.test(s.commander.tool.ability)?1:0);
    var be2=backEnemy();if(be2&&!be2.isCommander){be2.marked=true;}
    G.logFn("  Calendar Day: +1 Tribute ("+s.resource+")"+(be2?", eagle marks "+be2.card.name:"")+".");}
  else if(id==="roman"){var low=allUnits(s).filter(function(u){return !u.isCommander;}).sort(function(a,b){return curHp(s,a)-curHp(s,b);})[0];
    var sn=/Imperator/.test(s.commander.card.name)?3:2;if(low){low.shield+=sn;G.logFn("  Scutum Drones: "+low.card.name+" +"+sn+" Shield.");}
    allUnits(s).forEach(function(u){if(u.tool&&/Shield 1 each turn/.test(u.tool.ability))u.shield+=1;});}
  else if(id==="egyptian"){var e=anyEnemy();var dn2=/Living God/.test(s.commander.card.name)?2:1;
    if(e){G.logFn("  Scarab Swarm deals "+dn2+" to "+e.card.name+".");applyDamage(G,s,opp,e,dn2,{noMark:true});}
    var hurt=allUnits(s).filter(function(u){return !u.isCommander&&u.damage>0;})[0];
    if(hurt)hurt.damage=Math.max(0,hurt.damage-dn2);}
  else if(id==="persian"){var e2=allUnits(opp).filter(function(x){return !x.isCommander;}).sort(function(a,b){return atkOf(opp,b)-atkOf(opp,a);})[0];
    var dn3=allUnits(s).some(function(u){return /Sun Eternal|Sun Wall/.test(u.card.name);})?2:1;
    if(e2){G.logFn("  Sun Drones deal "+dn3+" and Blind "+e2.card.name+".");applyDamage(G,s,opp,e2,dn3,{noMark:true,blind:1});}}
  else if(id==="inca"){var e3=anyEnemy();var dn4=/Child of Sun/.test(s.commander.card.name)?2:1;
    if(e3){G.logFn("  Sun Drones deal "+dn4+" to "+e3.card.name+".");applyDamage(G,s,opp,e3,dn4,{noMark:true});}
    if(s.commander.tool)s.resource++;}
  if(id!=="roman")allUnits(s).forEach(function(u){if(u.tool&&/Shield 1 each turn/.test(u.tool.ability))u.shield+=1;});
  if(id==="inca"&&allUnits(s).some(function(u){return /Child of Sun/.test(u.card.name);}))s.resource++;
}
function endTurn(G){
  var s=G.sides[G.turnSide];
  allUnits(s).forEach(function(u){u.tempAtk=0;u._rooted=false;});
  allUnits(s.opp).forEach(function(u){if(u.frozen&&G.turnSide!==undefined)u.frozen=u.frozen;});
  /* blind/curse expire after victim has had a turn: clear on the side that just played */
  allUnits(s).forEach(function(u){u.blind=0;u.curse=0;u.frozen=false;});
  G.logFn(s.label+" ends turn with "+s.core+" Core reserved for Core Break (expires next turn).");
  if(G.turnSide!==G.firstSide)G.round++;
  if(G.round>40&&G.winner==null){var a=G.sides[0].life,b=G.sides[1].life;G.winner=a===b?-1:(a>b?0:1);G.phase="over";
    G.logFn("Round cap reached — higher Commander life wins ("+a+" vs "+b+").");return;}
  startTurn(G,1-G.turnSide);
}
/* ---------------- CPU AI ---------------- */
function aiSetupNormal(G,s){
  var f=s.hand.find(function(h){return h.card.type==="Faction";});
  if(f)doDeployFaction(G,s,f.uid);
  var guard=0;
  while(s.setupCount<2&&guard++<10){
    var cands=s.hand.filter(function(h){return h.card.type==="Rank 1"&&h.card.cost<=s.guardCore&&!nameOnBoard(s,h.card)&&deploySlots(s,h.card).length;})
      .sort(function(a,b){return (lineOf(b.card)==="Front")-(lineOf(a.card)==="Front")||b.card.hp-a.card.hp;});
    if(!cands.length)break;
    var h=cands[0],slots=deploySlots(s,h.card);
    slots.sort(function(a,b){return (a.line==="front"?0:1)-(b.line==="front"?0:1)||Math.abs(a.col-1)-Math.abs(b.col-1);});
    if(!doDeployRank1(G,s,h.uid,slots[0]))break;
  }
  s.setupDone=true;
  G.logFn(s.label+" guard is set: "+allUnits(s).length+" on table (incl. Commander).");
}
function aiWantsBreakNormal(G,defSide,attacker,target){
  var bd=breakDefender(G,defSide,target); if(!bd)return false;
  var dmg=atkOf(attacker.side,attacker);
  if(target.isCommander)return dmg>=2||defSide.life<=12;
  if(curHp(defSide,target)<=dmg)return true; /* save a dying unit */
  if(target.cls==="Oracle"||target.card.type==="Ancestor")return dmg>=3;
  return dmg>=4;
}
function aiBestSlot(G,s,card){
  var slots=deploySlots(s,card); if(!slots.length)return null;
  var cmdPos=unitPos(s,s.commander);
  slots.sort(function(a,b){
    function score(x){var v=0;
      if(x.line==="front")v+=2;
      if(cmdPos&&cmdPos.line==="back"&&x.line==="front"&&x.col===cmdPos.col)v+=5; /* protect Commander column */
      if(s.back[x.col]&&x.line==="front")v+=3;
      if(x.col===1)v+=1; return v;}
    return score(b)-score(a);});
  return slots[0];
}
function aiStepNormal(G,s){
  /* one legal action; returns true if it acted */
  var opp=s.opp;
  /* 1 Faction */
  var fac=s.hand.find(function(h){return h.card.type==="Faction";});
  if(fac&&s.factionDeployedThisTurn<1+(extraFaction(s)?1:0)){return doDeployFaction(G,s,fac.uid);}
  /* 2 Ancestor at 8 Core */
  for(var i=0;i<s.ancestors.length;i++){var anc=s.ancestors[i];
    if(!anc.used&&canAfford(s,anc.card)){
      var opts=ancestorOptions(G,s,anc);
      var vessel=opts.find(function(o){return o.kind==="vessel";});
      var sac=opts.filter(function(o){return o.kind==="sacrifice";}).sort(function(a,b){return atkOf(s,a.unit)+curHp(s,a.unit)-atkOf(s,b.unit)-curHp(s,b.unit);})[0];
      var pick=vessel||(sac&&s.factionInPlay>=8?sac:null);
      if(pick)return !!doAncestor(G,s,anc,pick);
    }}
  /* 3 Rank Up */
  var rus=s.hand.filter(function(h){return h.card.type==="Rank 2"&&canAfford(s,h.card);})
    .sort(function(a,b){return b.card.cost-a.card.cost;});
  for(var j=0;j<rus.length;j++){var u=rankUpTarget(s,rus[j].card);
    if(u&&u.deployedTurn!==G.round*2+G.turnSide)return !!doRankUp(G,s,rus[j].uid);}
  /* 4 Channel */
  var oracle=allUnits(s).find(function(x){return channelReady(G,s,x);});
  if(oracle&&(G.round>2||s.faction.id==="mexica"||s.faction.id==="inca"||s.faction.id==="mongol"))return doChannel(G,s,oracle);
  /* 5 Deploy Rank 1 (curve, protectors first) */
  var reserve=(opp.back.filter(Boolean).length||unitPos(s,s.commander).line==="back")&&G.round>1?1:0;
  var deps=s.hand.filter(function(h){return h.card.type==="Rank 1"&&canAfford(s,h.card)&&!nameOnBoard(s,h.card)&&deploySlots(s,h.card).length;})
    .sort(function(a,b){
      function sc(h){var v=h.card.atk+h.card.hp;if(lineOf(h.card)==="Front")v+=3;if(clsOf(h.card)==="Oracle")v+=2;if(clsOf(h.card)==="Artificer")v+=1;return v;}
      return sc(b)-sc(a);});
  if(deps.length&&(s.core-deps[0].card.cost>=reserve||allUnits(s).length<4||G.round<=2)){
    return !!doDeployRank1(G,s,deps[0].uid,aiBestSlot(G,s,deps[0].card));}
  /* 6 Equip Tools */
  var tools=s.hand.filter(function(h){return h.card.type==="Tool"&&canAfford(s,h.card);});
  for(var k=0;k<tools.length;k++){
    var holders=allUnits(s).filter(function(x){return toolLegal(s,tools[k].card,x);})
      .sort(function(a,b){return (b.isCommander-a.isCommander)||atkOf(s,b)-atkOf(s,a);});
    if(holders.length&&s.core-tools[k].card.cost>=reserve)return doEquip(G,s,tools[k].uid,holders[0]);
  }
  /* 7 Resource */
  if((s.faction.id==="mexica"||s.faction.id==="maori")&&s.resource>=2&&!s.commander.acted&&G.round>1)return doResource(G,s);
  if(s.faction.id==="inca"&&s.resource>=4&&s.hand.length<5)return doResource(G,s);
  if(s.faction.id==="mongol"&&s.resource>=1){var acted=allUnits(s).filter(function(x){return x.acted&&legalTargets(G,s,x).length;})
    .sort(function(a,b){return atkOf(s,b)-atkOf(s,a);})[0];
    if(acted&&s.core>=2)return doResource(G,s,acted);}
  /* 8 Core Attack before attacking with a Back unit */
  if(!s.coreAttackUsed&&s.core>=2&&G.round>1){
    var backAtk=s.back.filter(Boolean).filter(function(x){return !x.acted&&legalTargets(G,s,x).length;})
      .sort(function(a,b){return atkOf(s,b)-atkOf(s,a);})[0];
    if(backAtk&&atkOf(s,backAtk)>=2)return doCoreAttack(G,s,backAtk);
  }
  /* 9 Attacks: best trade first */
  if(G.round>1&&s.core>reserve){
    var best=null;
    allUnits(s).filter(function(x){return !x.acted&&!x.frozen&&x.deployedTurn!==G.round*2+G.turnSide||(x.cls==="Rider"&&!x.acted&&x.deployedTurn===G.round*2+G.turnSide);})
      .forEach(function(x){
        if(x.acted||x.frozen)return;
        if(x.deployedTurn===G.round*2+G.turnSide&&x.cls!=="Rider")return;
        legalTargets(G,s,x).forEach(function(t){
          var dmg=atkOf(s,x), score=0;
          if(t.isCommander)score=40+dmg*3+(opp.life<=dmg+4?100:0);
          else{score=atkOf(opp,t)*2+ (curHp(opp,t)<=dmg?30+atkOf(opp,t)*2:curHp(opp,t));
            if(t.cls==="Oracle")score+=12; if(t.card.type==="Ancestor")score+=8;
            var tp=unitPos(opp,t); if(tp.line==="front")score+=4;}
          if(!best||score>best.score)best={u:x,t:t,score:score};
        });});
    if(best){
      var useBreak=aiWantsBreak(G,opp,best.u,best.t);
      if(G._playerBreakPrompt&&opp===G.sides[0]&&breakDefender(G,opp,best.t)){
        return G._playerBreakPrompt(best.u,best.t,function(decision){doAttack(G,s,best.u,best.t,decision);});
      }
      return doAttack(G,s,best.u,best.t,useBreak);
    }
  }
  /* 10 Redeploy fallen if board thin */
  if(allUnits(s).length<5){
    var fallen=s.discard.filter(function(h){return h.card.type==="Rank 1"&&!nameOnBoard(s,h.card)&&s.core>=h.card.cost+1+reserve&&deploySlots(s,h.card).length;})
      .sort(function(a,b){return b.card.hp-a.card.hp;})[0];
    if(fallen)return doRedeploy(G,s,fallen.uid,aiBestSlot(G,s,fallen.card));
  }
  /* 11 Core Defend a threatened Front unit with spare Core */
  if(!s.coreDefendUsed&&s.core>reserve+1){
    var front=s.front.filter(Boolean).filter(function(x){return !x.isCommander;})
      .sort(function(a,b){return curHp(s,a)-curHp(s,b);})[0];
    if(front)return doCoreDefend(G,s,front);
  }
  /* 12 Move a Flex unit to protect Commander column / fill Front */
  var cmdP=unitPos(s,s.commander);
  if(cmdP&&cmdP.line==="back"&&!s.front[cmdP.col]&&s.core>reserve){
    var mover=allUnits(s).find(function(x){var p=unitPos(s,x);return !x.isCommander&&p.line==="back"&&lineOf(x.card)==="Flex";});
    if(mover)return doMove(G,s,mover,{line:"front",col:cmdP.col});
  }
  return false;
}
/* ---------------- Hard CPU ----------------
   Same rules, same Core, own hand only. Priorities: keep a protector in the
   Commander's column, reserve 1 Core for Core Break, always break Commander
   attacks, kill units that can reach the Commander, and otherwise pick the
   best-value legal action (deploy / Rank Up / Tool / Channel / attack /
   redeploy / move) by board evaluation instead of a fixed greedy order. */
function isGuardCard(c){return /GUARD/.test(c.ability||"");}
function hasBreakCard(c){return /CORE BREAK/.test(c.ability||"");}
function cmdPosOf(s){return unitPos(s,s.commander);}
function protectorOf(s){var p=cmdPosOf(s);return (p&&p.line==="back")?s.front[p.col]:null;}
function canReachCommander(G,atkSide,u,defSide){
  var saved=G.round; if(G.round<2)G.round=2;
  var ok=legalTargets(G,atkSide,u).indexOf(defSide.commander)>=0;
  G.round=saved; return ok;
}
function reachThreats(G,s){ /* enemy units that can hit s's Commander next turn */
  return allUnits(s.opp).filter(function(u){return atkOf(s.opp,u)>0&&canReachCommander(G,s.opp,u,s);});
}
function commanderThreat(G,s){
  var t=reachThreats(G,s).reduce(function(a,u){return a+atkOf(s.opp,u);},0);
  var oracle=allUnits(s.opp).some(function(u){return u.cls==="Oracle"&&u.channelCooldown<=1;});
  if(oracle&&/agojie|mexica|inca|persian|onna-musha/.test(s.opp.faction.id))t+=2;
  return t;
}
function reserveNeeded(G,s){
  if(G.round<1)return 0;
  var p=cmdPosOf(s); if(!p||p.line!=="back")return 0;
  var prot=s.front[p.col];
  if(!prot||!hasCoreBreak(s,prot)||prot.breakUsed)return 0;
  if(prot.card.type==="Ancestor"&&!prot._freeBreakUsed)return 0; /* free break */
  var reach=allUnits(s.opp).some(function(u){u._now=G.round*2+G.turnSide;return atkOf(s.opp,u)>0&&canTargetBack(s.opp,u);});
  if(reach)return 1;
  /* also protect a valuable Back unit behind a breaker */
  var backVal=s.back.filter(Boolean).some(function(u){return !u.isCommander&&(u.cls==="Oracle"||u.card.type==="Ancestor");});
  return backVal&&reach?1:0;
}
function roleBonus(cls){return cls==="Oracle"?5:cls==="Artificer"?3.5:cls==="Marksman"?2:(cls==="Duelist"||cls==="Rider")?1.5:cls==="Vanguard"?1:0;}
function cardValue(card){
  var v=(card.atk||0)*2.1+(card.hp||0)*1.05+roleBonus(clsOf(card));
  if(isGuardCard(card))v+=2.5;
  if(hasBreakCard(card))v+=2;
  if(card.type==="Ancestor")v+=6;
  if(card.type==="Rank 2")v+=3;
  return v;
}
function unitValue(G,s,u){
  if(u.isCommander)return 30+s.life;
  var v=atkOf(s,u)*2.1+curHp(s,u)*1.05+u.shield*0.7+roleBonus(u.cls);
  if(isGuardCard(u.card))v+=2.5;
  if(hasBreakCard(u.card))v+=2;
  if(u.card.type==="Ancestor")v+=6;
  if(u.card.type==="Rank 2")v+=3;
  if(u.tool)v+=3;
  var p=unitPos(s,u),cp=cmdPosOf(s);
  if(cp&&cp.line==="back"&&p&&p.line==="front"&&p.col===cp.col)v+=7; /* the protector */
  if(cp&&cp.line==="front"&&isGuardCard(u.card))v+=4; /* Guard forces melee off Commander */
  if(canReachCommander(G,s,u,s.opp))v+=3;
  if(u.marked)v-=1.5; if(u.burning)v-=1.5; if(u.blind)v-=u.blind;
  return v;
}
function slotScore(G,s,card,slot){
  var cp=cmdPosOf(s),v=0,cls=clsOf(card);
  if(slot.line==="front"){
    v+=3;
    if(cp&&cp.line==="back"&&slot.col===cp.col)v+=11; /* Commander column first */
    if(s.back[slot.col])v+=4; /* protect the unit behind */
    if(isGuardCard(card))v+=3;
    if(hasBreakCard(card)&&s.back[slot.col])v+=2;
    if(cls==="Oracle"||cls==="Marksman"||cls==="Artificer")v-=4;
  }else{
    if(s.front[slot.col])v+=5; /* behind a protector */
    else if(cp&&cp.line==="front"&&slot.col===cp.col)v+=5; /* behind Commander */
    else v-=4; /* exposed to melee through the empty column */
    if(cls==="Oracle"||cls==="Marksman"||cls==="Artificer")v+=3;
    if(isGuardCard(card))v-=5;
  }
  if(slot.col===1)v+=0.5;
  return v;
}
function bestSlotHard(G,s,card){
  var slots=deploySlots(s,card); if(!slots.length)return null;
  slots.sort(function(a,b){return slotScore(G,s,card,b)-slotScore(G,s,card,a);});
  return slots[0];
}
function aiSetupHard(G,s){
  var f=s.hand.find(function(h){return h.card.type==="Faction";});
  if(f)doDeployFaction(G,s,f.uid);
  var cands=s.hand.filter(function(h){return h.card.type==="Rank 1";});
  var combos=[[]];
  cands.forEach(function(h){combos.push([h]);});
  for(var i=0;i<cands.length;i++)for(var j=i+1;j<cands.length;j++)
    if(baseName(cands[i].card)!==baseName(cands[j].card))combos.push([cands[i],cands[j]]);
  var best=null;
  combos.forEach(function(combo){
    var cost=combo.reduce(function(a,h){return a+h.card.cost;},0);
    if(cost>3)return;
    var occ={};["front","back"].forEach(function(L){for(var c=0;c<3;c++)if(s[L][c])occ[L+c]=true;});
    var ordered=combo.slice().sort(function(a,b){
      function pr(h){return (isGuardCard(h.card)?4:0)+(hasBreakCard(h.card)?3:0)+(lineOf(h.card)==="Front"?2:0)+h.card.hp*0.2;}
      return pr(b)-pr(a);});
    var score=combo.length*2,plan=[],ok=true;
    ordered.forEach(function(h){
      var slots=deploySlots(s,h.card).filter(function(x){return !occ[x.line+x.col];});
      if(!slots.length){ok=false;return;}
      slots.sort(function(a,b){return slotScore(G,s,h.card,b)-slotScore(G,s,h.card,a);});
      occ[slots[0].line+slots[0].col]=true;
      score+=cardValue(h.card)+slotScore(G,s,h.card,slots[0]);
      plan.push({h:h,slot:slots[0]});
    });
    if(ok&&(!best||score>best.score))best={score:score,plan:plan};
  });
  if(best)best.plan.forEach(function(p){doDeployRank1(G,s,p.h.uid,p.slot);});
  s.setupDone=true;
  G.logFn(s.label+" guard is set: "+allUnits(s).length+" on table (incl. Commander)"+(protectorOf(s)?", protector in the Commander column.":"."));
}
function aiWantsBreakHard(G,defSide,attacker,target){
  var bd=breakDefender(G,defSide,target); if(!bd)return false;
  var dmg=atkOf(attacker.side,attacker);
  if(target.isCommander)return dmg>=1; /* always protect the Commander */
  var hp=curHp(defSide,target),lethal=hp<=dmg;
  var cp=cmdPosOf(defSide),tp=unitPos(defSide,target);
  if(bd.free)return dmg>=2||lethal;
  if(lethal&&(target.cls==="Oracle"||target.cls==="Artificer"||target.card.type==="Ancestor"||unitValue(G,defSide,target)>=9))return true;
  if((target.cls==="Oracle"||target.card.type==="Ancestor")&&dmg>=2)return true;
  if(cp&&cp.line==="back"&&tp&&tp.line==="back"&&tp.col===cp.col)return true;
  if(defSide.life<=16&&dmg>=3)return true;
  return dmg>=5;
}
function estDamage(G,s,u,t){
  var opp=s.opp,tp=unitPos(opp,t),dmg=atkOf(s,u);
  if(u.cls==="Rider"&&tp&&tp.line==="back")dmg+=/Sun Ascendant/.test(u.card.name)?2:(s.faction.id==="agojie"&&u.isCommander?1:0);
  if(/EXECUTE/.test(u.card.ability)&&(t.marked||t.burning||curHp(opp,t)<=Math.ceil(maxHp(opp,t)/2)))dmg+=2;
  if(t.marked)dmg+=s.faction.id==="onna-musha"?(allUnits(s).some(function(x){return /Ascendant/.test(x.card.name);})?3:2):1;
  if(opp.faction.id==="persian"&&tp&&(tp.line==="front"||t.isCommander)){
    if(allUnits(opp).some(function(x){return /Sun Eternal/.test(x.card.name);}))dmg=Math.max(0,dmg-1);
    else if(opp.commander.card.type==="Rank 2")dmg=Math.max(0,dmg-1);
  }
  var pierce=u.cls==="Duelist"||/PIERCE/.test(u.card.ability);
  var eff=pierce?dmg:Math.max(0,dmg-t.shield);
  return {dmg:dmg,eff:eff,shieldHit:pierce?0:Math.min(t.shield,dmg)};
}
function breakLikely(G,s,t,dmg){
  var opp=s.opp,bd=breakDefender(G,opp,t); if(!bd)return false;
  if(opp.aiLevel==="normal")return t.isCommander?dmg>=2:(curHp(opp,t)<=dmg||(t.cls==="Oracle"&&dmg>=3)||dmg>=4);
  return true; /* player is prompted; assume they protect Commander/Oracle */
}
function attackOptionsHard(G,s){
  var opp=s.opp,out=[],now=G.round*2+G.turnSide;
  if(G.round<2||s.core<1)return out;
  var ready=allUnits(s).filter(function(u){
    return !u.acted&&!u.frozen&&atkOf(s,u)>0&&(u.deployedTurn!==now||u.cls==="Rider");});
  var faceAttackers=ready.filter(function(u){return legalTargets(G,s,u).indexOf(opp.commander)>=0;});
  ready.forEach(function(u){
    legalTargets(G,s,u).forEach(function(t){
      var e=estDamage(G,s,u,t),score,kill=false;
      if(t.isCommander){
        kill=e.eff>=opp.life;
        score=e.eff*3.4+(opp.life<=18?e.eff*1.4:0)+(kill?1000:0);
        if(breakLikely(G,s,t,e.dmg)&&!kill){
          /* bait the break with the smallest attacker if a bigger hit follows */
          score=faceAttackers.length>1?7-atkOf(s,u)*0.6:-6;
        }
      }else{
        kill=e.eff>=curHp(opp,t);
        var tp=unitPos(opp,t),cp=cmdPosOf(opp);
        if(kill){
          score=unitValue(G,opp,t)+4-Math.max(0,e.eff-curHp(opp,t))*0.5;
          if(cp&&cp.line==="back"&&tp.line==="front"&&tp.col===cp.col)score+=9; /* open Commander column */
          if(isGuardCard(t.card)&&cp&&cp.line==="front")score+=5;
          if(canReachCommander(G,opp,t,s))score+=4+atkOf(opp,t)*1.2; /* remove Commander threat */
        }else{
          score=e.eff*1.4+e.shieldHit*0.7;
          if(t.marked||t.burning)score+=1.5;
          if(curHp(opp,t)<=e.eff+2)score+=2; /* set up the kill */
          if(s.faction.id==="agojie"&&/Burning/.test(u.card.ability))score+=2;
          if(s.faction.id==="persian"&&/Blind/.test(u.card.ability))score+=2;
          if(s.faction.id==="egyptian"&&/Curse/.test(u.card.ability))score+=1.5;
          if(breakLikely(G,s,t,e.dmg)&&(t.cls==="Oracle"||t.card.type==="Ancestor"))score=faceAttackers.length>1?4:-5;
        }
        if(/CLEAVE/.test(u.card.ability)&&tp.line==="front")
          [tp.col-1,tp.col+1].forEach(function(c){if(opp.front[c])score+=Math.ceil(e.dmg/2)*1.1;});
        if(u.cls==="Bruiser"&&tp.line==="front"&&kill&&opp.back[tp.col])
          score+=Math.max(0,e.dmg-(t.shield+curHp(opp,t)))*1.2;
        if(u.cls==="Marksman"&&/adjacent/.test(u.card.ability))
          [tp.col-1,tp.col+1].forEach(function(c){if(opp[tp.line][c])score+=Math.ceil(e.dmg/2)*1.1;});
      }
      score-=atkOf(s,u)*0.2; /* prefer the smallest sufficient attacker */
      if(u.cls==="Duelist"&&!u.diveUsed&&unitPos(opp,t).line==="back")score+=1;
      out.push({u:u,t:t,score:score,eff:e.eff,kill:kill});
    });
  });
  out.sort(function(a,b){return b.score-a.score;});
  return out;
}
function channelValueHard(G,s,u){
  var opp=s.opp,anc=u.card.type==="Ancestor",id=s.faction.id,v=0;
  var allies=allUnits(s),enemies=allUnits(opp);
  if(id==="onna-musha"){v=enemies.filter(function(t){return !t.isCommander&&!t.marked;}).length*2.2+(anc?enemies.length*2+6:2);}
  else if(id==="norse"){v=allies.length*(anc?2.4:1.6)+(anc?6:3)+(s.life<=20?4:0);}
  else if(id==="agojie"){var hit=anc?enemies:enemies.filter(function(t){return t.burning||t.marked;});
    v=hit.reduce(function(a,t){var d=anc?3:2;return a+(t.isCommander?d*3.2:d*1.5+(curHp(opp,t)<=d?unitValue(G,opp,t)*0.7:0));},0)+(anc?6:3);}
  else if(id==="mexica"){v=(anc?4:3)*1.3+enemies.length*(anc?2.6:1.4)+(anc?6:0);}
  else if(id==="mongol"){var acted=allies.filter(function(t){return t!==u&&t.acted&&atkOf(s,t)>0;}).length;
    v=(anc?4:3)*1.4+(anc?acted*5:0);}
  else if(id==="roman"){v=allies.length*(anc?3.2:1.7)+(anc?enemies.length*2:4);}
  else if(id==="egyptian"){var fallen=s.discard.filter(function(h){return h.card.type==="Rank 1"&&!nameOnBoard(s,h.card);}).length;
    v=enemies.filter(function(t){return !t.isCommander;}).length*1.6+Math.min(anc?fallen:1,fallen)*7;}
  else if(id==="maori"){var hurt=allies.filter(function(t){return !t.isCommander&&t.damage>0;}).length;
    v=hurt*(anc?3.4:2.2)+(anc?4:3)*1.3+(anc?allies.length*1.6:0);}
  else if(id==="persian"){v=enemies.filter(function(t){return !t.isCommander;}).length*(anc?3.4:2.4)+(anc?8:allies.length*0.8);}
  else if(id==="inca"){v=(anc?6:4)*1.2+(anc?9:6)+enemies.length*(anc?3.4:1.4);}
  if(s.life<=16&&(id==="norse"||id==="maori"||id==="inca"||anc))v+=4;
  return v;
}
function aiStepHard(G,s){
  var opp=s.opp,now=G.round*2+G.turnSide;
  /* 1. Faction first (Core income + Artificer ramp) */
  var fac=s.hand.find(function(h){return h.card.type==="Faction";});
  if(fac&&s.factionDeployedThisTurn<1+(extraFaction(s)?1:0))return doDeployFaction(G,s,fac.uid);
  var cp=cmdPosOf(s),threat=commanderThreat(G,s),reserve=reserveNeeded(G,s);
  var spendable=s.core-reserve;
  var attacks=attackOptionsHard(G,s);
  /* 2. Lethal: bait break, then go face */
  var face=attacks.filter(function(a){return a.t.isCommander;});
  var faceTotal=face.reduce(function(a,x){return a+Math.max(0,x.eff);},0);
  if(face.length&&faceTotal>=opp.life&&G.round>1){
    var bait=face.slice().sort(function(a,b){return atkOf(s,a.u)-atkOf(s,b.u);})[0];
    var pick=breakLikely(G,s,opp.commander,atkOf(s,bait.u))&&face.length>1?bait:face[0];
    return doAttack(G,s,pick.u,pick.t,aiWantsBreak(G,opp,pick.u,pick.t));
  }
  /* 3. Emergency: Commander column empty -> protector NOW */
  if(cp&&cp.line==="back"&&!s.front[cp.col]){
    var deps=s.hand.filter(function(h){return h.card.type==="Rank 1"&&canAfford(s,h.card)&&!nameOnBoard(s,h.card)&&
      deploySlots(s,h.card).some(function(x){return x.line==="front"&&x.col===cp.col;});})
      .sort(function(a,b){return (isGuardCard(b.card)-isGuardCard(a.card))+(hasBreakCard(b.card)-hasBreakCard(a.card))||b.card.hp-a.card.hp||a.card.cost-b.card.cost;});
    if(deps.length)return !!doDeployRank1(G,s,deps[0].uid,{line:"front",col:cp.col});
    var fallen=s.discard.filter(function(h){return h.card.type==="Rank 1"&&!nameOnBoard(s,h.card)&&s.core>=h.card.cost+1&&
      deploySlots(s,h.card).some(function(x){return x.line==="front"&&x.col===cp.col;});})
      .sort(function(a,b){return b.card.hp-a.card.hp;});
    if(fallen.length)return doRedeploy(G,s,fallen[0].uid,{line:"front",col:cp.col});
    var movers=allUnits(s).filter(function(u){var p=unitPos(s,u);
      return !u.isCommander&&!(p.line==="front"&&p.col===cp.col)&&lineOf(u.card)!=="Back"&&!u._rooted;})
      .sort(function(a,b){
        function mv(u){var p=unitPos(s,u),v=0;
          if(isGuardCard(u.card))v+=4; if(hasBreakCard(u.card))v+=4; v+=curHp(s,u)*0.4;
          if(p.line==="front"&&s.back[p.col]&&!s.back[p.col].isCommander)v-=5; /* don't expose Oracle */
          if(u.cls==="Oracle"||u.cls==="Marksman")v-=6;
          return v;}
        return mv(b)-mv(a);});
    var freeMove=(s.faction.id==="mongol"||s.faction.id==="maori")&&!s.freeMoveUsed;
    if(movers.length&&(freeMove||s.core>=1))return doMove(G,s,movers[0],{line:"front",col:cp.col});
  }
  /* 3b. Flex Commander: step back behind a protector */
  if(cp&&cp.line==="front"&&lineOf(s.commander.card)==="Flex"&&!s.back[cp.col]&&G.round>=1){
    var protHand=s.hand.some(function(h){return h.card.type==="Rank 1"&&!nameOnBoard(s,h.card)&&
      deploySlots(s,h.card).some(function(x){return x.line==="front"&&x.col===cp.col;})&&h.card.cost<=s.core-1;});
    var protMove=allUnits(s).some(function(u){return !u.isCommander&&lineOf(u.card)!=="Back";});
    var freeM=(s.faction.id==="mongol"||s.faction.id==="maori")&&!s.freeMoveUsed;
    if((protHand||protMove)&&(freeM||s.core>=2))return doMove(G,s,s.commander,{line:"back",col:cp.col});
  }
  /* 3c. Front Commander with no Guard: deploy/redeploy a Guard */
  if(cp&&cp.line==="front"&&!allUnits(s).some(function(u){return isGuardCard(u.card);})&&G.round>1){
    var gd=s.hand.filter(function(h){return h.card.type==="Rank 1"&&isGuardCard(h.card)&&canAfford(s,h.card)&&!nameOnBoard(s,h.card)&&deploySlots(s,h.card).length;})[0];
    if(gd)return !!doDeployRank1(G,s,gd.uid,bestSlotHard(G,s,gd.card));
    var gf=s.discard.filter(function(h){return h.card.type==="Rank 1"&&isGuardCard(h.card)&&!nameOnBoard(s,h.card)&&s.core>=h.card.cost+1&&deploySlots(s,h.card).length;})[0];
    if(gf)return doRedeploy(G,s,gf.uid,bestSlotHard(G,s,gf.card));
  }
  /* 4. Ancestor as soon as affordable (Front wall first when threatened) */
  var ancOpts=[];
  s.ancestors.forEach(function(anc){
    if(anc.used||!canAfford(s,anc.card))return;
    ancestorOptions(G,s,anc).forEach(function(o){
      var front=lineOf(anc.card)!=="Back";
      var v=cardValue(anc.card)+(front?slotScore(G,s,anc.card,unitPos(s,o.unit)):4);
      if(o.kind==="vessel")v-=unitValue(G,s,o.unit)*0.55;
      else v-=unitValue(G,s,o.unit);
      if(front&&(threat>=4||s.life<=22))v+=10;
      if(!front&&o.unit.cls==="Oracle")v+=6;
      if(cp&&cp.line==="back"&&front&&unitPos(s,o.unit).col===cp.col)v+=8;
      ancOpts.push({anc:anc,opt:o,v:v});
    });
  });
  if(ancOpts.length){
    ancOpts.sort(function(a,b){return b.v-a.v;});
    /* don't spend the break reserve on a Back Ancestor if Commander dies without it */
    var top=ancOpts[0];
    if(!(lineOf(top.anc.card)==="Back"&&reserve&&s.core-8<reserve&&threat>=3))return !!doAncestor(G,s,top.anc,top.opt);
  }
  /* 5. Inca: draw to find Faction/protector before committing */
  if(s.faction.id==="inca"&&s.resource>=2&&(s.hand.length<=4||!s.hand.some(function(h){return h.card.type==="Faction";})))
    return doResource(G,s);
  /* 6. Best-value action among deploy / Rank Up / Tool / Channel / attack /
        redeploy / resource / Core Attack / Core Defend / positioning move */
  var cands=[];
  function add(score,cost,fn,allowReserve){cands.push({net:score-cost*2,cost:cost,fn:fn,allowReserve:!!allowReserve});}
  /* deploys */
  s.hand.filter(function(h){return h.card.type==="Rank 1"&&canAfford(s,h.card)&&!nameOnBoard(s,h.card);})
    .forEach(function(h){
      var slot=bestSlotHard(G,s,h.card); if(!slot)return;
      var v=cardValue(h.card)+slotScore(G,s,h.card,slot);
      if(h.card.cls&&clsOf(h.card)==="Rider"&&G.round>1)v+=4; /* Charge can attack now */
      if(allUnits(s).length<=3)v+=4;
      if(s.life<=18&&(isGuardCard(h.card)||hasBreakCard(h.card)))v+=6;
      add(v,h.card.cost,function(){return !!doDeployRank1(G,s,h.uid,slot);});
    });
  /* Rank Ups (before attacking with that unit) */
  s.hand.filter(function(h){return h.card.type==="Rank 2"&&canAfford(s,h.card);}).forEach(function(h){
    var u=rankUpTarget(s,h.card); if(!u||u.deployedTurn===now)return;
    var v=cardValue(h.card)-unitValue(G,s,u)+7;
    if(u.isCommander)v+=8+(s.life<=22?8:0); /* +4 life */
    if(!u.acted&&G.round>1)v+=2;
    if(u===protectorOf(s))v+=6;
    add(v,h.card.cost,function(){return !!doRankUp(G,s,h.uid);});
  });
  /* Tools (before attacks; defensive Tools to protector/Commander) */
  s.hand.filter(function(h){return h.card.type==="Tool"&&canAfford(s,h.card);}).forEach(function(h){
    var buff=toolBuff(h.card),bestHolder=null,bestV=-99;
    allUnits(s).filter(function(u){return toolLegal(s,h.card,u);}).forEach(function(u){
      var v=buff.atk*2.1+buff.hp*1.05+2.5;
      if(buff.battery&&(u.isCommander||u===protectorOf(s)))v+=7;
      if(buff.hp>=3&&(u.isCommander||u===protectorOf(s)||isGuardCard(u.card)))v+=5;
      if(buff.atk&&!u.acted&&G.round>1&&legalTargets(G,s,u).length)v+=buff.atk*1.6;
      if(u.isCommander)v+=3;
      if(v>bestV){bestV=v;bestHolder=u;}
    });
    if(bestHolder)add(bestV,Math.max(0,h.card.cost-toolDiscount(s)),function(){return doEquip(G,s,h.uid,bestHolder);});
  });
  /* Channels */
  allUnits(s).filter(function(u){return channelReady(G,s,u);}).forEach(function(u){
    add(channelValueHard(G,s,u),2,function(){return doChannel(G,s,u);});
  });
  /* Resource spends */
  if((s.faction.id==="mexica"||s.faction.id==="maori")&&s.resource>=2&&!s.commander.acted&&G.round>1&&
     legalTargets(G,s,s.commander).length&&!breakLikely(G,s,legalTargets(G,s,s.commander)[0],atkOf(s,s.commander)))
    add(9,0,function(){return doResource(G,s);});
  if(s.faction.id==="mongol"&&s.resource>=1&&s.core>reserve){
    var acted=allUnits(s).filter(function(u){return u.acted&&atkOf(s,u)>0&&legalTargets(G,s,u).length;})
      .sort(function(a,b){return atkOf(s,b)-atkOf(s,a);})[0];
    if(acted)add(4+atkOf(s,acted)*2.4,0,function(){return doResource(G,s,acted);});
  }
  if(s.faction.id==="inca"&&s.resource>=4&&s.hand.length<6)
    add(6,0,function(){return doResource(G,s);});
  /* Core Attack only when +1 enables a kill / lethal */
  if(!s.coreAttackUsed&&s.core>=2&&G.round>1){
    var caBest=null;
    attacks.forEach(function(a){
      var p=unitPos(s,a.u);
      if(p.line!=="back"||a.kill)return;
      if(!a.t.isCommander&&a.eff+1>=curHp(opp,a.t))caBest=a;
      if(a.t.isCommander&&a.eff+1>=opp.life)caBest=a;
    });
    if(caBest)add(14,1,function(){return doCoreAttack(G,s,caBest.u);});
  }
  /* Attacks */
  attacks.slice(0,6).forEach(function(a){
    var allow=a.kill&&canReachCommander(G,opp,a.t,s)&&reachThreats(G,s).length<=1;
    add(a.score+4,1,function(){return doAttack(G,s,a.u,a.t,aiWantsBreak(G,opp,a.u,a.t));},allow||a.t.isCommander&&a.kill);
  });
  /* Redeploys */
  s.discard.filter(function(h){return h.card.type==="Rank 1"&&!nameOnBoard(s,h.card)&&s.core>=h.card.cost+1&&s.factionInPlay>=(h.card.pips||0);})
    .forEach(function(h){
      var slot=bestSlotHard(G,s,h.card); if(!slot)return;
      var v=cardValue(h.card)+slotScore(G,s,h.card,slot)-1;
      if(allUnits(s).length<=4)v+=4;
      add(v,h.card.cost+1,function(){return doRedeploy(G,s,h.uid,slot);});
    });
  /* Core Defend the protector / threatened Front unit */
  if(!s.coreDefendUsed&&s.core>=1){
    var prot=protectorOf(s);
    var frontThreat=allUnits(opp).reduce(function(a,u){return a+atkOf(opp,u);},0);
    var target=null,tv=0;
    s.front.filter(Boolean).forEach(function(u){
      var v=0;
      if(u===prot)v+=7;
      if(u.isCommander)v+=6;
      if(frontThreat>=curHp(s,u)+u.shield)v+=7;
      if(s.life<=18)v+=3;
      if(v>tv){tv=v;target=u;}
    });
    if(target&&tv>=7)add(tv,1,function(){return doCoreDefend(G,s,target);});
  }
  /* Positioning move: Flex back unit to Front protector slot / Front flex to Back */
  var freeMove2=(s.faction.id==="mongol"||s.faction.id==="maori")&&!s.freeMoveUsed;
  if(freeMove2||s.core>reserve){
    allUnits(s).forEach(function(u){
      if(u.isCommander||lineOf(u.card)!=="Flex"||u._rooted)return;
      var p=unitPos(s,u),other=p.line==="front"?"back":"front";
      for(var c=0;c<3;c++){
        if(s[other][c])continue;
        var v=slotScore(G,s,u.card,{line:other,col:c})-slotScore(G,s,u.card,p);
        if(v>=6)add(v+3,freeMove2?0:1,(function(uu,slot){return function(){return doMove(G,s,uu,slot);};})(u,{line:other,col:c}));
      }
    });
  }
  cands=cands.filter(function(c){return c.cost<=spendable||(c.allowReserve&&c.cost<=s.core);});
  cands.sort(function(a,b){return b.net-a.net;});
  if(cands.length&&cands[0].net>0)return cands[0].fn();
  /* 7. Surplus Core (would expire): spend it, but keep the break reserve */
  if(s.core>reserve){
    if(cands.length&&cands[0].net>-4)return cands[0].fn();
    if(!s.coreDefendUsed){var prot2=protectorOf(s)||s.front.filter(Boolean)[0];
      if(prot2)return doCoreDefend(G,s,prot2);}
    if(!s.coreAttackUsed){var backU=s.back.filter(Boolean).filter(function(u){return !u.acted&&G.round>1;})[0];
      if(backU)return doCoreAttack(G,s,backU);}
    var anyAtk=attacks.filter(function(a){return a.score>0;})[0];
    if(anyAtk)return doAttack(G,s,anyAtk.u,anyAtk.t,aiWantsBreak(G,opp,anyAtk.u,anyAtk.t));
  }
  return false;
}
function aiSetup(G,s){return s.aiLevel==="normal"?aiSetupNormal(G,s):aiSetupHard(G,s);}
function aiStep(G,s){return s.aiLevel==="normal"?aiStepNormal(G,s):aiStepHard(G,s);}
function aiWantsBreak(G,defSide,attacker,target){
  return defSide.aiLevel==="normal"?aiWantsBreakNormal(G,defSide,attacker,target)
    :aiWantsBreakHard(G,defSide,attacker,target);
}
function aiTakeTurnSync(G,s){
  var guard=0;
  while(G.winner==null&&guard++<60){ if(!aiStep(G,s))break; }
}
function simulate(FACTIONS,a,b,seed,levels){
  var G=createGame(FACTIONS,a,b,seed);
  G.sides[0].aiLevel=(levels&&levels[0])||"hard"; G.sides[1].aiLevel=(levels&&levels[1])||"hard";
  aiSetup(G,G.sides[0]);aiSetup(G,G.sides[1]);
  startTurn(G,G.firstSide);
  var guard=0;
  while(G.winner==null&&guard++<200){ aiTakeTurnSync(G,G.sides[G.turnSide]); if(G.winner!=null)break; endTurn(G); }
  return {winner:G.winner,rounds:G.round,firstSide:G.firstSide,life:[G.sides[0].life,G.sides[1].life],
    ancestors:[G.sides[0].ancestors.filter(function(x){return x.used;}).length,G.sides[1].ancestors.filter(function(x){return x.used;}).length],
    kos:[G.sides[0].kos||0,G.sides[1].kos||0],
    log:G.log};
}
var Engine={createGame:createGame,startTurn:startTurn,endTurn:endTurn,aiSetup:aiSetup,aiStep:aiStep,
  aiTakeTurnSync:aiTakeTurnSync,simulate:simulate,aiWantsBreak:aiWantsBreak,aiStepHard:aiStepHard,aiSetupHard:aiSetupHard,legalTargets:legalTargets,breakDefender:breakDefender,
  doDeployFaction:doDeployFaction,doDeployRank1:doDeployRank1,doEquip:doEquip,doRankUp:doRankUp,
  doAncestor:doAncestor,ancestorOptions:ancestorOptions,doAttack:doAttack,doChannel:doChannel,
  doMove:doMove,doCoreDefend:doCoreDefend,doCoreAttack:doCoreAttack,doResource:doResource,
  doRedeploy:doRedeploy,atkOf:atkOf,curHp:curHp,maxHp:maxHp,unitPos:unitPos,allUnits:allUnits,
  deploySlots:deploySlots,canAfford:canAfford,toolLegal:toolLegal,rankUpTarget:rankUpTarget,
  nameOnBoard:nameOnBoard,channelReady:channelReady,baseName:baseName,clsOf:clsOf,lineOf:lineOf,RES_NAME:RES_NAME,
  formationBonus:formationBonus,toolBuff:toolBuff,hasCoreBreak:hasCoreBreak};
if(typeof module!=="undefined"&&module.exports)module.exports=Engine;
if(typeof window!=="undefined")window.BattleEngine=Engine;
if(typeof document==="undefined")return;

/* ---------------- UI ---------------- */
var FACTIONS=window.FACTIONS, E=Engine, G=null, sel=null, mode=null, busy=false;
var prevHp={}, flashUid=null, seenDrawSeq=0, drawnUids={}, drawBannerTimer=null, seenLogTotal=0, drawPhaseUntil=0, drawPhaseLabel="";
var prevSnap=null, animIncoming={}, animClassUntil={}, animGen=0, scrollHandToNew=false;
function $(id){return document.getElementById(id);}
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
var pickDifficulty="hard";
var FACTION_UI={
  "onna-musha":{icon:"◎",name:"Mark",desc:"Marked enemies take +2 damage · Intercept blocks 3 to an ally once/turn"},
  "norse":{icon:"🛡",name:"Shield",desc:"Hold the Line: Front Line gains Shield each turn · Shield absorbs damage"},
  "agojie":{icon:"🔥",name:"Burning",desc:"Burning enemies tick 1 through Shield at their turn start"},
  "mexica":{icon:"🌞",name:"Tribute",desc:"Spend 2: Commander +2 ATK · Obsidian Archer spend 1: +2 ATK"},
  "mongol":{icon:"🐎",name:"Momentum",desc:"Spend 1: an ally attacks again · moving allies gains Momentum"},
  "roman":{icon:"🏛",name:"Formation",desc:"Full columns gain +1/+1 · Scutum Drones Shield a hurt ally each turn"},
  "egyptian":{icon:"♻️",name:"Rebirth / Curse",desc:"First fallen ally each turn returns at 1 HP (max 6) · Cursed enemies -1 ATK"},
  "maori":{icon:"🌊",name:"Mana",desc:"Gain Mana when an ally survives damage · Spend 2: Commander +2 ATK"},
  "persian":{icon:"☀️",name:"Blind",desc:"Blinded enemies lose ATK · Radiance Blinds attackers"},
  "inca":{icon:"🪢",name:"Knots",desc:"Spend 2: draw 1 or heal an ally 2 · Slinger/Child of Sun spend 1: ally +1 ATK"}
};
function factionCounter(s){
  var opp=s.opp,id=s.faction.id;
  function count(list,fn){return list.filter(fn).length;}
  if(id==="onna-musha")return count(E.allUnits(opp),function(u){return u.marked;})+" marked · Intercept "+(s.interceptUsed?"used":"ready");
  if(id==="norse")return E.allUnits(s).reduce(function(a,u){return a+u.shield;},0)+" Shield on board";
  if(id==="agojie")return count(E.allUnits(opp),function(u){return u.burning;})+" Burning";
  if(id==="roman"){var full=[0,1,2].filter(function(c){return s.front[c]&&s.back[c];}).length;return full+" full column"+(full===1?"":"s");}
  if(id==="egyptian")return s.rebirths+"/6 Rebirths · "+count(E.allUnits(opp),function(u){return u.curse>0;})+" Cursed";
  if(id==="persian")return count(E.allUnits(opp),function(u){return u.blind>0;})+" Blinded";
  return s.resource+" "+E.RES_NAME[id];
}
function commanderAbilityText(s){return "👑 "+s.commander.card.name+": "+s.commander.card.ability;}
function showInspect(card,extra){
  $("lightbox-img").src=card.img;
  $("lightbox-img").alt=card.name+" — "+card.type+" card, enlarged";
  $("lightbox-caption").innerHTML=(card.alt?'<span class="alt-badge">✦ ALT ART</span> ':"")
    +"<b>"+esc(card.name)+"</b> · "+esc(card.cls)+" · "+esc(card.type)
    +(card.cost!=null&&card.type!=="Faction"?" · "+card.cost+" Core"+(card.pips?" ("+card.pips+"◆)":""):"")
    +(card.atk!=null?" · "+card.atk+"/"+card.hp:"")
    +(extra?"<br>"+extra:"")+"<br>"+esc(card.ability);
  $("lightbox").classList.add("open");
}
function inspectFxLines(s,u,sideIdx){
  var list=unitFxList(s,u,sideIdx);
  var lp=parseLegacyProtocol(u.card).map(function(x){
    return x.which==="LEGACY"
      ?"◈ <b>LEGACY"+(x.name?" · "+esc(x.name):"")+"</b> (passive, always on): "+esc(x.text)
      :"⚡ <b>PROTOCOL"+(x.name?" · "+esc(x.name):"")+"</b> (triggered): "+esc(x.text);
  });
  var lines=lp.concat(list.map(function(f){
    var kind=f.kind.indexOf("active")===0?"⚡ ACTIVE":f.kind.indexOf("status")===0?"STATUS"
      :f.kind==="buff"?"BUFF":f.kind==="used"?"SPENT / LOCKED":"◈ PASSIVE";
    return f.icon+" <b>"+esc(f.label)+"</b> ("+kind+"): "+esc(f.desc);
  }));
  return lines.length?'<span class="inspect-fx">'+lines.map(function(l){
    return '<span class="fx-line">'+l+"</span>";}).join("")+"</span>":"";
}
function inspectCardFx(card){
  var fx=classifyCardFx(card),lines=[];
  fx.active.forEach(function(f){lines.push("⚡ <b>"+esc(f.label)+"</b> (ACTIVE): "+esc(f.desc));});
  fx.passive.forEach(function(f){lines.push("◈ <b>"+esc(f.label)+"</b> (PASSIVE): "+esc(f.desc));});
  return lines.length?'<span class="inspect-fx">'+lines.map(function(l){
    return '<span class="fx-line">'+l+"</span>";}).join("")+"</span>":"";
}
function inspectUnit(s,u){
  var sideIdx=s===G.sides[0]?0:1;
  var extra="Now: <b>"+E.atkOf(s,u)+" ATK</b> ("+partsText(atkParts(s,u))+") · <b>"
    +E.curHp(s,u)+"/"+E.maxHp(s,u)+" HP</b>"+(u.isCommander?" (Commander life)":" ("+partsText(hpParts(s,u))+" max)")
    +(u.shield?" · 🛡"+u.shield+" Shield":"")
    +(u.tool?"<br>⚒ Tool: <b>"+esc(u.tool.name)+"</b> — "+esc(u.tool.ability):"")
    +inspectFxLines(s,u,sideIdx);
  showInspect(u.card,extra);
}
function inspectFromEl(el){
  if(!G||!el)return false;
  var you=G.sides[0];
  if(el.dataset.uid){var side=G.sides[+el.dataset.side];
    var u=E.allUnits(side).find(function(x){return x.uid===+el.dataset.uid;});
    if(u){inspectUnit(side,u);return true;}}
  if(el.dataset.hand){var h=you.hand.find(function(x){return x.uid===+el.dataset.hand;});
    if(h){showInspect(h.card,"In your hand."+inspectCardFx(h.card));return true;}}
  if(el.dataset.anc!=null&&el.dataset.side!=null){var sd=G.sides[+el.dataset.side];
    var a=sd.ancestors[+el.dataset.anc];
    if(a){showInspect(a.card,(a.used?"Ancestor spent / in play.":"Command Zone — 8 Core to bring in.")+inspectCardFx(a.card));return true;}}
  if(el.dataset.fallen){var f=you.discard.find(function(x){return x.uid===+el.dataset.fallen;});
    if(f){showInspect(f.card,"Fallen — redeploy for "+(f.card.cost+1)+" Core."+inspectCardFx(f.card));return true;}}
  return false;
}
var pickYou=0,pickCpu=1;
function buildPickers(){
  [["pick-you",function(i){pickYou=i;}],["pick-cpu",function(i){pickCpu=i;}]].forEach(function(pair){
    var el=$(pair[0]); el.innerHTML="";
    FACTIONS.forEach(function(f,i){
      if(i===0||(f.alt&&!FACTIONS[i-1].alt)){
        var lab=document.createElement("span");lab.className="deck-group-label";
        lab.textContent=f.alt?"✦ Alt Decks — Fluxana style, same cards":"Original Decks";
        el.appendChild(lab);
      }
      var b=document.createElement("button");b.className="faction-btn pick-btn"+(f.alt?" alt-btn":"");
      b.style.setProperty("--dot",f.accent);
      b.innerHTML='<span class="dot"></span>'+esc(f.name);
      b.setAttribute("aria-pressed",String((pair[0]==="pick-you"?pickYou:pickCpu)===i));
      b.addEventListener("click",function(){pair[1](i);buildPickers();});
      el.appendChild(b);
    });
  });
  var diffEl=$("pick-difficulty"); diffEl.innerHTML="";
  [["hard","🔥 Hard — guards its Commander"],["normal","Normal — original CPU"]].forEach(function(pair){
    var b=document.createElement("button");b.className="faction-btn pick-btn";b.style.setProperty("--dot","#ff5c8a");
    b.textContent=pair[1];
    b.setAttribute("aria-pressed",String(pickDifficulty===pair[0]));
    b.addEventListener("click",function(){pickDifficulty=pair[0];buildPickers();});
    diffEl.appendChild(b);
  });
  $("difficulty-note").textContent=pickDifficulty==="hard"
    ?"Hard: keeps a protector in its Commander column, reserves Core to Core Break your attacks, kills units that can reach its Commander, and plays its best-value line. Same rules, no peeking at your hand."
    :"Normal: the original CPU — attacks greedily and often leaves its Commander exposed.";
  $("pick-summary").textContent="You: "+FACTIONS[pickYou].name+"  vs  CPU: "+FACTIONS[pickCpu].name
    +(pickYou===pickCpu?" (mirror match)":FACTIONS[pickYou].id===FACTIONS[pickCpu].id?" (same faction — Alt vs Original)":"")
    +" · "+(pickDifficulty==="hard"?"Hard":"Normal")+" CPU";
}
function showView(battle){
  document.body.classList.toggle("battle-mode",battle);
  $("tab-browse").setAttribute("aria-pressed",String(!battle));
  $("tab-battle").setAttribute("aria-pressed",String(battle));
  if(battle&&!G)buildPickers();
}
/* ---------- identifiers / readiness ---------- */
var CLASS_STYLE={
  Vanguard:{name:"Cleave Guard",desc:"Front Line wall. GUARD units must be attacked first by melee; CLEAVE splashes the Front neighbours."},
  Bruiser:{name:"Crush",desc:"Overflow damage past a Front target crushes the Warrior directly behind it."},
  Duelist:{name:"Dive",desc:"Dives over the Front Line to hit the Back Line; pierces Shield."},
  Rider:{name:"Charge",desc:"Charges into the Back Line the turn it deploys (Rank 2 charges every turn) for bonus damage."},
  Marksman:{name:"Volley",desc:"Volleys over the Front Line into its column or an adjacent column; splash/pierce where printed."},
  Artificer:{name:"Deploy",desc:"Smith engine: ramps Core, discounts Tools, and powers your Faction deploys."},
  Oracle:{name:"Channel",desc:"Channels faction power for 2 Core instead of attacking (Rank 1: every other turn)."},
  Tactician:{name:"Command",desc:"Commander brain: marks, buffs and directs the line from the Back."}
};
function styleOf(u){return CLASS_STYLE[u.cls]||{name:"Strike",desc:"Attacks for its ATK."};}
function attackReason(you,u){
  if(G.phase!=="main"||G.turnSide!==0)return "not your turn";
  if(u.frozen)return "frozen";
  if(u.acted)return "already acted this turn";
  if(G.round===1)return "no attacks on Turn 1";
  if(u.deployedTurn===G.round*2&&u.cls!=="Rider")return "just deployed — attacks next turn";
  if(you.core<1)return "needs 1 Core";
  if(!E.legalTargets(G,you,u).length)return "no legal target";
  return null;
}
function channelReason(you,u){
  if(u.cls!=="Oracle")return null;
  if(G.phase!=="main"||G.turnSide!==0)return "not your turn";
  if(u.acted)return "already acted this turn";
  if(G.round===1)return "Channel from Round 2";
  if(u.card.type==="Rank 1"&&u.channelCooldown>0)return "on cooldown — "+u.channelCooldown+" turn"+(u.channelCooldown===1?"":"s")+" left";
  if(you.core<2)return "needs 2 Core";
  return null;
}
function rankUpInHand(you,u){
  return you.hand.find(function(h){return h.card.type==="Rank 2"&&E.baseName(h.card)===u.base;})||null;
}
function ancestorFor(you,u){
  var i=you.ancestors.findIndex(function(a){return !a.used&&E.baseName(a.card)===u.base;});
  return i>=0?{anc:you.ancestors[i],idx:i}:null;
}
function unitReady(you,u){
  if(G.phase!=="main"||G.turnSide!==0||busy)return false;
  if(!attackReason(you,u))return true;
  if(u.cls==="Oracle"&&!channelReason(you,u))return true;
  var ru=rankUpInHand(you,u);
  if(ru&&E.canAfford(you,ru.card)&&u.deployedTurn!==G.round*2)return true;
  return false;
}
/* ---------- active / passive / status effect indication ----------
   ⚡ ACTIVE (gold, pulsing) = ready to use now, or a reactive effect armed
   ◈ PASSIVE (teal, steady) = always on while in play
   STATUS (red/purple) = a condition on the unit right now, with its stack */
function parseLegacyProtocol(card){
  var a=card.ability||"",out=[];
  var leg=a.match(/LEGACY\s*([^:]*):\s*([^]*?)(?=PROTOCOL|CORE BREAK|GUARD|COMMAND ZONE|$)/);
  var pro=a.match(/PROTOCOL\s*([^:]*):\s*([^]*?)(?=CORE BREAK|GUARD|COMMAND ZONE|$)/);
  if(leg)out.push({which:"LEGACY",name:(leg[1]||"").trim(),text:leg[2].trim()});
  if(pro)out.push({which:"PROTOCOL",name:(pro[1]||"").trim(),text:pro[2].trim()});
  return out;
}
function classifyCardFx(card){
  var a=card.ability||"",active=[],passive=[];
  function act(icon,label,desc){active.push({kind:"active",icon:icon,label:label,desc:desc});}
  function pas(icon,label,desc){passive.push({kind:"passive",icon:icon,label:label,desc:desc});}
  parseLegacyProtocol(card).forEach(function(lp){
    if(lp.which==="LEGACY")pas("◈","LEGACY"+(lp.name?" · "+lp.name:""),
      "Always-on Commander/Ancestor ability (fires by itself): "+lp.text);
    else act("⚡","PROTOCOL"+(lp.name?" · "+lp.name:""),
      "Triggered Commander/Ancestor ability — fires automatically when its moment comes: "+lp.text);
  });
  if(card.type==="Faction"){
    pas("◈","+1 CORE / TURN","Passive while in play: +1 Core every turn (Core per turn = Faction in play, max 10). Deploy 1 Faction per turn.");
    return {active:active,passive:passive};
  }
  if(card.type==="Tool"){
    var tb=E.toolBuff(card);
    pas("⚒","TOOL"+(tb.atk||tb.hp?" +"+tb.atk+"/+"+tb.hp:""),
      "Passive while equipped: "+a);
    if(tb.battery)act("⚡","SURVIVE LETHAL","Reactive: survives lethal damage once at 1 HP, then the Battery is spent.");
    if(/Shield 1 each turn/.test(a))pas("🛡","SHIELD 1 / TURN","Passive: gains Shield 1 each turn.");
    return {active:active,passive:passive};
  }
  if(E.clsOf(card)==="Oracle"||/CHANNEL/.test(a))
    act("🌀","CHANNEL · 2◆","Active ability you choose in the unit popup (2 Core"+(card.type==="Rank 1"?", Rank 1 every other turn":" every turn")+"): "+channelDesc(card));
  var spend=a.match(/Spend\s+(\d+\s+)?(Tribute|Mana|Knots?|Momentum)/i);
  if(spend&&!/LEGACY/.test(a.slice(0,a.indexOf(spend[0]))))
    act("⚡","SPEND "+spend[2].toUpperCase(),"Active faction spend on this card: "+a);
  if(/Enters with Shield 1/.test(a))
    act("⚡","ON DEPLOY · SHIELD 1","Deploy trigger: enters play with Shield 1 already up.");
  if(/CORE BREAK/.test(a))
    act("⚡","CORE BREAK","Reactive: from the Front Line, negate a Back Line attack on the ally directly behind this card (1 reserved Core, once/turn), gain +1 Shield.");
  if(/CHARGE/.test(a)){
    if(card.type==="Rank 1")act("⚡","CHARGE · ON DEPLOY","On the turn it deploys it may attack the Back Line.");
    else pas("◈","CHARGE","Passive: may attack the Back Line every turn.");
  }
  if(/GUARD/.test(a))pas("◈","GUARD","Passive: melee attackers must target a Front Line Guard first.");
  if(/Back Line cannot be targeted/.test(a))pas("◈","BACK PROTECTED","Passive aura: your Back Line cannot be targeted while this stands.");
  if(/Formation/.test(a)&&card.type!=="Commander")pas("◈","FORMATION","Passive: full Roman columns (Front + Back) gain +1/+1 (+2/+2 with Ancestor/Imperator).");
  if(/Radiance|attackers are Blinded|attacking .* Blinded|enemies Blinded/.test(a))pas("◈","RADIANCE","Passive aura: enemies attacking into this side are Blinded (−ATK).");
  if(/DEPLOY:/.test(a))pas("◈","DEPLOY ENGINE","Passive engine while in play: "+a);
  if(/PIERCE/.test(a))pas("◈","PIERCE","Passive: attacks ignore Shield.");
  if(/DIVE/.test(a))pas("◈","DIVE","Passive: may attack the Back Line"+(card.type==="Rank 1"?" once":" every turn")+".");
  if(/VOLLEY/.test(a))pas("◈","VOLLEY","Passive: may target any Line over the Front Line, in its column or an adjacent column.");
  if(/CLEAVE/.test(a))pas("◈","CLEAVE","Passive: Front Line attacks splash the neighbours.");
  if(/CRUSH|overflow/.test(a))pas("◈","CRUSH","Passive: overflow damage past a Front target hits the Warrior behind.");
  if(/EXECUTE/.test(a))pas("◈","EXECUTE","Passive: +2 damage vs marked/Burning/half-HP targets.");
  if(/OVERWATCH/.test(a))pas("◈","OVERWATCH","Reactive passive: shoots the first enemy that changes Lines for 1.");
  if(/Rebirth/.test(a)&&card.type!=="Commander")pas("◈","REBIRTH","Passive: Egyptian Rebirth can return this ally when knocked out.");
  if(/Intercept/.test(a)&&!parseLegacyProtocol(card).length)
    act("⚡","INTERCEPT","Reactive: blocks damage to an ally once per turn.");
  return {active:active,passive:passive};
}
function cardPills(card){
  var fx=classifyCardFx(card),all=fx.active.concat(fx.passive).slice(0,4);
  return all.map(function(f){
    return '<span class="fx-pill fx-'+f.kind+'" data-fx-title="'+esc(f.icon+" "+f.label)+'" data-fx-desc="'+esc(f.desc)
      +'" title="'+esc(f.desc)+'">'+esc(f.icon+" "+f.label)+"</span>";
  }).join("");
}
function shortFxLabel(f){
  var l=f.label.replace(/ · .*/,"").trim();
  var map={"CHANNEL":"CHAN.","FORMATION":"FORM","+1 CORE / TURN":"+CORE","CORE BREAK":"BREAK",
    "DEPLOY ENGINE":"DEPLOY","RADIANCE":"RAD.","REBIRTH":"REB.","OVERWATCH":"OVER.",
    "EXECUTE":"EXEC.","BACK PROTECTED":"BACK ✓","ON DEPLOY":"DEPLOY","SURVIVE LETHAL":"SURVIVE"};
  if(/^TOOL /.test(l))return l.replace("TOOL ","");
  return map[l]||l;
}
function handFxPills(card){
  var fx=classifyCardFx(card),picks=[];
  if(fx.active.length)picks.push(fx.active[0]);
  if(fx.passive.length)picks.push(fx.passive[0]);
  if(!picks.length&&card.type!=="Faction")
    picks.push({kind:"passive",icon:"◈",label:"PASSIVE",desc:"No active ability; its printed stats and class style do the work."});
  return '<span class="hand-fx">'+picks.slice(0,2).map(function(f){
    return '<span class="fx-pill fx-'+f.kind+'" data-fx-title="'+esc(f.icon+" "+f.label)+'" data-fx-desc="'+esc(f.desc)
      +'" title="'+esc(f.desc)+'">'+esc(f.icon+" "+shortFxLabel(f))+"</span>";
  }).join("")+"</span>";
}
function ancFxPill(card,used,can){
  var fx=classifyCardFx(card),label,kind,desc;
  var hasLegacy=fx.passive.some(function(f){return /LEGACY/.test(f.label);});
  var hasProtocol=fx.active.some(function(f){return /PROTOCOL/.test(f.label);});
  var hasChannel=fx.active.some(function(f){return /CHANNEL/.test(f.label);});
  if(hasLegacy&&hasProtocol){label="◈ LEGACY ⚡ PROTOCOL";kind=can?"active":"passive";
    desc="◈ LEGACY is passive/always-on; ⚡ PROTOCOL is triggered automatically. Tap the Ancestor for both in full.";}
  else if(hasChannel){label="⚡ CHANNEL · ACTIVE";kind=can?"active":"passive";
    desc="Active ability once in play: Channel for 2 Core every turn. "+channelDesc(card);}
  else if(fx.active.length){label="⚡ "+shortFxLabel(fx.active[0]);kind=can?"active":"passive";desc=fx.active[0].desc;}
  else{label="◈ PASSIVE";kind="passive";desc="Always-on effects while in play.";}
  if(used){kind="used";label+=" · IN PLAY";}
  else if(can)label+=" · READY";
  return '<span class="fx-pill anc-fx fx-'+kind+'" data-fx-title="'+esc(label)+'" data-fx-desc="'+esc(desc)
    +'" title="'+esc(desc)+'">'+esc(label)+"</span>";
}
function atkParts(s,u){
  var parts=[{label:"printed",v:u.card.atk}],tb=u.tool?E.toolBuff(u.tool):null,fb=E.formationBonus(s,u);
  if(tb&&tb.atk)parts.push({label:"Tool",v:tb.atk});
  if(fb.atk)parts.push({label:"Formation",v:fb.atk});
  if(s.faction.id==="roman"&&u.cls==="Marksman"){var p=E.unitPos(s,u);if(p&&s.front[p.col])parts.push({label:"Formation shot",v:1});}
  if(u.tempAtk)parts.push({label:"this turn",v:u.tempAtk});
  if(u.extraAtk)parts.push({label:"buff",v:u.extraAtk});
  if(u.blind)parts.push({label:"Blind",v:-u.blind});
  if(u.curse)parts.push({label:"Curse",v:-u.curse});
  return parts;
}
function hpParts(s,u){
  if(u.isCommander)return [{label:"life",v:s.maxLife}];
  var parts=[{label:"printed",v:u.card.hp}],tb=u.tool?E.toolBuff(u.tool):null,fb=E.formationBonus(s,u);
  if(tb&&tb.hp)parts.push({label:"Tool",v:tb.hp});
  if(fb.hp)parts.push({label:"Formation",v:fb.hp});
  if(s.faction.id==="onna-musha"&&u.base==="Banner Spearwoman")parts.push({label:"Crane Commander",v:1});
  var p=E.unitPos(s,u);
  if(s.faction.id==="roman"&&u.base==="Legionary"&&p&&s.back[p.col])parts.push({label:"ally behind",v:1});
  if(s.faction.id==="inca"&&u.base==="Terrace Guard"&&p&&s.back[p.col])parts.push({label:"High Ground",v:1});
  return parts;
}
function partsText(parts){
  return parts.map(function(p,i){
    if(i===0)return p.v+" "+p.label;
    return '<span class="'+(p.v>=0?"up":"down")+'">'+(p.v>=0?"+":"−")+Math.abs(p.v)+" "+esc(p.label)+"</span>";
  }).join(" ");
}
function modPillsHTML(s,u){
  var atkMod=E.atkOf(s,u)-u.card.atk;
  var hpMod=u.isCommander?0:E.maxHp(s,u)-u.card.hp;
  var out="";
  if(atkMod)out+='<span class="mod-pill atk-mod '+(atkMod>0?"up":"down")+'" data-fx-title="ATK '+(atkMod>0?"+":"−")+Math.abs(atkMod)+' vs printed" data-fx-desc="'
    +esc("ATK breakdown: "+atkParts(s,u).map(function(p){return (p.v>=0?"+":"−")+Math.abs(p.v)+" "+p.label;}).join(", ")+" = "+E.atkOf(s,u)+" ATK.")
    +'" title="ATK modifier vs printed card">'+(atkMod>0?"+":"−")+Math.abs(atkMod)+"</span>";
  if(hpMod)out+='<span class="mod-pill hp-mod '+(hpMod>0?"up":"down")+'" data-fx-title="Max HP '+(hpMod>0?"+":"−")+Math.abs(hpMod)+' vs printed" data-fx-desc="'
    +esc("Max HP breakdown: "+hpParts(s,u).map(function(p){return (p.v>=0?"+":"−")+Math.abs(p.v)+" "+p.label;}).join(", ")+" = "+E.maxHp(s,u)+" max HP.")
    +'" title="Max HP modifier vs printed card">'+(hpMod>0?"+":"−")+Math.abs(hpMod)+"</span>";
  return out;
}
function spendReadyFor(s,u,sideIdx){
  if(!G||G.phase!=="main"||G.turnSide!==sideIdx)return null;
  var id=s.faction.id;
  if(u.isCommander&&(id==="mexica"||id==="maori")&&s.resource>=2&&!u.acted)
    return "Spend 2 "+E.RES_NAME[id]+": Commander +2 ATK this turn.";
  if(id==="mexica"&&u.base==="Obsidian Archer"&&s.resource>=1&&!u.acted)
    return "Spend 1 Tribute: Obsidian Archer +2 ATK this shot.";
  if(id==="maori"&&u.base==="Patu Duelist"&&s.resource>=1&&!u.acted)
    return "Spend 1 Mana: Patu Duelist +1 ATK this turn.";
  if(id==="maori"&&u.base==="Waka Archer"&&s.resource>=2&&u.acted)
    return "Spend 2 Mana: Waka Archer volleys again at −1 ATK.";
  if(id==="inca"&&!u.isCommander&&s.resource>=2&&u.damage>0)
    return "Spend 2 Knots: heal this ally 2.";
  if(id==="inca"&&s.resource>=1&&!u.acted&&E.allUnits(s).some(function(x){return x.base==="Slinger"||/Child of Sun/.test(x.card.name);}))
    return "Spend 1 Knot: this ally +1 ATK this turn.";
  if(id==="mongol"&&s.resource>=1&&u.acted)
    return "Spend 1 Momentum: this ally attacks again.";
  return null;
}
function unitFxList(s,u,sideIdx){
  var out=[],a=u.card.ability||"",pos=E.unitPos(s,u);
  function add(prio,kind,icon,label,desc,extra){
    out.push({prio:prio,kind:kind,icon:icon,label:label,desc:desc,extra:extra||""});
  }
  /* STATUS on the unit now */
  if(u.burning)add(10,"status","🔥","BURN 1/turn","Status — Burning: ticks 1 damage through Shield at the start of its owner's turn, every turn until cleansed or Rank Up.");
  if(u.marked)add(11,"status mark","◎","MARKED +"+(s.opp.faction.id==="onna-musha"?2:1),
    "Status — Marked: takes +"+(s.opp.faction.id==="onna-musha"?2:1)+" bonus damage from hits until cleansed or Rank Up.","mark");
  if(u.blind)add(12,"status blind","🌫","BLIND −"+u.blind+" ATK","Status — Blinded: −"+u.blind+" ATK until the end of its owner's turn.","blind");
  if(u.curse)add(13,"status curse","☠","CURSE −"+u.curse+" ATK","Status — Cursed: −"+u.curse+" ATK until the end of its owner's turn.","curse");
  if(u.frozen)add(14,"used","❄","FROZEN","Status — Frozen: cannot attack until the end of its owner's turn.");
  if(u._rooted)add(15,"used","⛓","ROOTED","Status — Rooted: cannot change Lines until the end of its owner's turn.");
  /* ACTIVE ready / reactive armed */
  if(u.cls==="Oracle"){
    if(G&&G.turnSide===sideIdx&&E.channelReady(G,s,u))
      add(20,"active","⚡","CHANNEL ✓","Active — Channel is ready: tap this Oracle and choose Channel (2 Core). "+channelDesc(u.card));
    else if(u.card.type==="Rank 1"&&u.channelCooldown>0)
      add(60,"used","🌀","CHANNEL "+u.channelCooldown,"Active ability cooling down: Channel returns in "+u.channelCooldown+" turn"+(u.channelCooldown===1?"":"s")+" (Rank 1 Oracles channel every other turn).");
    else
      add(72,"passive","🌀","CHANNEL 2◆","Active ability (not ready this moment — needs its owner's turn and 2 Core): "+channelDesc(u.card));
  }
  if(s.faction.id==="onna-musha"&&(u.isCommander||u.card.type==="Ancestor")){
    var prevent=E.allUnits(s).some(function(x){return /Ascendant|Thousand Crane Wall/.test(x.card.name);})?4:3;
    if(!s.interceptUsed)add(21,"active","⚡","INTERCEPT ✓","Reactive PROTOCOL — Intercept drone is armed: automatically blocks "+prevent+" damage to an ally (hit of 3+), once per turn.");
    else add(61,"used","⚡","INTERCEPT ✕","Reactive PROTOCOL — Intercept already fired this turn; it re-arms next turn.");
  }
  parseLegacyProtocol(u.card).forEach(function(lp){
    if(lp.which==="LEGACY")
      add(33,"passive","◈","LEGACY",
        "Passive — LEGACY is always on and fires by itself: "+lp.text);
    else if(!(s.faction.id==="onna-musha"&&/Intercept/.test(lp.name+" "+lp.text)))
      add(25,"active","⚡","PROTOCOL",
        "Triggered — PROTOCOL fires automatically when its moment comes: "+lp.text);
  });
  if(pos&&E.hasCoreBreak(s,u)){
    var free=u.card.type==="Ancestor"&&!u._freeBreakUsed,behind=s.back[pos.col];
    if(u.breakUsed)add(62,"used","🛡","BREAK USED","Reactive — Core Break already fired this turn; it re-arms next turn.");
    else if(behind&&(free||s.core>=1))add(22,"active","⚡","CORE BREAK ✓",
      "Reactive — armed: if "+behind.card.name+" behind it is attacked, this can Core Break ("+(free?"free, Ancestor once/turn":"1 reserved Core")+") to negate the attack and gain +1 Shield.");
    else if(behind)add(63,"used","🛡","BREAK · 0◆","Reactive — Core Break needs 1 reserved Core; this side has none left, so the ally behind is exposed.");
    else add(73,"passive","🛡","CORE BREAK","Reactive — can negate a Back Line attack on the ally directly behind it (1 reserved Core, once/turn). Nothing is behind it right now.");
  }
  var spend=spendReadyFor(s,u,sideIdx);
  if(spend)add(23,"active","⚡","SPEND ✓","Active faction spend available on this unit now: "+spend+" Tap the unit to use it.");
  if(sideIdx===0&&G&&G.phase==="main"&&G.turnSide===0&&!busy){
    var ru=rankUpInHand(s,u),anc=ancestorFor(s,u);
    if(ru&&E.canAfford(s,ru.card)&&u.deployedTurn!==G.round*2)
      add(24,"active","⬆","RANK UP ✓","Active — Rank Up to "+ru.card.name+" is in hand and affordable ("+ru.card.cost+" Core). Tap this unit to evolve.");
    else if(anc&&E.canAfford(s,anc.anc.card)&&u.deployedTurn!==G.round*2)
      add(24,"active","★","ANCESTOR ✓","Active — the 8-Core Ancestor "+anc.anc.card.name+" can Rank Up on this vessel now.");
  }
  /* PASSIVE always-on */
  if(u.shield)add(30,"passive","🛡","SHIELD "+u.shield,"Passive protection — Shield absorbs "+u.shield+" damage before HP. Pierce ignores it; Burning ticks through it.");
  var fb=E.formationBonus(s,u);
  if(fb.atk||fb.hp)add(31,"passive","◈","FORM +"+fb.atk+"/+"+fb.hp,"Passive — Roman Formation: full column grants +"+fb.atk+"/+"+fb.hp+" while Front and Back both stand.");
  if(/GUARD/.test(a))add(32,"passive","◈","GUARD","Passive — melee attackers must target a Front Line Guard first.");
  if(/Back Line cannot be targeted/.test(a))add(33,"passive","◈","BACK ✓","Passive aura — this side's Back Line cannot be targeted while this stands.");
  if(/Radiance|attackers are Blinded|attacking .* Blinded|enemies Blinded/.test(a))
    add(34,"passive","◈","RADIANCE","Passive aura — enemies attacking into this side are Blinded (−ATK).");
  if(u.tool){
    var tb=E.toolBuff(u.tool);
    add(35,"passive","⚒","TOOL"+(tb.atk||tb.hp?" +"+tb.atk+"/+"+tb.hp:""),
      "Passive while equipped — "+u.tool.name+": "+u.tool.ability+(u.toolUsed?" (Battery spent.)":""));
  }
  if(u.tempAtk>0)add(36,"buff","⚔","+"+u.tempAtk+" ATK","Buff — +"+u.tempAtk+" ATK this turn only (Core Attack / faction spend / Channel).");
  if(u.tempAtk<0)add(36,"status","⚔","−"+Math.abs(u.tempAtk)+" ATK turn","Debuff — "+u.tempAtk+" ATK this turn only.");
  if(u.extraAtk)add(37,"buff","⚔",(u.extraAtk>0?"+":"−")+Math.abs(u.extraAtk)+" ATK","Buff — "+(u.extraAtk>0?"+":"")+u.extraAtk+" ATK from effects.");
  if(!u.isCommander&&u.damage>0)add(38,"status","💥","−"+u.damage+" HP","Damage counters: "+u.damage+" damage taken ("+E.curHp(s,u)+"/"+E.maxHp(s,u)+" HP).");
  if(u.acted&&G&&G.turnSide===sideIdx&&G.phase==="main")
    add(64,"used","✓","ACTED","Already attacked/channeled this turn.");
  /* class traits (popup / overflow) */
  if(/PIERCE/.test(a))add(74,"passive","◈","PIERCE","Passive — attacks ignore Shield.");
  if(u.cls==="Duelist"){
    if(u.card.type==="Rank 1"&&u.diveUsed&&!(u.tool&&/DIVE/.test(u.tool.ability)))
      add(75,"used","◈","DIVE USED","Passive trait spent: Rank 1 Dive to the Back Line was already used.");
    else add(75,"passive","◈","DIVE","Passive — may attack the Back Line"+(u.card.type==="Rank 1"?" once":" every turn")+"; pierces Shield.");
  }
  if(/VOLLEY/.test(a))add(76,"passive","◈","VOLLEY","Passive — may target any Line over the Front Line, in its column or an adjacent column.");
  if(/CHARGE/.test(a))add(77,"passive","◈","CHARGE","Passive — charges into the Back Line"+(u.card.type==="Rank 1"?" on its deploy turn":" every turn")+".");
  if(/CLEAVE/.test(a))add(78,"passive","◈","CLEAVE","Passive — Front Line attacks splash the neighbours.");
  if(u.cls==="Bruiser")add(79,"passive","◈","CRUSH","Passive — overflow damage past a Front target hits the Warrior behind.");
  if(/EXECUTE/.test(a))add(80,"passive","◈","EXECUTE","Passive — +2 damage vs marked/Burning/half-HP targets.");
  if(/OVERWATCH/.test(a))add(81,"passive","◈","OVERWATCH","Reactive passive — shoots the first enemy that changes Lines for 1.");
  if(/DEPLOY:/.test(a))add(82,"passive","◈","DEPLOY","Passive engine while in play: "+a);
  out.sort(function(x,y){return x.prio-y.prio;});
  return out;
}
function fxBadgeHTML(f){
  return '<span class="bdg fx-'+f.kind+'" data-fx-title="'+esc(f.icon+" "+f.label)+'" data-fx-desc="'+esc(f.desc)
    +'" title="'+esc(f.desc)+'">'+esc(f.icon+" "+f.label)+"</span>";
}
function statusBadges(s,u,sideIdx){
  var list=unitFxList(s,u,sideIdx),cap=4,shown=list.slice(0,cap),rest=list.slice(cap);
  var b=shown.map(fxBadgeHTML).join("");
  if(rest.length)b+='<span class="bdg fx-more" data-fx-title="+'+rest.length+' more effects on '+esc(u.card.name)
    +'" data-fx-desc="'+esc(rest.map(function(f){return f.icon+" "+f.label+" — "+f.desc;}).join(" "))
    +'" title="More effects — tap">+'+rest.length+" FX</span>";
  return b;
}
function fxSummaryText(s,u,sideIdx){
  var list=unitFxList(s,u,sideIdx);
  return list.length?". Effects: "+list.map(function(f){return f.icon+" "+f.label;}).join(", "):"";
}
function unitHTML(s,u,sideIdx){
  var hp=E.curHp(s,u),mx=E.maxHp(s,u),pct=Math.max(0,Math.min(100,hp/mx*100));
  var selCls=sel&&sel.kind==="unit"&&sel.unit===u?" selected":"";
  var tgtCls=sel&&sel.step===2&&sel.targets&&sel.targets.indexOf(u)>=0?" targetable":"";
  var ready=sideIdx===0&&unitReady(s,u);
  var chip=u.isCommander?'<span class="rank-chip gold">👑 Commander</span>'
    :u.card.type==="Ancestor"?'<span class="rank-chip gold">★ Ancestor</span>'
    :'<span class="rank-chip">'+(u.card.type==="Rank 2"?"R2":"R1")+" · "+esc(u.cls)+"</span>";
  var animCls="";
  if(animIncoming[u.uid]&&animIncoming[u.uid]>Date.now())animCls+=" anim-incoming";
  var acs=animClassUntil[u.uid];
  if(acs)Object.keys(acs).forEach(function(c){if(acs[c]>Date.now())animCls+=" "+c;});
  return '<button class="unit'+selCls+tgtCls+(u.isCommander?" commander":"")+(u.card.type==="Ancestor"?" ancestor-unit":"")
    +(ready?" ready":"")+(u.acted&&G.turnSide===sideIdx&&G.phase==="main"?" acted":"")+(flashUid===u.uid?" evolved":"")+animCls
    +'" data-side="'+sideIdx+'" data-uid="'+u.uid+'" aria-label="'+esc(u.card.name)+", "+E.atkOf(s,u)+" ATK, "+hp+" of "+mx+" HP"+fxSummaryText(s,u,sideIdx)+'" title="'+esc(u.card.name+" — "+u.card.ability)+'">'
    +'<img class="art" src="'+u.card.img+'" alt="">'+chip
    +(u.card.alt?'<span class="alt-badge" title="Alt deck card — Fluxana-style art">✦ ALT</span>':"")
    +(ready?'<span class="ready-badge" title="Ability ready — tap">✦</span>':"")
    +'<span class="badges">'+statusBadges(s,u,sideIdx)+"</span>"+modPillsHTML(s,u)
    +(u.tool?'<span class="tool-badge" title="Tool: '+esc(u.tool.name)+'"><img src="'+u.tool.thumb+'" alt=""></span>':"")
    +'<span class="unit-foot"><span class="orb atk" title="ATK">'+E.atkOf(s,u)+'</span>'
    +'<span class="unit-id"><span class="uname">'+esc(u.card.name)+'</span><span class="ucls">'
    +(u.isCommander?"Life = HP":esc(u.cls)+" · "+styleOf(u).name)+"</span></span>"
    +'<span class="orb hp'+(hp<=mx/3?" low":"")+'" title="HP">'+hp+"</span></span>"
    +'<span class="hpbar'+(hp<=mx/3?" low":"")+'" style="width:'+pct+'%"></span></button>';
}
function slotHTML(s,line,col,sideIdx){
  var u=s[line][col];
  if(u)return unitHTML(s,u,sideIdx);
  var ok=sel&&sel.step===2&&sel.slots&&sideIdx===0&&sel.slots.some(function(x){return x.line===line&&x.col===col;});
  var label=ok?(sel.action&&sel.action.id==="move"?"＋ Move here":"＋ Deploy here"):(line+" "+(col+1));
  return '<button class="slot empty'+(ok?" targetable":"")+'" data-slot="'+line+":"+col+'" data-side="'+sideIdx+'" '+(ok?"":"disabled")+">"
    +"<span>"+label+"</span></button>";
}
function factionSpendReady(s,sideIdx){
  if(!G||G.phase!=="main"||G.turnSide!==sideIdx)return false;
  var id=s.faction.id;
  if((id==="mexica"||id==="maori")&&s.resource>=2&&!s.commander.acted)return true;
  if(id==="inca"&&s.resource>=2)return true;
  if(id==="mongol"&&s.resource>=1&&E.allUnits(s).some(function(u){return u.acted;}))return true;
  return E.allUnits(s).some(function(u){return !!spendReadyFor(s,u,sideIdx);});
}
function sideBar(s,sideIdx){
  var ui=FACTION_UI[s.faction.id];
  var diff=sideIdx===1&&G?' · '+(s.aiLevel==="normal"?"Normal":"🔥 Hard")+" CPU":"";
  var pips="●".repeat(Math.max(0,Math.min(10,s.core)))+"○".repeat(Math.max(0,Math.min(10,s.factionInPlay)-s.core));
  var spend=factionSpendReady(s,sideIdx);
  var intercept=s.faction.id==="onna-musha"&&!s.interceptUsed;
  var fxTag=spend?'<span class="fx-tag fx-active" data-fx-title="⚡ ACTIVE — faction spend ready" data-fx-desc="'
      +esc(ui.name+" spend is affordable now. Use the spend buttons above your hand, or tap the unit with the gold ⚡ SPEND READY badge.")+'">⚡ SPEND READY</span> '
    :intercept?'<span class="fx-tag fx-active" data-fx-title="⚡ PROTOCOL — Intercept ready" data-fx-desc="Intercept drone is armed: it automatically blocks damage to an ally once this turn.">⚡ INTERCEPT READY</span> '
    :'<span class="fx-tag fx-passive" data-fx-title="◈ PASSIVE — faction mechanic" data-fx-desc="'
      +esc(ui.name+" is always on: "+ui.desc)+'">◈ PASSIVE</span> ';
  return '<div class="side-bar" style="--dot:'+s.faction.accent+'"><span class="dot"></span><b>'+esc(s.label)+" "+esc(s.faction.name)+"</b>"+diff
    +' · ❤️ <b>'+Math.max(0,s.life)+"/"+s.maxLife+"</b>"
    +' · <span class="core-pips" title="Core">'+pips+'</span> <b>'+s.core+"</b> Core · 🏳 "+s.factionInPlay
    +' · <span title="Cards in hand">✋ '+s.hand.length+'</span> · <span title="Cards left in deck">🂠 '+s.deck.length+'</span>'
    +'<span class="faction-line" title="'+esc(commanderAbilityText(s))+'">'+fxTag+"<b>"+ui.icon+" "+ui.name+": "+esc(factionCounter(s))+"</b> — "+esc(ui.desc)
    +' <span class="cmd-ability">'+esc(commanderAbilityText(s))+"</span></span></div>";
}
function handPlayable(you,c){
  if(G.phase==="setup")
    return (c.type==="Faction"&&!you.setupFactionDone)||(c.type==="Rank 1"&&you.setupCount<2&&c.cost<=you.guardCore&&!E.nameOnBoard(you,c)&&E.deploySlots(you,c).length>0);
  if(G.phase!=="main"||G.turnSide!==0||busy)return false;
  if(c.type==="Faction")return you.factionDeployedThisTurn<1+(E.allUnits(you).some(function(u){return /extra Faction/.test(u.card.ability);})?1:0);
  if(c.type==="Rank 1")return E.canAfford(you,c)&&!E.nameOnBoard(you,c)&&E.deploySlots(you,c).length>0;
  if(c.type==="Rank 2"){var t=E.rankUpTarget(you,c);return E.canAfford(you,c)&&!!t&&t.deployedTurn!==G.round*2;}
  if(c.type==="Tool")return E.canAfford(you,c)&&E.allUnits(you).some(function(u){return E.toolLegal(you,c,u);});
  return false;
}
function handWhy(you,c){
  if(G.phase==="setup"){
    if(c.type==="Faction")return you.setupFactionDone?"Faction placed":"";
    if(c.type==="Rank 1"){if(you.setupCount>=2)return "2 protectors placed";if(c.cost>you.guardCore)return "needs "+c.cost+" Guard Core";if(E.nameOnBoard(you,c))return "already on table";if(!E.deploySlots(you,c).length)return "no open slot";}
    return "not yet";
  }
  if(G.phase!=="main"||G.turnSide!==0)return "";
  if(c.type==="Faction"&&you.factionDeployedThisTurn>=1)return "1 Faction/turn used";
  if(c.pips>you.factionInPlay)return "needs "+c.pips+" Faction in play";
  if(c.cost>you.core)return "needs "+c.cost+" Core";
  if(c.type==="Rank 1"&&E.nameOnBoard(you,c))return "already on table";
  if(c.type==="Rank 1"&&!E.deploySlots(you,c).length)return "no open slot";
  if(c.type==="Rank 2"){var t=E.rankUpTarget(you,c);if(!t)return "vessel not on table";if(t.deployedTurn===G.round*2)return "vessel just deployed";}
  if(c.type==="Tool"&&!E.allUnits(you).some(function(u){return E.toolLegal(you,c,u);}))return "no legal holder";
  return "";
}
function showDrawBanner(d){
  var el=$("draw-banner"); if(!el)return;
  var mine=d.label==="You";
  var title,sub;
  if(d.missed&&!d.names.length){
    title="⚠️ "+(mine?"You couldn't draw — deck empty!":"CPU couldn't draw — deck empty!");
    sub=(mine?"Your":"CPU")+" Commander takes "+d.missed+" damage · "+Math.max(0,d.life)+" life left";
  }else if(mine){
    title="🃏 You drew "+d.names.join(", ");
    sub="Hand "+d.hand+" · Deck "+d.deck+(d.missed?" · ⚠️ "+d.missed+" missed draw, Commander takes "+d.missed+" damage":"");
  }else{
    title="🃏 CPU drew "+d.names.length;
    sub="CPU hand "+d.hand+" · CPU deck "+d.deck;
  }
  el.className="show"+(mine?" mine":" cpu")+(d.missed?" danger":"");
  el.innerHTML=(mine&&d.thumbs.length?d.thumbs.map(function(t){return '<img src="'+t+'" alt="">';}).join(""):"")
    +'<span class="db-text"><b>'+esc(title)+'</b><small>'+esc(sub)+"</small></span>";
  el.setAttribute("aria-label",title+". "+sub);
  if(drawBannerTimer)clearTimeout(drawBannerTimer);
  drawBannerTimer=setTimeout(function(){el.className="";},3000);
}
/* ---------- deploy / movement animations ----------
   State changes apply instantly in the engine; this layer only watches the
   board diff between renders and plays a visual ghost/flight over it, so
   player and CPU actions animate identically and can never desync rules.
   Ghosts live in a fixed overlay, so a re-render mid-animation is harmless:
   the incoming unit stays hidden (animIncoming) until its ghost lands. */
function animReduced(){return window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;}
function animLayer(){
  var el=$("anim-layer");
  if(!el){el=document.createElement("div");el.id="anim-layer";el.setAttribute("aria-hidden","true");document.body.appendChild(el);}
  return el;
}
function clearAnims(){
  animGen++;animIncoming={};animClassUntil={};prevSnap=null;
  var el=$("anim-layer");if(el)el.innerHTML="";
}
function animSchedule(fn,delay){
  var gen=animGen;
  setTimeout(function(){if(gen===animGen)fn();},Math.max(0,delay||0));
}
function rectOf(el){
  if(!el)return null;
  var r=el.getBoundingClientRect();
  if(!r.width&&!r.height)return null;
  return {left:r.left,top:r.top,width:r.width,height:r.height};
}
function captureDom(){
  var dom={units:{},hand:{},fallen:{},anc:{},bars:[rectOf($("you-bar")),rectOf($("cpu-bar"))],
    handWrap:rectOf($("hand"))};
  var game=$("battle-game");if(!game)return dom;
  Array.prototype.forEach.call(game.querySelectorAll("[data-uid]"),function(el){dom.units[el.dataset.uid]=rectOf(el);});
  Array.prototype.forEach.call(game.querySelectorAll("[data-hand]"),function(el){dom.hand[el.dataset.hand]=rectOf(el);});
  Array.prototype.forEach.call(game.querySelectorAll("[data-fallen]"),function(el){dom.fallen[el.dataset.fallen]=rectOf(el);});
  Array.prototype.forEach.call(game.querySelectorAll("[data-anc]"),function(el){dom.anc[el.dataset.side+":"+el.dataset.anc]=rectOf(el);});
  return dom;
}
function snapshotState(){
  var snap={units:{},faction:[0,0],hand:[],fallen:[],anc:[],logTotal:G.logTotal,resource:[0,0],life:[0,0]};
  G.sides.forEach(function(s,sideIdx){
    snap.faction[sideIdx]=s.factionInPlay;
    snap.resource[sideIdx]=s.resource;
    snap.life[sideIdx]=s.life;
    ["front","back"].forEach(function(line){
      s[line].forEach(function(u,col){
        if(!u)return;
        snap.units[u.uid]={uid:u.uid,side:sideIdx,line:line,col:col,name:u.card.name,base:u.base,
          type:u.card.type,cls:u.cls,img:u.card.img,thumb:u.card.thumb,atk:E.atkOf(s,u),hp:E.curHp(s,u),
          shield:u.shield,tool:u.tool?u.tool.name:null,toolThumb:u.tool?u.tool.thumb:null,
          acted:u.acted,isCommander:u.isCommander,marked:u.marked,burning:u.burning,blind:u.blind,
          curse:u.curse,frozen:u.frozen,rooted:!!u._rooted,tempAtk:u.tempAtk,damage:u.damage};
      });
    });
    if(sideIdx===0){
      snap.hand=s.hand.map(function(h){return{uid:h.uid,name:h.card.name,type:h.card.type,thumb:h.card.thumb};});
      snap.fallen=s.discard.filter(function(h){return h.card.type==="Rank 1";})
        .map(function(h){return{uid:h.uid,name:h.card.name};});
    }
    s.ancestors.forEach(function(a,i){snap.anc.push({side:sideIdx,idx:i,name:a.card.name,used:a.used});});
  });
  return snap;
}
function unitEl(uid){return $("battle-game").querySelector('[data-uid="'+uid+'"]');}
function addAnimClass(uid,cls,ms){
  if(!animClassUntil[uid])animClassUntil[uid]={};
  animClassUntil[uid][cls]=Date.now()+ms;
  var el=unitEl(uid);if(el)el.classList.add(cls);
}
function hideIncoming(uid,delay,dur){
  animIncoming[uid]=Date.now()+delay+dur+160;
  var el=unitEl(uid);if(el)el.classList.add("anim-incoming");
}
function revealUnit(uid,cls){
  delete animIncoming[uid];
  var el=unitEl(uid);if(el)el.classList.remove("anim-incoming");
  if(cls)addAnimClass(uid,cls,cls==="ancestor-land"?760:560);
}
function ringAt(rect,kind,delay){
  if(!rect)return;
  animSchedule(function(){
    var ring=document.createElement("div");
    ring.className="anim-ring"+(kind?" "+kind:"");
    ring.style.left=rect.left+"px";ring.style.top=rect.top+"px";
    ring.style.width=rect.width+"px";ring.style.height=rect.height+"px";
    animLayer().appendChild(ring);
    if(ring.animate)ring.animate([
      {transform:"scale(.9)",opacity:1},{transform:"scale(1.07)",opacity:0}
    ],{duration:460,easing:"ease-out",fill:"both"}).onfinish=function(){ring.remove();};
    else setTimeout(function(){ring.remove();},460);
  },delay);
}
function floatAt(rect,text,delay){
  if(!rect)return;
  animSchedule(function(){
    var f=document.createElement("span");
    f.className="anim-float";f.textContent=text;
    f.style.left=(rect.left+rect.width/2)+"px";f.style.top=(rect.top+rect.height*0.3)+"px";
    animLayer().appendChild(f);
    if(f.animate)f.animate([
      {transform:"translate(-50%,10px) scale(.75)",opacity:0},
      {transform:"translate(-50%,0) scale(1.12)",opacity:1,offset:.22},
      {transform:"translate(-50%,-44px) scale(1)",opacity:0}
    ],{duration:900,easing:"ease-out",fill:"both"}).onfinish=function(){f.remove();};
    else setTimeout(function(){f.remove();},900);
  },delay);
}
function makeGhost(info){
  var g=document.createElement("div");
  g.className="anim-ghost"+(info.small?" small":"")+(info.ko?" ko":"");
  g.innerHTML='<img src="'+(info.img||info.thumb)+'" alt="">'
    +(info.chip?'<span class="ghost-chip">'+esc(info.chip)+"</span>":"")
    +(info.atk!=null?'<span class="orb atk">'+info.atk+'</span><span class="orb hp">'+info.hp+"</span>":"")
    +(info.name?'<span class="ghost-name">'+esc(info.name)+"</span>":"");
  return g;
}
function placeGhost(g,rect){
  g.style.left=rect.left+"px";g.style.top=rect.top+"px";
  g.style.width=rect.width+"px";g.style.height=rect.height+"px";
}
/* Fly a picture ghost from one rect into another (deploy / move / equip /
   faction / ancestor / redeploy). The real unit is revealed on landing. */
function flyGhost(info,from,to,opts){
  opts=opts||{};
  var dur=opts.dur||500,delay=opts.delay||0;
  if(!from||!to){if(opts.uid)revealUnit(opts.uid,opts.revealCls);return;}
  if(opts.uid)hideIncoming(opts.uid,delay,dur);
  animSchedule(function(){
    var g=makeGhost(info);placeGhost(g,to);animLayer().appendChild(g);
    var dx=(from.left+from.width/2)-(to.left+to.width/2);
    var dy=(from.top+from.height/2)-(to.top+to.height/2);
    var s=Math.max(.32,Math.min(1.12,from.width/Math.max(1,to.width)));
    if(opts.big)s=Math.min(s,.6);
    var start=opts.rise
      ?{transform:"translate(0px,34px) scale(.9)",opacity:0}
      :{transform:"translate("+dx+"px,"+dy+"px) scale("+s+") rotate(-4deg)",opacity:.94};
    var done=function(){
      g.remove();
      if(opts.uid)revealUnit(opts.uid,opts.revealCls||"land-flash");
      if(opts.ring!==false)ringAt(to,opts.ringKind,0);
      if(opts.burst)floatAt(to,opts.burst,0);
      if(opts.onLand)opts.onLand();
    };
    if(g.animate){
      var anim=g.animate([start,
        {transform:"translate("+(dx*.07)+"px,"+(dy*.07-6)+"px) scale("+(opts.big?1.1:1.045)+") rotate(1deg)",opacity:1,offset:.72},
        {transform:"translate(0px,0px) scale(1) rotate(0deg)",opacity:1}
      ],{duration:dur,easing:"cubic-bezier(.22,.9,.28,1)",fill:"both"});
      anim.onfinish=done;
    }else setTimeout(done,dur);
  },delay);
}
function koGhost(info,rect,delay,sacrifice){
  if(!rect)return;
  animSchedule(function(){
    var g=makeGhost(info);placeGhost(g,rect);animLayer().appendChild(g);
    floatAt(rect,sacrifice?"★":"💀 KO",60);
    if(g.animate)g.animate([
      {transform:"translate(0,0) scale(1)",opacity:1,filter:"brightness(2) saturate(1.4)"},
      {transform:"translate(-6px,2px) scale(1.02) rotate(-1.5deg)",opacity:1,filter:"brightness(1.2)",offset:.18},
      {transform:"translate(6px,6px) scale(.99) rotate(1.5deg)",opacity:.92,filter:"grayscale(.7) brightness(.8)",offset:.38},
      {transform:"translate(0,"+(sacrifice?10:38)+"px) scale(.93) rotate("+(sacrifice?0:-4)+"deg)",opacity:0,filter:"grayscale(1) brightness(.5) blur(2px)"}
    ],{duration:sacrifice?400:580,easing:"ease-in",fill:"both"}).onfinish=function(){g.remove();};
    else setTimeout(function(){g.remove();},580);
  },delay);
}
function rankUpGhost(oldInfo,rect,delay){
  if(!rect)return;
  animSchedule(function(){
    var g=makeGhost(oldInfo);placeGhost(g,rect);animLayer().appendChild(g);
    floatAt(rect,"⬆ RANK UP",120);
    if(g.animate)g.animate([
      {transform:"perspective(520px) rotateY(0deg) scale(1)",opacity:1,filter:"brightness(1.15)"},
      {transform:"perspective(520px) rotateY(88deg) scale(1.07)",opacity:.25,filter:"brightness(2.6) saturate(1.6)",offset:.55},
      {transform:"perspective(520px) rotateY(0deg) scale(1.12)",opacity:0,filter:"brightness(2.2)"}
    ],{duration:620,easing:"ease-in-out",fill:"both"}).onfinish=function(){g.remove();};
    else setTimeout(function(){g.remove();},620);
  },delay);
}
function lungeUnit(uid,fromRect,toRect,frac,dur){
  var el=unitEl(uid);
  if(!el||!fromRect||!toRect||!el.animate)return;
  var dx=(toRect.left+toRect.width/2)-(fromRect.left+fromRect.width/2);
  var dy=(toRect.top+toRect.height/2)-(fromRect.top+fromRect.height/2);
  var dist=Math.sqrt(dx*dx+dy*dy),cap=200;
  if(dist>cap){dx*=cap/dist;dy*=cap/dist;}
  el.style.zIndex="30";
  var anim=el.animate([
    {transform:"translate(0,0) scale(1)"},
    {transform:"translate("+(dx*frac)+"px,"+(dy*frac)+"px) scale(1.06)",offset:.42},
    {transform:"translate("+(dx*frac*.92)+"px,"+(dy*frac*.92)+"px) scale(1.04)",offset:.58},
    {transform:"translate(0,0) scale(1)"}
  ],{duration:dur||480,easing:"cubic-bezier(.25,.9,.3,1)"});
  anim.onfinish=function(){el.style.zIndex="";};
}
function snapUnitByName(snap,name,side){
  var found=null;
  Object.keys(snap.units).forEach(function(uid){
    var u=snap.units[uid];
    if(u.name===name&&(side==null||u.side===side))found=u;
  });
  return found;
}
/* Trigger flashes: when an effect fires, its name flashes on the unit it
   hit — cause visible on the table, not just in the log. Parsed from the
   new log lines plus the status/shield/buff diff between snapshots. */
function fxFlash(unitSnap,rect,text,kind,delay){
  /* Fixed overlay, not inside the unit: a re-render (draw phase, CPU step)
     must not wipe the flash before it can be read. Appended synchronously;
     stagger is a CSS animation delay. */
  var el=unitSnap?unitEl(unitSnap.uid):null;
  var r=rectOf(el)||rect;
  if(!r)return;
  var layer=animLayer();
  var existing=Array.prototype.filter.call(layer.querySelectorAll(".fx-flash"),function(x){
    return Math.abs(parseFloat(x.style.left)-r.left)<8;
  }).length;
  var f=document.createElement("span");
  f.className="fx-flash fx-"+(kind||"passive");
  f.textContent=text;
  f.style.position="fixed";f.style.left=(r.left+4)+"px";f.style.width=(r.width-8)+"px";
  f.style.top=(r.top+r.height*0.34+existing*30)+"px";f.style.right="auto";f.style.zIndex="64";
  if(delay)f.style.animationDelay=delay+"ms";
  layer.appendChild(f);
  setTimeout(function(){f.remove();},2500+(delay||0));
}
function triggerFlashes(prev,dom,snap,lines){
  if($("battle-game").style.display==="none")return;
  var flashes=[],seen={};
  function findUnit(name,side){
    return snapUnitByName(snap,name,side)||snapUnitByName(prev,name,side)||snapUnitByName(snap,name,null)||snapUnitByName(prev,name,null);
  }
  function add(unit,text,kind,keyword){
    if(!unit||flashes.length>=9)return;
    var key=unit.uid+"|"+(keyword||text);
    if(seen[key])return;seen[key]=true;
    flashes.push({unit:unit,text:text,kind:kind||"passive"});
  }
  function addByName(name,side,text,kind,keyword){add(findUnit(name,side),text,kind,keyword);}
  var lastAttacker=null,lastTarget=null,lastSide=null;
  lines.forEach(function(l){
    var m=l.match(/^(Your|CPU's) (.+) attacks (.+) \(1 Core/);
    if(m){lastSide=m[1]==="Your"?0:1;lastAttacker=findUnit(m[2],lastSide);lastTarget=findUnit(m[3],1-lastSide);return;}
    m=l.match(/^(Your|CPU's) (.+) CHANNELS/);
    if(m){lastSide=m[1]==="Your"?0:1;addByName(m[2],lastSide,"⚡ CHANNEL","active","CHANNEL");return;}
    if((m=l.match(/CORE BREAK by (.+?) \(/))){addByName(m[1],lastSide==null?null:1-lastSide,"⚡ CORE BREAK — ATTACK NEGATED","active","CORE BREAK");return;}
    if((m=l.match(/Burning ticks 1 on (.+?) \(/))){addByName(m[1],null,"🔥 BURNING TICKS 1","status","BURN");return;}
    if((m=l.match(/Intercept drone prevents (\d+) damage to (.+)\./))){addByName(m[2],null,"⚡ PROTOCOL: INTERCEPT BLOCKS "+m[1],"active","INTERCEPT");return;}
    if((m=l.match(/Shield absorbs (\d+)/))){
      var shieldUnit=lastTarget;
      if(!shieldUnit)Object.keys(prev.units).forEach(function(uid){
        var p=prev.units[uid],n=snap.units[uid];
        if(n&&p.shield>n.shield)shieldUnit=n;});
      add(shieldUnit,"🛡 SHIELD ABSORBS "+m[1],"passive","SHIELD ABSORBS");return;}
    if((m=l.match(/Marked: \+(\d+) damage/))){add(lastTarget,"◎ MARKED +"+m[1]+" DMG","status","MARKED DMG");return;}
    if((m=l.match(/Crane Mark: (.+) is Marked/))){addByName(m[1],null,"◎ CRANE MARK: MARKED","status","MARK");return;}
    if((m=l.match(/Leopard Flank deals (\d+) to (.+)\./))){addByName(m[2],null,"⚡ PROTOCOL: LEOPARD FLANK "+m[1],"active","LEOPARD");return;}
    if((m=l.match(/Scutum Drones: (.+) \+(\d+) Shield/))){addByName(m[1],null,"⚡ PROTOCOL: SCUTUM +"+m[2]+" SHIELD","active","SHIELD");return;}
    if((m=l.match(/Scarab Swarm deals (\d+) to (.+)\./))){addByName(m[2],null,"⚡ PROTOCOL: SCARAB SWARM "+m[1],"active","SCARAB");return;}
    if((m=l.match(/Sun Drones deal (\d+) and Blind (.+)\./))){addByName(m[2],null,"⚡ PROTOCOL: SUN DRONES "+m[1]+" + BLIND","active","BLIND");return;}
    if((m=l.match(/Sun Drones deal (\d+) to (.+)\./))){addByName(m[2],null,"⚡ PROTOCOL: SUN DRONES "+m[1],"active","SUN DRONES");return;}
    if((m=l.match(/Radiance: (.+) is Blinded -(\d+)/))){addByName(m[1],null,"◈ RADIANCE: BLINDED −"+m[2]+" ATK","passive","BLIND");return;}
    if((m=l.match(/Rebirth \(\d+\/6\): (.+) returns/))){addByName(m[1],null,"◈ REBIRTH — RETURNS","passive","REBIRTH");return;}
    if((m=l.match(/  (.+)'s Battery saves it/))){addByName(m[1],null,"⚡ BATTERY: SURVIVES AT 1 HP","active","BATTERY");return;}
    if((m=l.match(/Curse: killer takes (\d+)/))){add(lastAttacker,"☠ CURSE: KILLER TAKES "+m[1],"status","CURSE KILLER");return;}
    if((m=l.match(/Overwatch: (.+) shoots (.+) for 1/))){addByName(m[1],null,"◈ OVERWATCH SHOOTS 1","passive","OVERWATCH");return;}
    if((m=l.match(/Cleave hits (.+)\./))){addByName(m[1],null,"◈ CLEAVE SPLASH","passive","CLEAVE");return;}
    if((m=l.match(/Crush overflow (\d+) hits (.+?) behind/))){addByName(m[2],null,"◈ CRUSH OVERFLOW "+m[1],"passive","CRUSH");return;}
    if((m=l.match(/Volley (?:splashes|pierces to|also hits) (.+)\./))){addByName(m[1],null,"◈ VOLLEY SPLASH","passive","VOLLEY");return;}
    if((m=l.match(/Core Defend: (.+) \+(\d+) Shield/))){addByName(m[1],null,"🛡 CORE DEFEND +"+m[2]+" SHIELD","active","SHIELD");return;}
    if((m=l.match(/Core Attack: (.+) \+1 ATK/))){addByName(m[1],null,"⚔ CORE ATTACK +1 ATK","active","ATK BUFF");return;}
    if((m=l.match(/spends (\d+) (Tribute|Mana|Knots?|Momentum): (.+)/))){
      var who=m[3],unit=null;
      Object.keys(snap.units).forEach(function(uid){var u=snap.units[uid];
        if(who.indexOf(u.name)>=0||(u.isCommander&&/Commander/.test(who)))unit=u;});
      add(unit,"⚡ SPEND "+m[1]+" "+m[2].toUpperCase(),"active","SPEND");return;}
    if((m=l.match(/Stone Ancestor: Front damage reduction/))){add(lastTarget,"◈ STONE ANCESTOR −1 DMG","passive","STONE");return;}
    if((m=l.match(/Blinded target takes \+1/))){add(lastTarget,"🌫 BLINDED +1 DMG","status","BLIND DMG");return;}
    if((m=l.match(/Commander healed (\d+)/))){
      var cmd=null;Object.keys(snap.units).forEach(function(uid){var u=snap.units[uid];
        if(u.isCommander&&(lastSide==null||u.side===lastSide))cmd=u;});
      add(cmd,"❤ COMMANDER +"+m[1]+" LIFE","buff","HEAL");return;}
  });
  /* status / shield / buff diffs the log lines did not name */
  Object.keys(snap.units).forEach(function(uid){
    var p=prev.units[uid],n=snap.units[uid];if(!p)return;
    if(n.burning&&!p.burning)add(n,"🔥 BURNING APPLIED","status","BURN");
    if(n.marked&&!p.marked)add(n,"◎ MARKED","status","MARK");
    if(n.blind>p.blind)add(n,"🌫 BLINDED −"+n.blind+" ATK","status","BLIND");
    if(n.curse>p.curse)add(n,"☠ CURSED −"+n.curse+" ATK","status","CURSE");
    if(n.frozen&&!p.frozen)add(n,"❄ FROZEN","status","FROZEN");
    if(n.rooted&&!p.rooted)add(n,"⛓ ROOTED","status","ROOTED");
    if(n.shield>p.shield)add(n,"🛡 +"+(n.shield-p.shield)+" SHIELD","passive","SHIELD");
    if(n.tempAtk>p.tempAtk)add(n,"⚔ +"+(n.tempAtk-p.tempAtk)+" ATK THIS TURN","buff","ATK BUFF");
  });
  flashes.forEach(function(f,i){
    fxFlash(f.unit,dom.units[f.unit.uid],f.text,f.kind,i*170);
  });
  /* faction resource gains float on the side bar */
  if(!animReduced())[0,1].forEach(function(side){
    var gain=snap.resource[side]-prev.resource[side];
    if(gain>0){
      var bar=rectOf($(side===0?"you-bar":"cpu-bar"))||dom.bars[side];
      floatAt(bar,"⚡ +"+gain+" "+E.RES_NAME[G.sides[side].faction.id],180);
    }
  });
}
function animateDiff(prev,dom,snap,lines){
  if(!prev)return;
  if($("battle-game").style.display==="none")return;
  triggerFlashes(prev,dom,snap,lines);
  if(animReduced())return;
  var logText=lines.join("\n"),stagger=0,koCount=0;
  function stag(base){return base+Math.min(stagger++,3)*70;}
  var appeared=[],disappeared=[],common=[];
  Object.keys(snap.units).forEach(function(uid){
    if(prev.units[uid])common.push(snap.units[uid]);else appeared.push(snap.units[uid]);
  });
  Object.keys(prev.units).forEach(function(uid){
    if(!snap.units[uid])disappeared.push(prev.units[uid]);
  });
  function slotKey(u){return u.side+":"+u.line+":"+u.col;}
  var appearedBySlot={},disappearedBySlot={};
  appeared.forEach(function(u){appearedBySlot[slotKey(u)]=u;});
  disappeared.forEach(function(u){disappearedBySlot[slotKey(u)]=u;});
  /* attack / channel / core-break parsed from the new log lines */
  var attack=null,channel=null,breakBy=null;
  lines.forEach(function(l){
    var m=l.match(/^(Your|CPU's) (.+) attacks (.+) \(1 Core/);
    if(m)attack={side:m[1]==="Your"?0:1,attacker:m[2],target:m[3]};
    m=l.match(/^(Your|CPU's) (.+) CHANNELS/);
    if(m)channel={side:m[1]==="Your"?0:1,name:m[2]};
    m=l.match(/CORE BREAK by (.+?) \(/);
    if(m)breakBy=m[1];
  });
  /* Faction deploy: card flies into the side bar, bar flashes +Core */
  [0,1].forEach(function(side){
    if(snap.faction[side]<=prev.faction[side])return;
    var bar=dom.bars[side]||rectOf($(side===0?"you-bar":"cpu-bar"));
    if(!bar)return;
    var dest={left:bar.left+bar.width/2-27,top:bar.top+bar.height/2-27,width:54,height:54};
    var from=null,thumb=null;
    if(side===0){
      var h=prev.hand.filter(function(x){return x.type==="Faction";})[0];
      if(h){from=dom.hand[h.uid];thumb=h.thumb;}
    }
    if(!thumb){
      var fc=G.sides[side].faction.cards.filter(function(c){return c.type==="Faction";})[0];
      thumb=fc?fc.thumb:null;
    }
    if(!from)from={left:bar.left+bar.width/2-27,top:Math.max(2,bar.top-66),width:54,height:54};
    flyGhost({img:thumb,name:"🏳 +1 Core",chip:"FACTION",small:true},from,dest,{
      dur:480,delay:stag(0),ring:false,burst:"🏳 +1 Core",
      onLand:function(){
        var barEl=$(side===0?"you-bar":"cpu-bar");
        barEl.classList.add("bar-flash");
        setTimeout(function(){barEl.classList.remove("bar-flash");},700);
      }});
  });
  /* units entering the board */
  appeared.forEach(function(u){
    var el=unitEl(u.uid),to=rectOf(el);
    if(!to)return;
    var replaced=disappearedBySlot[slotKey(u)];
    var info={img:u.img,name:u.name,atk:u.atk,hp:u.hp};
    if(u.type==="Ancestor"){
      var ancPrev=prev.anc.filter(function(a){return a.side===u.side&&a.name===u.name;})[0];
      var ancFrom=ancPrev?dom.anc[u.side+":"+ancPrev.idx]:null;
      if(!ancFrom&&dom.bars[u.side])ancFrom={left:dom.bars[u.side].left+dom.bars[u.side].width/2-40,
        top:Math.max(2,dom.bars[u.side].top-60),width:80,height:56};
      info.chip="★ ANCESTOR";
      flyGhost(info,ancFrom,to,{dur:680,delay:stag(0),uid:u.uid,big:true,
        revealCls:"ancestor-land",ringKind:"ancestor",burst:"★ ANCESTOR ★"});
      return;
    }
    if(replaced&&replaced.base===u.base){ /* Egyptian Rebirth rises back in */
      info.chip="♻ REBIRTH";
      flyGhost(info,to,to,{dur:540,delay:stag(60),uid:u.uid,rise:true,burst:"♻ REBIRTH"});
      return;
    }
    var isRedeploy=logText.indexOf("redeploys fallen "+u.name)>=0;
    var isReturn=logText.indexOf(u.name+" returns at half HP")>=0;
    if(isRedeploy||isReturn){
      var fallenPrev=u.side===0?prev.fallen.filter(function(f){return f.name===u.name;})[0]:null;
      var fallenFrom=fallenPrev?dom.fallen[fallenPrev.uid]:null;
      info.chip=isRedeploy?"♻ REDEPLOY":"♻ RETURN";
      if(fallenFrom)flyGhost(info,fallenFrom,to,{dur:560,delay:stag(0),uid:u.uid,burst:"♻"});
      else flyGhost(info,to,to,{dur:540,delay:stag(0),uid:u.uid,rise:true,burst:"♻"});
      return;
    }
    /* plain deploy: from your hand, or in from the CPU side */
    var handPrev=u.side===0?prev.hand.filter(function(h){return h.name===u.name;})[0]:null;
    var from=handPrev?dom.hand[handPrev.uid]:null;
    if(!from&&u.side===1&&dom.bars[1])
      from={left:dom.bars[1].left+dom.bars[1].width/2-32,top:Math.max(2,dom.bars[1].top-74),width:64,height:90};
    if(!from&&dom.handWrap)
      from={left:dom.handWrap.left+dom.handWrap.width/2-32,top:dom.handWrap.top,width:64,height:90};
    info.chip="▶ DEPLOY";
    flyGhost(info,from,to,{dur:500,delay:stag(0),uid:u.uid});
  });
  /* knockouts / sacrifices fade-shatter out */
  disappeared.forEach(function(u){
    var replacement=appearedBySlot[slotKey(u)];
    if(replacement&&replacement.base===u.base)return; /* rebirth, handled above */
    var sacrifice=!!(replacement&&replacement.type==="Ancestor");
    koGhost({img:u.img,name:u.name,atk:u.atk,hp:0,chip:sacrifice?"SACRIFICE":"💀 KO",ko:!sacrifice},
      dom.units[u.uid],(attack?215:45)+Math.min(koCount++,3)*85,sacrifice);
  });
  /* units that stayed: move / rank up / equip / shield */
  common.forEach(function(u){
    var p=prev.units[u.uid],el=unitEl(u.uid),to=rectOf(el),from=dom.units[u.uid];
    if(!to)return;
    if(p.line!==u.line||p.col!==u.col){ /* Move Line / column change: FLIP slide */
      flyGhost({img:u.img,name:u.name,atk:u.atk,hp:u.hp,chip:"↔ MOVE"},from,to,
        {dur:480,delay:stag(0),uid:u.uid});
    }else if(p.name!==u.name){ /* Rank Up: old art flips away over the new */
      rankUpGhost({img:p.img,name:p.name,atk:p.atk,hp:p.hp,chip:"⬆"},to,stag(0));
      addAnimClass(u.uid,"evolved",920);
      ringAt(to,"ancestor",300);
    }
    if(u.tool&&u.tool!==p.tool){ /* Tool slides onto the unit */
      var toolHand=u.side===0?prev.hand.filter(function(h){return h.name===u.tool;})[0]:null;
      var toolFrom=toolHand?dom.hand[toolHand.uid]:null;
      if(!toolFrom&&dom.bars[u.side])
        toolFrom={left:dom.bars[u.side].left+dom.bars[u.side].width/2-22,
          top:u.side===1?Math.max(2,dom.bars[1].top-58):dom.bars[0].top,width:44,height:44};
      var badge={left:to.left+5,top:Math.max(to.top+4,to.top+to.height-86),width:27,height:27};
      flyGhost({img:u.toolThumb,name:null,chip:"⚒",small:true},toolFrom,badge,{
        dur:460,delay:stag(0),ring:false,
        onLand:function(){addAnimClass(u.uid,"tool-pop",540);floatAt(to,"⚒ "+u.tool,0);}});
    }
    if(u.shield>p.shield&&!(breakBy&&u.name===breakBy))
      addAnimClass(u.uid,"shield-flash",600);
  });
  /* attack lunge / Core Break intercept / channel pulse */
  if(attack){
    var atkU=snapUnitByName(snap,attack.attacker,attack.side);
    var tgtPrev=snapUnitByName(prev,attack.target,1-attack.side);
    var tgtNow=snapUnitByName(snap,attack.target,1-attack.side);
    var atkRect=atkU?rectOf(unitEl(atkU.uid)):null;
    var tgtRect=tgtNow?rectOf(unitEl(tgtNow.uid)):(tgtPrev?dom.units[tgtPrev.uid]:null);
    if(breakBy){
      var defU=snapUnitByName(snap,breakBy,1-attack.side);
      var defRect=defU?rectOf(unitEl(defU.uid)):null;
      if(atkU)lungeUnit(atkU.uid,atkRect,defRect||tgtRect,.34,500); /* stopped short */
      if(defU){
        animSchedule(function(){lungeUnit(defU.uid,defRect,tgtRect,.62,540);},90);
        addAnimClass(defU.uid,"shield-flash",760);
        ringAt(defRect,"shield",210);
      }
    }else if(atkU){
      var frac=atkU.cls==="Rider"||atkU.cls==="Duelist"?.68:atkU.cls==="Marksman"?.22:.42;
      lungeUnit(atkU.uid,atkRect,tgtRect,frac,480);
    }
  }else if(channel){
    var chU=snapUnitByName(snap,channel.name,channel.side);
    if(chU){
      addAnimClass(chU.uid,"channel-pulse",640);
      ringAt(rectOf(unitEl(chU.uid)),"shield",40);
    }
  }
}
function render(){
  if(!G)return;
  var domBefore=prevSnap?captureDom():null;
  /* A draw happened since the last render: banner it and highlight the
     new card(s) in your hand until your next draw. */
  if(G.lastDraw&&G.lastDraw.seq!==seenDrawSeq){
    seenDrawSeq=G.lastDraw.seq;
    if(G.lastDraw.label==="You"){
      if(G.lastDraw.source==="turn")drawnUids={}; /* NEW = this turn's draw(s) only */
      G.lastDraw.uids.forEach(function(u){drawnUids[u]=true;});
      if(G.lastDraw.uids.length)scrollHandToNew=true;
    }
    if(G.lastDraw.source==="turn"){
      drawPhaseLabel=G.lastDraw.label==="You"?"🃏 Draw phase":"🃏 CPU draw";
      drawPhaseUntil=Date.now()+950;
      setTimeout(function(){drawPhaseUntil=0;render();},1000);
    }
    showDrawBanner(G.lastDraw);
  }
  var you=G.sides[0],cpu=G.sides[1];
  var game=$("battle-game");
  game.style.setProperty("--you-accent",you.faction.accent);
  game.style.setProperty("--cpu-accent",cpu.faction.accent);
  $("cpu-bar").innerHTML=sideBar(cpu,1);
  $("you-bar").innerHTML=sideBar(you,0);
  $("cpu-back").innerHTML=[0,1,2].map(function(c){return slotHTML(cpu,"back",c,1);}).join("");
  $("cpu-front").innerHTML=[0,1,2].map(function(c){return slotHTML(cpu,"front",c,1);}).join("");
  $("you-front").innerHTML=[0,1,2].map(function(c){return slotHTML(you,"front",c,0);}).join("");
  $("you-back").innerHTML=[0,1,2].map(function(c){return slotHTML(you,"back",c,0);}).join("");
  if(flashUid!=null)flashUid=null;
  /* damage / heal numbers on the picture */
  [you,cpu].forEach(function(s){
    E.allUnits(s).forEach(function(u){
      var hp=E.curHp(s,u),prev=prevHp[u.uid];
      if(prev!=null&&hp!==prev){
        var el=game.querySelector('[data-uid="'+u.uid+'"]');
        if(el){var f=document.createElement("span");
          f.className="dmg-float"+(hp>prev?" heal":"");
          f.textContent=(hp>prev?"+":"−")+Math.abs(hp-prev);
          el.appendChild(f);if(hp<prev)el.classList.add("hit");}
      }
      prevHp[u.uid]=hp;
    });
  });
  function ancHTML(s,sideIdx){
    return s.ancestors.map(function(a,i){
      var can=sideIdx===0&&G.phase==="main"&&G.turnSide===0&&!a.used&&E.canAfford(s,a.card)&&E.ancestorOptions(G,s,a).length>0&&!busy;
      return '<button class="anc'+(a.used?" used":"")+(can?" can":"")+(sel&&sel.kind==="ancestor"&&sel.anc===a?" selected":"")
        +'" data-anc="'+i+'" data-side="'+sideIdx+'" aria-label="Ancestor '+esc(a.card.name)+(a.used?", in play or spent":", 8 Core")+'" title="'+esc(a.card.name+" — "+a.card.ability)+'">'
        +'<img class="art" src="'+a.card.thumb+'" alt="">'+(a.card.alt?'<span class="alt-badge">✦ ALT</span>':"")+ancFxPill(a.card,a.used,can)
        +(can?'<span class="ready-badge">✦</span>':"")
        +'<span class="anc-cost">'+(a.used?"★ in play":"8◆")+'</span><span class="anc-name">★ '+esc(a.card.name.split(",")[0])+"</span></button>";
    }).join("");
  }
  $("cpu-anc").innerHTML=ancHTML(cpu,1);
  $("you-anc").innerHTML=ancHTML(you,0);
  $("hand").className=you.hand.length>7?"many":"";
  var handScrollLeft=$("hand").scrollLeft;
  $("hand").innerHTML=you.hand.map(function(h){
    var c=h.card,playable=handPlayable(you,c),why=playable?"":handWhy(you,c),fresh=!!drawnUids[h.uid];
    return '<button class="hand-card'+(sel&&sel.kind==="hand"&&sel.uid===h.uid?" selected":"")+(playable?" playable":" dim")+(fresh?" just-drawn":"")
      +'" data-hand="'+h.uid+'" aria-label="'+esc(c.name)+'" title="'+esc(c.name+" — "+c.ability)+'">'
      +'<img class="art" src="'+c.thumb+'" alt="">'+(c.alt?'<span class="alt-badge">✦ ALT</span>':"")
      +'<span class="cost-orb" title="Core cost">'+(c.type==="Faction"?"🏳":c.cost+"◆")+"</span>"+handFxPills(c)
      +(playable?'<span class="ready-badge">✦</span>':"")
      +(fresh?'<span class="new-badge">🃏 NEW</span>':"")
      +'<span class="hand-foot"><span class="hname">'+esc(c.name)+"</span>"
      +(why?'<small class="why">'+esc(why)+"</small>"
        :"<small>"+(c.type==="Faction"?"Faction +Core":c.type.replace("Rank ","R")+(c.pips?" · "+c.pips+"◆":""))+(c.atk!=null?" ⚔"+c.atk+" ❤"+c.hp:"")+"</small>")
      +"</span></button>";
  }).join("")
    /* fixed 7-card row: faint empty slots keep card size constant */
    +Array.from({length:Math.max(0,7-you.hand.length)}).map(function(){
      return '<div class="hand-empty" aria-hidden="true">🂠</div>';}).join("");
  /* keep the hand scrolled where it was across re-renders; a fresh draw
     past 7 cards scrolls the NEW card into view instead */
  var handEl=$("hand");
  if(scrollHandToNew&&you.hand.length>7){handEl.scrollLeft=handEl.scrollWidth;scrollHandToNew=false;}
  else handEl.scrollLeft=handScrollLeft;
  var fallen=you.discard.filter(function(h){return h.card.type==="Rank 1";});
  $("fallen").innerHTML=fallen.map(function(h){
    var can=G.phase==="main"&&G.turnSide===0&&you.core>=h.card.cost+1&&!E.nameOnBoard(you,h.card)&&E.deploySlots(you,h.card).length>0;
    return '<button class="anc fallen-card'+(can?" can":"")+(sel&&sel.kind==="fallen"&&sel.uid===h.uid?" selected":"")
      +'" data-fallen="'+h.uid+'" title="Fallen — redeploy for '+(h.card.cost+1)+' Core">'
      +'<img class="art" src="'+h.card.thumb+'" alt="">'+(h.card.alt?'<span class="alt-badge">✦ ALT</span>':"")+ancFxPill(h.card,false,can)+'<span class="anc-cost">'+(h.card.cost+1)+'◆</span>'
      +'<span class="anc-name">♻ '+esc(h.card.name)+"</span></button>";
  }).join("");
  var phaseTxt="";
  if(G.phase==="setup")phaseTxt="Opening Guard — "+(G.firstSide===0?"🪙 You go first (draw 1; CPU draws 2).":"🪙 CPU goes first (you draw 2 on your first turn).")
    +" Tap a glowing ✦ Faction, then up to 2 protectors ("+you.guardCore+" Guard Core, "+you.setupCount+"/2).";
  else if(G.phase==="over")phaseTxt=G.forfeited?"🏳 You forfeited — the CPU wins.":G.winner===0?"🏆 Victory! The CPU Commander has fallen.":G.winner===1?"Defeat — your Commander has fallen.":"Draw.";
  else if(G.turnSide===1)phaseTxt=(cpu.aiLevel==="normal"?"Normal":"🔥 Hard")+" CPU turn · Round "+G.round+"…";
  else phaseTxt="Round "+G.round+" · Your turn"+(G.round===1?" · No attacks on Turn 1":"")+" · Tap a glowing ✦ unit or card.";
  $("phase").textContent=phaseTxt;
  $("phase").title=phaseTxt;
  var btn=$("btn-end"),promptOpen=$("prompt").style.display==="flex",
      introOpen=$("intro").classList.contains("open"),
      drawing=Date.now()<drawPhaseUntil,phaseLabel,mainLabel,actionable=false;
  if(promptOpen){phaseLabel=$("prompt-title").textContent.indexOf("Forfeit")>=0?"🏳 Forfeit?":"🛡 Core Break prompt";mainLabel="Decide above ↑";}
  else if(introOpen){phaseLabel="⚔️ Battle intro";mainLabel="Get ready…";}
  else if(G.phase==="setup"){phaseLabel="🛡 Guard Setup · "+(G.firstSide===0?"you first":"CPU first");
    mainLabel=G.firstSide===0?"Start Turn 1 ▶":"CPU goes first ▶";actionable=true;}
  else if(G.phase==="over"){phaseLabel="🏁 Battle over";mainLabel=G.winner===0?"🏆 Victory":"Defeat";}
  else if(drawing){phaseLabel=drawPhaseLabel+" · Round "+G.round;
    mainLabel=G.turnSide===0?"Drawing…":"⏳ CPU Turn";}
  else if(G.turnSide===1||busy){phaseLabel="CPU main · Round "+G.round;mainLabel="⏳ CPU Turn";}
  else{phaseLabel=(sel&&sel.step===2?"🎯 Choose target":"Your main")+" · Round "+G.round;
    mainLabel="End Turn ▶";actionable=true;}
  btn.disabled=!actionable;
  btn.className="big-btn turn-btn "+(actionable?"ready":"muted");
  btn.innerHTML='<span class="turn-phase">'+esc(phaseLabel)+'</span><span class="turn-main">'+esc(mainLabel)+"</span>";
  btn.setAttribute("aria-label",phaseLabel+". "+mainLabel);
  renderActions();
  var logEl=$("battle-log");
  logEl.innerHTML=G.log.map(function(l){return "<div>"+esc(l)+"</div>";}).join("");
  var logOpen=$("log-pop").classList.contains("open")||$("log-full").classList.contains("open");
  if(logOpen){seenLogTotal=G.logTotal;logEl.scrollTop=logEl.scrollHeight;}
  var unseen=Math.max(0,G.logTotal-seenLogTotal),dot=$("log-dot");
  if(dot){dot.hidden=unseen===0;dot.textContent=unseen>9?"9+":String(unseen);
    $("btn-log").setAttribute("aria-label","Open battle log"+(unseen?" ("+unseen+" new entries)":""));}
  if($("log-full").classList.contains("open")){
    $("log-full-body").innerHTML=G.log.map(function(l){return "<div>"+esc(l)+"</div>";}).join("");
    $("log-full-body").scrollTop=$("log-full-body").scrollHeight;
  }
  $("btn-forfeit").disabled=G.phase==="over";
  $("result").style.display=G.phase==="over"?"block":"none";
  if(G.phase==="over")$("result-text").textContent=phaseTxt+" ("+you.faction.name+" "+Math.max(0,you.life)+" life vs "+cpu.faction.name+" "+Math.max(0,cpu.life)+" life, Round "+G.round+")";
  if(G.phase==="over")scheduleEndgame(); /* victory/defeat sequence, once per battle */
  /* deploy / movement animations from the board diff since last render */
  var snap=snapshotState();
  if(prevSnap&&domBefore){
    var newLines=G.log.slice(Math.max(0,G.log.length-Math.max(0,G.logTotal-prevSnap.logTotal)));
    animateDiff(prevSnap,domBefore,snap,newLines);
  }
  prevSnap=snap;
}
/* ---------- selected-card popup wizard ---------- */
function pips(cost){return cost===0?'<span class="pips free">FREE</span>':'<span class="pips" title="'+cost+' Core">'+"◆".repeat(Math.min(8,cost))+"</span>";}
function row(o){
  return '<button class="atk-row" data-choose="'+o.id+'"'+(o.handUid!=null?' data-handuid="'+o.handUid+'"':"")
    +(o.reason?" disabled":"")+' title="'+esc(o.desc||"")+'">'
    +(o.auto?'<span class="pips auto">AUTO</span>':pips(o.cost||0))
    +'<span class="aname">'+o.label+(o.tag&&!o.reason?'<span class="ready-tag">'+esc(o.tag)+"</span>":"")+"</span>"
    +(o.dmg!=null?'<span class="admg">'+o.dmg+"</span>":"<span></span>")
    +(o.desc?'<span class="adesc">'+esc(o.desc)+"</span>":"")
    +(o.reason?'<span class="areason">✕ '+esc(o.reason)+"</span>":"")
    +"</button>";
}
function stepsHTML(step){
  var names=["1 · Choose","2 · Target","3 · Confirm"];
  return '<div class="pop-steps">'+names.map(function(n,i){
    return '<span class="st'+(step===i+1?" on":"")+'">'+n+"</span>";}).join('<span>›</span>')
    +'<span class="spacer"></span><button class="act-btn" data-act="inspect" style="min-height:34px;padding:4px 12px">🔍 Full card</button>'
    +'<button class="pop-x" data-act="cancel" aria-label="Cancel">✕</button></div>';
}
function popArtHTML(card,sub,atk,hp,tool,mods){
  return '<div class="pop-art"><img src="'+card.img+'" alt="">'
    +(card.alt?'<span class="alt-badge">✦ ALT ART</span>':"")
    +(tool?'<span class="tool-badge" title="Tool: '+esc(tool.name)+'"><img src="'+tool.thumb+'" alt=""></span>':"")
    +'<div class="pop-name">'+esc(card.name)+'</div><div class="pop-sub">'+esc(sub)+"</div>"
    +(atk!=null?'<span class="orb atk">'+atk+'</span><span class="orb hp">'+hp+"</span>":"")
    +(mods||"")+"</div>";
}
function fxRowHTML(kind,tag,name,desc,val){
  return '<div class="fx-row is-'+kind+'"><span class="fx-kind fx-pill fx-'+kind+'">'+esc(tag)+"</span>"
    +'<span class="fx-name">'+esc(name)+"</span>"
    +(val?'<span class="fx-val">'+esc(val)+"</span>":"<span></span>")
    +(desc?'<span class="fx-desc">'+esc(desc)+"</span>":"")+"</div>";
}
/* Passive / reactive / status list for a unit on the board, current values */
function unitPassiveRowsHTML(s,u,sideIdx){
  var out="",seen={};
  parseLegacyProtocol(u.card).forEach(function(lp){
    if(lp.which==="LEGACY")out+=fxRowHTML("passive","◈ PASSIVE","LEGACY"+(lp.name?" · "+lp.name:""),
      "Always on, fires by itself: "+lp.text,"AUTO");
    else{
      var state="AUTO";
      if(s.faction.id==="onna-musha"&&/Intercept/.test(lp.name+" "+lp.text))state=s.interceptUsed?"USED":"⚡ READY";
      out+=fxRowHTML(state==="USED"?"used":"active","⚡ PROTOCOL","PROTOCOL"+(lp.name?" · "+lp.name:""),
        "Triggered automatically when its moment comes: "+lp.text,state);
    }
    seen[lp.which]=true;
  });
  unitFxList(s,u,sideIdx).forEach(function(f){
    /* Channel / spend / rank-up are ACTIVE buttons above; everything else
       (passive, status, buffs, reactive Intercept/Core Break) lists here */
    if(f.kind==="active"&&!/INTERCEPT|CORE BREAK/.test(f.label))return;
    var kind=f.kind.indexOf("status")===0?"status":f.kind;
    var tag=kind==="active"?"⚡ REACTIVE":kind==="status"?"STATUS":kind==="buff"?"BUFF"
      :kind==="used"?"SPENT / LOCKED":"◈ PASSIVE";
    out+=fxRowHTML(kind,tag,f.icon+" "+f.label,f.desc,
      kind==="active"?"READY":kind==="passive"?"ALWAYS ON":"");
  });
  classifyCardFx(u.card).passive.forEach(function(f){
    if(/GUARD|FORMATION|BACK PROTECTED|RADIANCE|LEGACY/.test(f.label))return; /* already listed with live values */
    if(seen[f.label])return;seen[f.label]=true;
    out+=fxRowHTML("passive","◈ PASSIVE",f.icon+" "+f.label,f.desc,"ALWAYS ON");
  });
  if(u.tool)out+=fxRowHTML("passive","◈ PASSIVE","⚒ "+u.tool.name,
    "Tool, passive while equipped: "+u.tool.ability+(u.toolUsed?" (Battery spent.)":""),"EQUIPPED");
  if(!out)out=fxRowHTML("passive","◈ PASSIVE","No passive effects","Nothing always-on on this unit right now.","");
  return out;
}
/* Card-preview effect lists (hand / Ancestor / fallen) */
function cardFxRowsHTML(card){
  var fx=classifyCardFx(card),out="";
  if(fx.active.length){
    out+='<p class="pop-group g-active">⚡ ACTIVE EFFECTS<span class="g-sub">You choose these, or they trigger at a set moment</span></p>';
    fx.active.forEach(function(f){out+=fxRowHTML("active","⚡ ACTIVE",f.icon+" "+f.label,f.desc,"");});
  }
  if(fx.passive.length){
    out+='<p class="pop-group g-passive">◈ PASSIVE EFFECTS<span class="g-sub">Always on while in play — no tap needed</span></p>';
    fx.passive.forEach(function(f){out+=fxRowHTML("passive","◈ PASSIVE",f.icon+" "+f.label,f.desc,"ALWAYS ON");});
  }
  return out;
}
function legacyRows(card){return cardFxRowsHTML(card);}
function channelDesc(card){
  var m=(card.ability||"").match(/CHANNEL[^:]*:\s*([^]*?)(?=COMMAND ZONE|Rank Up|$)/i);
  return m?m[1].trim():"Channel your faction's power.";
}
function unitPopupHTML(you,u){
  var st=styleOf(u),html=popArtHTML(u.card,(u.isCommander?"👑 Commander":u.card.type)+" · "+u.cls+" · "+st.name,E.atkOf(you,u),E.curHp(you,u),u.tool,modPillsHTML(you,u));
  html+='<div class="pop-body">'+stepsHTML(1)
    +'<p class="pop-stats"><b>'+E.atkOf(you,u)+' ATK</b> ('+partsText(atkParts(you,u))+') · <b>'
    +E.curHp(you,u)+"/"+E.maxHp(you,u)+" HP</b>"
    +(u.isCommander?" (Commander life)":" ("+partsText(hpParts(you,u))+" max)")
    +(u.shield?' · 🛡 <b>'+u.shield+" Shield</b>":"")+"</p>"
    +'<p class="pop-ability">'+esc(u.card.ability)+(u.tool?"<br>⚒ "+esc(u.tool.name)+": "+esc(u.tool.ability):"")+"</p>"
    +'<div class="pop-scroll">';
  /* ACTIVE abilities: buttons you choose */
  html+='<p class="pop-group g-active">⚡ ACTIVE ABILITIES — ATTACKS<span class="g-sub">Gold READY = usable right now · cost in Core ◆</span></p>';
  var ar=attackReason(you,u);
  html+=row({id:"attack",cost:1,label:"Attack · "+st.name,dmg:E.atkOf(you,u),tag:"⚡ READY",
    desc:st.desc+" Then pick an enemy target.",reason:ar});
  if(u.cls==="Oracle")
    html+=row({id:"channel",cost:2,label:"🌀 Channel",tag:"⚡ READY",desc:channelDesc(u.card),reason:channelReason(you,u)});
  /* DEFENSE / CORE BUFFS (also active choices) */
  html+='<p class="pop-group g-active">⚡ ACTIVE — DEFENSE &amp; CORE BUFFS</p>';
  var frontAllies=you.front.filter(Boolean),backAllies=you.back.filter(Boolean);
  html+=row({id:"defend",cost:1,tag:"⚡ READY",label:"🛡 Core Defend · +1 Shield",
    desc:"Pick a Front Line ally to Shield (once per turn).",
    reason:you.coreDefendUsed?"already used this turn":you.core<1?"needs 1 Core":!frontAllies.length?"no Front Line ally":null});
  html+=row({id:"coreattack",cost:1,tag:"⚡ READY",label:"⚔ Core Attack · +1 ATK",
    desc:"Pick a Back Line ally to empower this turn (once per turn).",
    reason:you.coreAttackUsed?"already used this turn":you.core<1?"needs 1 Core":!backAllies.length?"no Back Line ally":null});
  /* faction spends tied to this unit */
  var id=you.faction.id,res=E.RES_NAME[id];
  if(u.isCommander&&(id==="mexica"||id==="maori"))
    html+=row({id:"faction-cmd",cost:0,tag:"⚡ SPEND READY",label:"🌞 Spend 2 "+res+" · Commander +2 ATK",desc:"Your Commander hits harder this turn.",
      reason:you.resource<2?"needs 2 "+res+" (have "+you.resource+")":u.acted?"Commander already acted":null});
  if(id==="mexica"&&u.base==="Obsidian Archer")
    html+=row({id:"faction-archer",cost:0,tag:"⚡ SPEND READY",label:"🌞 Spend 1 Tribute · +2 ATK",desc:"Obsidian Archer's shot this turn.",
      reason:you.resource<1?"needs 1 Tribute":u.acted?"already acted":null});
  if(id==="maori"&&u.base==="Patu Duelist")
    html+=row({id:"faction-patu",cost:0,tag:"⚡ SPEND READY",label:"🌊 Spend 1 Mana · +1 ATK",desc:"Patu Duelist this turn.",
      reason:you.resource<1?"needs 1 Mana":u.acted?"already acted":null});
  if(id==="maori"&&u.base==="Waka Archer")
    html+=row({id:"faction-waka",cost:0,tag:"⚡ SPEND READY",label:"🌊 Spend 2 Mana · Volley again (−1 ATK)",desc:"Waka Archer attacks a second time.",
      reason:!u.acted?"only after she has volleyed":you.resource<2?"needs 2 Mana":null});
  if(id==="inca"&&!u.isCommander)
    html+=row({id:"faction-heal",cost:0,tag:"⚡ SPEND READY",label:"🪢 Spend 2 Knots · Heal this ally 2",desc:"Quipu mending.",
      reason:you.resource<2?"needs 2 Knots":u.damage<=0?"already at full HP":null});
  if(id==="inca"&&E.allUnits(you).some(function(x){return x.base==="Slinger"||/Child of Sun/.test(x.card.name);}))
    html+=row({id:"faction-atk",cost:0,tag:"⚡ SPEND READY",label:"🪢 Spend 1 Knot · This ally +1 ATK",desc:"Slinger / Child of Sun knotwork.",
      reason:you.resource<1?"needs 1 Knot":u.acted?"already acted":null});
  if(id==="mongol")
    html+=row({id:"faction-refresh",cost:0,tag:"⚡ SPEND READY",label:"🐎 Spend 1 Momentum · Attack again",desc:"This ally may act a second time.",
      reason:!u.acted?"only after it has acted":you.resource<1?"needs 1 Momentum":null});
  /* OTHER */
  html+='<p class="pop-group g-active">⚡ ACTIVE — MOVE · EVOLVE · EQUIP</p>';
  var emptySlots=[];["front","back"].forEach(function(L){for(var c=0;c<3;c++)if(!you[L][c])emptySlots.push({line:L,col:c});});
  var freeMove=(id==="mongol"||id==="maori")&&!you.freeMoveUsed;
  html+=row({id:"move",cost:freeMove?0:1,label:"↔ Move Line (retreat)",desc:"Reposition to an empty slot"+(freeMove?" — free for "+you.faction.name+" once/turn.":"."),
    reason:u._rooted?"rooted — cannot change Lines":!emptySlots.length?"no empty slot":(!freeMove&&you.core<1)?"needs 1 Core":null});
  var ru=rankUpInHand(you,u),anc=ancestorFor(you,u);
  if(ru)html+=row({id:"rankup",cost:ru.card.cost,handUid:ru.uid,label:"⬆ Rank Up → "+esc(ru.card.name),
    desc:"Evolve in place: damage & Tool stay, status clears. "+ru.card.ability,
    reason:u.deployedTurn===G.round*2?"just deployed — Rank Up next turn":!E.canAfford(you,ru.card)?(ru.card.pips>you.factionInPlay?"needs "+ru.card.pips+" Faction in play":"needs "+ru.card.cost+" Core"):null});
  if(anc)html+=row({id:"ancestor",cost:8,label:"★ Ancestor → "+esc(anc.anc.card.name),
    desc:"Bring in the 8-Core Ancestor on this vessel.",
    reason:u.deployedTurn===G.round*2?"just deployed — next turn":!E.canAfford(you,anc.anc.card)?(anc.anc.card.pips>you.factionInPlay?"needs "+anc.anc.card.pips+" Faction in play":"needs 8 Core"):null});
  if(!ru&&!anc&&(u.card.type==="Rank 1"||u.isCommander))
    html+=row({id:"rankup-none",cost:0,label:"⬆ Rank Up",desc:"Evolve this Warrior when its Rank 2 is in hand.",reason:"no Rank 2 in hand"});
  var tools=you.hand.filter(function(h){return h.card.type==="Tool"&&E.toolLegal(you,h.card,u);});
  if(u.tool)html+=row({id:"equip-none",cost:0,label:"⚒ Tool equipped: "+esc(u.tool.name),desc:u.tool.ability,reason:"1 Tool per Warrior"});
  else if(tools.length)tools.forEach(function(h){
    html+=row({id:"equip",cost:h.card.cost,handUid:h.uid,label:"⚒ Equip "+esc(h.card.name),desc:h.card.ability,
      reason:E.canAfford(you,h.card)?null:(h.card.pips>you.factionInPlay?"needs "+h.card.pips+" Faction in play":"needs "+h.card.cost+" Core")});
  });
  else html+=row({id:"equip-none",cost:0,label:"⚒ Equip Tool",desc:"Attach a Tool from hand.",reason:you.hand.some(function(h){return h.card.type==="Tool";})?"no Tool in hand fits this Warrior":"no Tool in hand"});
  html+='<p class="pop-group g-passive">◈ PASSIVE · REACTIVE · STATUS<span class="g-sub">Always on or armed — current values, no tap needed</span></p>'
    +unitPassiveRowsHTML(you,u,0);
  html+='</div><div class="pop-foot"><button class="act-btn cancel" data-act="cancel">Cancel</button></div></div>';
  return html;
}
function handPopupHTML(you,h){
  var c=h.card,playable=handPlayable(you,c),why=playable?null:handWhy(you,c);
  var html=popArtHTML(c,c.type+" · "+c.cls,c.atk,c.hp,null);
  html+='<div class="pop-body">'+stepsHTML(1)+'<p class="pop-ability">'+esc(c.ability)+'</p><div class="pop-scroll">';
  html+='<p class="pop-group g-active">⚡ ACTIVE — PLAY THIS CARD</p>';
  if(c.type==="Faction")
    html+=row({id:"deploy-faction",cost:0,label:"🏳 Deploy Faction",desc:"+1 Core this turn and every turn (now "+you.factionInPlay+" → "+(you.factionInPlay+1)+"). 1 Faction per turn, like attaching Energy.",reason:why});
  else if(c.type==="Rank 1")
    html+=row({id:"deploy",cost:G.phase==="setup"?0:c.cost,label:"▶ Deploy "+esc(c.name),dmg:c.atk,
      desc:"Then pick an open "+E.lineOf(c)+" slot."+(G.phase==="setup"?" Costs "+c.cost+" Guard Core.":""),reason:why});
  else if(c.type==="Rank 2"){var t=E.rankUpTarget(you,c);
    html+=row({id:"rankup-hand",cost:c.cost,label:"⬆ Rank Up"+(t?" "+esc(t.card.name):""),dmg:c.atk,
      desc:"Evolve the vessel in place: damage & Tool stay, status clears.",reason:why});}
  else if(c.type==="Tool")
    html+=row({id:"equip-hand",cost:c.cost,label:"⚒ Equip Tool",desc:"Then pick the Warrior who carries it. "+c.cls+".",reason:why});
  html+=cardFxRowsHTML(c);
  html+='</div><div class="pop-foot"><button class="act-btn cancel" data-act="cancel">Cancel</button></div></div>';
  return html;
}
function ancestorPopupHTML(you,a){
  var c=a.card,opts=E.ancestorOptions(G,you,a);
  var why=a.used?"already in play / spent":G.phase!=="main"||G.turnSide!==0?"not your turn"
    :c.pips>you.factionInPlay?"needs "+c.pips+" Faction in play":you.core<8?"needs 8 Core (have "+you.core+")"
    :!opts.length?"no vessel or ally to sacrifice":null;
  var html=popArtHTML(c,"★ Ancestor · "+c.cls,c.atk,c.hp,null);
  html+='<div class="pop-body">'+stepsHTML(1)+'<p class="pop-ability">'+esc(c.ability)+'</p><div class="pop-scroll">'
    +'<p class="pop-group g-active">⚡ ACTIVE — COMMAND ZONE</p>'
    +row({id:"ancestor-go",cost:8,label:"★ Bring in "+esc(c.name.split(",")[0]),dmg:c.atk,
      desc:"Rank Up its vessel, or sacrifice another ally in its Line. Then pick who it replaces.",reason:why});
  html+=cardFxRowsHTML(c);
  html+='</div><div class="pop-foot"><button class="act-btn cancel" data-act="cancel">Cancel</button></div></div>';
  return html;
}
function fallenPopupHTML(you,h){
  var c=h.card;
  var why=G.phase!=="main"||G.turnSide!==0?"not your turn":E.nameOnBoard(you,c)?"already on table"
    :you.core<c.cost+1?"needs "+(c.cost+1)+" Core":!E.deploySlots(you,c).length?"no open slot":null;
  var html=popArtHTML(c,"♻ Fallen · "+c.cls,c.atk,c.hp,null);
  html+='<div class="pop-body">'+stepsHTML(1)+'<p class="pop-ability">'+esc(c.ability)+'</p><div class="pop-scroll">'
    +'<p class="pop-group g-active">⚡ ACTIVE — REDEPLOY</p>'
    +row({id:"redeploy",cost:c.cost+1,label:"♻ Redeploy "+esc(c.name),dmg:c.atk,desc:"Printed cost +1. Then pick an open slot.",reason:why})
    +cardFxRowsHTML(c)
    +'</div><div class="pop-foot"><button class="act-btn cancel" data-act="cancel">Cancel</button></div></div>';
  return html;
}
function confirmHTML(you){
  var a=sel.action,card=sel.card,target=sel.targetUnit,slot=sel.targetSlot;
  var title=a.label,body=a.confirm||"",costTxt=a.cost>0?"Spend "+a.cost+" Core":"No Core cost";
  if(a.resCost)costTxt="Spend "+a.resCost+" "+a.resCostName;
  var artCard=target?target.card:card;
  var html=popArtHTML(artCard,target?(target.isCommander?"👑 Commander":target.card.type)+" · "+target.cls:card.type+" · "+card.cls,
    target?E.atkOf(target.side===you?you:G.sides[1],target):card.atk,
    target?E.curHp(target.side===you?you:G.sides[1],target):card.hp,target?target.tool:null);
  html+='<div class="pop-body">'+stepsHTML(3)+'<div class="pop-scroll pop-confirm"><h3>'+esc(title)+"</h3>";
  if(a.evoFrom&&a.evoTo)
    html+='<div class="evo-row"><img src="'+a.evoFrom.img+'" alt=""><span class="evo-arrow">⬆</span><img src="'+a.evoTo.img+'" alt=""></div>';
  html+="<p>"+body+"</p><p><b>"+esc(costTxt)+"</b> · You have "+you.core+" Core"
    +(a.resCost?" · "+you.resource+" "+esc(a.resCostName):"")+".</p></div>"
    +'<div class="pop-foot"><button class="act-btn cancel" data-act="back">← Back</button>'
    +'<button class="act-btn big" data-act="confirm">✓ Confirm</button></div></div>';
  return html;
}
function renderActions(){
  var el=$("actions"),you=G.sides[0],pop=$("sel-pop"),card=$("sel-pop-card");
  /* step 2: targeting banner, board visible */
  if(sel&&sel.step===2){
    pop.classList.remove("open");
    el.innerHTML='<div class="step-banner"><span>Step 2 of 3 — '+esc(sel.action.targetPrompt)+"</span>"
      +'<button class="act-btn" data-act="back">← Back</button><button class="act-btn cancel" data-act="cancel">Cancel</button></div>';
    return;
  }
  /* step 1 / 3: popup */
  if(sel&&(sel.step===1||sel.step===3)){
    el.innerHTML="";
    card.innerHTML=sel.step===3?confirmHTML(you)
      :sel.kind==="unit"?unitPopupHTML(you,sel.unit)
      :sel.kind==="hand"?handPopupHTML(you,you.hand.find(function(h){return h.uid===sel.uid;}))
      :sel.kind==="ancestor"?ancestorPopupHTML(you,sel.anc)
      :sel.kind==="fallen"?fallenPopupHTML(you,you.discard.find(function(h){return h.uid===sel.uid;}))
      :confirmHTML(you);
    pop.classList.add("open");
    return;
  }
  pop.classList.remove("open");
  /* no selection: faction spend bar, labelled active vs passive */
  var html="";
  if(G.phase==="main"&&G.turnSide===0&&!busy){
    var id=you.faction.id,ui=FACTION_UI[id];
    var hasSpend=id==="mexica"||id==="maori"||id==="inca"||id==="mongol";
    var spendReady=factionSpendReady(you,0);
    html+="<span class='act-label'>"+(hasSpend
      ?(spendReady?'<span class="fx-tag fx-active">⚡ ACTIVE SPEND READY</span> '
        :'<span class="fx-tag fx-passive">⚡ ACTIVE SPEND</span> ')
      :'<span class="fx-tag fx-passive">◈ PASSIVE</span> ')
      +ui.icon+" "+esc(factionCounter(you))+"</span>";
    if(id==="mexica"||id==="maori"){
      var cmdOk=you.resource>=2&&!you.commander.acted;
      html+='<button class="act-btn" data-act="faction-cmd" '+(cmdOk?"":"disabled")
        +' title="'+(cmdOk?"Active spend ready":"Needs 2 "+E.RES_NAME[id]+" and an un-acted Commander")+'">'
        +(cmdOk?"⚡ ":"")+"Spend 2 "+E.RES_NAME[id]+": Commander +2 ATK"
        +(you.resource<2?" (have "+you.resource+")":you.commander.acted?" (Commander acted)":"")+"</button>";
    }
    if(id==="inca"){
      html+='<button class="act-btn" data-act="faction-draw" '+(you.resource>=2?"":"disabled")+'>'
        +(you.resource>=2?"⚡ ":"")+"Spend 2 Knots: draw 1"+(you.resource<2?" (have "+you.resource+")":"")+"</button>";
      var healOk=you.resource>=2&&E.allUnits(you).some(function(x){return !x.isCommander&&x.damage>0;});
      html+='<button class="act-btn" data-act="faction-heal-any" '+(healOk?"":"disabled")+'>'
        +(healOk?"⚡ ":"")+"Spend 2 Knots: heal ally 2"
        +(you.resource<2?" (have "+you.resource+")":!healOk?" (no hurt ally)":"")+"</button>";
    }
    if(id==="mongol"){
      var refOk=you.resource>=1&&E.allUnits(you).some(function(x){return x.acted;});
      html+='<button class="act-btn" data-act="faction-refresh-any" '+(refOk?"":"disabled")+'>'
        +(refOk?"⚡ ":"")+"Spend 1 Momentum: ally attacks again"
        +(you.resource<1?" (have 0)":!refOk?" (no acted ally)":"")+"</button>";
    }
  }
  el.innerHTML=html;
}
function clearSel(){sel=null;mode=null;}
function openSel(s){s.step=1;s.action=null;s.targets=null;s.slots=null;s.targetUnit=null;s.targetSlot=null;sel=s;render();}
function choose(id,handUid){
  var you=G.sides[0],u=sel.unit;
  function toTarget(action,targets,slots){sel.action=action;sel.targets=targets||null;sel.slots=slots||null;sel.step=2;render();}
  function toConfirm(action){sel.action=action;sel.step=3;render();}
  if(id==="passive"){inspectSel();return;}
  if(sel.kind==="unit"){
    sel.card=u.card;
    if(id==="attack")toTarget({id:id,label:"Attack · "+styleOf(u).name,cost:1,targetPrompt:"pick an enemy target for "+u.card.name+" ("+E.atkOf(you,u)+" ATK, 1 Core)"},E.legalTargets(G,you,u));
    else if(id==="channel")toConfirm({id:id,label:"🌀 Channel — "+u.card.name,cost:2,confirm:esc(channelDesc(u.card))});
    else if(id==="defend")toTarget({id:id,label:"🛡 Core Defend",cost:1,targetPrompt:"pick a Front Line ally to gain +1 Shield (1 Core)"},you.front.filter(Boolean));
    else if(id==="coreattack")toTarget({id:id,label:"⚔ Core Attack",cost:1,targetPrompt:"pick a Back Line ally to gain +1 ATK this turn (1 Core)"},you.back.filter(Boolean));
    else if(id==="move"){var p=E.unitPos(you,u),slots=[];
      ["front","back"].forEach(function(L){for(var c=0;c<3;c++)if(!you[L][c])slots.push({line:L,col:c});});
      var free=(you.faction.id==="mongol"||you.faction.id==="maori")&&!you.freeMoveUsed;
      toTarget({id:id,label:"↔ Move Line — "+u.card.name,cost:free?0:1,targetPrompt:"pick an empty slot to move "+u.card.name+" to"},null,slots);}
    else if(id==="rankup"){var h=you.hand.find(function(x){return x.uid===handUid;});
      toConfirm({id:id,label:"⬆ Rank Up → "+h.card.name,cost:h.card.cost,handUid:handUid,evoFrom:u.card,evoTo:h.card,
        confirm:esc(u.card.name)+" evolves into <b>"+esc(h.card.name)+"</b> ("+h.card.atk+"/"+h.card.hp+"). Damage &amp; Tool stay, status clears."});}
    else if(id==="ancestor"){var af=ancestorFor(you,u);
      toConfirm({id:"ancestor-unit",label:"★ Ancestor → "+af.anc.card.name,cost:8,ancIdx:af.idx,evoFrom:u.card,evoTo:af.anc.card,
        confirm:esc(u.card.name)+" becomes the Ancestor <b>"+esc(af.anc.card.name)+"</b> ("+af.anc.card.atk+"/"+af.anc.card.hp+")."});}
    else if(id==="equip"){var th=you.hand.find(function(x){return x.uid===handUid;});
      toConfirm({id:id,label:"⚒ Equip "+th.card.name,cost:th.card.cost,handUid:handUid,
        confirm:"Attach <b>"+esc(th.card.name)+"</b> to "+esc(u.card.name)+". "+esc(th.card.ability)});}
    else if(id==="faction-cmd")toConfirm({id:id,label:"Spend 2 "+E.RES_NAME[you.faction.id]+" — Commander +2 ATK",cost:0,resCost:2,resCostName:E.RES_NAME[you.faction.id],confirm:"Your Commander gains +2 ATK this turn."});
    else if(id==="faction-archer")toConfirm({id:id,label:"Spend 1 Tribute — Obsidian Archer +2 ATK",cost:0,resCost:1,resCostName:"Tribute",confirm:"Obsidian Archer gains +2 ATK this turn."});
    else if(id==="faction-patu")toConfirm({id:id,label:"Spend 1 Mana — Patu Duelist +1 ATK",cost:0,resCost:1,resCostName:"Mana",confirm:"Patu Duelist gains +1 ATK this turn."});
    else if(id==="faction-waka")toConfirm({id:id,label:"Spend 2 Mana — Waka Archer volleys again",cost:0,resCost:2,resCostName:"Mana",confirm:"Waka Archer may attack again at −1 ATK."});
    else if(id==="faction-heal")toConfirm({id:id,label:"Spend 2 Knots — Heal "+u.card.name+" 2",cost:0,resCost:2,resCostName:"Knots",confirm:"Heal "+esc(u.card.name)+" for 2 HP."});
    else if(id==="faction-atk")toConfirm({id:id,label:"Spend 1 Knot — "+u.card.name+" +1 ATK",cost:0,resCost:1,resCostName:"Knots",confirm:esc(u.card.name)+" gains +1 ATK this turn."});
    else if(id==="faction-refresh")toConfirm({id:id,label:"Spend 1 Momentum — "+u.card.name+" attacks again",cost:0,resCost:1,resCostName:"Momentum",confirm:esc(u.card.name)+" may act a second time."});
    return;
  }
  if(sel.kind==="hand"){
    var hh=you.hand.find(function(x){return x.uid===sel.uid;});sel.card=hh.card;
    if(id==="deploy-faction")toConfirm({id:id,label:"🏳 Deploy Faction — "+hh.card.name,cost:0,confirm:"Attach Faction: +1 Core this turn and every turn ("+you.factionInPlay+" → "+(you.factionInPlay+1)+" Core/turn)."});
    else if(id==="deploy")toTarget({id:id,label:"Deploy "+hh.card.name,cost:G.phase==="setup"?0:hh.card.cost,
      targetPrompt:"pick an open slot for "+hh.card.name},null,E.deploySlots(you,hh.card));
    else if(id==="rankup-hand"){var t=E.rankUpTarget(you,hh.card);
      toConfirm({id:id,label:"⬆ Rank Up → "+hh.card.name,cost:hh.card.cost,evoFrom:t.card,evoTo:hh.card,
        confirm:esc(t.card.name)+" evolves into <b>"+esc(hh.card.name)+"</b> ("+hh.card.atk+"/"+hh.card.hp+"). Damage &amp; Tool stay, status clears."});}
    else if(id==="equip-hand")toTarget({id:id,label:"⚒ Equip "+hh.card.name,cost:hh.card.cost,
      targetPrompt:"pick the Warrior who carries "+hh.card.name},E.allUnits(you).filter(function(x){return E.toolLegal(you,hh.card,x);}));
    return;
  }
  if(sel.kind==="ancestor"){
    sel.card=sel.anc.card;
    if(id==="ancestor-go"){var opts=E.ancestorOptions(G,you,sel.anc);sel.opts=opts;
      toTarget({id:id,label:"★ Bring in "+sel.anc.card.name,cost:8,
        targetPrompt:"pick the vessel to Rank Up, or an ally to sacrifice"},opts.map(function(o){return o.unit;}));}
    return;
  }
  if(sel.kind==="fallen"){
    var fh=you.discard.find(function(x){return x.uid===sel.uid;});sel.card=fh.card;
    if(id==="redeploy")toTarget({id:id,label:"♻ Redeploy "+fh.card.name,cost:fh.card.cost+1,
      targetPrompt:"pick an open slot for "+fh.card.name},null,E.deploySlots(you,fh.card));
  }
}
function targetPicked(unit,slot){
  var you=G.sides[0],a=sel.action;
  sel.targetUnit=unit||null;sel.targetSlot=slot||null;sel.step=3;
  if(a.id==="attack")a.confirm=esc(sel.unit.card.name)+" attacks <b>"+esc(unit.card.name)+"</b> for <b>"+E.atkOf(you,sel.unit)+" damage</b> ("+styleOf(sel.unit).name+"). Target has "+E.curHp(G.sides[1],unit)+" HP"+(unit.shield?" + 🛡"+unit.shield+" Shield":"")+".";
  else if(a.id==="defend")a.confirm="Give <b>"+esc(unit.card.name)+"</b> +1 Shield.";
  else if(a.id==="coreattack")a.confirm="Give <b>"+esc(unit.card.name)+"</b> +1 ATK this turn.";
  else if(a.id==="move")a.confirm="Move <b>"+esc(sel.unit.card.name)+"</b> to "+slot.line+" column "+(slot.col+1)+".";
  else if(a.id==="deploy"){var h=you.hand.find(function(x){return x.uid===sel.uid;});
    a.confirm="Deploy <b>"+esc(h.card.name)+"</b> ("+h.card.atk+"/"+h.card.hp+") to "+slot.line+" column "+(slot.col+1)+"."
      +(G.phase==="setup"?" Costs "+h.card.cost+" Guard Core.":"");}
  else if(a.id==="equip-hand"){var th=you.hand.find(function(x){return x.uid===sel.uid;});
    a.confirm="Attach <b>"+esc(th.card.name)+"</b> to "+esc(unit.card.name)+". "+esc(th.card.ability);}
  else if(a.id==="ancestor-go"){var opt=sel.opts.find(function(o){return o.unit===unit;});
    a.evoFrom=unit.card;a.evoTo=sel.anc.card;
    a.confirm=opt.kind==="vessel"?esc(unit.card.name)+" Rank Ups into the Ancestor <b>"+esc(sel.anc.card.name)+"</b>."
      :"Sacrifice "+esc(unit.card.name)+" to bring in the Ancestor <b>"+esc(sel.anc.card.name)+"</b> in its place.";}
  else if(a.id==="redeploy"){var fh=you.discard.find(function(x){return x.uid===sel.uid;});
    a.confirm="Redeploy <b>"+esc(fh.card.name)+"</b> to "+slot.line+" column "+(slot.col+1)+".";}
  else if(a.id==="faction-heal-any")a.confirm="Heal <b>"+esc(unit.card.name)+"</b> for 2 HP.";
  else if(a.id==="faction-refresh-any")a.confirm="<b>"+esc(unit.card.name)+"</b> may attack again.";
  render();
}
function confirmAction(){
  var you=G.sides[0],a=sel.action,u=sel.unit,t=sel.targetUnit,slot=sel.targetSlot;
  if(a.id==="attack"){var cpu=G.sides[1];E.doAttack(G,you,u,t,E.aiWantsBreak(G,cpu,u,t));}
  else if(a.id==="channel")E.doChannel(G,you,u);
  else if(a.id==="defend")E.doCoreDefend(G,you,t);
  else if(a.id==="coreattack")E.doCoreAttack(G,you,t);
  else if(a.id==="move")E.doMove(G,you,u,slot);
  else if(a.id==="rankup"){E.doRankUp(G,you,a.handUid);flashUid=u.uid;}
  else if(a.id==="ancestor-unit"){E.doAncestor(G,you,you.ancestors[a.ancIdx],{kind:"vessel",unit:u});flashUid=u.uid;}
  else if(a.id==="equip")E.doEquip(G,you,a.handUid,u);
  else if(a.id==="faction-cmd")E.doResource(G,you);
  else if(a.id==="faction-archer")E.doResource(G,you,u,"archer");
  else if(a.id==="faction-patu")E.doResource(G,you,u,"patu");
  else if(a.id==="faction-waka")E.doResource(G,you,u,"waka");
  else if(a.id==="faction-heal")E.doResource(G,you,u,"heal");
  else if(a.id==="faction-atk")E.doResource(G,you,u,"atk");
  else if(a.id==="faction-refresh")E.doResource(G,you,u);
  else if(a.id==="deploy-faction")E.doDeployFaction(G,you,sel.uid);
  else if(a.id==="deploy")E.doDeployRank1(G,you,sel.uid,slot);
  else if(a.id==="rankup-hand"){var vessel=E.rankUpTarget(you,sel.card);E.doRankUp(G,you,sel.uid);if(vessel)flashUid=vessel.uid;}
  else if(a.id==="equip-hand")E.doEquip(G,you,sel.uid,t);
  else if(a.id==="ancestor-go"){var opt=sel.opts.find(function(o){return o.unit===t;});
    var nu=E.doAncestor(G,you,sel.anc,opt);if(nu)flashUid=nu.uid;}
  else if(a.id==="redeploy")E.doRedeploy(G,you,sel.uid,slot);
  else if(a.id==="faction-draw")E.doResource(G,you);
  else if(a.id==="faction-heal-any")E.doResource(G,you,t,"heal");
  else if(a.id==="faction-refresh-any")E.doResource(G,you,t);
  clearSel();render();
}
function inspectSel(){
  var you=G.sides[0];
  if(!sel)return;
  if(sel.kind==="unit")inspectUnit(you,sel.unit);
  else if(sel.kind==="hand"){var h=you.hand.find(function(x){return x.uid===sel.uid;});if(h)showInspect(h.card,"In your hand.");}
  else if(sel.kind==="ancestor")showInspect(sel.anc.card,"Command Zone — 8 Core to bring in.");
  else if(sel.kind==="fallen"){var f=you.discard.find(function(x){return x.uid===sel.uid;});if(f)showInspect(f.card,"Fallen — redeploy for "+(f.card.cost+1)+" Core.");}
  else if(sel.card)showInspect(sel.card,"");
}
function startBattle(){
  closeEndgame();endgameFor=null;
  G=E.createGame(FACTIONS,pickYou,pickCpu);
  G.sides[1].aiLevel=pickDifficulty; G.difficulty=pickDifficulty;
  E.aiSetup(G,G.sides[1]);
  clearSel();busy=false;prevHp={};flashUid=null;seenDrawSeq=0;drawnUids={};drawPhaseUntil=0;closeLogPop();seenLogTotal=G.logTotal;clearAnims();
  $("battle-setup").style.display="none";
  $("battle-game").style.display="grid";
  G._playerBreakPrompt=function(attacker,target,done){
    var bd=E.breakDefender(G,G.sides[0],target);
    showPrompt("🛡️ Core Break?","CPU's "+attacker.card.name+" ("+E.atkOf(G.sides[1],attacker)+" ATK) attacks your "+target.card.name+
      ". Only "+bd.defender.card.name+", directly in front, can Core Break"+(bd.free?" for free (Ancestor)":" for 1 Core")+
      " to negate it and gain +1 Shield. You have "+G.sides[0].core+" Core reserved.",
      [{label:"Core Break!",fn:function(){done(true);render();cpuLoop();}},
       {label:"Let it hit",fn:function(){done(false);render();cpuLoop();}}]);
    render();
    return "prompt";
  };
  render();
  showIntro();
}
function openLogPop(){
  if(!G)return;
  $("log-pop").classList.add("open");
  seenLogTotal=G.logTotal;render();
  var el=$("battle-log");el.scrollTop=el.scrollHeight;
}
function closeLogPop(){$("log-pop").classList.remove("open");$("log-full").classList.remove("open");}
function openFxLegend(title,desc){
  var tip=$("fx-tip");
  if(title){$("fx-tip-title").textContent=title;$("fx-tip-body").textContent=desc||"";tip.classList.add("show");}
  else tip.classList.remove("show");
  $("fx-legend").classList.add("open");
}
function closeFxLegend(){$("fx-legend").classList.remove("open");}
if(typeof window!=="undefined")window.AncestorFx={classifyCardFx:classifyCardFx,cardPills:cardPills};
var GREETINGS={
  "onna-musha":"The crane has already marked you. Bow, or be folded.",
  "norse":"The wall does not move. Come and break yourself on it.",
  "agojie":"The sun rises with us. You will burn before it sets.",
  "mexica":"The calendar has your name written in blood-red ink.",
  "mongol":"Hear the hooves? That is your future leaving without you.",
  "roman":"Formation is law. You are about to be out of formation.",
  "egyptian":"Death is only a door, little one. I hold every key.",
  "maori":"The ancestors stand behind me. Who stands behind you?",
  "persian":"Look upon the sun — and learn why you must blink.",
  "inca":"Every knot I tie is a debt. Yours comes due today."
};
var introTimers=[],introStage=null;
function introReduced(){return window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;}
function introTimer(fn,ms){introTimers.push(setTimeout(fn,introReduced()?60:ms));}
function closeIntro(){
  introTimers.forEach(clearTimeout);introTimers=[];introStage=null;
  var el=$("intro");if(el)el.classList.remove("open");
}
function commanderPanel(side,who,extra){
  var c=side.commander.card,ui=FACTION_UI[side.faction.id];
  return '<div class="vs-panel '+who+'" style="--dot:'+side.faction.accent+'">'
    +'<img src="'+c.img+'" alt="">'
    +'<div class="vs-id"><span class="vs-who">'+(who==="cpu"?"⚔️ CPU · ":"👑 You · ")+ui.icon+" "+esc(side.faction.name)+"</span>"
    +'<span class="vs-name">'+esc(c.name)+"</span>"+extra+"</div></div>";
}
function showIntro(){
  if(!G)return;
  $("intro").classList.add("open");
  introStage="vs";
  var cpu=G.sides[1],you=G.sides[0];
  $("intro-inner").innerHTML=
    commanderPanel(cpu,"cpu",'<span class="vs-greet">“'+esc(GREETINGS[cpu.faction.id]||"Come, then.")+'”</span>')
    +'<div class="vs-badge">VS</div>'
    +commanderPanel(you,"you",'<span class="vs-greet you-greet">Your Commander — '+you.life+" life. Coin flip decides who goes first.</span>")
    +'<div class="intro-foot"><button class="big-btn" data-intro-next>Tap to continue ▶</button></div>';
}
function introCoin(){
  introStage="coin";
  var you=G.sides[0],cpu=G.sides[1],youFirst=G.firstSide===0;
  $("intro-inner").innerHTML=
    '<div class="intro-center"><h2 class="intro-title">🪙 Coin flip</h2>'
    +'<p class="intro-sub">Fair 50/50 — winner goes first, second player draws 2 on their first turn.</p>'
    +'<div class="coin-wrap"><div class="coin" id="coin">'
    +'<div class="coin-face front"><img src="'+you.commander.card.thumb+'" alt=""><span>YOU</span></div>'
    +'<div class="coin-face back"><img src="'+cpu.commander.card.thumb+'" alt=""><span>CPU</span></div>'
    +'</div></div>'
    +'<p class="coin-result" id="coin-result">Flipping…</p>'
    +'<div class="intro-foot"><button class="big-btn" data-intro-next disabled>Draw opening hands ▶</button></div></div>';
  var coin=$("coin"),spins=introReduced()?0:1440;
  requestAnimationFrame(function(){requestAnimationFrame(function(){
    coin.style.transform="rotateY("+(spins+(youFirst?0:180))+"deg)";
  });});
  introTimer(function(){
    var r=$("coin-result");
    if(r)r.innerHTML=youFirst
      ?"👑 <b>You go first!</b><br><small>You draw 1 on Turn 1 — CPU draws 2 on its first turn.</small>"
      :"⚔️ <b>CPU goes first!</b><br><small>You draw 2 on your first turn as compensation.</small>";
    var b=$("intro-inner").querySelector("[data-intro-next]");if(b)b.disabled=false;
  },1750);
}
function introDraw(){
  introStage="draw";
  var you=G.sides[0],cpu=G.sides[1];
  var cpuOpening=cpu.hand.length+cpu.setupCount+(cpu.setupFactionDone?1:0); /* 7 dealt, guard already set */
  var r1=you.hand.filter(function(h){return h.card.type==="Rank 1";}).length;
  var fa=you.hand.filter(function(h){return h.card.type==="Faction";}).length;
  $("intro-inner").innerHTML=
    '<div class="intro-center draw-stage"><h2 class="intro-title">🃏 Opening hands</h2>'
    +'<p class="intro-sub">CPU draws '+cpuOpening+' face-down…</p>'
    +'<div class="draw-row cpu-row">'+Array.from({length:cpuOpening}).map(function(_,i){
        return '<span class="card-back" style="animation-delay:'+(i*130)+'ms">'+FACTION_UI[cpu.faction.id].icon+"</span>";}).join("")+"</div>"
    +'<p class="intro-sub">Your opening '+you.hand.length+' — Guard check: '+r1+' Rank 1 · '+fa+' Faction</p>'
    +'<div class="draw-row you-row">'+you.hand.map(function(h,i){
        return '<span class="draw-card" style="animation-delay:'+(350+i*150)+'ms"><img src="'+h.card.thumb+'" alt="">'
          +"<small>"+esc(h.card.name)+"</small></span>";}).join("")+"</div>"
    +'<div class="intro-foot"><button class="big-btn" data-intro-next disabled>Set your guard ▶</button></div></div>';
  introTimer(function(){
    var b=$("intro-inner").querySelector("[data-intro-next]");if(b)b.disabled=false;
  },350+you.hand.length*150+450);
}
function introNext(){
  if(introStage==="vs")introCoin();
  else if(introStage==="coin")introDraw();
  else{closeIntro();render();}
}
/* ---------- battle end: victory / defeat / forfeit sequence ---------- */
var endgameFor=null,endgameTimers=[];
function endgameTimer(fn,ms){endgameTimers.push(setTimeout(fn,ms));}
function closeEndgame(){
  endgameTimers.forEach(clearTimeout);endgameTimers=[];
  var el=$("endgame");if(!el)return;
  el.className="";el.removeAttribute("style");
  $("endgame-inner").innerHTML="";
}
function skipEndgame(){
  var el=$("endgame");
  if(!el||!el.classList.contains("open")||el.classList.contains("settled"))return;
  endgameTimers.forEach(clearTimeout);endgameTimers=[];
  el.classList.add("final","settled");
}
function scheduleEndgame(){
  if(!G||G.phase!=="over"||endgameFor===G)return;
  endgameFor=G;
  var game=G;
  /* let the final blow / KO animation land on the table first */
  var delay=G.forfeited?320:animReduced()?90:780;
  endgameTimer(function(){if(G===game&&G.phase==="over")showEndgame();},delay);
}
function endgameShards(img){
  var xs=[0,34,64,100],ys=[0,36,68,100],out="";
  for(var r=0;r<3;r++)for(var c=0;c<3;c++){
    var j=function(){return (Math.random()*7-3.5).toFixed(1);};
    var pts=[[xs[c],ys[r]],[xs[c+1],ys[r]],[xs[c+1],ys[r+1]],[xs[c],ys[r+1]]]
      .map(function(p){return (p[0]+ +j())+"% "+(p[1]+ +j())+"%";}).join(",");
    var dx=(c-1)*(90+Math.random()*150),dy=(r-1)*(60+Math.random()*90)+70,
        rot=((Math.random()*56-28).toFixed(0))+"deg";
    out+='<span class="end-shard" style="background-image:url(\''+img+'\');clip-path:polygon('+pts+');'
      +'--sx:'+dx.toFixed(0)+'px;--sy:'+dy.toFixed(0)+'px;--sr:'+rot+'"></span>';
  }
  return out;
}
function endgamePieces(kind,accent){
  if(animReduced()||kind==="forfeit"||kind==="draw")return "";
  var win=kind==="win",n=win?84:28,out="";
  var palette=win?[accent,"#ffd166","#ffffff","color-mix(in srgb,"+accent+" 55%,#ffffff)"]
                 :["#9ca3af","#6b7280","#d1d5db"];
  for(var i=0;i<n;i++){
    var w=win?6+Math.random()*7:3+Math.random()*4,
        h=win?w*(Math.random()<.45?1:2.1):w,
        delay=(win?1.45:0.95)+Math.random()*(win?1.15:1.6),
        dur=(win?2.5:3.4)+Math.random()*1.5;
    out+='<span class="end-piece" style="left:'+(Math.random()*100).toFixed(1)+'%;width:'+w.toFixed(1)
      +'px;height:'+h.toFixed(1)+'px;background:'+palette[i%palette.length]
      +';border-radius:'+(Math.random()<.35?"50%":"2px")
      +';--drift:'+((Math.random()*170-85).toFixed(0))+'px;--rot:'+((Math.random()*900-450).toFixed(0))
      +'deg;--delay:'+delay.toFixed(2)+'s;--dur:'+dur.toFixed(2)+'s"></span>';
  }
  return '<div class="end-confetti" aria-hidden="true">'+out+"</div>";
}
function showEndgame(){
  if(!G)return;
  var you=G.sides[0],cpu=G.sides[1];
  var kind=G.forfeited?"forfeit":G.winner===0?"win":G.winner===1?"defeat":"draw";
  var hero=(kind==="win"||kind==="draw")?you:cpu;
  var loser=kind==="win"?cpu:you;
  var banner=kind==="win"?"VICTORY":kind==="defeat"?"DEFEAT":kind==="forfeit"?"FORFEIT":"DRAW";
  var sub=kind==="win"
    ?"<b>"+esc(you.commander.card.name)+"</b> · "+esc(you.faction.name)+" — the CPU Commander has fallen."
    :kind==="defeat"
    ?"Your Commander has fallen — <b>"+esc(cpu.commander.card.name)+"</b> ("+esc(cpu.faction.name)+") wins."
    :kind==="forfeit"
    ?"You yielded the field — <b>"+esc(cpu.commander.card.name)+"</b> ("+esc(cpu.faction.name)+") wins."
    :"Round cap reached — Commander life is level. Nobody falls today.";
  var ancUsed=you.ancestors.filter(function(a){return a.used;}).length;
  var stats=[
    [Math.min(G.round,40),"","Rounds"],
    [Math.max(0,you.life),"/"+you.maxLife,"Your life left"],
    [ancUsed,"/2","Ancestors deployed"],
    [you.kos||0,"","Your KOs"]
  ].map(function(s){
    return '<div class="end-stat"><span class="v">'+s[0]+(s[1]?'<small>'+s[1]+"</small>":"")
      +'</span><span class="k">'+s[2]+"</span></div>";
  }).join("");
  var fall=(kind==="win"||kind==="defeat")
    ?'<div class="end-fall" aria-hidden="true"><div class="end-fall-panel">'
      +'<img src="'+loser.commander.card.img+'" alt="">'
      +endgameShards(loser.commander.card.img)
      +'</div><p class="end-fall-cap">⚔️ '+esc(loser.commander.card.name)+" has fallen</p></div>"
      +'<div class="end-flash" aria-hidden="true"></div>'
    :"";
  var el=$("endgame");
  el.className="open "+kind;
  el.style.setProperty("--end-accent",hero.faction.accent);
  el.style.setProperty("--end-loser",loser.faction.accent);
  el.setAttribute("aria-label",banner+" — battle result");
  $("endgame-inner").innerHTML=
    '<img class="end-hero" src="'+hero.commander.card.img+'" alt="">'
    +'<div class="end-glow" aria-hidden="true"></div><div class="end-burst" aria-hidden="true"></div>'
    +'<div class="end-shade" aria-hidden="true"></div>'
    +'<div class="end-content"><h2 class="end-banner">'+banner+'</h2><div class="end-rule"></div>'
    +'<p class="end-sub">'+sub+"</p>"
    +'<div class="end-stats" aria-label="Battle recap">'+stats+"</div>"
    +'<div class="end-btns"><button class="big-btn" data-end="rematch">⚔️ Rematch</button>'
    +'<button class="act-btn" data-end="change">Change decks</button>'
    +'<button class="act-btn end-board" data-end="board">View board</button></div></div>'
    +fall+endgamePieces(kind,hero.faction.accent)
    +'<button id="end-skip" data-end="skip" aria-label="Skip to result">Skip ⏭</button>'
    +'<p class="end-hint">Tap anywhere to skip to the result</p>';
  if(animReduced()){el.classList.add("final","settled");return;}
  var settleMs=kind==="win"?2650:kind==="defeat"?2200:820;
  endgameTimer(function(){el.classList.add("settled");},settleMs);
  try{el.focus({preventScroll:true});}catch(e){}
}
function showPrompt(title,text,buttons){
  $("prompt-title").textContent=title;$("prompt-text").textContent=text;
  var box=$("prompt-btns");box.innerHTML="";
  buttons.forEach(function(b){var btn=document.createElement("button");btn.className="act-btn big";btn.textContent=b.label;
    btn.addEventListener("click",function(){$("prompt").style.display="none";b.fn();});box.appendChild(btn);});
  $("prompt").style.display="flex";
}
function cpuLoop(){
  if(!G||G.winner!=null||G.turnSide!==1){busy=false;render();return;}
  busy=true;render();
  setTimeout(function(){
    if(!G||G.winner!=null){busy=false;render();return;}
    var acted=E.aiStep(G,G.sides[1]);
    if(acted==="prompt"){render();return;}
    render();
    if(G.winner!=null){busy=false;render();return;}
    if(acted){cpuLoop();}
    else{busy=false;E.endTurn(G);clearSel();render();}
  },650);
}
document.addEventListener("DOMContentLoaded",function(){
  $("tab-browse").addEventListener("click",function(){closeLogPop();closeIntro();closeEndgame();clearAnims();showView(false);});
  $("tab-battle").addEventListener("click",function(){showView(true);});
  $("btn-log-full").addEventListener("click",function(){
    if(!G)return;
    $("log-full-body").innerHTML=G.log.map(function(l){return "<div>"+esc(l)+"</div>";}).join("");
    $("log-full").classList.add("open");
    $("log-full-body").scrollTop=$("log-full-body").scrollHeight;
  });
  $("btn-log-close").addEventListener("click",function(){$("log-full").classList.remove("open");render();});
  $("btn-log").addEventListener("click",openLogPop);
  $("btn-log-pop-close").addEventListener("click",function(){closeLogPop();render();});
  $("log-pop").addEventListener("click",function(ev){if(ev.target===$("log-pop")){closeLogPop();render();}});
  $("btn-fx-legend").addEventListener("click",function(ev){ev.stopPropagation();openFxLegend();});
  $("btn-fx-legend-close").addEventListener("click",closeFxLegend);
  $("fx-legend").addEventListener("click",function(ev){if(ev.target===$("fx-legend"))closeFxLegend();});
  document.addEventListener("click",function(ev){
    var pill=ev.target.closest&&ev.target.closest("#i-fx [data-fx-title]");
    if(pill)openFxLegend(pill.dataset.fxTitle,pill.dataset.fxDesc);
  });
  document.addEventListener("keydown",function(ev){
    if(ev.key==="Escape"&&$("endgame").classList.contains("open")){
      if($("endgame").classList.contains("settled"))closeEndgame();else skipEndgame();return;}
    if(ev.key==="Escape"&&$("fx-legend").classList.contains("open")){closeFxLegend();return;}
    if(ev.key==="Escape"&&$("log-pop").classList.contains("open")){closeLogPop();render();}
  });
  var pressTimer=null,suppressClickUntil=0;
  $("battle-game").addEventListener("contextmenu",function(ev){
    var el=ev.target.closest("[data-uid],[data-hand],[data-anc],[data-fallen]");
    if(el&&inspectFromEl(el))ev.preventDefault();
  });
  $("battle-game").addEventListener("pointerdown",function(ev){
    var el=ev.target.closest("[data-uid],[data-hand],[data-anc],[data-fallen]");
    if(!el)return;
    pressTimer=setTimeout(function(){if(inspectFromEl(el))suppressClickUntil=Date.now()+600;},550);
  });
  ["pointerup","pointercancel","pointerleave"].forEach(function(t){
    $("battle-game").addEventListener(t,function(){if(pressTimer)clearTimeout(pressTimer);});
  });
  $("intro-skip").addEventListener("click",function(ev){ev.stopPropagation();closeIntro();render();});
  $("intro").addEventListener("click",function(ev){
    var next=ev.target.closest("[data-intro-next]");
    if(next){if(!next.disabled)introNext();return;}
    if(introStage==="vs")introNext(); /* tap anywhere on the VS splash */
  });
  $("btn-forfeit").addEventListener("click",function(ev){
    ev.stopPropagation();
    if(!G||G.phase==="over")return;
    showPrompt("🏳 Forfeit this battle?",
      "Your Commander will fall and this counts as a loss. You can rematch or change decks right after.",
      [{label:"🏳 Yes, forfeit",fn:function(){
          if(!G||G.phase==="over")return;
          G.forfeited=true;G.winner=1;G.phase="over";busy=false;clearSel();
          G.logFn("🏳 You forfeit — "+G.sides[1].label+" ("+G.sides[1].faction.name+") wins.");
          render();
        }},
       {label:"Keep fighting",fn:function(){render();}}]);
    render();
  });
  $("btn-start").addEventListener("click",startBattle);
  $("btn-rematch").addEventListener("click",startBattle);
  $("btn-change").addEventListener("click",function(){closeEndgame();$("battle-game").style.display="none";$("battle-setup").style.display="block";G=null;clearSel();closeLogPop();closeIntro();clearAnims();buildPickers();});
  $("btn-quit").addEventListener("click",function(){closeEndgame();$("battle-game").style.display="none";$("battle-setup").style.display="block";G=null;clearSel();closeLogPop();closeIntro();clearAnims();buildPickers();});
  $("endgame").addEventListener("click",function(ev){
    var b=ev.target.closest&&ev.target.closest("[data-end]");
    if(!b){skipEndgame();return;} /* tap anywhere skips to the result */
    var act=b.dataset.end;
    if(act==="skip")skipEndgame();
    else if(act==="rematch")startBattle();
    else if(act==="change")$("btn-change").click();
    else if(act==="board")closeEndgame();
  });
  $("btn-end").addEventListener("click",function(){
    if(!G||busy)return;
    if(G.phase==="setup"){
      if(!G.sides[0].setupFactionDone){var f=G.sides[0].hand.find(function(h){return h.card.type==="Faction";});
        if(f)E.doDeployFaction(G,G.sides[0],f.uid);}
      G.sides[0].setupDone=true;clearSel();E.startTurn(G,G.firstSide);render();
      if(G.firstSide===1)cpuLoop();return;
    }
    if(G.phase==="main"&&G.turnSide===0){clearSel();drawnUids={};E.endTurn(G);render();cpuLoop();}
  });
  function handleAct(act){
    var you=G.sides[0];
    if(act==="cancel"){clearSel();render();return;}
    if(act==="back"){
      if(sel.step===3&&sel.action&&(sel.targets||sel.slots)){sel.step=2;sel.targetUnit=null;sel.targetSlot=null;}
      else if(sel.kind==="faction"){clearSel();}
      else{sel.step=1;sel.action=null;sel.targets=null;sel.slots=null;}
      render();return;
    }
    if(act==="confirm"){confirmAction();return;}
    if(act==="inspect"){inspectSel();return;}
    /* faction spend bar (no selection) */
    if(act==="faction-cmd"){sel={kind:"faction",card:you.commander.card,step:3,unit:you.commander,
      action:{id:"faction-cmd",label:"Spend 2 "+E.RES_NAME[you.faction.id]+" — Commander +2 ATK",cost:0,resCost:2,resCostName:E.RES_NAME[you.faction.id],confirm:"Your Commander gains +2 ATK this turn."}};render();return;}
    if(act==="faction-draw"){sel={kind:"faction",card:you.commander.card,step:3,
      action:{id:"faction-draw",label:"Spend 2 Knots — Draw 1",cost:0,resCost:2,resCostName:"Knots",confirm:"Draw 1 card."}};render();return;}
    if(act==="faction-heal-any"){sel={kind:"faction",card:you.commander.card,step:2,
      targets:E.allUnits(you).filter(function(x){return !x.isCommander&&x.damage>0;}),
      action:{id:"faction-heal-any",label:"Spend 2 Knots — Heal ally 2",cost:0,resCost:2,resCostName:"Knots",targetPrompt:"pick an ally to heal 2 (2 Knots)"}};render();return;}
    if(act==="faction-refresh-any"){sel={kind:"faction",card:you.commander.card,step:2,
      targets:E.allUnits(you).filter(function(x){return x.acted;}),
      action:{id:"faction-refresh-any",label:"Spend 1 Momentum — Ally attacks again",cost:0,resCost:1,resCostName:"Momentum",targetPrompt:"pick an acted ally to attack again (1 Momentum)"}};render();return;}
  }
  $("sel-pop").addEventListener("click",function(ev){
    if(ev.target===$("sel-pop")){clearSel();render();return;}
    var ch=ev.target.closest("[data-choose]");
    if(ch&&!ch.disabled){choose(ch.dataset.choose,ch.dataset.handuid!=null?+ch.dataset.handuid:null);return;}
    var ab=ev.target.closest("[data-act]");
    if(ab)handleAct(ab.dataset.act);
  });
  $("battle-game").addEventListener("click",function(ev){
    if(Date.now()<suppressClickUntil)return;
    /* tap an effect badge/pill for its explanation (targeting keeps priority) */
    var fxEl=ev.target.closest&&ev.target.closest("[data-fx-title]");
    if(fxEl&&!(sel&&sel.step===2)){openFxLegend(fxEl.dataset.fxTitle,fxEl.dataset.fxDesc);return;}
    if(!G||busy)return;
    var you=G.sides[0];
    var actBtn=ev.target.closest("[data-act]");
    if(actBtn){handleAct(actBtn.dataset.act);return;}
    /* step 2 targeting */
    if(sel&&sel.step===2){
      var slotBtn=ev.target.closest("[data-slot]");
      if(slotBtn&&sel.slots){var parts=slotBtn.dataset.slot.split(":");
        var slot={line:parts[0],col:+parts[1]};
        if(sel.slots.some(function(x){return x.line===slot.line&&x.col===slot.col;})){targetPicked(null,slot);return;}}
      var uBtn=ev.target.closest("[data-uid]");
      if(uBtn&&sel.targets){var side=G.sides[+uBtn.dataset.side];
        var unit=E.allUnits(side).find(function(x){return x.uid===+uBtn.dataset.uid;});
        if(unit&&sel.targets.indexOf(unit)>=0){targetPicked(unit,null);return;}}
      return; /* stay in targeting; Back/Cancel in banner */
    }
    var handBtn=ev.target.closest("[data-hand]");
    if(handBtn){var h=you.hand.find(function(x){return x.uid===+handBtn.dataset.hand;});
      if(h)openSel({kind:"hand",uid:h.uid,card:h.card});return;}
    var ancBtn=ev.target.closest("[data-anc]");
    if(ancBtn){
      if(ancBtn.dataset.side==="0"){var anc=you.ancestors[+ancBtn.dataset.anc];
        openSel({kind:"ancestor",anc:anc,card:anc.card});}
      else inspectFromEl(ancBtn);
      return;
    }
    var fallenBtn=ev.target.closest("[data-fallen]");
    if(fallenBtn){var fh=you.discard.find(function(x){return x.uid===+fallenBtn.dataset.fallen;});
      if(fh)openSel({kind:"fallen",uid:fh.uid,card:fh.card});return;}
    var unitBtn=ev.target.closest("[data-uid]");
    if(unitBtn){
      var sideIdx=+unitBtn.dataset.side,side=G.sides[sideIdx];
      var unit2=E.allUnits(side).find(function(x){return x.uid===+unitBtn.dataset.uid;});if(!unit2)return;
      if(sideIdx===0&&G.phase==="main"&&G.turnSide===0)openSel({kind:"unit",unit:unit2,card:unit2.card});
      else inspectUnit(side,unit2);
    }
  });
});
})();
