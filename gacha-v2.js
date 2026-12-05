const $ = id => document.getElementById(id);
const ASSET = "images/gacha/";
const PAGE_SIZE = 24;

let songs = [];
let current = null;
let collectionPage = 1;
let drawing = false;

function load(key, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

let collection = load("towa-collection");
let favorites = load("towa-favorites");
let history = load("towa-history");

if (!Array.isArray(collection)) collection = [];
if (!Array.isArray(favorites)) favorites = [];
if (!Array.isArray(history)) history = [];

let settings = {
  bgm: "off",
  bgmVolume: 0.3,
  se: true,
  seVolume: 0.5,
  ...load("towa-settings", {})
};

function save() {
  try {
    localStorage.setItem("towa-collection", JSON.stringify(collection));
    localStorage.setItem("towa-favorites", JSON.stringify(favorites));
    localStorage.setItem("towa-history", JSON.stringify(history));
    localStorage.setItem("towa-settings", JSON.stringify(settings));
  } catch {
    $("status").textContent = "端末への保存ができませんでした";
  }
}

const GENRE_LABELS = {
  artcore: "アートコア",
  bgm: "BGM",
  vkei: "V系",
  vocaloid: "ボカロ",
  rock: "ロック",
  metal: "メタル",
  pop: "ポップ",
  ballad: "バラード",
  cinematic: "シネマティック",
  japanese: "和風",
  western: "洋楽",
  denpa: "電波",
  edm: "EDM",
  comedy: "コミカル",
  novelty: "ネタ曲",
  dark: "ダーク"
};

function songText(song) {
  return [
    song.title,
    ...(song.tags || [])
  ].join(" ").toLowerCase();
}

function classify(song) {
  if (
    song.type === "instrumental" ||
    song.type === "vocal"
  ) {
    return song.type;
  }

  const text = songText(song);

  if (/フリーbgm|インスト|instrumental|off vocal|オフボーカル/.test(text)) {
    return "instrumental";
  }

  if (/ボカロ|vocaloid|歌って|歌詞|歌唱|vocal|歌あり/.test(text)) {
    return "vocal";
  }

  return "unknown";
}

function isBGM(song) {
  return song.genre === "bgm" ||
    (song.genres || []).includes("bgm") ||
    /フリーbgm/.test(songText(song));
}

function genres(song) {
  const result = new Set();

  for (const value of [
    song.genre,
    ...(song.genres || [])
  ]) {
    if (GENRE_LABELS[value]) {
      result.add(GENRE_LABELS[value]);
    }
  }

  const rules = [
    ["V系", /v系|ヴィジュアル系|ビジュアル系|visual kei/],
    ["ボカロ", /ボカロ|vocaloid/],
    ["ロック", /ロック|rock/],
    ["メタル", /メタル|metal/],
    ["ポップ", /ポップ|pop/],
    ["バラード", /バラード|ballad/],
    ["アートコア", /アートコア|artcore/],
    ["シネマティック", /cinematic|シネマティック/],
    ["和風", /和風|和ロック|和楽器/],
    ["電波", /電波/],
    ["EDM", /edm/],
    ["BGM", /bgm/]
  ];

  for (const [name, pattern] of rules) {
    if (pattern.test(songText(song))) {
      result.add(name);
    }
  }

  return result.size ? [...result] : ["未分類"];
}

function seriesNames(song) {
  return Array.isArray(song.series)
    ? song.series
    : [];
}

// ===== MV・金枠判定 =====

function isMV(song) {
  if (song.isMV === true || song.mv === true) {
    return true;
  }

  const names = [
    ...seriesNames(song),
    ...(Array.isArray(song.playlists) ? song.playlists : []),
    ...(Array.isArray(song.playlistTitles) ? song.playlistTitles : [])
  ];

  return names.some(item => {
    const name = typeof item === "string"
      ? item
      : item?.title || item?.name || "";

    return name.replace(/\s/g, "")
      .toLowerCase()
      .startsWith("ラベ場所mv");
  });
}

function typeLabel(song) {
  if (isBGM(song)) return "フリーBGM";
  if (classify(song) === "instrumental") return "インスト";
  if (classify(song) === "vocal") return "歌あり";
  return "楽曲タイプ未分類";
}

function songInfo(song) {
  return [...new Set([
    ...(isMV(song) ? ["MV"] : []),
    typeLabel(song),
    ...genres(song),
    ...seriesNames(song)
  ])].join(" / ");
}

function image(file, alt = "") {
  const img = document.createElement("img");
  img.src = ASSET + file;
  img.alt = alt;
  return img;
}

function element(tag, className, text) {
  const el = document.createElement(tag);

  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;

  return el;
}

// ===== バッジ =====

function badge(file, alt) {
  const img = image(file, alt);

  img.className = "card-badge";

  Object.assign(img.style, {
    position: "static",
    display: "block",
    width: "65%",
    maxWidth: "100px",
    height: "auto",
    aspectRatio: "auto",
    objectFit: "contain",
    margin: "4px auto",
    background: "transparent"
  });

  return img;
}

function emptyMessage(target, message) {
  target.append(element("p", "empty-message", message));
}

// ===== BGM設定 =====

const audio = $("gacha-bgm");

const BGM_FILES = {
  normal: "music/gacha-bgm.mp3",
  melverl: "music/gacha-bgm-melverl.mp3"
};

const bgmSelect = document.createElement("select");

bgmSelect.id = "bgm-select";
bgmSelect.setAttribute("aria-label", "BGM選択");

for (const [value, label] of [
  ["normal", "通常BGM"],
  ["melverl", "メルヴェルBGM"],
  ["off", "BGMなし"]
]) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  bgmSelect.append(option);
}

