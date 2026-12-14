(()=>{'use strict';
const config={cap:500,pointCap:500,win:10,bonuses:{3:20,5:50},drawTarget:5};
const characters=[{id:'towa',name:'猫トワ',unlocked:true},{id:'suguru',name:'犬スグル',unlocked:false},{id:'melverl',name:'蜂メルヴェル',unlocked:false},{id:'lucidus',name:'ルーキドゥス',unlocked:false},{id:'aura',name:'アウラ',unlocked:false}];
const key='ouou-common-prototype-janken-v1', $=id=>document.getElementById(id), day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const kingdomLive=Boolean(document.querySelector('meta[name="kingdom-janken"]'));
let kingdomReady=false,kingdomProfile=null,pendingRound=null;
async function kingdomRequest(action,body){
 const response=await fetch('/api/kingdom/janken/'+action,body===undefined?{}:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
 });
 if(!response.ok)throw new Error('王国との通信を確認してください。');
 return response.json();
}
function applyKingdomSnapshot(snapshot){
 kingdomProfile=snapshot;
 state.wallet=snapshot.wallet;
 state.earned=snapshot.earned;
 state.day=snapshot.day??day();
 state.pointsToday=state.day===day()?(snapshot.points??0):0;
 state.bonuses={3:Boolean(snapshot.bonus3),5:Boolean(snapshot.bonus5)};
 state.records={plays:snapshot.plays,wins:snapshot.wins,draws:snapshot.draws,losses:snapshot.losses};
 state.items=snapshot.suguru?['character_suguru']:[];
 state.characterRecords=Object.fromEntries((snapshot.records||[]).map(record=>[record.character,record]));
 state.stillUnlocks=snapshot.unlocks||{};
}
let state;try{if(!kingdomLive)state=JSON.parse(localStorage.getItem(key))}catch{}state=state||{day:'',earned:0,bonuses:{},album:{},winStreak:0,drawStreak:0,character:'towa'};
function resetDay(){if(state.day!==day()){Object.assign(state,{day:day(),earned:0,pointsToday:0,bonuses:{},winStreak:0,drawStreak:0})}}
function save(){if(kingdomLive)return;try{localStorage.setItem(key,JSON.stringify(state))}catch{$('reward').textContent+='（保存できませんでした）'}}
state.wallet??=1500;state.records??={plays:0,wins:0,draws:0,losses:0};state.items??=[];state.title??="旅人";state.design??="standard";state.se??={enabled:true,volume:30};
const stills=[['draw5','息ぴったり','drawStreak',5,'draw_still'],['draw10','気が合う二人','drawStreak',10],['win10','特別な勝利','winStreak',10],['lose10','優しい慰め','loseStreak',10],['wins100','ご褒美','wins',100],['losses100','一緒に遊ぼう','losses',100],['plays1000','二人の絆','plays',1000],['night','夜更かし','night',1]];
state.characterRecords??={};state.stillUnlocks??={};
function recordFor(id){return state.characterRecords[id]??={plays:0,wins:0,losses:0,draws:0,winStreak:0,loseStreak:0,drawStreak:0,night:0}}
function unlocks(id){return state.stillUnlocks[id]??={}}
for(const id of ['towa','suguru'])if(state.album[id])unlocks(id).draw5=true;
function track(id,d){const r=recordFor(id);r.plays++;if(d===2){r.wins++;r.winStreak++;r.loseStreak=0;r.drawStreak=0}else if(d===0){r.draws++;r.drawStreak++}else{r.losses++;r.loseStreak++;r.winStreak=0;r.drawStreak=0}if(d===0){}else r.drawStreak=0;const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',hourCycle:'h23'}).format(new Date()));if(hour<5)r.night=1;const u=unlocks(id);let fresh=false;for(const [k,t,field,n] of stills)if(r[field]>=n&&!u[k]){u[k]=true;fresh=true}return fresh}
const stillArt={
 towa:{draw5:'towa_draw_still',draw10:'towa_draw10_still',win10:'towa_win10_still',lose10:'towa_lose10_still',wins100:'towa_wins100_still'},
 suguru:{draw5:'suguru_draw_still'}
};
function albumView(target){
 target.replaceChildren();
 for(const c of characters.filter(c=>c.id==='towa'||c.id==='suguru')){
  const heading=document.createElement('h3');
  heading.textContent=c.name;
  const grid=document.createElement('div');
  grid.className='stillGrid';
  target.append(heading,grid);
  for(const [id,title] of stills){
   const owned=Boolean(unlocks(c.id)[id]);
   const asset=stillArt[c.id][id];
   const box=document.createElement('div');
   box.className='stillTile';
   const art=document.createElement('div');
   art.className='memory-art';
   const label=document.createElement('span');
   label.className='memory-label';
   label.textContent=owned?title:'？？？';
   const placeholder=()=>{
    const mark=document.createElement('span');
    mark.className='memory-placeholder';
    mark.textContent=owned?'画像準備中':'？？？';
    art.replaceChildren(mark);
   };
   if(owned&&asset){
    const img=document.createElement('img');
    img.loading='lazy';
    img.alt=title;
    img.onerror=placeholder;
    art.append(img);
    img.src='../janken/assets/'+asset+'.webp';
   }else placeholder();
   box.append(art,label);
   grid.append(box);
  }
 }
}
const available=[];
function refreshCharacters(){available.splice(0,available.length,...characters.filter(c=>c.unlocked||(c.id==='suguru'&&state.items.includes('character_suguru'))));if(!available.some(c=>c.id===state.character))state.character='towa';$('character').replaceChildren();for(const c of available){const o=document.createElement('option');o.value=c.id;o.textContent=c.name;$('character').append(o)}$('character').value=state.character;}
refreshCharacters();
const resultAssets=Object.fromEntries(['win','draw','lose'].map(o=>[o,`assets/result_${o}.webp?v=6`]));
const artCache=new Map();
function waitArt(src){if(!artCache.has(src)){const img=new Image();const ready=new Promise(resolve=>{let timeout=setTimeout(resolve,1800);const done=()=>{clearTimeout(timeout);resolve()};img.onload=()=>{if(img.decode)img.decode().then(done,done);else done()};img.onerror=done;img.src=src});artCache.set(src,{img,ready})}return artCache.get(src).ready}
function showResultArt(outcome,label){const b=$("resultBanner"),img=$("resultImage");b.classList.add("failed");b.hidden=false;img.alt=label;img.onload=()=>{if(img.naturalWidth)b.classList.remove("failed")};img.onerror=()=>b.classList.add("failed");img.src=resultAssets[outcome];if(img.complete&&img.naturalWidth)b.classList.remove("failed");}
function showStreakArt(n){const b=$("streakBanner"),img=$("streakImage"),fallback=$("streakFallback");fallback.textContent=`${n}連勝！`;fallback.hidden=false;img.hidden=true;b.hidden=false;img.alt=`${n}連勝`;img.onload=()=>{img.hidden=false;fallback.hidden=true};img.onerror=()=>{img.hidden=true;fallback.hidden=false};img.src=`../janken/assets/streak_${n}.webp?v=6`;if(img.complete&&img.naturalWidth){img.hidden=false;fallback.hidden=true}}
const hand=['✊','✌️','✋'];
const lines={towa:{start:['ふふん、私に勝てると思ってるの？','よーし！勝負だぁ！'],lose:['むぅ……もう一回！！','うそぉ！ 負けちゃった！'],win:['やったぁ！ 私の勝ち〜♪','ふふん、どうだぁ！'],draw:['えっ、一緒じゃん！','あいこだぁ！ もう一回！'],three:['ちょっとぉ！ 強すぎない！？'],five:['……もう一回。勝つまでやるもん！'],still:['こんなに気が合うなんて……ふふっ、なんか嬉しいね？'],cap:['今日のクラウンはいっぱいだね！ まだ遊ぶ？']},suguru:{start:['ふふっ、私と勝負しますか？','さあ、何を出しますか？'],lose:['お上手ですね。よしよし。','ふふっ、負けてしまいましたね。'],win:['おや？ 私の勝ちですね。もう一度やりますか？','ふふっ、次は勝てるといいですね。'],draw:['ふふっ、気が合いますね。','おや、また同じですね。'],three:['すごいですねぇ。いっぱい褒めてあげましょう。'],five:['参りました。今日はあなたに敵いませんね。'],still:['これだけ気が合うのですから……もう少し、私のそばにいてくださいね？'],cap:['今日の報酬は満額ですね。まだ私と遊びますか？']}};
function speak(type){const a=lines[state.character]?.[type]||({start:['じゃんけんしよう！'],lose:['あなたの勝ち！'],win:['私の勝ち！'],draw:['あいこ！']}[type]||['また遊ぼう！']);$('speech').textContent=a[Math.floor(Math.random()*a.length)]}
let streakTimer; let timer; let round=0; let match=1, phase="ready", lastDraw=false;
function showMatch(){ $("roundLabel").textContent=`第${match}試合`; }
$("nextRound").onclick=()=>{if(phase!=="result")return;if(!lastDraw)match++;clearHands();showMatch();portrait();speak("start");$("reward").textContent="";};
function clearHands(){clearTimeout(streakTimer);$("streakBanner").hidden=true;$("resultBanner").hidden=true;clearTimeout(timer);round++;phase="ready";$("nextRound").hidden=true;$("character").disabled=false;$('result').textContent='勝負！';document.querySelectorAll('[data-hand]').forEach(b=>{b.classList.remove('selected');b.setAttribute('aria-pressed','false');b.disabled=false})}
function todayPoints(){
 return state.day===day()?(state.pointsToday??0):0;
}
function render(){
 const points=$('earnedPoints');
 if(kingdomLive&&points){
  points.hidden=kingdomProfile?.points==null;
  points.textContent='本日の獲得王国ポイント：'+todayPoints()+' / '+config.pointCap+' PT';
 }
 $('wallet').textContent=`${state.wallet} C`; $('earned').textContent=`本日の獲得：${state.earned} / ${config.cap} C`;$('progress').value=state.earned;$('bonus').textContent=Object.keys(config.bonuses).map(n=>`${n}連勝：${state.bonuses[n]?'獲得済み':'未獲得'}`).join(' ／ ');$('stats').textContent=`連勝：${state.winStreak}回`;}
function portrait(pose='idle',fallback=''){const c=available.find(c=>c.id===state.character);$('speaker').textContent=c.name;const img=document.createElement('img');img.alt=c.name;img.src=`../janken/assets/${c.id}_${pose}.png`;img.onerror=()=>{if(img.isConnected)$('portrait').textContent=c.name+' '+fallback};$('portrait').replaceChildren(img)}
$('character').onchange=()=>{resetDay();state.character=$('character').value;state.winStreak=0;state.drawStreak=0;match=1;showMatch();clearHands();speak('start');$('reward').classList.remove('memory-notice');$('reward').textContent='';portrait();render();save()};
async function play(p,forced){
 if(phase!=='ready'||(kingdomLive&&!kingdomReady))return;
 if(kingdomLive&&pendingRound&&(pendingRound.hand!==p||pendingRound.character!==state.character)){
  $('reward').textContent='前の手をもう一度選び、結果を受け取ってください。';return;
 }
 phase='playing';$('character').disabled=true;resetDay();
 let cpu=forced??Math.floor(Math.random()*3),server=null;
 if(kingdomLive){
  pendingRound??={requestId:crypto.randomUUID(),hand:p,character:state.character};
  try{server=await kingdomRequest('round',pendingRound);pendingRound=null;cpu=server.round.cpu;}
  catch{phase='ready';$('reward').textContent='結果を取得できませんでした。同じ手を押して再試行できます。';return;}
 }
 const d=(p-cpu+3)%3;
 let amount=0,notes=[],streakAward=0,reaction='draw',freshMemory=false;
 const c=available.find(c=>c.id===state.character);clearTimeout(timer);const token=++round;lastDraw=d===0;document.querySelectorAll('[data-hand]').forEach(b=>{const selected=Number(b.dataset.hand)===p;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));b.disabled=true});portrait(['rock','scissors','paper'][cpu],hand[cpu]);$('result').textContent='勝負中…';$('speech').textContent='じゃんけん……ぽん！';$('reward').textContent='';$('reward').classList.remove('memory-notice');
 if(server){
  const previousUnlocks={...unlocks(c.id)};
  applyKingdomSnapshot(server.state);
  state.winStreak=server.round.streak;
  amount=server.round.crowns+server.round.bonus;
  if(server.round.bonus){streakAward=state.winStreak;notes.push(streakAward+'連勝ボーナス！');}
  if(d===2)notes.push('王国ポイント '+server.round.points+' PT');
  reaction=d===2?'lose':d===0?'draw':'win';
  freshMemory=Object.entries(unlocks(c.id)).some(([key,unlocked])=>unlocked&&!previousUnlocks[key]);
  if(freshMemory)notes.push('新しい思い出の条件を達成！');
 }else{
 const before=state.earned;if(d===2){state.winStreak++;state.drawStreak=0;amount=config.win;reaction='lose';if(state.winStreak===3)reaction='three';if(state.winStreak===5)reaction='five';if(config.bonuses[state.winStreak]&&!state.bonuses[state.winStreak]&&state.earned+amount<config.cap){amount+=config.bonuses[state.winStreak];state.bonuses[state.winStreak]=true;streakAward=state.winStreak;notes.push(`${state.winStreak}連勝ボーナス！`)}}else if(d===0){state.drawStreak++;reaction='draw';if(state.drawStreak>=config.drawTarget&&!state.album[c.id]){state.album[c.id]=true;reaction='still';notes.push('思い出「息ぴったり」解放！')}}else{state.winStreak=0;state.drawStreak=0;reaction='win'}amount=Math.min(amount,Math.max(0,config.cap-state.earned));state.earned+=amount;state.wallet+=amount;freshMemory=track(c.id,d);if(freshMemory)notes.push('新しい思い出の条件を達成！');state.records.plays++;state.records[d===2?"wins":d===0?"draws":"losses"]++;if(before<config.cap&&state.earned===config.cap)reaction='cap';save();

 }
 timer=setTimeout(async()=>{if(token!==round)return;
 const outcome=d===2?'win':d===0?'draw':'lose',label=d===2?'勝利':d===0?'あいこ':'敗北';
 const pose=d===0?['rock','scissors','paper'][cpu]:d===2?'lose':'win';
 await Promise.all([waitArt(`../janken/assets/${c.id}_${pose}.png`),waitArt(resultAssets[outcome])]);
 if(token!==round)return;
 if(d!==0)portrait(pose,hand[cpu]);
 $('result').textContent=label;showResultArt(outcome,label);
 timer=setTimeout(()=>{if(token!==round)return;speak(reaction);$('reward').classList.toggle('memory-notice',freshMemory);$('reward').textContent=[amount?`+${amount} クラウン`:state.earned>=config.cap?'本日のクラウン上限に到達':'',...notes].filter(Boolean).join(' ／ ');render();phase='result';$('nextRound').textContent=lastDraw?'あいこでしょ！':'次の試合へ';$('nextRound').hidden=false;$('character').disabled=false;},200);
 if(streakAward)streakTimer=setTimeout(()=>{if(token===round)showStreakArt(streakAward)},850);
 },800);
}
document.querySelectorAll('[data-hand]').forEach(b=>{b.onclick=()=>play(Number(b.dataset.hand));const img=b.querySelector('img');const fallback=()=>{img.hidden=true;b.querySelector('.handFallback').hidden=false};img.addEventListener('error',fallback);if(img.complete&&!img.naturalWidth)fallback()});$('openAlbum').onclick=()=>{albumView($('album'));$('albumDialog').showModal()};$('closeAlbum').onclick=()=>$('albumDialog').close();resetDay();portrait();speak('start');render();save();setInterval(()=>{if(state.day!==day()){resetDay();render();save()}},1000);

