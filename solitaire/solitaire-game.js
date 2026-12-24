const kingdomSolitaire=Boolean(document.querySelector('meta[name="kingdom-solitaire"]'));
let kingdomRun=null, kingdomBusy=false, kingdomSubmitting=false;
const selectedSolitaireCharacter=()=>window.MiniGame?.selectedCharacter?.()||'towa';

async function solitaireRequest(action, data, keepalive=false){
 const response=await fetch('/api/kingdom/solitaire/'+action,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive
 });
 if(!response.ok){
  const error=new Error('王国との通信に失敗しました（HTTP '+response.status+'）。');
  error.status=response.status;
  throw error;
 }
 return response.json();
}

async function changeSolitaireCharacter(character){
 if(kingdomBusy||autoRunning||kingdomSubmitting)throw new Error('処理が終わってから切り替えてね。');
 if(!kingdomRun||finished)return;
 kingdomBusy=true;
 try{
  const id=kingdomRun.id;
  const reply=await solitaireRequest('character',{id,character});
  if(reply?.id!==id||reply.character!==character)throw new Error('キャラクターの切替を確認できませんでした。');
  kingdomRun.character=reply.character;
  persist();
 }finally{kingdomBusy=false;}
}

async function unlockKingdomSolitaireHint(){
 if(!kingdomRun||finished)throw new Error('対象のゲームが見つかりません。');
 try{await solitaireRequest('hint-unlock',{id:kingdomRun.id});}
 catch(error){
  if(error.status===409)throw new Error('本日の楽曲視聴80％をまだ確認できません。');
  throw error;
 }
}

let clockUpdates=Promise.resolve();
function updateSolitaireClock(paused){
 if(!kingdomRun||finished)return Promise.resolve();
 const id=kingdomRun.id;
 clockUpdates=clockUpdates.catch(()=>{}).then(()=>solitaireRequest('clock',{id,paused},true));
 return clockUpdates;
}

function recordSolitaireAction(action){
 if(kingdomRun)kingdomRun.actions.push(action);
}

async function submitSolitaireResult(){
 if(!finished||!kingdomRun||kingdomSubmitting||kingdomRun.settled)return;
 kingdomSubmitting=true;
 const result=document.getElementById('clearStats');
 const base=result.textContent.split(' ／ 報酬')[0].split('\n')[0];
 try{
  await clockUpdates;
  const receipt=await solitaireRequest('finish',{id:kingdomRun.id,actions:kingdomRun.actions});
  if(receipt.character&&receipt.character!==kingdomRun.character){
   kingdomRun.character=receipt.character;
   window.MiniGame.setRunCharacter(receipt.character);
   window.MiniGame.say('clear');
  }
  kingdomRun.settled=true;
  result.style.whiteSpace='pre-line';
  const newNames=(receipt.newStills||[]).map(item=>item.title).filter(Boolean);
  result.textContent=[base,'獲得クラウン：'+receipt.crowns+'C',
   '獲得王国ポイント：'+receipt.points+'PT',
   ...(newNames.length?['新しい思い出：'+newNames.join('、')]:[])].join('\n');
  persist();
  window.MiniGame?.refreshRanking?.();
 }catch{
  result.textContent=base+' ／ 報酬の受け取りに失敗しました。';
  const panel=document.querySelector('.clear-panel');
  let retry=document.getElementById('retrySolitaireReward');
  if(!retry){
   retry=document.createElement('button');
   retry.id='retrySolitaireReward';
   retry.textContent='報酬の受け取りを再試行';
   panel.append(retry);
  }
  retry.onclick=async()=>{retry.remove();await submitSolitaireResult();};
 }finally{kingdomSubmitting=false;}
}