$("bgm-toggle").after(bgmSelect);

function updateSoundSettings() {
  $("bgm-toggle").textContent =
    settings.bgm === "off" ? "BGM：OFF" : "BGM：ON";

  $("se-toggle").textContent =
    settings.se ? "効果音：ON" : "効果音：OFF";

  bgmSelect.value = settings.bgm;
  $("bgm-volume").value = settings.bgmVolume;
  $("se-volume").value = settings.seVolume;

  audio.volume = settings.bgmVolume;
}

function playBGM() {
  if (settings.bgm === "off") {
    audio.pause();
    return;
  }

  const file = BGM_FILES[settings.bgm];

  if (!file) return;

  if (audio.getAttribute("src") !== file) {
    audio.src = file;
  }

  audio.volume = settings.bgmVolume;

  if (!$("player").querySelector("iframe")) {
    audio.play().catch(() => {});
  }
}

$("settings-button").onclick = () => {
  $("settings-panel").hidden =
    !$("settings-panel").hidden;
};

$("bgm-toggle").onclick = () => {
  settings.bgm = settings.bgm === "off"
    ? "normal"
    : "off";

  updateSoundSettings();
  playBGM();
  save();
};

bgmSelect.onchange = () => {
  settings.bgm = bgmSelect.value;
  updateSoundSettings();
  playBGM();
  save();
};

$("bgm-volume").oninput = () => {
  settings.bgmVolume = Number($("bgm-volume").value);
  audio.volume = settings.bgmVolume;
  save();
};

$("se-toggle").onclick = () => {
  settings.se = !settings.se;
  updateSoundSettings();
  save();
};

$("se-volume").oninput = () => {
  settings.seVolume = Number($("se-volume").value);
  save();
};

document.addEventListener("pointerdown", () => {
  playBGM();
}, { once: true });

// ===== 効果音 =====

let audioContext;