const audio=$('bgmAudio'), bgmKey='ouou-common-prototype-bgm-v1';let bgm={enabled:true,volume:30};function readBgm(){try{const x=JSON.parse(localStorage.getItem(bgmKey));if(x){bgm.enabled=x.enabled!==false;const v=Number(x.volume);if(Number.isFinite(v))bgm.volume=Math.max(0,Math.min(100,v));}}catch{}}function saveBgm(){try{localStorage.setItem(bgmKey,JSON.stringify(bgm))}catch{}}function renderBgm(){audio.volume=bgm.volume/100;$('bgmVolume').value=bgm.volume;$('bgmPercent').textContent=bgm.volume+'%';$('bgmSwitch').textContent=bgm.enabled?'BGM ON':'BGM OFF';$('bgmToggle').textContent=bgm.enabled?'BGM・SE設定':'BGM・SE設定（OFF）';if(!bgm.enabled)audio.pause()}function startBgm(){if(bgm.enabled&&audio.paused)audio.play().then(()=>{$('bgmStatus').textContent=''}).catch(()=>{$('bgmStatus').textContent='再生できません。もう一度操作してください。'})}function panel(open){$('bgmPanel').hidden=!open;$('bgmToggle').setAttribute('aria-expanded',String(open))}$('bgmToggle').onclick=()=>panel($('bgmPanel').hidden);$('bgmClose').onclick=()=>panel(false);$('bgmSwitch').onclick=()=>{bgm.enabled=!bgm.enabled;saveBgm();renderBgm();startBgm()};$('bgmVolume').oninput=()=>{bgm.volume=Number($('bgmVolume').value);saveBgm();renderBgm();startBgm()};document.addEventListener('click',e=>{if(!e.target.closest('#bgmPanel,#bgmToggle'))startBgm()});audio.addEventListener('error',()=>{$('bgmStatus').textContent='BGMファイルを読み込めません。'});window.addEventListener('storage',e=>{if(e.key===bgmKey){readBgm();renderBgm()}});$('careBack').addEventListener('click',()=>{$('careBack').href='https://enou-towa-gacha.miyu-run-0220.workers.dev/care/play'+(state.character==='suguru'?'?character=suguru':'')});readBgm();renderBgm();
if(kingdomLive&&typeof mountKingdomBgmPicker==='function'){
 const defaultBgm=audio.getAttribute('src');
 mountKingdomBgmPicker($('bgmVolume'),$('bgmToggle'),'janken',id=>{
  const source=id?'/music-media/'+encodeURIComponent(id)+'/audio':defaultBgm;
  if(audio.getAttribute('src')===source)return;
  const wasPlaying=!audio.paused;
  audio.src=source;
  audio.preload='none';
  if(wasPlaying)startBgm();
 });
}

