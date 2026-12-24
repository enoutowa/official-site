window.MiniGame=(()=>{const liveResident=document.querySelector('meta[name="kingdom-solitaire"]')?.content;
const albumPreview=Boolean(document.querySelector('meta[name="kingdom-solitaire-preview"]'))&&!liveResident;
let ownedSuguru=false;
let activeRunCharacter=null;
function selectedCharacter(){return state.character==='suguru'&&ownedSuguru?'suguru':'towa';}
let ownershipRequest;
function characterReady(){
 return ownershipRequest||Promise.resolve();
}
function setRunCharacter(character){
 activeRunCharacter=character;
 say('start');
}
let trialCrowns=500;

function companionSelection(unlocked){
 const select=el('select');
 select.setAttribute('aria-label','一緒に遊ぶキャラクター');
 select.add(new Option('猫トワ','towa'));
 select.add(new Option(unlocked?'犬スグル':'犬スグル（未解放）','suguru'));
 select.options[1].disabled=!unlocked;
 select.value=unlocked&&state.character==='suguru'?'suguru':'towa';
 const status=el('p','','mg-note');
 status.setAttribute('role','status');
 select.onchange=async()=>{
  const character=select.value==='suguru'&&ownedSuguru?'suguru':'towa';
  const previous=activeRunCharacter||selectedCharacter();
  select.disabled=true;
  status.textContent='';
  setRunCharacter(character);
  try{
   await window.changeSolitaireCharacter(character);
   state.character=character;
   save();
   setRunCharacter(character);
  }catch(error){
   setRunCharacter(previous);
   select.value=selectedCharacter();
   status.textContent=error.message;
  }finally{select.disabled=false;}
 };
 content.append(select,status);
 return select;
}
function settingsKey(id){
 return liveResident?'mg-settings:'+id+':'+liveResident:'mg-preview:'+id;
}
async function readSolitaireSection(section,options){
 const response=await fetch('/api/kingdom/solitaire/'+section,options);
 if(!response.ok)throw new Error('王国の情報を取得できませんでした。');
 return response.json();
}
function showSolitaireWallet(wallet){
 const balance=document.getElementById('solitaire-wallet');
 if(balance&&Number.isFinite(wallet))balance.textContent=wallet+' C';
}
const suguruProduct={id:'suguru',name:'犬スグル',image:'assets/suguru_idle.webp'};
function renderSolitaireProfile(){
 window.renderKingdomFacilityProfile(content);
 for(const link of content.querySelectorAll('a[href^="/api/kingdom/solitaire/ranking"]')){
  const row=link.parentElement;
  link.remove();
  if(row?.tagName==='P'&&!row.textContent.trim()&&!row.children.length)row.remove();
 }
}
function showSolitaireShop(){
 open('専用商店',()=>{
  const status=el('p','読み込み中…');
  content.append(status);
  readSolitaireSection('shop',{cache:'no-store'}).then(shop=>{
   if(!status.isConnected)return;
   ownedSuguru=Boolean(shop.owned);
   showSolitaireWallet(shop.wallet);
   status.textContent='所持クラウン：'+shop.wallet+' C';
   const available=Number.isSafeInteger(shop.price)&&shop.price>0;
   const canBuy=available&&!ownedSuguru&&shop.wallet>=shop.price;
   const buy=button(ownedSuguru?'解放済み':!available?'販売準備中':canBuy?shop.price.toLocaleString('ja-JP')+' Cで購入':'クラウン不足',async()=>{
    if(!canBuy)return;
    if(!confirm(shop.price.toLocaleString('ja-JP')+'クラウンで購入しますか？'))return;
    buy.disabled=true;
    try{
     const updated=await readSolitaireSection('shop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item:suguruProduct.id})});
     if(!updated.owned){if(status.isConnected)showSolitaireShop();return;}
     ownedSuguru=true;
     showSolitaireWallet(updated.wallet);
     if(status.isConnected)showSolitaireShop();
    }catch(error){status.textContent=error.message;buy.disabled=false;}
   });
   buy.disabled=!canBuy;
   renderSolitaireProduct(suguruProduct,buy,available?shop.price:null);
  }).catch(error=>{status.textContent=error.message;});
 });
}
const albumCatalog=[{"id":"towa_memory_01","title":"はじめての勝利","image":"assets/towa_memory_01.webp","condition":"初クリア"},{"id":"towa_memory_02","title":"誇らしい君へ","image":"assets/towa_memory_02.webp","condition":"ヒント未使用クリア"},{"id":"towa_memory_03","title":"勝利のお茶会","image":"assets/towa_memory_03.webp","condition":"5分以内クリア"},{"id":"towa_memory_04","title":"驚きの瞬間","image":"assets/towa_memory_04.webp","condition":"3分以内クリア"},{"id":"towa_memory_05","title":"ラベンダーの休息","image":"assets/towa_memory_05.webp","condition":"累計10回クリア"},{"id":"towa_memory_06","title":"二人だけの遊び時間","image":"assets/towa_memory_06.webp","condition":"累計30回クリア"},{"id":"towa_memory_07","title":"月夜の約束","image":"assets/towa_memory_07.webp","condition":"累計50回クリア"},{"id":"towa_memory_08","title":"百の思い出","image":"assets/towa_memory_08.webp","condition":"累計100回クリア"},{"id":"suguru_memory_01","title":"君と初勝利","image":"assets/suguru_memory_01.webp","condition":"初クリア"},{"id":"suguru_memory_02","title":"お見事！","image":"assets/suguru_memory_02.webp","condition":"ヒント未使用クリア"},{"id":"suguru_memory_03","title":"ご褒美のひととき","image":"assets/suguru_memory_03.webp","condition":"5分以内クリア"},{"id":"suguru_memory_04","title":"最高の瞬間","image":"assets/suguru_memory_04.webp","condition":"3分以内クリア"},{"id":"suguru_memory_05","title":"庭園の散歩道","image":"assets/suguru_memory_05.webp","condition":"累計10回クリア"},{"id":"suguru_memory_06","title":"もう一回遊ぼう","image":"assets/suguru_memory_06.webp","condition":"累計30回クリア"},{"id":"suguru_memory_07","title":"星降る夜の隣で","image":"assets/suguru_memory_07.webp","condition":"累計50回クリア"},{"id":"suguru_memory_08","title":"百の勝利を君に","image":"assets/suguru_memory_08.webp","condition":"累計100回クリア"}];
function renderAlbumItems(items,preview=false){
 const status=el("p",preview?"管理者確認：全16枚を閲覧可能（本番解放なし）":"解放 "+items.filter(x=>x.qualified).length+" ／ "+items.length,"mg-album-summary");content.append(status);
 for(const [prefix,name] of [["towa","猫トワ"],["suguru","犬スグル"]]){content.append(el("h3",name));const grid=el("div","","mg-album-grid");content.append(grid);for(const item of items.filter(x=>x.id.startsWith(prefix+"_"))){const tile=el("div","","mg-album-card");grid.append(tile);const def=albumCatalog.find(x=>x.id===item.id);if(!item.qualified&&!preview){tile.append(el("div","🔒","memory-art mg-memory-placeholder"),el("p","？？？"),el("p",def?.condition||"","mg-note"));continue;}if(!/^assets\/(?:memories\/)?[a-z0-9_-]+\.(?:webp|png)$/i.test(item.image||""))continue;const img=el("img");img.src=item.image;img.alt=item.title;img.loading="lazy";img.style.width="100%";const reveal=button(item.title,()=>open(item.title,()=>{const full=el("img");full.src=item.image;full.alt=item.title;const frame=el("div","","memory-art mg-still-full");frame.append(full);const actions=el("div","","mg-still-actions");actions.append(button("閉じる",()=>dialog.close()),button("一覧へ戻る",album));content.append(frame,actions);}));reveal.className="memory-art mg-still-button";reveal.setAttribute("aria-label",item.title);reveal.replaceChildren(img);tile.append(reveal,el("p",item.title),el("p",def?.condition||"","mg-note"));}}
}
function showSolitaireAlbum(){
 open('思い出アルバム',()=>{
  const status=el('p','読み込み中…','mg-album-summary');
  content.append(status);
  readSolitaireSection('album').then(items=>{
   if(!status.isConnected)return;
   const unlocked=new Map(items.filter(item=>item.qualified).map(item=>[item.id,item]));
   status.remove();renderAlbumItems(albumCatalog.map(item=>({...item,qualified:unlocked.has(item.id)})));
  }).catch(error=>{status.textContent=error.message;});
 });
}
let cfg,state,dialog,audio,content,bgmPicker,bgmPreference='',playing=false,hintPaused=false;const defaults=()=>({bgm:true,volume:50,se:true,seVolume:50,character:'towa',clears:0,best:null,solo:0,points:0,records:[]});const save=()=>{try{localStorage.setItem(settingsKey(cfg.id),JSON.stringify(state))}catch{}};function el(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e}function button(text,fn){let b=el('button',text);b.type='button';b.onclick=fn;return b}function note(t){content.append(el('p',t,'mg-note'))}function open(title,fn){dialog.dataset.panel=title;content.replaceChildren(el('h2',title));fn();if(!dialog.open)dialog.showModal()}function syncMusic(){if(!playing||hintPaused||document.hidden||!state.bgm){audio?.pause();return;}if(!audio){audio=new Audio();audio.preload='none';audio.loop=true;audio.src=bgmPreference||cfg.bgm;}audio.volume=state.volume/100;audio.play().catch(()=>{});}function beginMusic(){playing=true;hintPaused=false;syncMusic();}function endMusic(){playing=false;hintPaused=false;audio?.pause();}function music(){open('BGM・効果音設定',()=>{toggle('BGM','bgm',syncMusic);range('BGM音量','volume',()=>{if(audio)audio.volume=state.volume/100});if(bgmPicker)content.append(bgmPicker);else{content.append(el('p','選択中：施設専用BGM'));note('獲得楽曲の選択は王国連携後に利用できます。');}})}function toggle(label,key,cb){let l=el('label',label+' '),i=el('input');i.type='checkbox';i.checked=state[key];i.onchange=()=>{state[key]=i.checked;save();cb?.()};l.append(i);content.append(l)}function range(label,key,cb){let l=el('label',label+' '),v=el('span',state[key]+'%'),i=el('input');i.type='range';i.min=0;i.max=100;i.value=state[key];i.oninput=()=>{state[key]=Number(i.value);v.textContent=i.value+'%';save();cb?.()};l.append(v,i);content.append(l)}function help(){open('あそびかた',()=>{let list=el('ul','','mg-help');for(const [title,desc] of [['山札をめくろう','山札は1枚ずつめくります。最後までめくったら、再び山札に戻せます。'],['場札を重ねよう','赤と黒を交互に、数字の大きい順に重ねます。空いた列にはKを置けます。'],['組札にカードを集めよう','同じマークのAからKまでを順番に置きます。移動できるカードはダブルタップでも組札へ送れます。'],['ヒント機能','本日ガチャで楽曲を80％聴いたあと、視聴確認で1プレイにつきヒントを5回解放できます。'],['クリア条件','52枚すべてを組札に集めるとクリアです。'],['中断・保存','途中のゲームを保存し、次回続きから遊べます。'],['クラウンと王国ポイント','正式クリアで100C・50PT、ヒント未使用なら100C・75PT。日間上限はそれぞれ500C・500PTで、日本時間0時にリセット。上限到達後もプレイできます。']]){let li=el('li');li.append(el('strong',title),el('p',desc));list.append(li)}content.append(list)})}function renderSolitaireProduct(product,buy,price){
 const grid=el('div','','mg-shop-grid'), card=el('div','','mg-shop-card'), image=el('img');
 image.src=product.image;image.alt=product.name;
 card.append(image,el('h3',product.name));
 if(price!==null)card.append(el('p',price.toLocaleString('ja-JP')+' C'));
 card.append(buy);grid.append(card);content.append(grid);
}
function shop(){
 if(liveResident){showSolitaireShop();return;}
 open('専用商店',()=>{
  if(!albumPreview){note('犬スグル：500 C');return;}
  const wallet=window.kingdomFacilityAccount?.balance;
  note('王国クラウン：'+(wallet==null?'確認できません':wallet+' C'));
  note('確認用クラウン：'+trialCrowns+' C（ページ内のみ）');
  const buy=button(ownedSuguru?'犬スグル：確認用に解放済み':'犬スグル：500 Cで購入を試す',()=>{
   if(ownedSuguru||trialCrowns<500)return;
   trialCrowns-=500;
   ownedSuguru=true;
   shop();
  });
  buy.disabled=ownedSuguru||trialCrowns<500;
  renderSolitaireProduct(suguruProduct,buy,500);
 });
}function album(){
 if(albumPreview){open('思い出アルバム',()=>renderAlbumItems(albumCatalog,true));return;}
 if(liveResident){showSolitaireAlbum();return;}
 open('思い出アルバム',()=>renderAlbumItems(albumCatalog,false));
}function profile(){open('プロフィール',()=>{
 if(albumPreview){
  if(typeof window.renderKingdomFacilityProfile==='function')renderSolitaireProfile();
  companionSelection(ownedSuguru);
  note('確認用の購入・キャラクター選択は本番に反映されません。');
  return;
 }
 if(document.querySelector('meta[name="kingdom-solitaire"]')){
  const details=el('p','読み込み中…');
  const link=el('a','住民証を開く');
  link.href='/';
  if(typeof window.renderKingdomFacilityProfile==='function')renderSolitaireProfile();
  else content.append(link);
  content.append(details);
  const companion=companionSelection(ownedSuguru);
  readSolitaireSection('shop',{cache:'no-store'}).then(shop=>{
   ownedSuguru=Boolean(shop.owned);
   companion.options[1].disabled=!ownedSuguru;
   companion.options[1].textContent=ownedSuguru?'犬スグル':'犬スグル（未解放）';
   companion.value=ownedSuguru&&state.character==='suguru'?'suguru':'towa';
  }).catch(()=>{});
  fetch('/api/kingdom/solitaire/profile',{cache:'no-store'}).then(response=>{
   if(!response.ok)throw new Error();
   return response.json();
  }).then(data=>{
   showSolitaireWallet(data.wallet);
   details.textContent=data.name+' ／ '+data.wallet+' C ／ クリア '+data.clears+'回 ／ 自力 '+data.solo+'回';
  }).catch(()=>{details.textContent='住民情報を取得できませんでした。';});
  return;
 }
 note('ゲスト・独立試作版／王国アカウント未接続');companionSelection(false);})}const companionLines={
 towa:{start:'がんばってね！',move:'いい感じ！',select:'移動先を選んでね',happy:'やったね！',worried:'別の場所かな？',clear:'おめでとう！',dead:'手詰まりだよ…',deadUndo:'一手戻してみよう？',auto:'あとは任せて！',hintReturn:'先へ進むために戻そう',hintPlace:'金色の場所へ！',hintDraw:'山札を見てね'},
 suguru:{start:'一緒にやってみよう。',move:'いい調子だね。',select:'次はどこに置こうか。',happy:'うまくいったね！',worried:'別の場所も見てみようか。',clear:'おめでとう、よくがんばったね。',dead:'ここからは動かせなさそうだね。',deadUndo:'一手戻せば、道が見つかるかも。',auto:'あとは僕に任せて。',hintReturn:'組札から戻すと進めそうだよ。',hintPlace:'金色に光っている場所だよ。',hintDraw:'山札をめくってみよう。'}
};
const companionFaces={
 happy:'happy',auto:'happy',worried:'worried',dead:'worried',deadUndo:'worried',
 hintReturn:'surprised',hintPlace:'surprised',hintDraw:'surprised',clear:'clear'
};
let expressionTimer;
function say(event){
 clearTimeout(expressionTimer);
 const text=document.getElementById('mg-speech');
 const img=document.querySelector('#companion img');
 const character=activeRunCharacter||selectedCharacter();
 const face=companionFaces[event]||'idle';
 if(text)text.textContent=companionLines[character][event]||companionLines[character].start;
 if(!img)return;
 const idle='assets/'+character+'_idle.webp?v=9';
 img.hidden=false;
 img.onerror=()=>{
  img.onerror=()=>{img.hidden=true;};
  if(face==='idle')img.hidden=true;
  else img.src=idle;
 };
 img.src='assets/'+character+'_'+face+'.webp?v=9';
 if(!['idle','clear'].includes(face)&&!['dead','deadUndo'].includes(event)){
  expressionTimer=setTimeout(()=>{img.src=idle;},1800);
 }
}
function init(c){cfg=c;state=defaults();
 if(document.querySelector('meta[name="kingdom-solitaire"]')&&typeof mountKingdomBgmPicker==='function'){
  bgmPicker=mountKingdomBgmPicker(null,null,'solitaire',id=>{
   const source=id?'/music-media/'+encodeURIComponent(id)+'/audio':'';
   if(source===bgmPreference)return;
   bgmPreference=source;
   if(audio){audio.src=bgmPreference||cfg.bgm;syncMusic();}
  });
 }try{Object.assign(state,JSON.parse(localStorage.getItem(settingsKey(c.id))||'{}'))}catch{};if(!['towa','suguru'].includes(state.character))state.character='towa';
 if(albumPreview)state.character='towa';
 if(liveResident){
  ownershipRequest=readSolitaireSection('shop',{cache:'no-store',signal:AbortSignal.timeout(10000)}).then(shop=>{
   ownedSuguru=Boolean(shop.owned);
   if(!activeRunCharacter)say('start');
  }).catch(()=>{});
 }
let h=document.getElementById('mg-header');h.replaceChildren();let bar=el('div','','mg-topbar'),home=el('a','公式サイトへ戻る');home.href='https://enoutowa.github.io/official-site/';let menu=button('☰',()=>setMenu(nav.hidden));menu.className='mg-menu-toggle';menu.setAttribute('aria-label','メニュー');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-controls','mg-nav');bar.append(menu);let brand=el('div','','mg-brand'),heading=el('h1',c.title);brand.append(el('div','♛ 鴛鴦王国 ♛','mg-caption'),heading);if(c.logo){let img=el('img');img.className='mg-logo';img.alt=c.title;img.hidden=true;img.onload=()=>{img.hidden=false;heading.hidden=true};img.src=c.logo;brand.append(img)}const account=window.kingdomFacilityAccount;
const identity=el('div',account?account.name+' ｜ 王国クラウン：':'ゲスト ｜ クラウン：未接続','mg-caption');
if(account){
 const balance=el('span',account.balance==null?'未登録':account.balance+' C');
 balance.id='solitaire-wallet';
 identity.append(balance);
}
brand.append(identity);if(c.subtitle)brand.insertBefore(el('div',c.subtitle,'mg-subtitle'),brand.lastChild);brand.append(el('div','','kingdom-divider'));let nav=el('nav','','mg-nav');nav.id='mg-nav';nav.hidden=true;nav.append(home);function setMenu(on){nav.hidden=!on;menu.textContent=on?'×':'☰';menu.setAttribute('aria-expanded',String(on));menu.setAttribute('aria-label',on?'メニューを閉じる':'メニューを開く')}for(let [t,url] of [['ガチャへ戻る','https://enou-towa-gacha.miyu-run-0220.workers.dev/gacha.html'],['育成へ戻る','https://enou-towa-gacha.miyu-run-0220.workers.dev/care/play']]){let a=el('a',t);a.href=url;a.onclick=()=>setMenu(false);nav.append(a)}for(let [t,f] of [['BGM・SE設定',music],['プロフィール',profile],['商店',shop],['思い出アルバム',album],['ランキング',ranking],['あそびかた',help]])nav.append(button(t,()=>{setMenu(false);f()}));h.append(bar,brand,nav);document.addEventListener('click',e=>{if(!nav.hidden&&!nav.contains(e.target)&&!menu.contains(e.target))setMenu(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!nav.hidden){setMenu(false);menu.focus()}});if(c.background){let bg=new Image();bg.onload=()=>{document.body.style.backgroundImage=`url("${c.background}")`};bg.src=c.background}dialog=el('dialog','','mg-dialog');content=el('div');let foot=el('footer');foot.append(button('閉じる',()=>dialog.close()));dialog.append(content,foot);document.body.append(dialog);say('start');document.addEventListener('visibilitychange',syncMusic);window.addEventListener('pagehide',()=>audio?.pause());window.addEventListener('pageshow',syncMusic);}let rankingView=null;
function ranking(){
 open('ランキング',()=>{
  if(!liveResident&&!albumPreview){
   note('鴛鴦王国にログインすると、正式ランキングを表示できます。');
   const link=el('a','鴛鴦王国を開く','mg-link-button');
   link.href='https://enou-towa-gacha.miyu-run-0220.workers.dev/integration/solitaire/solitaire.html';
   content.append(link);
   return;
  }
  const tabs=el('div','','mg-rank-tabs'), result=el('div');
  result.setAttribute('aria-live','polite');
  const monthly=button('月間',()=>show('month')), all=button('歴代',()=>show('all'));
  const format=ms=>{const t=Math.floor(ms/1000);return Math.floor(t/60)+'分'+String(t%60).padStart(2,'0')+'秒';};
  let period='month', request=0;
  async function show(next){
   period=next;
   const token=++request;
   monthly.setAttribute('aria-pressed',String(period==='month'));
   all.setAttribute('aria-pressed',String(period==='all'));
   result.textContent='読み込み中…';
   try{
    const query=new URLSearchParams({self:'1',period});
    if(albumPreview)query.set('preview','1');
    const response=await fetch('/api/kingdom/solitaire/ranking?'+query,{cache:'no-store'});
    if(!response.ok)throw new Error('Ranking unavailable');
    const {rows,self}=await response.json();
    if(token!==request||!result.isConnected)return;
    result.replaceChildren();
    if(!rows.length)result.append(el('p','記録はまだありません。'));
    for(const row of rows){
     const item=el('div','','mg-rank-row'), identity=el('div','','mg-rank-identity');
     const avatar=el('span','','mg-rank-avatar');
     for(const [source,kind] of [[row.icon,'icon'],[row.frame,'frame']]){
      if(!source)continue;
      const img=el('img','','mg-rank-'+kind);
      img.src=source;img.alt='';
      avatar.append(img);
     }
     const label=el('div');
     label.append(el('strong',row.name));
     if(row.title)label.append(el('small',row.title));
     if(row.badge?.name)label.append(el('small','獲得バッジ：'+row.badge.name));
     identity.append(avatar,label);
     item.append(el('strong',row.rank+'位'),identity,el('strong',format(row.active_ms)));
     result.append(item);
    }
    result.append(el('p',self?'あなたの順位：'+self.rank+'位 ／ 自己ベスト：'+format(self.active_ms):'あなたの順位・自己ベスト：未記録'));
   }catch{
    if(token===request&&result.isConnected)result.textContent='ランキングを取得できませんでした。';
   }
  }
  tabs.append(monthly,all);
  content.append(tabs,result);
  rankingView=()=>{if(dialog.open&&result.isConnected)void show(period);};
  void show('month');
 });
}
function refreshRanking(){rankingView?.();}
function clear(moves,seconds,hints=0){state.clears++;state.solo+=Number(hints===0);state.points+=10+(hints===0?5:0);state.records.push({moves,seconds,hints});state.records=state.records.slice(-100);state.best=state.best===null?seconds:Math.min(state.best,seconds);save();say('clear')}
function unlockHint(done){hintPaused=true;syncMusic();dialog.addEventListener('close',()=>{hintPaused=false;syncMusic();},{once:true});open('楽曲視聴でヒント解放',()=>{
 if(document.querySelector('meta[name="kingdom-solitaire"]')){
  note('本日、ガチャで楽曲を80％聴くと、このゲームのヒントを5回解放できます。');
  const link=el('a','トワガチャで曲を聴く');
  link.href='/gacha.html';link.target='_blank';link.rel='noopener';
  const status=el('p','');
  status.setAttribute('role','status');
  const check=button('視聴を確認する',async()=>{
   check.disabled=true;
   try{await unlockKingdomSolitaireHint();done();dialog.close();}
   catch(error){status.textContent=error.message;}
   finally{check.disabled=false;}
  });
  content.append(link,check,status);
  return;
 }
 if(albumPreview){
  note('管理者の確認用です。正式な視聴・報酬には反映されません。');
  content.append(button('視聴達成を仮テスト（5回解放）',()=>{done();dialog.close()}));
 }else note('王国にログインし、正式版を開くと利用できます。');})}return{init,say,characterReady,clear,unlockHint,beginMusic,endMusic,selectedCharacter,setRunCharacter,refreshRanking}})();