function playSE(kind = "draw") {
  if (!settings.se || !settings.seVolume) return;

  try {
    const AudioContext =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContext) return;

    audioContext ||= new AudioContext();

    if (audioContext.state === "suspended") {
      audioContext.resume().catch(() => {});
    }

    const notes = kind === "gold"
      ? [523, 659, 784, 1047]
      : kind === "open"
        ? [440, 587, 784]
        : [330, 440];

    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      const start =
        audioContext.currentTime + index * 0.12;

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;

      gain.gain.setValueAtTime(
        Math.max(0.001, settings.seVolume * 0.15),
        start
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001,
        start + 0.35
      );

      oscillator.connect(gain);
      gain.connect(audioContext.destination);

      oscillator.start(start);
      oscillator.stop(start + 0.36);
    });
  } catch {}
}

// ===== キャラクター =====

const characters = [
  {
    name: "towa",
    message: "どんな音楽に出会えるかな？",
    result: "素敵な音楽が見つかったね！"
  },
  {
    name: "suguru",
    message: "さあ、一緒に引いてみよう。",
    result: "君にぴったりの一曲だね。"
  },
  {
    name: "melverl",
    message: "ようこそ、小さなお客様。",
    result: "音の贈り物をどうぞ。"
  },
  {
    name: "lucidus",
    message: "音の欠片を探しに行こう！",
    result: "綺麗な音を見つけたね！"
  },
  {
    name: "aura",
    message: "今日は何が出るかな？",
    result: "わぁ！ 一緒に聴こうよ！"
  }
];

let guide = characters[0];

function changeGuide() {
  guide = characters[
    Math.floor(Math.random() * characters.length)
  ];

  $("guide-character").src =
    ASSET + "character-" + guide.name + ".png";

  $("character-message").textContent = guide.message;
}

// ===== 筐体内カプセル =====

function setupMachine() {
  const container = $("machine-balls");

  container.replaceChildren();

  Object.assign(container.style, {
    position: "absolute",
    left: "15%",
    top: "31%",
    width: "70%",
    height: "24%",
    pointerEvents: "none"
  });

  const positions = [
    [0, 45], [24, 45], [48, 45], [72, 45],
    [12, 15], [36, 15], [60, 15]
  ];

  positions.forEach(([x, y], index) => {
    const ball = image(
      index === 5
        ? "capsule-gold-closed.png"
        : "capsule-purple-closed.png"
    );

    ball.className = "machine-ball";

    Object.assign(ball.style, {
      position: "absolute",
      width: "29%",
      left: x + "%",
      top: y + "%",
      transform: `rotate(${index * 13 - 30}deg)`
    });

    container.append(ball);
  });

  $("capsule").style.visibility = "hidden";
}

// ===== 楽曲カード =====

function makeCard(song) {
  const card = element("div", "song-card");

  card.style.position = "relative";

  const img = document.createElement("img");

  img.src = song.thumbnail;
  img.alt = song.title;
  img.loading = "lazy";

  const title = element("p", "", song.title);
  const info = element("small", "song-info", songInfo(song));

  const button = element("button", "", "聴く");

  button.onclick = () => showSong(song, true);

  if (isMV(song)) {
    card.style.borderColor = "#f5d99b";
    card.append(badge("badge-mv.png", "MV"));
  }

  card.append(img, title, info, button);

  return card;
}

function makeVisualCard(song, locked = false) {
  const gold = isMV(song);

  const card = element("div", "visual-card");

  Object.assign(card.style, {
    position: "relative",
    width: "100%",
    maxWidth: "260px",
    aspectRatio: "1 / 2",
    margin: "auto",
    backgroundImage:
      `url("${ASSET}card-${gold ? "gold" : "purple"}-${locked ? "back" : "front"}.png")`,
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat"
  });

  if (!locked) {
    const art = document.createElement("img");

    art.src = song.thumbnail;
    art.alt = song.title;
    art.loading = "lazy";

    Object.assign(art.style, {
      position: "absolute",
      left: "12%",
      top: "30%",
      width: "76%",
      height: "32%",
      objectFit: "contain",
      borderRadius: "5px"
    });

    const title = element(
      "div",
      "visual-card-title",
      song.title
    );

    Object.assign(title.style, {
      position: "absolute",
      left: "15%",
      top: "76%",
      width: "70%",
      height: "9%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "clamp(9px, 2.5vw, 13px)",
      lineHeight: "1.2",
      color: "#392448",
      overflow: "hidden",
      overflowWrap: "anywhere"
    });

    card.append(art, title);
  }

  return card;
}