const dlg=$('commonDialog'), body=$('panelBody');
const titles={shop:'じゃんけんのお店',profile:'プロフィール',rules:'報酬・ルール',records:'プレイ記録',test:'管理者テスト（仮）',ranking:'ランキング',contact:'お問い合わせ'};
function panelView(kind){$('panelTitle').textContent=titles[kind];body.replaceChildren();const p=t=>{const e=document.createElement('p');e.textContent=t;body.append(e)};const btn=(t,fn)=>{const e=document.createElement('button');e.textContent=t;e.onclick=fn;body.append(e);return e};const select=(label,options,value,fn)=>{const l=document.createElement('label');l.textContent=label+' ';const e=document.createElement('select');for(const [v,t] of options){const o=document.createElement('option');o.value=v;o.textContent=t;e.append(o)}e.value=value;e.onchange=()=>fn(e.value);l.append(e);body.append(l)};
if(kind==='rules'){const list=document.createElement('div');list.className='ruleList';for(const [title,desc] of [['勝利報酬',kingdomLive?'1勝：10クラウン・10王国PT。敗北・あいこ：0クラウン・0王国PT':'1勝：10クラウン'],['連勝ボーナス',kingdomLive?'3連勝：追加20クラウン・20王国PT／5連勝：追加50クラウン・50王国PT（各1日1回）':'3連勝：追加20クラウン／5連勝：追加50クラウン（各1日1回）'],['連勝の扱い','あいこでは連勝維持、敗北でリセット'],['1日の獲得上限',kingdomLive?'1日最大500クラウン・500王国PT。上限は個別に適用し、日本時間0時にリセット。上限到達後もプレイ可能':'1日最大500クラウン・日本時間0時リセット。上限到達後もプレイ可能']]){const section=document.createElement('section'),h=document.createElement('h3'),d=document.createElement('p');h.textContent='◆ '+title;d.textContent=desc;section.append(h,d);list.append(section)}body.append(list)}
if(kind==='shop'&&kingdomLive){
 p('所持クラウン：'+(kingdomProfile?.wallet??'確認中')+' C');
 const owned=state.items.includes('character_suguru');
 const purchase=btn(owned?'犬スグル：購入済み':'犬スグル：500 C',async()=>{
  purchase.disabled=true;
  try{applyKingdomSnapshot(await kingdomRequest('buy',{}));refreshCharacters();render();panelView(kind);}
  catch{p('購入できませんでした。残高と通信を確認してください。');purchase.disabled=false;}
 });
 purchase.disabled=owned||!kingdomReady||state.wallet<500;
}
if(kind==='shop'&&!kingdomLive){p('仮残高：'+state.wallet+' C');p('試作用商品・価格は未確定');for(const [id,name,price] of [['character_suguru','犬スグル（対戦キャラクター）',500]]){const b=btn(state.items.includes(id)?name+'：購入済み':name+'：'+price+' C',()=>{if(state.items.includes(id)||state.wallet<price)return;state.wallet-=price;state.items.push(id);refreshCharacters();save();render();panelView(kind)});b.disabled=state.items.includes(id)||state.wallet<price}}
if(kind==='profile'&&kingdomLive){
 p('住民 '+(kingdomProfile?.registry??'')+' ／ '+(kingdomProfile?.name??''));
 p('所持クラウン：'+(kingdomProfile?.wallet??'確認中')+' C');
 const link=document.createElement('a');link.href='/';link.textContent='住民証を開く';body.append(link);
}
if(kind==='profile'&&!kingdomLive){p('仮住民 999 ／ テスト住民');p('所持クラウン：'+state.wallet+' C');select('称号',[['旅人','旅人'],...(state.items.includes('royal')?[['王国の住民','王国の住民']]:[])],state.title,v=>{state.title=v;save()});p('衣装・背景・アカウント切替・ログアウトは本番連携後に対応')}
if(kind==='records'){for(const [k,t] of Object.entries({plays:'累計プレイ',wins:'勝利',draws:'あいこ',losses:'敗北'}))p(t+'：'+state.records[k]);p('本日獲得：'+state.earned+' C');if(kingdomLive&&kingdomProfile?.points!=null){
 p('本日の獲得王国ポイント：'+todayPoints()+' / '+config.pointCap+' PT');
 p('累計獲得王国ポイント：'+(kingdomProfile.totalPoints??0)+' PT');
}for(const c of available){const r=recordFor(c.id);p(`${c.name}：${r.wins}勝 ${r.losses}敗 ${r.draws}あいこ`)}btn('思い出アルバム',()=>{dlg.close();albumView($('album'));$('albumDialog').showModal()})}
if(kind==='contact')p('準備中です。王国共通システム統合後にご案内します。');if(kind==='ranking'&&kingdomLive){
 const results=document.createElement('div');body.append(results);
 async function loadRanking(period){
  results.textContent='読み込み中…';
  try{
   const rows=await kingdomRequest('ranking?period='+period);
   results.replaceChildren(...rows.map(row=>{
    const entry=document.createElement('p');
    entry.textContent=row.rank+'位 '+row.name+' ／ '+row.streak+'連勝（'+row.wins+'勝）';
    return entry;
   }));
   if(!rows.length)results.textContent='記録はまだありません。';
  }catch{results.textContent='ランキングを取得できませんでした。';}
 }
 btn('月間',()=>loadRanking('month'));btn('歴代',()=>loadRanking('all'));void loadRanking('month');
}
if(kind==='ranking'&&!kingdomLive)p('王国連携後に公開予定');if(kind==='test'&&!kingdomLive){p('演出のみ確認。報酬・記録は変更しません。');for(const [o,t] of [['win','勝利'],['lose','敗北'],['draw','あいこ']])btn(t,()=>{dlg.close();if(phase==='playing')return;clearHands();showResultArt(o,t);$('result').textContent='テスト：'+t;phase='result';lastDraw=false;$('nextRound').hidden=false;$('nextRound').textContent='次の試合へ';document.querySelectorAll('[data-hand]').forEach(b=>b.disabled=true)})}}
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>{panelView(b.dataset.panel);dlg.showModal()});$('panelClose').onclick=()=>dlg.close();
function seRender(){$('seSwitch').textContent=state.se.enabled?'SE ON':'SE OFF';$('seVolume').value=state.se.volume}seRender();$('seSwitch').onclick=()=>{state.se.enabled=!state.se.enabled;seRender();save()};$('seVolume').oninput=()=>{state.se.volume=Number($('seVolume').value);save()};let ctx;document.querySelectorAll('[data-hand]').forEach(b=>b.addEventListener('click',()=>{if(!state.se.enabled)return;try{ctx??=new AudioContext();ctx.resume();const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=660;g.gain.value=state.se.volume/100*.08;o.connect(g);g.connect(ctx.destination);o.start();g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.12);o.stop(ctx.currentTime+.13)}catch{}}));
const menu=$('kingdomMenu'),toggle=$('menuToggle');function menuOpen(open){menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));}toggle.onclick=()=>menuOpen(menu.hidden);menu.addEventListener('click',e=>{if(e.target.closest('button,a'))menuOpen(false)});document.addEventListener('click',e=>{if(!menu.hidden&&!e.target.closest('#kingdomMenu,#menuToggle'))menuOpen(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape')menuOpen(false)});
if(kingdomLive){
 applyKingdomSnapshot({wallet:'確認中',earned:0,wins:0,plays:0,draws:0,losses:0});
 render();
 kingdomRequest('state').then(snapshot=>{
  applyKingdomSnapshot(snapshot);refreshCharacters();portrait();render();kingdomReady=true;
 }).catch(error=>{$('reward').textContent=error.message;});
}
})();