const suits=['♠','♥','♣','♦'], ranks=['','A','2','3','4','5','6','7','8','9','10','J','Q','K'];let hints=0,unlocked=false,paused=0,pauseStart=0,run=0;let g,history=[],sel=null,marked=[],started=0,finished=0,lastTap=null;const $=id=>document.getElementById(id);const red=c=>c.s%2===1;const last=a=>a[a.length-1];const clone=x=>JSON.parse(JSON.stringify(x));async function start(){
 if(kingdomBusy)return;
 let serverDeck=null;
 if(kingdomSolitaire){
  if(finished&&kingdomRun&&!kingdomRun.settled){await submitSolitaireResult();if(!kingdomRun.settled)return;}
  kingdomBusy=true;
  try{
   const id=crypto.randomUUID();
   await window.MiniGame.characterReady();
   const reply=await solitaireRequest('start',{id,character:selectedSolitaireCharacter()});
   if(reply?.id!==id||reply.finished!==false||!Array.isArray(reply.deck)||reply.deck.length!==52||
      new Set(reply.deck).size!==52||reply.deck.some(card=>!Number.isInteger(card)||card<0||card>51)){
    throw new Error('王国から配札データを取得できませんでした。');
   }
   serverDeck=reply.deck;
   kingdomRun={id:reply.id,character:reply.character,actions:[]};
  }catch(error){
   if(!resumeDialog.open)choose('entry');
   $('resumeInfo').textContent=error.message;
   return;
  }finally{kingdomBusy=false;}
 }
 window.MiniGame?.setRunCharacter?.(kingdomRun?.character||selectedSolitaireCharacter());
 lastHintKey=null;resetCycle();resetEffects();MiniGame.beginMusic();sessionActive=true;autoRunning=false;run++;hints=0;unlocked=false;paused=0;pauseStart=0;lastTap=null;let d=serverDeck
 ?serverDeck.map(card=>({s:Math.floor(card/13),r:card%13+1,up:false}))
 :suits.flatMap((_,s)=>Array.from({length:13},(_,i)=>({s,r:i+1,up:false})));
 if(!serverDeck)for(let i=d.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]]}g={stock:d,waste:[],f:[[],[],[],[]],t:Array.from({length:7},()=>[]),moves:0};for(let i=0;i<7;i++){for(let j=0;j<=i;j++)g.t[i].push(d.pop());last(g.t[i]).up=true}history=[];sel=null;marked=[];started=Date.now();finished=0;render('ゲーム開始！');if($('dead').hidden)window.MiniGame?.say('start')}
function arr(p){return p.k==='t'?g.t[p.i]:p.k==='f'?g.f[p.i]:g.waste}function cards(p){return arr(p).slice(p.n)}function valid(p,q){if(!p||!q||p.k===q.k&&p.i===q.i)return false;let a=cards(p),c=a[0];if(!c||!c.up)return false;if(q.k==='f')return a.length===1&&c.s===q.i&&c.r===g.f[q.i].length+1;if(q.k==='t'){let b=last(g.t[q.i]);return b?b.up&&red(b)!==red(c)&&b.r===c.r+1:c.r===13}return false}function save(){lastTap=null;history.push(clone(g));g.moves++;marked=[]}function move(p,q){recordSolitaireAction({type:"move",from:{...p},to:{...q}});resetCycle();if(!autoRunning)save();let a=arr(p);arr(q).push(...a.splice(p.n));if(p.k==='t'&&a.length)last(a).up=true;sel=null;if(g.f.every(x=>x.length===13)){void updateSolitaireClock(true).catch(()=>{});finished=autoAt||Date.now();render('クリア！ おめでとう！');if(!kingdomRun)window.MiniGame?.clear(g.moves,elapsed(),hints);
 else window.MiniGame?.say('clear');
 showClear();
 if(kingdomRun){persist();void submitSolitaireResult()}}else {render('');if(!autoRunning&&$('dead').hidden)window.MiniGame?.say(q.k==='f'?'happy':'move')}}