function makeCollectionCard(song, index) {
  const owned = collection.includes(song.id);
  const gold = isMV(song);

  const card = element(
    "div",
    "collection-card" +
    (gold ? " gold" : "") +
    (owned ? "" : " locked")
  );

  const number = element(
    "div",
    "card-number",
    "No." + String(index + 1).padStart(3, "0")
  );

  card.append(
    number,
    makeVisualCard(song, !owned)
  );

  if (owned) {
    card.append(
      element("p", "card-title", song.title)
    );

    if (gold) {
      card.append(badge("badge-mv.png", "MV"));
    }

    card.append(
      badge("badge-owned.png", "獲得済み")
    );

    if (favorites.includes(song.id)) {
      card.append(
        element("span", "card-heart", "♥")
      );
    }

    const button = element("button", "", "聴く");

    button.onclick = () => showSong(song, true);

    card.append(button);

  } else {
    card.append(
      element("p", "card-title", "？？？"),
      badge("badge-locked.png", "未獲得")
    );
  }

  return card;
}

// ===== 楽曲再生 =====

function stopPlayer() {
  $("player").replaceChildren();
}

function showSong(song, scroll = false) {
  current = song;

  audio.pause();

  $("result").replaceChildren(
    element("h3", "", song.title),
    element("p", "", songInfo(song))
  );

  const player = document.createElement("iframe");

  player.src =
    "https://www.youtube.com/embed/" +
    encodeURIComponent(song.id);

  player.title = song.title;

  player.allow =
    "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";

  player.allowFullscreen = true;

  const close = element(
    "button",
    "",
    "プレイヤーを閉じる"
  );

  close.onclick = () => {
    stopPlayer();
    playBGM();
  };

  $("player").replaceChildren(player, close);

  $("favorite-button").hidden = false;

  updateFavoriteButton();

  if (scroll) {
    $("result").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

function updateFavoriteButton() {
  if (!current) return;

  $("favorite-button").textContent =
    favorites.includes(current.id)
      ? "♥ お気に入り解除"
      : "♡ お気に入りに追加";
}

// ===== 図鑑 =====

function renderCollection() {
  const list = $("collection-list");

  list.replaceChildren();

  const ownedCount = songs.filter(
    song => collection.includes(song.id)
  ).length;

  const percent = songs.length
    ? ownedCount / songs.length * 100
    : 0;

  $("collection-count").textContent =
    ownedCount + " / " + songs.length + " 曲獲得";

  $("collection-percent").textContent =
    percent.toFixed(1) + "%";

  $("progress-fill").style.width = percent + "%";

  $("collection-progress").setAttribute(
    "aria-valuenow",
    percent.toFixed(1)
  );

  const filter = $("collection-filter").value;

  const filtered = songs.map(
    (song, index) => ({ song, index })
  ).filter(({ song }) => {
    const owned = collection.includes(song.id);

    if (filter === "owned") return owned;
    if (filter === "locked") return !owned;

    if (filter === "favorites") {
      return owned && favorites.includes(song.id);
    }

    return true;
  });

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / PAGE_SIZE)
  );

  collectionPage = Math.max(
    1,
    Math.min(collectionPage, totalPages)
  );

  const start = (collectionPage - 1) * PAGE_SIZE;

  const items = filtered.slice(
    start,
    start + PAGE_SIZE
  );

  for (const { song, index } of items) {
    list.append(makeCollectionCard(song, index));
  }

  if (!items.length) {
    emptyMessage(
      list,
      "該当するカードがありません"
    );
  }

  $("page-info").textContent =
    collectionPage + " / " + totalPages;

  $("prev-page").disabled = collectionPage <= 1;
  $("next-page").disabled = collectionPage >= totalPages;
}

// ===== お気に入り・履歴 =====

function renderFavorites() {
  const list = $("favorite-list");

  list.replaceChildren();

  const items = songs.filter(
    song => favorites.includes(song.id)
  );

  for (const song of items) {
    list.append(makeCard(song));
  }

  if (!items.length) {
    emptyMessage(
      list,
      "お気に入りの楽曲を登録しよう！"
    );
  }
}

function renderHistory() {
  const list = $("history-list");

  list.replaceChildren();

  for (const entry of history.slice(0, 50)) {
    const song = songs.find(s => s.id === entry.id);

    if (!song) continue;

    const card = makeCard(song);

    card.prepend(element(
      "small",
      "history-date",
      new Date(entry.date).toLocaleString("ja-JP")
    ));

    if (entry.isNew) {
      card.prepend(
        badge("badge-new.png", "NEW")
      );
    }

    list.append(card);
  }

  if (!list.children.length) {
    emptyMessage(
      list,
      "ガチャを回すと獲得履歴が表示されます"
    );
  }
}

function renderLists() {
  renderCollection();
  renderFavorites();
  renderHistory();
}

// ===== 今日のおすすめ =====

function dailySong() {
  if (!songs.length) return;

  const now = new Date();

  const date =
    now.getFullYear() * 10000 +
    (now.getMonth() + 1) * 100 +
    now.getDate();

  const sorted = [...songs].sort(
    (a, b) => a.id.localeCompare(b.id)
  );

  const index =
    Math.abs(Math.imul(date, 2654435761))
    % sorted.length;

  $("daily-song").replaceChildren(
    makeCard(sorted[index])
  );
}

// ===== 絞り込み =====

const seriesSelect = document.createElement("select");

seriesSelect.id = "series";
seriesSelect.setAttribute("aria-label", "シリーズ");

$("genre").after(seriesSelect);

function fillSelect(select, options) {
  select.replaceChildren();

  for (const [value, label] of options) {
    const option = document.createElement("option");

    option.value = value;
    option.textContent = label;

    select.append(option);
  }
}

function setupFilters() {
  fillSelect($("song-type"), [
    ["all", "すべての楽曲"],
    ["vocal", "歌あり"],
    ["instrumental", "インスト・歌なし"],
    ["bgm", "フリーBGM"],
    ["unknown", "未分類"]
  ]);

  const genreNames = [...new Set(
    songs.flatMap(song => genres(song))
  )].sort((a, b) => a.localeCompare(b, "ja"));

  fillSelect($("genre"), [
    ["all", "すべてのジャンル"],
    ...genreNames.map(name => [name, name])
  ]);

  const names = [...new Set(
    songs.flatMap(song => seriesNames(song))
  )].sort((a, b) => a.localeCompare(b, "ja"));

  fillSelect(seriesSelect, [
    ["all", "すべてのシリーズ"],
    ...names.map(name => [name, name])
  ]);
}

function getPool() {
  const type = $("song-type").value;
  const genre = $("genre").value;
  const series = seriesSelect.value;

  return songs.filter(song => {
    const typeMatch =
      type === "all" ||
      (type === "bgm"
        ? isBGM(song)
        : classify(song) === type);

    return typeMatch &&
      (genre === "all" || genres(song).includes(genre)) &&
      (series === "all" || seriesNames(song).includes(series));
  });
}

function setControlsDisabled(disabled) {
  for (const id of [
    "song-type",
    "genre",
    "series",
    "type-vocal",
    "type-instrumental",
    "type-bgm"
  ]) {
    $(id).disabled = disabled;
  }
}