function tapCard(p,c){if(kingdomBusy)return;if(!sessionActive||awayAt||finished||autoRunning)return;const now=performance.now();const key=`${p.k}:${p.i}:${p.n}:${c.s}:${c.r}`;if(lastTap&&lastTap.key===key&&now-lastTap.time<=550){lastTap=null;const q={k:"f",i:c.s,n:0};if(valid(p,q)){move(p,q);return}pick(p);return}lastTap={key,time:now};if(!sel){sel=p;marked=[];document.querySelectorAll('.selected,.hint').forEach(e=>e.classList.remove('selected','hint'));const el=document.querySelector('[data-card-key="'+key+'"]');if(el)el.classList.add('selected');MiniGame.say('select');return}pick(p)}function pick(p){if(kingdomBusy)return;if(!sessionActive||awayAt||finished||autoRunning)return;marked=[];if(sel&&valid(sel,p)){move(sel,p);return}if(sel&&sel.k===p.k&&sel.i===p.i&&sel.n===p.n){sel=null;render('選択解除');return}let a=arr(p),c=a[p.n];if(c&&c.up){sel=p;render('移動先を選んでね')}else{render('そこは置けないよ');MiniGame.say('worried')}}function draw(){if(kingdomBusy)return;if(!sessionActive||awayAt||finished||autoRunning)return; if(!g.stock.length&&!g.waste.length)return;drawSeen.add(drawKey());recordSolitaireAction({type:"draw"});save();sel=null;if(g.stock.length){let c=g.stock.pop();c.up=true;g.waste.push(c)}else{g.stock=g.waste.reverse();g.stock.forEach(c=>c.up=false);g.waste=[]}trackDraw();render('')}
function undo(){if(kingdomBusy)return;lastTap=null;if(!sessionActive||awayAt||finished||autoRunning||!history.length)return;recordSolitaireAction({type:'undo'});g=history.pop();resetCycle();sel=null;marked=[];finished=0;render('一手戻しました')}
async function hint(){if(kingdomBusy)return;lastTap=null;if(!sessionActive||awayAt||finished||autoRunning)return;const plan=progressPlan();if(plan.status!=='progress'){render('');return}if(!unlocked){const current=run;pauseStart=Date.now();void updateSolitaireClock(true).catch(()=>{});MiniGame.unlockHint(()=>{if(run===current){unlocked=true;render("ヒント5回解放！")}});document.querySelector(".mg-dialog").addEventListener("close",()=>{if(run===current&&pauseStart){paused+=Date.now()-pauseStart;pauseStart=0;if(awayAt)awayAt=Date.now();else void updateSolitaireClock(false).catch(()=>{});stats();persist()}},{once:true});return}if(!plan.first){render('一手戻してみよう？');return}if(hints>=5)return;const hintKey=drawKey();
 if(kingdomRun){
  kingdomBusy=true;
  const current=run;
  try{await solitaireRequest('hint',{id:kingdomRun.id});}
  catch(error){
   if(error.status===409){unlocked=false;lastHintKey=null;persist();}
   render(error.message);return;
  }
  finally{kingdomBusy=false;}
  if(current!==run||finished||awayAt)return;
 }
 if(lastHintKey!==hintKey){hints++;lastHintKey=hintKey;}
 const {p,q}=plan.first;sel=p||null;marked=[q];render(p?'金色の場所へ！':'山札を見てね');if($('dead').hidden)MiniGame.say(p?.k==='f'?'hintReturn':p?'hintPlace':'hintDraw');}

function slot(label,fn){let e=document.createElement('div');e.className='slot';e.textContent=label;e.onclick=fn;return e}function card(c,p,fn){let e=document.createElement('div');if(p)e.dataset.cardKey=`${p.k}:${p.i}:${p.n}:${c.s}:${c.r}`;e.className='card '+(!c.up?'back':red(c)?'red':'');if(sel&&p&&sel.k===p.k&&sel.i===p.i&&sel.n===p.n)e.classList.add('selected');e.innerHTML=c.up?`<span class="rank">${ranks[c.r]}${suits[c.s]}</span><span class="suit">${suits[c.s]}</span>`:'<span class="suit">♛</span>';if(c.up&&[1,11,12,13].includes(c.r)){e.querySelector('.suit')?.remove();const art=document.createElement('img');art.className='portrait';art.alt='';art.src='assets/card_'+ranks[c.r].toLowerCase()+'.webp';e.append(art)}e.onclick=ev=>{ev.stopPropagation();if(p&&c.up&&(p.k==="t"||p.k==="w"))tapCard(p,c);else{lastTap=null;fn()}};return e}function mark(e,k,i){if(marked.some(p=>p.k===k&&p.i===i))e.classList.add('hint')}
// Search reversible rearrangements and stock cycles without exposing hidden cards.
let lastHintKey=null, planCache=null, drawSeen=new Set(), cycleStalled=false;
function drawKey(){return JSON.stringify([g.t,g.f,g.stock,g.waste]);}
function resetCycle(){drawSeen=new Set();cycleStalled=false;}
function trackDraw(){const k=drawKey();if(drawSeen.has(k))cycleStalled=true;drawSeen.add(k);}