function updatePoolCount() {
  const count = getPool().length;

  $("status").textContent = count
    ? count + " 曲から抽選できます！"
    : "該当する楽曲がありません";

  $("draw-button").disabled =
    drawing || count === 0;

  $("ten-draw-button").disabled =
    drawing || count === 0;

  for (const type of [
    "vocal",
    "instrumental",
    "bgm"
  ]) {
    $("type-" + type).classList.toggle(
      "active",
      $("song-type").value === type
    );
  }
}

function chooseType(type) {
  if (drawing) return;

  $("song-type").value =
    $("song-type").value === type ? "all" : type;

  $("genre").value = "all";
  seriesSelect.value = "all";

  updatePoolCount();
}

$("type-vocal").onclick =
  () => chooseType("vocal");

$("type-instrumental").onclick =
  () => chooseType("instrumental");

$("type-bgm").onclick =
  () => chooseType("bgm");

// ===== ガチャ演出 =====

const wait = ms => new Promise(
  resolve => setTimeout(resolve, ms)
);

function flash(gold) {
  const flashElement = $("gacha-flash");

  flashElement.style.background = gold
    ? "radial-gradient(circle, #fff7c2, transparent 70%)"
    : "radial-gradient(circle, #f0c8ff, transparent 70%)";

  if (typeof flashElement.animate === "function") {
    flashElement.animate([
      { opacity: 0 },
      { opacity: 1 },
      { opacity: 0 }
    ], {
      duration: 700
    });
  }
}

function acquire(song) {
  const isNew = !collection.includes(song.id);

  if (isNew) {
    collection.push(song.id);
  }

  history.unshift({
    id: song.id,
    date: new Date().toISOString(),
    isNew
  });

  history = history.slice(0, 200);

  return { song, isNew };
}

function makeDrawResult(entry) {
  const gold = isMV(entry.song);

  const card = element(
    "div",
    "draw-result-card" + (gold ? " gold" : "")
  );

  card.style.position = "relative";

  card.append(
    badge(
      entry.isNew
        ? "badge-new.png"
        : "badge-owned.png",
      entry.isNew
        ? "NEW"
        : "獲得済み"
    )
  );

  if (gold) {
    card.append(badge("badge-mv.png", "MV"));
  }

  card.append(
    makeVisualCard(entry.song),
    element("p", "card-title", entry.song.title)
  );

  const button = element("button", "", "聴く");

  button.onclick = () => showSong(entry.song, true);

  card.append(button);

  return card;
}

async function draw(count = 1) {
  if (drawing) return;

  const pool = getPool();

  if (!pool.length) {
    updatePoolCount();
    return;
  }

  drawing = true;

  $("draw-button").disabled = true;
  $("ten-draw-button").disabled = true;

  setControlsDisabled(true);

  stopPlayer();
  playBGM();

  current = null;

  $("favorite-button").hidden = true;

  $("result").replaceChildren();
  $("ten-results").replaceChildren();
  $("reveal-card").replaceChildren();

  $("reveal-stage").hidden = true;

  $("reveal-capsule").classList.remove("open");

  changeGuide();

  $("status").textContent = "抽選中……";

  $("gacha-machine").classList.add("shake");

  playSE("draw");

  try {
    await wait(900);

    const results = [];

    for (let i = 0; i < count; i++) {
      const song = pool[
        Math.floor(Math.random() * pool.length)
      ];

      results.push(acquire(song));
    }

    save();

    const first = results[0];

    const gold = results.some(
      entry => isMV(entry.song)
    );

    const color = gold ? "gold" : "purple";

    $("gacha-machine").classList.remove("shake");

    $("reveal-capsule").src =
      ASSET + `capsule-${color}-closed.png`;

    $("reveal-stage").hidden = false;

    $("reveal-stage").scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    await wait(650);

    flash(gold);

    $("reveal-capsule").src =
      ASSET + `capsule-${color}-open.png`;

    $("reveal-capsule").classList.add("open");

    playSE(gold ? "gold" : "open");

    await wait(500);

    if (count === 1) {
      $("reveal-card").append(
        makeDrawResult(first)
      );

      current = first.song;

      $("favorite-button").hidden = false;

      updateFavoriteButton();

      const message = first.isNew
        ? "NEW！ 新しい楽曲を獲得！"
        : "獲得済みの楽曲です！";

      $("status").textContent =
        (gold ? "MV獲得！ " : "") + message;

    } else {
      const list = $("ten-results");

      Object.assign(list.style, {
        display: "grid",
        gridTemplateColumns:
          "repeat(2, minmax(0, 1fr))",
        gap: "12px"
      });

      for (const entry of results) {
        list.append(makeDrawResult(entry));
      }

      const newCount = results.filter(
        entry => entry.isNew
      ).length;

      const mvCount = results.filter(
        entry => isMV(entry.song)
      ).length;

      $("status").textContent =
        "10曲獲得！ NEW " +
        newCount +
        " 曲 / MV " +
        mvCount +
        " 曲";
    }

    $("character-message").textContent =
      guide.result;

    renderLists();

  } catch (error) {
    console.error(error);

    $("status").textContent =
      "演出中にエラーが発生しました";

    renderLists();

  } finally {
    drawing = false;

    $("gacha-machine").classList.remove("shake");

    setControlsDisabled(false);

    const available = getPool().length > 0;

    $("draw-button").disabled = !available;
    $("ten-draw-button").disabled = !available;
  }
}

// ===== ボタン操作 =====

$("draw-button").onclick = () => draw(1);
$("ten-draw-button").onclick = () => draw(10);

$("song-type").onchange = updatePoolCount;
$("genre").onchange = updatePoolCount;

seriesSelect.onchange = updatePoolCount;

$("collection-filter").onchange = () => {
  collectionPage = 1;
  renderCollection();
};

$("prev-page").onclick = () => {
  collectionPage--;
  renderCollection();
};

$("next-page").onclick = () => {
  collectionPage++;
  renderCollection();
};

$("favorite-button").onclick = () => {
  if (!current) return;

  if (favorites.includes(current.id)) {
    favorites = favorites.filter(
      id => id !== current.id
    );
  } else {
    favorites.push(current.id);
  }

  save();
  updateFavoriteButton();
  renderLists();
};

// ===== YouTube楽曲データ =====

async function fetchSongs() {
  const sources = [
    "https://raw.githubusercontent.com/enoutowa/official-site/main/gacha-videos.json",
    "gacha-videos.json"
  ];

  for (const url of sources) {
    try {
      const response = await fetch(url, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("Load failed");
      }

      const data = await response.json();

      if (!Array.isArray(data) || !data.length) {
        throw new Error("Invalid data");
      }

      return data;

    } catch (error) {
      console.warn("Data source failed:", error);
    }
  }

  throw new Error("All data sources failed");
}

// ===== 初期化 =====

async function init() {
  $("draw-button").disabled = true;
  $("ten-draw-button").disabled = true;

  setControlsDisabled(true);

  updateSoundSettings();
  setupMachine();

  $("status").textContent =
    "楽曲読み込み中……";

  try {
    const data = await fetchSongs();

    songs = data.filter(song => {
      return !/#shorts\b|ショート動画/i.test(
        songText(song)
      );
    });

    songs.sort((a, b) => {
      return String(a.publishedAt || "")
        .localeCompare(String(b.publishedAt || ""))
        || a.id.localeCompare(b.id);
    });

    if (!songs.length) {
      throw new Error("No songs");
    }

    console.log(
      "MV楽曲数:",
      songs.filter(isMV).length
    );

    setupFilters();
    dailySong();
    renderLists();

    setControlsDisabled(false);

    updatePoolCount();

  } catch (error) {
    $("status").textContent =
      "楽曲データを読み込めませんでした";

    console.error(error);
  }
}

init();