function progressPlan(){
 const hidden=x=>x.t.flat().filter(c=>!c.up).length;
 const outside=x=>x.stock.length+x.waste.length;
 const count=x=>x.f.reduce((n,a)=>n+a.length,0);
 let high=count(g);for(let i=history.length-1;i>=0;i--){const x=history[i];if(hidden(x)!==hidden(g))break;high=Math.max(high,count(x));}
 const key=JSON.stringify([g.t,g.f,g.stock,g.waste,high]);if(planCache?.key===key)return planCache.result;
 const original=g;
 function search(allowReturn, budget){
 const queue=[{state:original,first:null}], seen=new Set();let head=0;g=original;
 const code=c=>String.fromCharCode(65+c.s*13+c.r-1+(c.up?52:0));
 const pile=a=>a.map(code).join('');
 const signature=x=>x.t.map(pile).sort().join('|')+';'+x.f.map(a=>a.length).join(',')+';'+pile(x.stock)+';'+pile(x.waste);
 const baseCount=high;
 const copyState=x=>({t:x.t.map(a=>a.slice()),f:x.f.map(a=>a.slice()),stock:x.stock.slice(),waste:x.waste.slice()});
 const deadline=performance.now()+budget;
 seen.add(signature(g));let result={status:'dead'}, truncated=false;
 try{while(head<queue.length){if(head>=16000||performance.now()>deadline){result={status:'unknown'};break}const node=queue[head++];g=node.state;
 const ps=[];if(g.waste.length)ps.push({k:'w',i:0,n:g.waste.length-1});g.t.forEach((a,i)=>a.forEach((c,n)=>{if(c.up)ps.push({k:'t',i,n})}));g.f.forEach((a,i)=>{if(allowReturn&&a.length)ps.push({k:'f',i,n:a.length-1})});
 const qs=[...g.f.map((_,i)=>({k:'f',i,n:0})),...g.t.map((_,i)=>({k:'t',i,n:0}))];
 const add=(state,first)=>{const k=signature(state);if(!seen.has(k)){if(queue.length>=16000){truncated=true;return;}seen.add(k);queue.push({state,first})}};
 for(const q of qs)for(const p of ps){if(!valid(p,q)||p.k==='t'&&p.n===0&&q.k==='t'&&!g.t[q.i].length)continue;
 const first=node.first||{p,q};const flip=p.k==='t'&&p.n>0&&!g.t[p.i][p.n-1].up;
 const next=copyState(g);const get=z=>z.k==='t'?next.t[z.i]:z.k==='f'?next.f[z.i]:next.waste;get(q).push(...get(p).splice(p.n));
 if(flip||count(next)>baseCount||count(next)===52){result={status:'progress',first};return result}add(next,first);
 }
 if(g.stock.length||g.waste.length){const next=copyState(g);if(next.stock.length){const c=next.stock.pop();next.waste.push({...c,up:true})}else{next.stock=next.waste.reverse().map(c=>({...c,up:false}));next.waste=[]}add(next,node.first||{p:null,q:{k:'stock',i:0}})}
 }if(truncated)result={status:'unknown'};}finally{g=original;}return result;
 }
 // Prefer routes that never pull cards out of the foundation. A return is
 // suggested only if the full search finds a flip or a new foundation high.
 let result=search(false,65);
 if(result.status!=='progress')result=search(true,180);
 planCache={key,result};return result;
}
let deadNoticeRun=-1,deadNoticeStatus=null;
function dismissDead(){const el=$('dead');if(el.open)el.close();}
function checkDead(){
 const el=$('dead');
 if(deadNoticeRun!==run){dismissDead();deadNoticeRun=run;deadNoticeStatus=null;}
 if(autoRunning||finished){dismissDead();el.hidden=true;deadNoticeStatus=null;return false;}
 const status=progressPlan().status,dead=status==='dead',stalled=status==='unknown'||cycleStalled;
 if(!dead&&!stalled){dismissDead();el.hidden=true;deadNoticeStatus=null;return false;}
 el.hidden=false;
 $('deadHeading').textContent=dead?'♠ 手詰まり ♠':'♠ 手詰まりの可能性 ♠';
 $('deadTitle').textContent=dead?'これ以上進める手がありません。':'進展する手を確認できませんでした。';
 $('deadUndo').disabled=!history.length;
 MiniGame.say(dead?'dead':'deadUndo');
 if(deadNoticeStatus!==status){deadNoticeStatus=status;if(!el.open)el.showModal();}
 return true;
}
function render(msg){$('msg').textContent=msg;$('undo').disabled=!!finished||autoRunning||!history.length;let top=$('top');top.replaceChildren();let st=slot('↻',draw);if(g.stock.length)st.append(card(last(g.stock),null,draw));mark(st,'stock',0);top.append(st);let w=slot('捨札',()=>{});if(g.waste.length){let p={k:'w',i:0,n:g.waste.length-1};w.append(card(last(g.waste),p,()=>pick(p)))}top.append(w,document.createElement('div'));g.f.forEach((a,i)=>{let p={k:'f',i,n:Math.max(0,a.length-1)},e=slot(suits[i],()=>pick(p));if(a.length)e.append(card(last(a),p,()=>pick(p)));mark(e,'f',i);top.append(e)});let cols=$('cols');cols.replaceChildren();g.t.forEach((a,i)=>{let e=document.createElement('div');e.className='pile';let base=slot('K',()=>pick({k:'t',i,n:0}));mark(base,'t',i);e.append(base);let offset=0;a.forEach((c,n)=>{let p={k:'t',i,n},el=card(c,p,()=>pick(p));el.style.top=offset+'px';e.append(el);if(n<a.length-1)offset+=c.up?Math.max(20,Math.min(30,innerWidth/18)):12;if(n===a.length-1)mark(el,'t',i)});e.style.paddingBottom=offset+'px';cols.append(e)});stats();persist();scheduleAuto();if(!checkDead()&&msg&&msg!=='ゲーム開始！'&&!finished)MiniGame.say(msg==='そこは置けないよ'?'worried':'move',msg)}
function elapsed(){return Math.max(0,Math.floor(((finished||autoAt||pauseStart||awayAt||Date.now())-started-paused)/1000))}function stats(){if(!g)return;let t=elapsed();$("hintButton").textContent=unlocked?`ヒント ${5-hints}/5`:"楽曲でヒント解放";$("hintButton").disabled=!!finished||autoRunning||(unlocked&&hints>=5&&progressPlan().status==='progress');$('stats').textContent=`手数 ${g.moves}　時間 ${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}　組札 ${g.f.reduce((s,a)=>s+a.length,0)}/52　山札 ${g.stock.length}`};let autoRunning=false;
function autoPlan(state){
 if(state.t.some(a=>a.some(c=>!c.up)))return null;
 const x=clone(state), steps=[];
 for(let i=0;i<2000;i++){
 if(x.f.every(a=>a.length===13))return steps;
 let p=null,c=null;
 for(let j=0;j<7;j++){const a=x.t[j],b=last(a);if(b&&b.r===x.f[b.s].length+1){p={k:'t',i:j,n:a.length-1};c=b;break}}
 const w=last(x.waste);if(!p&&w&&w.r===x.f[w.s].length+1){p={k:'w',i:0,n:x.waste.length-1};c=w}
 if(p){(p.k==='t'?x.t[p.i]:x.waste).pop();x.f[c.s].push(c);steps.push({p,q:{k:'f',i:c.s,n:0}});continue}
 if(!x.stock.length&&!x.waste.length)return null;
 const before=JSON.stringify([x.stock,x.waste]);let found=false;
 do{if(x.stock.length){const b=x.stock.pop();b.up=true;x.waste.push(b)}else{x.stock=x.waste.reverse();x.stock.forEach(b=>b.up=false);x.waste=[]}steps.push({draw:true});const b=last(x.waste);if(b&&b.r===x.f[b.s].length+1){found=true;break}}while(JSON.stringify([x.stock,x.waste])!==before);
 if(!found)return null;
 }return null;
}
let autoAt=0, flight=null;
function resetEffects(){autoAt=0;flight?.remove();flight=null;$('autoStatus').hidden=true;$('clearResult').hidden=true;}
function showClear(){ $('autoStatus').hidden=true;const t=elapsed();$('clearStats').textContent=`時間 ${Math.floor(t/60)}:${String(t%60).padStart(2,'0')} ／ ${g.moves}手`;$('clearResult').hidden=false;const img=$('clearImage');img.hidden=true;img.onload=()=>{img.hidden=false;$('clearText').hidden=true};img.onerror=()=>{img.hidden=true;$('clearText').hidden=false};$('clearText').hidden=false;img.src='assets/result_clear.webp'; }
async function fly(p,q){const c=cards(p)[0];const source=document.querySelector(`[data-card-key="${p.k}:${p.i}:${p.n}:${c.s}:${c.r}"]`);const target=$('top').children[q.i+3];if(!source||!target||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const a=source.getBoundingClientRect(),b=target.getBoundingClientRect();const e=source.cloneNode(true);e.removeAttribute('data-card-key');e.classList.remove('selected','hint');e.classList.add('auto-flight');Object.assign(e.style,{left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px'});document.body.append(e);flight=e;source.style.visibility='hidden';try{await e.animate([{transform:'translate(0,0)'},{transform:`translate(${b.left-a.left}px,${b.top-a.top}px)`}],{duration:180,easing:'ease-in-out',fill:'forwards'}).finished}catch{}finally{e.remove();source.style.visibility='';if(flight===e)flight=null;}}
function scheduleAuto(){
 if(!sessionActive||awayAt||finished||autoRunning)return;
 const steps=autoPlan(g);if(!steps?.length)return;
 autoRunning=true;autoAt=Date.now();void updateSolitaireClock(true).catch(()=>{});sel=null;marked=[];const token=run;
 $('autoStatus').hidden=false;$('undo').disabled=true;stats();persist();MiniGame.say('auto');
 let i=0;async function tick(){if(token!==run||!autoRunning)return;if(document.hidden||!sessionActive||awayAt){setTimeout(tick,150);return;}const step=steps[i];if(!step){autoRunning=false;return}if(step.draw){recordSolitaireAction({type:"draw"});if(g.stock.length){const c=g.stock.pop();c.up=true;g.waste.push(c)}else{g.stock=g.waste.reverse();g.stock.forEach(c=>c.up=false);g.waste=[]}render('');i++;setTimeout(tick,90);return;}if(!valid(step.p,step.q)){autoRunning=false;paused+=Date.now()-autoAt;autoAt=0;void updateSolitaireClock(false).catch(()=>{});$('autoStatus').hidden=true;render('');return;}await fly(step.p,step.q);if(token!==run||!autoRunning)return;if(document.hidden||awayAt){setTimeout(tick,150);return;}move(step.p,step.q);i++;$('top').children[step.q.i+3]?.classList.add('auto-glow');if(finished){autoRunning=false;return;}setTimeout(tick,30);}setTimeout(tick,350);
}
const residentSaveKey=document.querySelector('meta[name="kingdom-solitaire"]')?.content;
const SAVE_KEY=kingdomSolitaire?'solitaire:kingdom:resume:v1:'+residentSaveKey:'solitaire:resume:v1';
let sessionActive=false,awayAt=0;
const resumeDialog=$('resumeDialog');
function persist(){if(!sessionActive||!g)return true;try{if(finished&&(!kingdomRun||kingdomRun.settled)){localStorage.removeItem(SAVE_KEY);return true;}localStorage.setItem(SAVE_KEY,JSON.stringify({g,history,hints,unlocked,lastHintKey,kingdomRun,finished:Boolean(finished),ms:Math.max(0,(autoAt||pauseStart||awayAt||Date.now())-started-paused)}));return true;}catch(e){$('saveWarning').hidden=false;return false;}}
function readSave(){try{const x=JSON.parse(localStorage.getItem(SAVE_KEY));if(x&&x.g?.t?.length===7&&x.g?.f?.length===4&&Array.isArray(x.history)&&Number.isFinite(x.ms)&&[...x.g.t.flat(),...x.g.f.flat(),...x.g.stock,...x.g.waste].length===52)return kingdomSolitaire&&(!x.kingdomRun?.id||!Array.isArray(x.kingdomRun.actions))?null:x;}catch{}return null;}
function freeze(){if(sessionActive&&!awayAt){awayAt=Date.now();void updateSolitaireClock(true).catch(()=>{});persist();}}
function thaw(){if(awayAt){if(!pauseStart&&!autoAt){paused+=Date.now()-awayAt;void updateSolitaireClock(false).catch(()=>{});}awayAt=0;}stats();}
function choose(mode){const x=readSave();$('resumeTitle').textContent=mode==='stop'?'ゲームを中断しますか？':'ソリティア広場';$('resumeInfo').textContent=mode==='stop'?'ここまでの進行状況を保存しますか？':x?`前回の記録：${x.g.moves}手 ／ ${Math.floor(x.ms/60000)}分${Math.floor(x.ms/1000)%60}秒 ／ 組札 ${x.g.f.flat().length}/52 ／ ${x.unlocked?'ヒント残り '+(5-x.hints)+'回':'ヒント未解放'}`:'新しいゲームを始めよう！';const buttons=$('resumeButtons');buttons.replaceChildren();const add=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;buttons.append(b);};if(mode==='stop'){add('保存して終了',()=>{if(!persist()){alert('保存できませんでした。端末の空き容量や設定を確認してください。');return;}MiniGame.endMusic();sessionActive=false;run++;autoRunning=false;resumeDialog.close();location.href='../';});add('保存せず終了',()=>{if(!confirm('途中の記録を削除しますか？'))return;try{localStorage.removeItem(SAVE_KEY)}catch{alert('記録を削除できませんでした');return;}MiniGame.endMusic();sessionActive=false;run++;autoRunning=false;location.href='../';});add('キャンセル',()=>{resumeDialog.close();thaw();});}else{if(x)add(x.finished?'クリア報酬を受け取る':'前回の続きから',()=>{resumeDialog.close();restore(x);});if(!x?.finished)add('新しいゲーム',()=>{prepareNew(Boolean(x));});}if(!resumeDialog.open)resumeDialog.showModal();}
function restore(x){
 kingdomRun=kingdomSolitaire?x.kingdomRun:null;
 window.MiniGame.setRunCharacter(kingdomRun?.character||(kingdomRun?'towa':selectedSolitaireCharacter()));lastHintKey=x.lastHintKey||null;resetCycle();resetEffects();MiniGame.beginMusic();run++;sessionActive=true;autoRunning=false;g=x.g;history=x.history;hints=x.hints;unlocked=x.unlocked;started=Date.now()-x.ms;paused=0;pauseStart=0;awayAt=0;finished=0;sel=null;marked=[];lastTap=null;
 if(x.finished&&kingdomRun){
  finished=Date.now();
  render('クリア！ おめでとう！');showClear();void submitSolitaireResult();
 }else{void updateSolitaireClock(false).catch(()=>{});render('おかえり！');}
}
function prepareNew(replaces){
 if(kingdomBusy||autoRunning||kingdomSubmitting)return;
 const ready=$('newGameReady');
 if(ready.open)return;
 ready.querySelector('p').textContent=replaces?'今の記録を終了して新しく始めます。準備ができたらゲーム開始を押してね。':'準備ができたら開始ボタンを押してね。';
 $('readyStart').onclick=async()=>{
 if(kingdomBusy)return;
 if(kingdomSolitaire&&sessionActive&&!finished){
  kingdomBusy=true;
  try{await solitaireRequest('discard',{id:kingdomRun.id,revision:sharedRevision});}
  catch(error){ready.querySelector('p').textContent=error.message;return;}
  finally{kingdomBusy=false;}
  sessionActive=false;run++;
 }
 ready.close();if(resumeDialog.open)resumeDialog.close();dismissDead();awayAt=0;void start();
 };
 $('readyCancel').onclick=()=>ready.close();
 ready.showModal();
}
function requestNew(){prepareNew(sessionActive&&!finished);}
function interrupt(){if(kingdomBusy)return;if(!sessionActive||finished){MiniGame.endMusic();location.href='../';return;}freeze();choose('stop');}
resumeDialog.addEventListener('cancel',e=>{e.preventDefault();if(sessionActive){resumeDialog.close();thaw();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)freeze();else if(!resumeDialog.open)thaw();});window.addEventListener('pagehide',freeze);window.addEventListener('pageshow',()=>{if(!resumeDialog.open&&!document.hidden)thaw();});
async function recoverSolitaireSave(){
 if(!kingdomSolitaire)return;
 const legacy=document.querySelector('meta[name="kingdom-solitaire-legacy"]')?.content;
 if(!legacy||legacy===residentSaveKey||localStorage.getItem(SAVE_KEY))return;
 const raw=localStorage.getItem('solitaire:kingdom:resume:v1:'+legacy);
 const save=JSON.parse(raw);
 const id=save?.kingdomRun?.id;
 if(!id)return;
 const response=await fetch('/api/kingdom/solitaire/save-status?id='+encodeURIComponent(id),
  {cache:'no-store',signal:AbortSignal.timeout(5000)});
 if(response.ok){
  const status=await response.json();
  if(status.finished_ms===null||save.finished)localStorage.setItem(SAVE_KEY,raw);
 }
}
setInterval(()=>{stats();persist();},1000);
void recoverSolitaireSave().catch(()=>{}).finally(()=>choose('entry'));