// ===== ブラウザの自動ダークモード抑制 =====
const lightSchemeMeta = document.querySelector('meta[name="color-scheme"]') || document.createElement("meta");
lightSchemeMeta.name = "color-scheme";
lightSchemeMeta.content = "only light";
if (!lightSchemeMeta.isConnected) document.head.append(lightSchemeMeta);
document.documentElement.style.setProperty("color-scheme", "only light", "important");

const $ = id => document.getElementById(id);
const ASSET = "images/gacha/";
const PAGE_SIZE = 6;
const REQUIRED_PERCENT = 80;

const kingdomMode = location.origin === "https://enou-towa-gacha.miyu-run-0220.workers.dev";
const careSongId = new URLSearchParams(location.search).get("care_song");
let kingdomReady = false;
let songs = [];
let current = null;
let drawing = false;
let player = null;
let playerTimer = null;
let playerToken = 0;
let lastSample = null;
let playerReady = false;
let modalTrigger = null;
let achievementQueue = [];

const pages = {
  collection: 1,
  pending: 1,
  history: 1,
  favorite: 1,
  title: 1
};

// ===== 保存データ =====

function load(key, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function arrayLoad(key) {
  const value = load(key);
  return Array.isArray(value) ? value : [];
}

let collection = [...new Set(arrayLoad("towa-collection"))];
let favorites = [...new Set(arrayLoad("towa-favorites"))];
let drawHistory = arrayLoad("towa-history");

let owned = [...new Set(arrayLoad("towa-listened"))];
let unlockedTitles = arrayLoad("towa-titles");
let listeningDays = arrayLoad("towa-listening-days");

let listening = load("towa-listening-progress", {});

if (!listening || typeof listening !== "object") {
  listening = {};
}

let settings = {
  bgm: "normal",
  bgmVolume: 0.3,
  se: true,
  seVolume: 0.5,
  ...load("towa-settings", {})
};

function save() {
  try {
    if (kingdomMode) { localStorage.setItem("towa-settings", JSON.stringify(settings)); return; }
    localStorage.setItem("towa-collection", JSON.stringify(collection));
    localStorage.setItem("towa-favorites", JSON.stringify(favorites));
    localStorage.setItem("towa-history", JSON.stringify(drawHistory));
    localStorage.setItem("towa-listened", JSON.stringify(owned));
    localStorage.setItem("towa-listening-progress", JSON.stringify(listening));
    localStorage.setItem("towa-titles", JSON.stringify(unlockedTitles));
    localStorage.setItem("towa-listening-days", JSON.stringify(listeningDays));
    localStorage.setItem("towa-settings", JSON.stringify(settings));
  } catch {
    $("status").textContent =
      "端末への保存ができませんでした";
  }
}

function isOwned(song) {
  return owned.includes(song.id);
}

function isPending(song) {
  return collection.includes(song.id) && !isOwned(song);
}

function isDiscovered(song) {
  return collection.includes(song.id) || isOwned(song);
}

// ===== 楽曲分類 =====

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
    ? song.series.filter(name => typeof name === "string")
    : [];
}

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

// ===== 共通部品 =====

function element(tag, className, text) {
  const el = document.createElement(tag);

  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;

  return el;
}

function image(file, alt = "") {
  const img = document.createElement("img");
  img.src = ASSET + file;
  img.alt = alt;
  return img;
}

function badge(file, alt) {
  const img = image(file, alt);
  img.className = "card-badge";
  return img;
}

function emptyMessage(target, message) {
  target.append(element("p", "empty-message", message));
}

function setProgress(track, fill, percent) {
  const value = Math.max(0, Math.min(100, percent));

  fill.style.setProperty("width", value + "%", "important");
  track.setAttribute("aria-valuenow", value.toFixed(1));
}

function makeClickable(card, song) {
  card.classList.add("card-clickable");
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", song.title + "の詳細を開く");

  card.onclick = () => {
    if (!drawing) showSong(song, card);
  };

  card.onkeydown = event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!drawing) showSong(song, card);
    }
  };
}

// ===== BGM =====

const audio = $("gacha-bgm");

const BGM_FILES = {
  normal: "music/gacha-bgm.mp3",
  melverl: "music/gacha-bgm-melverl.mp3"
};

const bgmSelect = element("select");
bgmSelect.id = "bgm-select";
bgmSelect.setAttribute("aria-label", "BGM選択");

for (const [value, label] of [
  ["normal", "通常BGM"],
  ["melverl", "メルヴェルBGM"],
  ["off", "BGMなし"]
]) {
  const option = element("option", "", label);
  option.value = value;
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
  if (
    settings.bgm === "off" ||
    current ||
    !$("achievement-overlay").hidden
  ) {
    audio.pause();
    return;
  }

  const file = BGM_FILES[settings.bgm];

  if (!file) return;

  if (audio.getAttribute("src") !== file) {
    audio.src = file;
  }

  audio.volume = settings.bgmVolume;
  audio.play().catch(() => {});
}

const settingsPanel = $("settings-panel");
const settingsMenuButton = $("menu-settings");

settingsMenuButton.onclick = () => {
  $("royal-menu").close();
  settingsPanel.hidden = false;
  settingsMenuButton.setAttribute("aria-expanded", "true");
  $("settings-heading").focus({preventScroll:true});
  settingsPanel.scrollIntoView({block:"center", behavior:"smooth"});
};

$("settings-close").onclick = () => {
  settingsPanel.hidden = true;
  settingsMenuButton.setAttribute("aria-expanded", "false");
  $("royal-menu-open").focus();
};

$("bgm-toggle").onclick = () => {
  settings.bgm =
    settings.bgm === "off" ? "normal" : "off";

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

document.addEventListener("pointerdown", playBGM, {
  once: true
});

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

    const notes =
      kind === "gold"
        ? [523, 659, 784, 1047]
        : kind === "open"
          ? [440, 587, 784]
          : [330, 440];

    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const start = audioContext.currentTime + index * 0.12;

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
let guideQueue = [];

function changeGuide() {
  if (!guideQueue.length) {
    guideQueue = [...characters];
    for (let i = guideQueue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [guideQueue[i], guideQueue[j]] = [guideQueue[j], guideQueue[i]];
    }
    if (guideQueue[0] === guide && guideQueue.length > 1) {
      [guideQueue[0], guideQueue[1]] = [guideQueue[1], guideQueue[0]];
    }
  }
  guide = guideQueue.shift();

  $("guide-character").src =
    ASSET + "character-" + guide.name + ".png";

  $("character-message").textContent = guide.message;
}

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

// ===== 爵位 =====

const RANKS = [
  {
    count: 0,
    name: "旅人",
    icon: "♧",
    description: "鴛鴦王国へようこそ"
  },
  {
    count: 10,
    name: "王国の住民",
    icon: "♙",
    description: "音楽の世界に足を踏み入れた者"
  },
  {
    count: 25,
    name: "騎士",
    icon: "⚔",
    description: "音の欠片を集めし者"
  },
  {
    count: 50,
    name: "男爵",
    icon: "♜",
    description: "王国に認められし者"
  },
  {
    count: 75,
    name: "子爵",
    icon: "♞",
    description: "音楽を愛する貴族"
  },
  {
    count: 100,
    name: "伯爵",
    icon: "♝",
    description: "数多の旋律を知る者"
  },
  {
    count: 150,
    name: "侯爵",
    icon: "♛",
    description: "王国の音楽を守りし者"
  },
  {
    count: 200,
    name: "公爵",
    icon: "♚",
    description: "王国が誇る音の収集家"
  },
  {
    count: 300,
    name: "鴛鴦トワの側近",
    icon: "♔",
    description: "女王に認められし特別な存在"
  }
];

function getRank(count = owned.length) {
  return [...RANKS].reverse().find(
    rank => count >= rank.count
  ) || RANKS[0];
}

function renderKingdom() {
  const rank = getRank();

  const next = RANKS.find(
    item => item.count > owned.length
  );

  $("rank-emblem").textContent = rank.icon;
  $("rank-name").textContent = rank.name;
  $("rank-description").textContent = rank.description;

  $("kingdom-owned").textContent = owned.length;

  $("kingdom-pending").textContent =
    songs.filter(isPending).length;

  $("kingdom-title-count").textContent =
    unlockedTitles.length;

  if (next) {
    $("rank-next").textContent =
      "次の爵位：" + next.name;

    $("rank-count").textContent =
      owned.length + " / " + next.count + " 曲";

    $("rank-remaining").textContent =
      "昇格まであと" +
      (next.count - owned.length) + "曲";

    setProgress(
      $("rank-progress"),
      $("rank-progress-fill"),
      owned.length / next.count * 100
    );
  } else {
    $("rank-next").textContent = "最高爵位達成";
    $("rank-count").textContent = owned.length + " 曲";
    $("rank-remaining").textContent =
      "鴛鴦王国の最高爵位に到達しました！";

    setProgress(
      $("rank-progress"),
      $("rank-progress-fill"),
      100
    );
  }

  $("kingdom").hidden = false;
}

// ===== 特殊称号 =====

function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function streakDays() {
  let best = 0;
  let run = 0;
  let previous = null;

  const days = [...new Set(listeningDays)].sort();

  for (const day of days) {
    const value = Date.parse(day + "T00:00:00Z");

    if (!Number.isFinite(value)) continue;

    run = previous !== null &&
      value - previous === 86400000
      ? run + 1
      : 1;

    best = Math.max(best, run);
    previous = value;
  }

  return best;
}

const TITLES = [
  {
    id: "first",
    icon: "♪",
    name: "はじめての旋律",
    description: "初めて楽曲を正式獲得する",
    check: () => owned.length >= 1
  },
  {
    id: "honey",
    icon: "♧",
    name: "蜂蜜のお客様",
    description: "メルヴェルの楽曲を5曲獲得する",
    check: () => songs.filter(song =>
      isOwned(song) &&
      /メルヴェル|melverl/.test(songText(song))
    ).length >= 5
  },
  {
    id: "dark",
    icon: "☾",
    name: "闇夜の住人",
    description: "V系楽曲を20曲獲得する",
    check: () => songs.filter(song =>
      isOwned(song) &&
      genres(song).includes("V系")
    ).length >= 20
  },
  {
    id: "traveler",
    icon: "✦",
    name: "音の旅人",
    description: "5種類のジャンルを獲得する",
    check: () => new Set(
      songs.filter(isOwned)
        .flatMap(genres)
        .filter(name => name !== "未分類")
    ).size >= 5
  },
  {
    id: "story",
    icon: "♢",
    name: "物語の証人",
    description: "登録済みの連作シリーズを1つ全曲獲得する",
    check: () => {
      const names = [...new Set(
        songs.flatMap(seriesNames)
      )];

      return names.some(name => {
        const items = songs.filter(song =>
          seriesNames(song).includes(name)
        );

        return items.length >= 2 &&
          items.every(isOwned);
      });
    }
  },
  {
    id: "regular",
    icon: "☆",
    name: "王国の常連",
    description: "7日連続で楽曲を80％以上視聴する",
    check: () => streakDays() >= 7
  },
  {
    id: "gold",
    icon: "♛",
    name: "黄金の旋律",
    description: "初めてMVカードを正式獲得する",
    check: () => songs.some(song =>
      isOwned(song) && isMV(song)
    )
  }
];

function checkTitles(notify = true) {
  for (const title of TITLES) {
    if (
      !unlockedTitles.includes(title.id) &&
      title.check()
    ) {
      unlockedTitles.push(title.id);

      if (notify) {
        queueAchievement({
          type: "TITLE UNLOCKED",
          heading: "特殊バッジ獲得！",
          name: title.name,
          icon: title.icon,
          message: title.description
        });
      }
    }
  }

  save();
}

function renderTitles() {
  $("title-count").textContent =
    unlockedTitles.length +
    " / " + TITLES.length + " 個解放";

  renderPage(
    "title",
    "title-list",
    TITLES,
    title => {
      const unlocked = unlockedTitles.includes(title.id);

      const card = element(
        "div",
        "title-card " +
        (unlocked ? "unlocked" : "locked")
      );

      card.append(
        element("div", "title-emblem", title.icon),
        element("p", "title-name", title.name),
        element("p", "title-description", title.description),
        element("p", "title-state",
          unlocked ? "解放済み" : "未解放")
      );

      return card;
    },
    "バッジはまだありません"
  );

  $("titles").hidden = false;
}

// ===== 解放演出 =====

function queueAchievement(item) {
  achievementQueue.push(item);

  if ($("achievement-overlay").hidden) {
    showNextAchievement();
  }
}

function showNextAchievement() {
  const item = achievementQueue.shift();

  if (!item) {
    $("achievement-overlay").hidden = true;
    updateModalLock();
    playBGM();
    return;
  }

  $("achievement-type").textContent = item.type;
  $("achievement-heading").textContent = item.heading;
  $("achievement-name").textContent = item.name;
  $("achievement-emblem").textContent = item.icon;
  $("achievement-message").textContent = item.message;

  $("achievement-overlay").hidden = false;

  audio.pause();
  updateModalLock();
  playSE("gold");

  $("achievement-close").focus({
    preventScroll: true
  });
}

$("achievement-close").onclick = showNextAchievement;

// ===== 視聴進捗 =====

function getListening(song) {
  if (
    !listening[song.id] ||
    !Array.isArray(listening[song.id].ranges)
  ) {
    listening[song.id] = {
      duration: 0,
      ranges: []
    };
  }

  return listening[song.id];
}

function addRange(data, start, end) {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start
  ) return;

  const ranges = [
    ...data.ranges,
    [
      Math.max(0, start),
      Math.min(data.duration, end)
    ]
  ].filter(range => range[1] > range[0])
    .sort((a, b) => a[0] - b[0]);

  const merged = [];

  for (const range of ranges) {
    const last = merged[merged.length - 1];

    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push([...range]);
    }
  }

  data.ranges = merged;
}

function watchedSeconds(song) {
  const data = getListening(song);

  return data.ranges.reduce(
    (total, range) =>
      total + Math.max(
        0,
        Math.min(data.duration, range[1]) -
        Math.max(0, range[0])
      ),
    0
  );
}

function listeningPercent(song) {
  const data = getListening(song);

  if (!data.duration) return 0;

  return Math.min(
    100,
    watchedSeconds(song) / data.duration * 100
  );
}

function formatTime(seconds) {
  seconds = Math.max(0, Math.floor(seconds || 0));

  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;

  return String(minutes).padStart(2, "0") +
    ":" + String(rest).padStart(2, "0");
}

function recordListeningDay() {
  const day = localDay();

  if (!listeningDays.includes(day)) {
    listeningDays.push(day);
  }
}

function completeSong(song, verified = false) {
  if (kingdomMode && !verified) return;
  if (!isPending(song)) return;

  const oldRank = getRank();

  owned.push(song.id);

  recordListeningDay();
  save();

  queueAchievement({
    type: "MUSIC CARD UNLOCKED",
    heading: "カード正式獲得！",
    name: song.title,
    icon: isMV(song) ? "♛" : "♪",
    message: "新しい音の欠片が図鑑に登録されました。"
  });

  const newRank = getRank();

  if (newRank.count > oldRank.count) {
    queueAchievement({
      type: "RANK UP",
      heading: "爵位昇格！",
      name: newRank.name,
      icon: newRank.icon,
      message: newRank.description
    });
  }

  checkTitles();
  renderLists();
  updateModalProgress();
}

// ===== YouTube API =====

let youtubePromise = null;

function loadYouTubeAPI() {
  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(window.YT);
  }

  if (youtubePromise) return youtubePromise;

  youtubePromise = new Promise((resolve, reject) => {
    let finished = false;

    const finish = () => {
      if (
        !finished &&
        window.YT &&
        typeof window.YT.Player === "function"
      ) {
        finished = true;
        clearInterval(check);
        clearTimeout(timeout);
        resolve(window.YT);
      }
    };

    const check = setInterval(finish, 100);

    const timeout = setTimeout(() => {
      if (!finished) {
        finished = true;
        clearInterval(check);
        reject(new Error("YouTube API timeout"));
      }
    }, 20000);

    if (!document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    )) {
      const script = element("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.append(script);
    }

    finish();
  }).catch(error => {
    youtubePromise = null;
    throw error;
  });

  return youtubePromise;
}

let economy = null;
let economyRefresh = 0;
let economyTimer = null;
let gachaPending = null;
let gachaPendingKey = null;

function drawKind(count) {
  return count === 10 ? "ten" : economy?.freeAvailable ? "free" : "single";
}

function canDraw(count) {
  if (!kingdomMode) return true;
  if (!kingdomReady || !economy?.tutorialComplete) return false;
  if (gachaPending) return (gachaPending.kind === "ten") === (count === 10);
  const cost = count === 10 ? 500 : economy.freeAvailable ? 0 : 50;
  return economy.balance >= cost;
}

function updateDrawButtons() {
  const available = getPool().length > 0;
  $("draw-button").disabled = drawing || !available || !canDraw(1);
  $("ten-draw-button").disabled = drawing || !available || !canDraw(10);
  if (!kingdomMode) return;
  const single = economy?.freeAvailable ? "本日1回無料 · 0クラウン" : "50クラウン";
  $("single-draw-price").textContent = gachaPending && gachaPending.kind !== "ten"
    ? "同じ抽選を再確認" : !economy ? "料金確認中" : single;
  $("ten-draw-price").textContent = gachaPending?.kind === "ten"
    ? "同じ抽選を再確認" : "500クラウン";
  const note = $("draw-economy-status");
  note.textContent = gachaPending ? "前回の抽選結果を再確認できます。追加の引き落としはありません。"
    : economy?.tutorialComplete && economy.balance < 500
      ? "残高 " + economy.balance + " C ｜ " +
        (economy.freeAvailable || economy.balance >= 50 ? "10連には500 C必要です。" : "有料ガチャには50 Cから必要です。")
      : "";
}

function applyEconomy(value) {
  if (!value) return;
  economyRefresh++;
  economy = value;
  for (const node of document.querySelectorAll("[data-crown-balance]")) {
    node.textContent = value.balance + " C";
  }
  clearTimeout(economyTimer);
  economyTimer = setTimeout(refreshEconomy, Math.max(300, value.resetInMs + 250));
  updateDrawButtons();
}

async function refreshEconomy() {
  if (!kingdomReady || drawing) {
    if (kingdomReady) economyTimer = setTimeout(refreshEconomy, 1000);
    return;
  }
  const request = ++economyRefresh;
  clearTimeout(economyTimer);
  try {
    const response = await fetch("/api/gacha/economy", {cache:"no-store"});
    if (response.status === 401) { location.replace("/"); return; }
    if (!response.ok) throw new Error("Economy load failed");
    const data = await response.json();
    if (request === economyRefresh && !drawing) applyEconomy(data);
  } catch {
    if (request === economyRefresh) economyTimer = setTimeout(refreshEconomy, 30000);
  }
}

function savePendingDraw(value) {
  gachaPending = value;
  try {
    if (value) sessionStorage.setItem(gachaPendingKey, JSON.stringify(value));
    else sessionStorage.removeItem(gachaPendingKey);
  } catch {}
}

function setupGachaTutorial() {
  const dialog = $("gacha-tutorial");
  const steps = [...dialog.querySelectorAll(".gacha-tutorial-step")];
  const next = $("gacha-tutorial-next");
  const status = $("gacha-tutorial-status");
  let step = 0;
  dialog.addEventListener("cancel", event => event.preventDefault());
  next.onclick = async () => {
    if (step < steps.length - 1) {
      steps[step++].hidden = true;
      steps[step].hidden = false;
      if (step === steps.length - 1) next.textContent = "ガチャへ進む";
      return;
    }
    next.disabled = true;
    status.textContent = "完了を保存中……";
    try {
      const response = await fetch("/api/gacha/tutorial", {method:"POST"});
      if (response.status === 401) { location.replace("/"); return; }
      if (!response.ok) throw new Error("Tutorial save failed");
      applyEconomy(await response.json());
      dialog.close();
      $("draw-button").focus();
    } catch {
      status.textContent = "保存できませんでした。もう一度押してください。";
    } finally {
      next.disabled = false;
    }
  };
  dialog.showModal();
}

if (kingdomMode) {
  $("draw-prices").hidden = false;
  for (const node of document.querySelectorAll(".draw-price")) node.hidden = false;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && kingdomReady) void refreshEconomy();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted && kingdomReady) void refreshEconomy();
  });
}

let crown = null, dailyView = null;
function showCrown(value){
 if(!value) return; crown=value;
 if(economy && value.day===economy.day) {
   economy={...economy,balance:value.balance};
   updateDrawButtons();
 }
 for(const node of document.querySelectorAll('[data-crown-balance]')) node.textContent=value.balance+' C';
 $('crown-today').textContent=value.today+' / '+value.limit;
 $('crown-fill').style.width=Math.min(100,value.today/value.limit*100)+'%';
 $('crown-remaining').textContent='本日あと'+Math.max(0,value.limit-value.today)+'クラウン獲得可能';
 const dup=$('duplicate-crown-today'); if(dup) dup.textContent=(value.duplicateToday??0)+' / '+(value.duplicateLimit??100);
 $('crown-panel').hidden=false;
}
let serverPlayback = null;
let serverBusy = false;
let serverLast = 0;
let serverFinal = null;
async function sampleServer(song, position, state, rate) {
  const generation = playerToken;
  const active = state === 1 && rate === 1;
  const stopped = (state === 0 || state === 2) && rate === 1;
  if (active) {
    serverFinal = null;
    if (serverPlayback?.paused) serverPlayback = null;
  } else if (stopped && (serverPlayback || serverBusy) &&
      (!serverPlayback?.paused || state === 0) &&
      (!serverFinal || (state === 0 && !serverFinal.ended))) {
    serverFinal = {position, ended: state === 0};
  } else if (!stopped) {
    serverPlayback = null;
    serverFinal = null;
    return;
  }

  if (serverBusy || (!active && (!serverFinal || !serverPlayback))) return;
  const final = active ? null : serverFinal;
  const age = performance.now() - serverLast;
  if (serverPlayback && age < (final ? 2250 : 5000)) return;
  const previous = serverPlayback;
  serverBusy = true;
  serverLast = performance.now();
  try {
    const response = await fetch("/api/playback", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({
        id: song.id, position: final?.position ?? position,
        start: !previous, token: previous?.token, ended: final?.ended === true
      })
    });
    if (generation !== playerToken || current?.id !== song.id) return;
    if (response.status === 429) return;
    if (!response.ok) { serverPlayback = null; serverFinal = null; return; }
    const data = await response.json();
    if (generation !== playerToken || current?.id !== song.id) return;
    listening[song.id] = {duration:data.duration,ranges:data.ranges};
    dailyView = {id:song.id,ranges:data.dailyRanges||[],rewarded:data.crown?.rewarded};
    showCrown(data.crown);
    if (final && serverFinal === final) {
      serverPlayback = final.ended ? null : {token:data.token, paused:true};
      serverFinal = null;
    } else {
      serverPlayback = {token:data.token};
    }
    if (data.owned) completeSong(song,true);
    updateModalProgress();
  } catch {
    if (generation === playerToken) { serverPlayback = null; serverFinal = null; }
  } finally {
    serverBusy = false;
  }
}

function samplePlayback(reportedState) {
  if (!player || !current || !playerReady) {
    lastSample = null;
    return;
  }

  try {
    const duration = player.getDuration();
    const position = player.getCurrentTime();
    const state = reportedState ?? player.getPlayerState();
    const rate = player.getPlaybackRate() || 1;
    const now = performance.now();
    if (kingdomMode) {
      if (Number.isFinite(position)) void sampleServer(current, position, state, rate);
      updateModalProgress();
      return;
    }

    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isFinite(position)
    ) {
      lastSample = null;
      return;
    }

    const data = getListening(current);
    data.duration = duration;

    if (
      lastSample &&
      lastSample.state === 1 &&
      (state === 1 || state === 0 || state === 2) &&
      rate === lastSample.rate
    ) {
      const elapsed = (now - lastSample.now) / 1000;
      const delta = position - lastSample.position;
      const expected = elapsed * rate;

      if (
        elapsed > 0 &&
        elapsed <= 2.5 &&
        delta > 0 &&
        delta <= expected + 0.4
      ) {
        const end = state === 0 && Math.abs(duration - position) <= 1.25
          ? duration
          : position;
        addRange(data, lastSample.position, end);
      }
    }

    if (state === 0 && Math.abs(duration - position) <= 1.25 &&
        data.ranges.length === 1 && data.ranges[0][0] <= 1.25 && data.ranges[0][1] === duration) {
      data.ranges[0][0] = 0;
    }
    lastSample = state === 1
      ? { position: !lastSample && position <= 0.5 ? 0 : position, now, state, rate }
      : null;

    if (
      isPending(current) &&
      listeningPercent(current) >= REQUIRED_PERCENT
    ) {
      completeSong(current);
    }

    updateModalProgress();

  } catch {
    lastSample = null;
  }
}

function stopPlayer() {
  serverPlayback = null;
  serverFinal = null;
  dailyView = null;
  playerToken++;

  if (playerTimer) {
    clearInterval(playerTimer);
    playerTimer = null;
  }

  if (player) {
    try {
      player.destroy();
    } catch {}
  }

  player = null;
  playerReady = false;
  lastSample = null;

  save();
}

// ===== カード詳細ウィンドウ =====

const modal = element("div", "card-modal");
modal.id = "card-modal";
modal.hidden = true;

modal.setAttribute("role", "dialog");
modal.setAttribute("aria-modal", "true");
modal.setAttribute("aria-labelledby", "card-modal-title");

document.body.append(modal);

function updateModalLock() {
  document.body.classList.toggle(
    "modal-open",
    !modal.hidden ||
    !$("achievement-overlay").hidden
  );
}

function closeModal() {
  stopPlayer();

  current = null;
  modal.hidden = true;
  modal.replaceChildren();

  updateModalLock();
  renderLists();
  playBGM();

  if (modalTrigger && modalTrigger.isConnected) {
    modalTrigger.focus({
      preventScroll: true
    });
  }

  modalTrigger = null;
}

modal.onclick = event => {
  if (event.target === modal) closeModal();
};

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (!$("achievement-overlay").hidden) {
      showNextAchievement();
    } else if (!modal.hidden) {
      closeModal();
    }
  }
});

function updateModalProgress() {
  if (!current || !$("modal-listening-panel")) return;

  const data = getListening(current);
  const percent = listeningPercent(current);

  $("modal-listening-percent").textContent =
    (percent >= 100 ? "100.0" : Math.min(99.9,Math.floor(percent*10)/10).toFixed(1)) + "%";

  const confirmed = watchedSeconds(current);
  $("modal-listening-time").textContent =
    formatTime(percent >= 100 ? data.duration : confirmed) +
    " / " + formatTime(data.duration);

  setProgress(
    $("modal-listening-progress"),
    $("modal-listening-progress-fill"),
    percent
  );

  if(kingdomMode){
    let dailyNode=$('daily-crown-progress');
    if(!dailyNode){dailyNode=element('p','listening-help'); dailyNode.id='daily-crown-progress'; $('modal-listening-panel').append(dailyNode);}
    const valid=dailyView?.id===current.id && crown?.day===new Date(Date.now()+32400000).toISOString().slice(0,10);
    const dailyPercent=valid&&data.duration?Math.min(100,dailyView.ranges.reduce((n,r)=>n+r[1]-r[0],0)/data.duration*100):0;
    dailyNode.textContent=valid?'本日の視聴進捗：'+(Math.floor(dailyPercent*10)/10).toFixed(1)+'% ｜ '+(dailyView.rewarded?'本日の報酬獲得済み':crown.today>=crown.limit?'本日の上限に到達':'80％で50クラウン'):'本日の視聴進捗：確認中';
  }
  const status = $("modal-listening-status");

  if (isOwned(current)) {
    status.textContent = "正式獲得済みの楽曲です";
    $("modal-listening-panel").classList.add(
      "listening-complete"
    );
  } else if (isPending(current)) {
    status.textContent =
      "80％以上再生するとカードを正式獲得！";
  } else {
    status.textContent =
      "ガチャで出会うと獲得ミッションが始まります";
  }
}

function updateModalFavorite() {
  const button = $("card-modal-favorite");

  if (!current || !button) return;

  button.textContent =
    favorites.includes(current.id)
      ? "♥ お気に入り解除"
      : "♡ お気に入りに追加";
}

let favoriteBusy = false;
async function toggleFavorite(song) {
  if (kingdomMode) {
    if (!kingdomReady || favoriteBusy) return;
    favoriteBusy = true;
    const button = $("card-modal-favorite");
    if (button) button.disabled = true;
    try {
      const response = await fetch('/api/gacha/favorite', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:song.id,favorite:!favorites.includes(song.id)})});
      if (!response.ok) throw new Error('Favorite save failed');
      const data = await response.json();
      if (!Array.isArray(data.favorites)) throw new Error('Invalid response');
      favorites = data.favorites;
      updateModalFavorite();
      renderLists();
    } catch (error) {
      alert('お気に入りの同期に失敗しました。再読み込みして確認してください。');
    } finally {
      favoriteBusy = false;
      if (button) button.disabled = false;
    }
    return;
  }
  if (favorites.includes(song.id)) {
    favorites = favorites.filter(id => id !== song.id);
  } else {
    favorites.push(song.id);
  }

  save();
  updateModalFavorite();
  renderLists();
}

function createListeningPanel() {
  const panel = element(
    "div",
    "modal-listening-panel"
  );

  panel.id = "modal-listening-panel";

  const status = element("p", "listening-status");
  status.id = "modal-listening-status";
  status.setAttribute("role", "status");

  const summary = element("div", "listening-summary");

  const percent = element("strong", "", "0%");
  percent.id = "modal-listening-percent";

  summary.append(
    element("span", "", "視聴達成率"),
    percent
  );

  const track = element("div", "progress-track");
  track.id = "modal-listening-progress";

  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", "視聴達成率");
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");

  const fill = element("div", "progress-fill");
  fill.id = "modal-listening-progress-fill";
  track.append(fill);

  const time = element("p", "listening-time");
  time.id = "modal-listening-time";

  panel.append(
    element("h3", "", "楽曲視聴ミッション"),
    status,
    summary,
    track,
    time,
    element(
      "p",
      "listening-help",
      "飛ばした部分や同じ部分の繰り返しは重複加算されません。視聴進捗はログイン中はアカウントに、未ログイン時は端末に保存されます。"
    )
  );

  return panel;
}

async function showSong(song, trigger = null) {
  stopPlayer();

  current = song;
  modalTrigger = trigger;

  audio.pause();

  const token = playerToken;

  modal.replaceChildren();

  const dialog = element(
    "div",
    "card-modal-content" +
    (isMV(song) ? " gold" : "")
  );

  dialog.id = "card-modal-content";

  const header = element("div", "card-modal-header");

  const close = element(
    "button",
    "card-modal-close",
    "×"
  );

  close.setAttribute("aria-label", "閉じる");
  close.onclick = closeModal;

  header.append(
    element("span", "", "MUSIC CARD"),
    close
  );

  const visual = element(
    "div",
    "card-modal-visual"
  );

  visual.append(makeVisualCard(song));

  const title = element(
    "h3",
    "card-modal-title",
    song.title
  );

  title.id = "card-modal-title";

  const info = element(
    "p",
    "card-modal-info",
    songInfo(song)
  );

  const playerBox = element(
    "div",
    "card-modal-player"
  );

  playerBox.id = "card-modal-player";

  const loading = element(
    "p",
    "",
    "プレイヤー読み込み中……"
  );

  playerBox.append(loading);

  const favorite = element(
    "button",
    "card-modal-favorite"
  );

  favorite.id = "card-modal-favorite";
  favorite.onclick = () => toggleFavorite(song);

  const actions = element("div", "card-modal-actions");
  let companion = null;
  if (kingdomMode && song.id === careSongId) {
    header.firstElementChild.textContent = "猫トワと音楽鑑賞";
    companion = element("p", "listening-help", "猫トワ「いっしょに聴こぉ？」");
    const returnToCare = element("a", "back-top", "猫トワの音楽鑑賞へ戻る");
    returnToCare.href = "/care/music";
    actions.append(returnToCare);
  }

  const back = element("button", "", "一覧に戻る");
  back.onclick = closeModal;
  actions.append(back);

  dialog.append(
    header,
    ...(companion ? [companion] : []),
    visual,
    title,
    info,
    playerBox,
    createListeningPanel(),
    favorite,
    actions
  );

  modal.append(dialog);
  modal.hidden = false;
  modal.scrollTop = 0;

  updateModalLock();
  updateModalProgress();
  updateModalFavorite();

  close.focus({
    preventScroll: true
  });

  function showPlayerError() {
    if (token !== playerToken) return;

    playerBox.replaceChildren(
      element(
        "p",
        "",
        "動画を再生できませんでした。"
      )
    );

    const retry = element("button", "", "再読み込み");
    retry.onclick = () => showSong(song, trigger);

    const link = element("a", "", "YouTubeで聴く");
    link.href =
      "https://www.youtube.com/watch?v=" +
      encodeURIComponent(song.id);

    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.color = "#f5d99b";

    playerBox.append(retry, element("div"), link);

    $("modal-listening-status").textContent =
      "外部YouTubeでの再生は視聴進捗に加算されません。";
  }

  try {
    await loadYouTubeAPI();

    if (
      token !== playerToken ||
      modal.hidden
    ) return;

    const target = element("div");
    playerBox.replaceChildren(target);

    player = new YT.Player(target, {
      width: "100%",
      height: "220",
      videoId: song.id,

      playerVars: {
        playsinline: 1,
        autoplay: 0,
        origin: location.origin
      },

      events: {
        onReady: event => {
          if (token !== playerToken) {
            event.target.destroy();
            return;
          }

          playerReady = true;
          updateModalProgress();

          let ticks = 0;

          playerTimer = setInterval(() => {
            samplePlayback();

            ticks++;

            if (ticks % 10 === 0) {
              save();
            }
          }, 500);
        },

        onStateChange: event => {
          if (token !== playerToken) return;

          samplePlayback(event.data);

          if (event.data !== 1) {
            lastSample = null;
            save();
          }

          if (
            event.data === 0 &&
            current &&
            listeningPercent(current) >= REQUIRED_PERCENT
          ) {
            recordListeningDay();
            checkTitles();
            renderKingdom();
            renderTitles();
          }
        },

        onPlaybackRateChange: () => {
          serverPlayback = null;
          lastSample = null;
        },

        onError: () => {
          if (token !== playerToken) return;

          stopPlayer();

          playerBox.replaceChildren(
            element(
              "p",
              "",
              "この動画はサイト内で再生できません。"
            )
          );

          const retry = element(
            "button",
            "",
            "再読み込み"
          );

          retry.onclick = () => showSong(song, trigger);

          playerBox.append(retry);
        }
      }
    });

  } catch (error) {
    console.error(error);
    showPlayerError();
  }
}

window.addEventListener("pagehide", save);

document.addEventListener("visibilitychange", () => {
  lastSample = null;
  save();
});

// ===== カード画像 =====

function makeVisualCard(song, locked = false) {
  const gold = isMV(song);

  const card = element("div", "visual-card");

  Object.assign(card.style, {
    position: "relative",
    width: "100%",
    aspectRatio: "1 / 2",
    margin: "0 auto",
    backgroundImage:
      `url("${ASSET}card-${gold ? "gold" : "purple"}-${locked ? "back" : "front"}.png")`,
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat"
  });

  if (!locked) {
    const art = element("img");

    art.src = song.thumbnail ||
      "https://i.ytimg.com/vi/" +
      encodeURIComponent(song.id) +
      "/hqdefault.jpg";

    art.alt = song.title;
    art.loading = "lazy";

    Object.assign(art.style, {
      position: "absolute",
      left: "12%",
      top: "31%",
      width: "76%",
      height: "29%",
      objectFit: "cover",
      borderRadius: "5px"
    });

    card.append(art);
  }

  return card;
}

// ===== 図鑑カード =====

function makeCollectionCard(song, index, forceVisible = false) {
  const discovered =
    isDiscovered(song) || forceVisible;

  const card = element(
    "div",
    "collection-card" +
    (isMV(song) ? " gold" : "") +
    (!discovered ? " locked" : "") +
    (isPending(song) ? " pending" : "")
  );

  card.append(
    element(
      "div",
      "card-number",
      "No." + String(index + 1).padStart(3, "0")
    ),
    makeVisualCard(song, !discovered)
  );

  if (!discovered) {
    card.append(
      badge("badge-locked.png", "未獲得")
    );

    return card;
  }

  card.append(
    element("p", "card-title", song.title)
  );

  if (isPending(song)) {
    card.append(
      element("span", "pending-badge", "未視聴")
    );

    const mini = element("div", "card-mini-progress");
    const fill = element("div");

    fill.style.width =
      listeningPercent(song) + "%";

    mini.append(fill);

    card.append(
      mini,
      element(
        "p",
        "card-progress-text",
        listeningPercent(song).toFixed(0) + "%"
      )
    );
  }

  if (favorites.includes(song.id)) {
    card.append(
      element("span", "card-heart", "♥")
    );
  }

  makeClickable(card, song);

  return card;
}

function makeCard(song) {
  const card = element(
    "div",
    "song-card" + (isMV(song) ? " gold" : "")
  );

  const img = element("img");
  img.src = song.thumbnail;
  img.alt = song.title;
  img.loading = "lazy";

  card.append(
    img,
    element("p", "", song.title),
    element("small", "song-info", songInfo(song)),
    element("p", "card-tap-hint", "タップして聴く")
  );

  makeClickable(card, song);

  return card;
}

// ===== 共通ページ切り替え =====

const PAGE_CONTROLS = {
  collection: ["prev-page", "page-info", "next-page"],
  pending: ["pending-prev", "pending-page-info", "pending-next"],
  history: ["history-prev", "history-page-info", "history-next"],
  favorite: ["favorite-prev", "favorite-page-info", "favorite-next"],
  title: ["title-prev", "title-page-info", "title-next"]
};

function renderPage(
  key,
  listId,
  items,
  builder,
  emptyText
) {
  const list = $(listId);

  list.replaceChildren();

  const total = Math.max(
    1,
    Math.ceil(items.length / PAGE_SIZE)
  );

  pages[key] = Math.max(
    1,
    Math.min(pages[key], total)
  );

  const start = (pages[key] - 1) * PAGE_SIZE;

  const visible = items.slice(
    start,
    start + PAGE_SIZE
  );

  for (const item of visible) {
    list.append(builder(item));
  }

  if (!visible.length) {
    emptyMessage(list, emptyText);
  }

  const [prev, info, next] = PAGE_CONTROLS[key];

  $(info).textContent =
    pages[key] + " / " + total;

  $(prev).disabled = pages[key] <= 1;
  $(next).disabled = pages[key] >= total;
}

// ===== 図鑑一覧 =====

function renderCollection() {
  const count = songs.filter(isOwned).length;

  const percent = songs.length
    ? count / songs.length * 100
    : 0;

  $("collection-count").textContent =
    count + " / " + songs.length + " 曲獲得";

  $("collection-percent").textContent =
    percent.toFixed(1) + "%";

  setProgress(
    $("collection-progress"),
    $("progress-fill"),
    percent
  );

  const filter = $("collection-filter").value;

  const items = songs.map(
    (song, index) => ({ song, index })
  ).filter(({ song }) => {
    if (filter === "owned") return isOwned(song);
    if (filter === "pending") return isPending(song);
    if (filter === "locked") return !isDiscovered(song);

    if (filter === "favorites") {
      return favorites.includes(song.id) &&
        isDiscovered(song);
    }

    return true;
  });

  renderPage(
    "collection",
    "collection-list",
    items,
    ({ song, index }) =>
      makeCollectionCard(song, index),
    "該当するカードがありません"
  );
}

// ===== 未視聴一覧 =====

function renderPending() {
  const items = songs.map(
    (song, index) => ({ song, index })
  ).filter(({ song }) => isPending(song));

  $("pending-count").textContent =
    items.length + " 曲";

  renderPage(
    "pending",
    "pending-list",
    items,
    ({ song, index }) =>
      makeCollectionCard(song, index),
    "未視聴の楽曲はありません"
  );

  $("pending").hidden = false;
}

// ===== お気に入り =====

function renderFavorites() {
  const items = songs.map(
    (song, index) => ({ song, index })
  ).filter(({ song }) =>
    favorites.includes(song.id)
  );

  renderPage(
    "favorite",
    "favorite-list",
    items,
    ({ song, index }) =>
      makeCollectionCard(song, index, true),
    "お気に入りの楽曲を登録しよう！"
  );
}

// ===== 獲得履歴 =====

function renderHistory() {
  const seen = new Set();
  const items = [];

  for (const entry of drawHistory) {
    if (seen.has(entry.id)) continue;

    seen.add(entry.id);

    const index = songs.findIndex(
      song => song.id === entry.id
    );

    if (index < 0) continue;

    items.push({
      song: songs[index],
      index,
      date: entry.date
    });
  }

  renderPage(
    "history",
    "history-list",
    items,
    ({ song, index, date }) => {
      const card = makeCollectionCard(song, index);

      if (date) {
        card.append(
          element(
            "small",
            "history-date",
            new Date(date).toLocaleDateString("ja-JP")
          )
        );
      }

      return card;
    },
    "ガチャを回すと獲得履歴が表示されます"
  );
}

function renderLists() {
  renderCollection();
  renderPending();
  renderFavorites();
  renderHistory();
  renderKingdom();
  renderTitles();
}

// ===== 絞り込み =====

const seriesSelect = element("select");
seriesSelect.id = "series";
seriesSelect.setAttribute("aria-label", "シリーズ");

$("genre").after(seriesSelect);

function fillSelect(select, options) {
  select.replaceChildren();

  for (const [value, label] of options) {
    const option = element("option", "", label);
    option.value = value;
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
    songs.flatMap(genres)
  )].sort((a, b) => a.localeCompare(b, "ja"));

  fillSelect($("genre"), [
    ["all", "すべてのジャンル"],
    ...genreNames.map(name => [name, name])
  ]);

  const names = [...new Set(
    songs.flatMap(seriesNames)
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
      (genre === "all" ||
        genres(song).includes(genre)) &&
      (series === "all" ||
        seriesNames(song).includes(series));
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

  updateDrawButtons();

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
    $("song-type").value === type
      ? "all"
      : type;

  $("genre").value = "all";
  seriesSelect.value = "all";

  updatePoolCount();
}

// ===== ガチャ =====

const wait = ms => new Promise(
  resolve => setTimeout(resolve, ms)
);

function flash(gold) {
  const target = $("gacha-flash");

  target.style.background = gold
    ? "radial-gradient(circle, #fff7c2, transparent 70%)"
    : "radial-gradient(circle, #f0c8ff, transparent 70%)";

  if (typeof target.animate === "function") {
    target.animate([
      { opacity: 0 },
      { opacity: 1 },
      { opacity: 0 }
    ], {
      duration: 700
    });
  }
}

function acquire(song) {
  const isNew = !isDiscovered(song);

  if (isNew) {
    collection.push(song.id);
  }

  drawHistory = drawHistory.filter(
    entry => entry.id !== song.id
  );

  drawHistory.unshift({
    id: song.id,
    date: new Date().toISOString(),
    isNew
  });

  return { song, isNew };
}

function makeDrawResult(entry) {
  const song = entry.song;

  const card = element(
    "div",
    "draw-result-card" +
    (isMV(song) ? " gold" : "")
  );

  const badgeSlot = element("div");

  Object.assign(badgeSlot.style, {
    width: "100%",
    height: "32px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center"
  });

  if (entry.isNew) {
    const img = badge("badge-new.png", "NEW");
    img.style.maxHeight = "30px";
    badgeSlot.append(img);
  } else {
    const duplicate = element(
      "span",
      "card-state",
      "ダブり"
    );

    badgeSlot.append(duplicate);
  }

  card.append(
    badgeSlot,
    makeVisualCard(song),
    element("p", "card-title", song.title),
    element(
      "span",
      "card-state",
      isOwned(song) ? "正式獲得済み" : "未視聴"
    )
  );

  if(entry.reward) card.append(element("p","card-state","＋"+entry.reward+" クラウン"));
  makeClickable(card, song);

  return card;
}

async function draw(count = 1) {
  if (drawing || !canDraw(count)) return;
  const kind = drawKind(count);

  const pool = getPool();

  if (!pool.length) {
    updatePoolCount();
    return;
  }

  drawing = true;

  $("draw-button").disabled = true;
  $("ten-draw-button").disabled = true;

  setControlsDisabled(true);

  if (!modal.hidden) closeModal();

  playBGM();

  $("favorite-button").hidden = true;
  $("listening-panel").hidden = true;

  $("result").replaceChildren();
  $("player").replaceChildren();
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
    let serverIds = null, rewards = [];
    if (kingdomMode) {
      if (!gachaPending) savePendingDraw({kind,requestId:crypto.randomUUID()});
      const response = await fetch("/api/gacha/draw", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify(gachaPending), signal:AbortSignal.timeout(15000)
      });
      if (response.status === 401) { location.replace("/"); return; }
      const data = await response.json();
      if (!response.ok) {
        const errors = {
          insufficient_balance: "クラウンが足りません。残高を確認してください。",
          price_changed: "無料分の状況が変わりました。ボタンの料金を確認してから引き直してください。",
          request_conflict: "抽選情報が一致しません。料金を確認して引き直してください。",
          tutorial_required: "ガチャの案内を完了してください。"
        };
        if (errors[data.error] || (response.status === 400 && data.error === "Invalid draw")) {
          savePendingDraw(null);
          applyEconomy(data.economy);
          if (data.error === "tutorial_required" && !$("gacha-tutorial").open) setupGachaTutorial();
          throw new Error(errors[data.error] || "抽選情報を更新しました。料金を確認して引き直してください。");
        }
        throw new Error("抽選結果を確認できませんでした。同じボタンで再確認してください。");
      }
      if (!Array.isArray(data.ids) || data.ids.length !== count) {
        throw new Error("抽選結果を確認できませんでした。同じボタンで再確認してください。");
      }
      showCrown(data.crown);
      applyEconomy(data.economy);
      savePendingDraw(null);
      serverIds = data.ids;
      rewards = data.rewards || [];
    }
    for (let i = 0; i < count; i++) {
      const song = serverIds ? pool.find(s=>s.id===serverIds[i]) : pool[Math.floor(Math.random()*pool.length)];
      if (!song) throw new Error("抽選結果は保存されました。ページを再読み込みして抽選履歴を確認してください。");

      results.push({...acquire(song),reward:rewards[i]||0});
    }

    save();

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
        makeDrawResult(results[0])
      );

      $("status").textContent =
        results[0].isNew
          ? "NEW！ 楽曲を聴いて正式獲得しよう！"
          : "すでに出会った楽曲です！";

    } else {
      for (const entry of results) {
        $("ten-results").append(
          makeDrawResult(entry)
        );
      }

      const newCount = results.filter(
        entry => entry.isNew
      ).length;

      const mvCount = results.filter(
        entry => isMV(entry.song)
      ).length;

      $("status").textContent =
        "10連結果：NEW " +
        newCount +
        " 曲 / MV " +
        mvCount +
        " 曲";
    }

    const rewardTotal=rewards.reduce((a,b)=>a+b,0);
    if(kingdomMode && rewardTotal) $("status").textContent += " ／ 重複変換 ＋"+rewardTotal+" クラウン";
    else if(kingdomMode && crown?.duplicateToday>=crown?.duplicateLimit) $("status").textContent += " ／ 重複変換は本日の上限に到達";
    $("character-message").textContent =
      guide.result;

    renderLists();

  } catch (error) {
    console.error(error);

    $("status").textContent = gachaPending
      ? "抽選結果を確認できませんでした。同じボタンで再確認してください。"
      : error.message || "演出中にエラーが発生しました";

    renderLists();

  } finally {
    drawing = false;

    $("gacha-machine").classList.remove("shake");

    setControlsDisabled(false);

    updateDrawButtons();
  }
}

// ===== ボタン操作 =====

$("draw-button").onclick = () => draw(1);
$("ten-draw-button").onclick = () => draw(10);

$("type-vocal").onclick = () => chooseType("vocal");
$("type-instrumental").onclick = () => chooseType("instrumental");
$("type-bgm").onclick = () => chooseType("bgm");

$("song-type").onchange = updatePoolCount;
$("genre").onchange = updatePoolCount;
seriesSelect.onchange = updatePoolCount;

$("collection-filter").onchange = () => {
  pages.collection = 1;
  renderCollection();
};

const renderers = {
  collection: renderCollection,
  pending: renderPending,
  history: renderHistory,
  favorite: renderFavorites,
  title: renderTitles
};

for (const [key, controls] of Object.entries(PAGE_CONTROLS)) {
  const [prev, , next] = controls;

  $(prev).onclick = () => {
    pages[key]--;
    renderers[key]();
  };

  $(next).onclick = () => {
    pages[key]++;
    renderers[key]();
  };
}

// ===== YouTube楽曲データ =====

async function fetchSongs() {
  const sources = kingdomMode ? ["gacha-videos.json"] : [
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
  changeGuide();

  $("status").textContent =
    "楽曲読み込み中……";

  try {
    if (kingdomMode) {
      const response = await fetch("/api/gacha/state", {cache:"no-store"});
      if (response.status === 401) { location.replace("/"); return; }
      if (!response.ok) throw new Error("Account load failed");
      const state = await response.json();
      collection=state.collection; owned=state.owned; drawHistory=state.history;
      favorites=Array.isArray(state.favorites)?state.favorites:[]; unlockedTitles=[]; listeningDays=[]; listening={};
      kingdomReady=true; profileAdmin=state.profileAdmin===true; profileName=state.name; profileTitles=state.profileTitles||[]; profileKey=state.profileKey||null; profileIcon=state.profileIcon||null; profileFrame=state.profileFrame||null; showCrown(state.crown);
      gachaPendingKey = "towa-gacha-v64-pending:" + profileKey;
      try {
        const pending = JSON.parse(sessionStorage.getItem(gachaPendingKey));
        if (pending && ["free","single","ten"].includes(pending.kind) &&
            typeof pending.requestId === "string" && /^[0-9a-f-]{36}$/.test(pending.requestId)) gachaPending = pending;
      } catch {}
      applyEconomy(state.economy);
      if (state.economy && !state.economy.tutorialComplete) setupGachaTutorial();
      const notice=element("p","",state.name+" さん｜通常速度で80％視聴すると正式獲得。マイリストは住民データに保存されます。");
      const link=element("a","gacha-profile-return","住民証へ戻る");
      link.href="/";
      const actions=element("div","gacha-profile-actions");
      actions.append(link);
      $("status").before(notice,actions);
    }
    const data = await fetchSongs();

    songs = [...new Map(
      data.filter(song =>
        song.id &&
        !/#shorts\b|ショート動画/i.test(songText(song))
      ).map(song => [song.id, song])
    ).values()];

    songs.sort((a, b) =>
      String(a.publishedAt || "")
        .localeCompare(String(b.publishedAt || "")) ||
      a.id.localeCompare(b.id)
    );

    if (!songs.length) {
      throw new Error("No songs");
    }

    // 以前の獲得カードを未視聴として引き継ぐ
    collection = [...new Set([
      ...collection,
      ...owned
    ])];

    // 過去の履歴も重複を整理する
    const seen = new Set();

    drawHistory = drawHistory.filter(entry => {
      if (!entry.id || seen.has(entry.id)) {
        return false;
      }

      seen.add(entry.id);
      return true;
    });

    // 履歴に残っていない旧カードも復元する
    for (const id of collection) {
      if (!seen.has(id)) {
        drawHistory.push({
          id,
          date: null,
          isNew: false
        });
      }
    }

    checkTitles(false);

    setupFilters();
    renderLists();

    save();

    setControlsDisabled(false);
    updatePoolCount();

    if (kingdomMode && careSongId) {
      const song = getPool().find(entry => entry.id === careSongId && collection.includes(entry.id));
      if (song) {
        const tutorial = $("gacha-tutorial");
        if (tutorial.open) tutorial.addEventListener("close", () => showSong(song), {once:true});
        else void showSong(song);
      } else {
        $("status").textContent = "この曲を聴くには、先に楽曲ガチャで引いてください。";
      }
    }

    console.log(
      "MV楽曲数:",
      songs.filter(isMV).length
    );

  } catch (error) {
    $("status").textContent =
      "楽曲データを読み込めませんでした";

    console.error(error);
  }
}

// ===== カード表示・演出修正 =====

const originalMakeVisualCard = makeVisualCard;

makeVisualCard = function(song, locked = false) {
  const card = originalMakeVisualCard(song, locked);

  if (!locked) {
    const name = song.title
      .replace(/【[^】]*】/g, "")
      .trim() || song.title;

    const title = element(
      "div",
      "visual-card-title",
      name
    );

    card.append(title);
  }

  return card;
};

const originalCreateListeningPanel =
  createListeningPanel;

createListeningPanel = function() {
  const panel = originalCreateListeningPanel();
  const help = panel.querySelector(".listening-help");

  if (help) {
    help.replaceChildren(
      element("span", "", "スキップ・重複再生は加算されません。"),
      element("span", "", kingdomMode ? "視聴進捗はアカウントに保存されます。" : "視聴進捗は端末に保存されます。")
    );
  }

  return panel;
};

const correctionStyle = element("style");

correctionStyle.textContent = `
#card-modal .visual-card {
  container-type: inline-size;
}

#card-modal .visual-card-title {
  position: absolute;
  display: flex !important;
  align-items: center;
  justify-content: center;
  left: 15%;
  top: 76%;
  width: 70%;
  height: 8%;
  padding: 0 4%;
  color: #392448;
  font-size: 5cqw;
  font-weight: bold;
  line-height: 1.15;
  text-align: center;
  overflow-wrap: anywhere;
  overflow: hidden;
  z-index: 5;
}

#card-modal .visual-card-title.long-title {
  font-size: 3.8cqw;
}

#achievement-overlay,
#achievement-overlay * {
  text-align: center;
}

#achievement-overlay {
  align-items: center;
  justify-content: center;
}

#achievement-dialog {
  margin: auto;
}

#achievement-type,
#achievement-heading,
#achievement-name,
#achievement-message {
  width: 100%;
  text-align: center;
  overflow-wrap: anywhere;
}

#achievement-emblem {
  margin-left: auto;
  margin-right: auto;
}

#achievement-close {
  display: block;
  margin: 15px auto 0;
}

.listening-help span {
  display: block;
  text-align: center;
  font-size: 10px;
  line-height: 1.9;
}
`;

document.head.append(correctionStyle);

const originalVisualCardWithTitle = makeVisualCard;

makeVisualCard = function(song, locked = false) {
  const card = originalVisualCardWithTitle(song, locked);
  const title = card.querySelector(".visual-card-title");

  if (title && title.textContent.length > 12) {
    title.classList.add("long-title");
  }

  return card;
};

// ===== カード曲名の位置調整 =====

// ===== 図鑑フィルター・完全ランダムガチャ =====

const collectionType = $("song-type");
const collectionGenre = $("genre");
const collectionSeries = $("series");
const collectionState = $("collection-filter");

const collectionFilters = element(
  "div",
  "collection-filters"
);

collectionFilters.id = "collection-filters";

function addCollectionFilter(label, select) {
  const heading = element(
    "label",
    "collection-filter-label",
    label
  );

  heading.htmlFor = select.id;

  collectionFilters.append(
    heading,
    select
  );
}

collectionState.before(collectionFilters);

addCollectionFilter(
  "獲得状況",
  collectionState
);

addCollectionFilter(
  "楽曲タイプ",
  collectionType
);

addCollectionFilter(
  "ジャンル",
  collectionGenre
);

addCollectionFilter(
  "シリーズ",
  collectionSeries
);

const resetCollectionFilters = element(
  "button",
  "collection-reset-button",
  "絞り込みをリセット"
);

resetCollectionFilters.type = "button";

const filteredCount = element(
  "p",
  "collection-filter-count"
);

collectionFilters.append(
  resetCollectionFilters,
  filteredCount
);

// ガチャ側の選択欄を撤去

const oldTypeButtons =
  document.querySelector(".type-buttons");

const oldGachaFilters =
  document.querySelector(".gacha-filters");

if (oldTypeButtons) {
  oldTypeButtons.remove();
}

if (oldGachaFilters) {
  oldGachaFilters.remove();
}

// 全楽曲からランダム抽選

getPool = function() {
  return songs;
};

setControlsDisabled = function(disabled) {
  collectionType.disabled = disabled;
  collectionGenre.disabled = disabled;
  collectionSeries.disabled = disabled;
  collectionState.disabled = disabled;
  resetCollectionFilters.disabled = disabled;
};

updatePoolCount = function() {
  const count = songs.length;

  $("status").textContent = count
    ? count + " 曲からランダム抽選！"
    : "抽選できる楽曲がありません";

  updateDrawButtons();
};

// 図鑑の複数条件絞り込み

renderCollection = function() {
  const count = songs.filter(isOwned).length;

  const percent = songs.length
    ? count / songs.length * 100
    : 0;

  $("collection-count").textContent =
    count + " / " + songs.length + " 曲獲得";

  $("collection-percent").textContent =
    percent.toFixed(1) + "%";

  setProgress(
    $("collection-progress"),
    $("progress-fill"),
    percent
  );

  const state = collectionState.value;
  const type = collectionType.value;
  const genre = collectionGenre.value;
  const series = collectionSeries.value;

  const items = songs.map(
    (song, index) => ({ song, index })
  ).filter(({ song }) => {

    if (state === "owned" && !isOwned(song)) {
      return false;
    }

    if (state === "pending" && !isPending(song)) {
      return false;
    }

    if (state === "locked" && isDiscovered(song)) {
      return false;
    }

    if (
      state === "favorites" &&
      (
        !favorites.includes(song.id) ||
        !isDiscovered(song)
      )
    ) {
      return false;
    }

    if (type !== "all") {
      if (type === "bgm") {
        if (!isBGM(song)) return false;
      } else {
        if (classify(song) !== type) {
          return false;
        }
      }
    }

    if (
      genre !== "all" &&
      !genres(song).includes(genre)
    ) {
      return false;
    }

    if (
      series !== "all" &&
      !seriesNames(song).includes(series)
    ) {
      return false;
    }

    return true;
  });

  filteredCount.textContent =
    items.length + " 曲を表示";

  renderPage(
    "collection",
    "collection-list",
    items,
    ({ song, index }) =>
      makeCollectionCard(song, index),
    "該当するカードがありません"
  );
};

function changeCollectionFilter() {
  pages.collection = 1;
  renderCollection();
}

collectionState.onchange =
  changeCollectionFilter;

collectionType.onchange =
  changeCollectionFilter;

collectionGenre.onchange =
  changeCollectionFilter;

collectionSeries.onchange =
  changeCollectionFilter;

resetCollectionFilters.onclick = () => {
  collectionState.value = "all";
  collectionType.value = "all";
  collectionGenre.value = "all";
  collectionSeries.value = "all";

  changeCollectionFilter();
};

renderers.collection = renderCollection;

// ===== 図鑑フィルターのデザイン =====

const collectionFilterStyle = element("style");

collectionFilterStyle.textContent = `
.collection-filters {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 15px 0;
  padding: 12px;
  border: 1px solid #d5b87b88;
  border-radius: 15px;
  background: #170d2977;
}

.collection-filter-label {
  display: block;
  text-align: left;
  color: #f5d99b;
  font-size: 12px;
  font-weight: bold;
  margin-top: 5px;
  padding-left: 3px;
}

.collection-filters select {
  margin: 2px 0 6px;
  width: 100%;
  font-size: 14px;
}

.collection-reset-button {
  display: block;
  width: 100%;
  margin: 10px auto 3px;
  font-size: 12px;
}

.collection-filter-count {
  color: #d1b6e8;
  font-size: 12px;
  margin: 5px 0 0;
}
`;

document.head.append(collectionFilterStyle);

// ===== 楽曲カード最終デザイン =====

const royalCardFont = element("link");

royalCardFont.rel = "stylesheet";
royalCardFont.href =
  "https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@600;700&display=swap";

document.head.append(royalCardFont);

const royalCardStyle = element("style");

royalCardStyle.textContent = `
.visual-card {
  container-type: inline-size;
}

.visual-card .visual-card-title,
#card-modal .visual-card-title {
  position: absolute !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  box-sizing: border-box !important;
  left: 15% !important;
  top: 72% !important;
  width: 70% !important;
  height: 8% !important;
  padding: 0 2% !important;

  font-family:
    "Noto Serif JP",
    "Yu Mincho",
    serif !important;

  font-size: var(--royal-title-size, 4.8cqw) !important;
  font-weight: 700 !important;
  line-height: 1.2 !important;

  color: #392448 !important;

  text-shadow:
    0 1px 1px #fff5d8 !important;

  text-align: center !important;
  overflow-wrap: anywhere !important;
  white-space: normal !important;
  overflow: hidden !important;

  z-index: 5 !important;
  pointer-events: none !important;
}

.visual-card .royal-thumbnail {
  position: absolute;
  left: 12%;
  top: 33%;
  width: 76%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 5px;
}

.visual-card .royal-thumbnail img {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  border-radius: 0 !important;
}
`;

document.head.append(royalCardStyle);

const previousRoyalCard = makeVisualCard;

makeVisualCard = function(song, locked = false) {
  const card = previousRoyalCard(song, locked);

  if (locked) return card;

  let title = card.querySelector(
    ".visual-card-title"
  );

  if (!title) {
    title = element(
      "div",
      "visual-card-title"
    );

    card.append(title);
  }

  // 曲名を省略せず表示

  title.textContent = song.title;
  title.classList.remove("long-title");

  const length = [...song.title].length;

  const size =
    length <= 10 ? 5 :
    length <= 18 ? 4.5 :
    length <= 26 ? 3.8 :
    length <= 40 ? 3.2 :
    2.6;

  title.style.setProperty(
    "--royal-title-size",
    size + "cqw"
  );

  // サムネイルを16:9で表示

  const art = card.querySelector("img");

  if (art) {
    const frame = element(
      "div",
      "royal-thumbnail"
    );

    art.before(frame);
    frame.append(art);

    art.style.cssText = "";

    art.src =
      "https://i.ytimg.com/vi/" +
      encodeURIComponent(song.id) +
      "/maxresdefault.jpg";

    art.onerror = () => {
      art.onerror = null;

      art.src = song.thumbnail ||
        "https://i.ytimg.com/vi/" +
        encodeURIComponent(song.id) +
        "/hqdefault.jpg";
    };

    art.onload = () => {
      if (art.naturalWidth <= 120) {
        art.onload = null;

        art.src = song.thumbnail ||
          "https://i.ytimg.com/vi/" +
          encodeURIComponent(song.id) +
          "/hqdefault.jpg";
      }
    };
  }

  return card;
};

// ===== 鴛鴦王国・爵位と特殊称号の画像実装 =====

const RANK_IMAGES = [
  "rank-traveler.png",
  "rank-resident.png",
  "rank-knight.png",
  "rank-baron.png",
  "rank-viscount.png",
  "rank-count.png",
  "rank-marquis.png",
  "rank-duke.png",
  "rank-aide.png"
];

RANKS.forEach((rank, index) => {
  rank.image = RANK_IMAGES[index];
});

TITLES.forEach(title => {
  title.image = "title-" + title.id + ".png";
});

function royalEmblem(file, name, fallback) {
  const img = image(file, name);

  img.className = "royal-emblem-image";

  img.onerror = () => {
    img.replaceWith(
      element("span", "", fallback || "♪")
    );
  };

  return img;
}

// ===== 現在の爵位 =====

const previousRenderKingdom = renderKingdom;

renderKingdom = function() {
  previousRenderKingdom();

  const rank = getRank();

  $("rank-emblem").replaceChildren(
    royalEmblem(
      rank.image,
      rank.name,
      rank.icon
    )
  );
};

const kingdomHeading =
  $("kingdom").querySelector("h2");

if (kingdomHeading) {
  const banner = image(
    "rank-banner.png",
    "鴛鴦王国"
  );

  banner.className = "royal-section-banner";

  banner.onload = () => {
    kingdomHeading.replaceChildren(banner);
  };
}

// ===== 特殊称号一覧 =====

renderTitles = function() {
  $("title-count").textContent =
    unlockedTitles.length +
    " / " + TITLES.length + " 個解放";

  renderPage(
    "title",
    "title-list",
    TITLES,
    title => {
      const unlocked =
        unlockedTitles.includes(title.id);

      const card = element(
        "div",
        "title-card " +
        (unlocked ? "unlocked" : "locked")
      );

      const emblem = element(
        "div",
        "title-emblem"
      );

      emblem.append(
        royalEmblem(
          title.image,
          title.name,
          title.icon
        )
      );

      card.append(
        emblem,
        element(
          "p",
          "title-name",
          title.name
        ),
        element(
          "p",
          "title-description",
          title.description
        ),
        element(
          "p",
          "title-state",
          unlocked ? "解放済み" : "未解放"
        )
      );

      return card;
    },
    "バッジはまだありません"
  );

  $("titles").hidden = false;
};

renderers.title = renderTitles;

// ===== 爵位・称号獲得演出 =====

const previousShowAchievement =
  showNextAchievement;

showNextAchievement = function() {
  const item = achievementQueue[0];
  const overlay = $("achievement-overlay");

  overlay.classList.remove(
    "royal-rank-up",
    "royal-title-up"
  );

  previousShowAchievement();

  if (!item) return;

  if (item.type === "RANK UP") {
    const rank = RANKS.find(
      rank => rank.name === item.name
    );

    overlay.classList.add("royal-rank-up");

    if (rank) {
      $("achievement-emblem").replaceChildren(
        royalEmblem(
          rank.image,
          rank.name,
          rank.icon
        )
      );
    }

    const logo = image(
      "rank-up-logo.png",
      "爵位昇格！"
    );

    logo.className = "royal-rank-up-logo";

    logo.onload = () => {
      if (
        !overlay.hidden &&
        overlay.classList.contains("royal-rank-up") &&
        $("achievement-name").textContent === item.name
      ) {
        $("achievement-heading").replaceChildren(
          logo
        );
      }
    };
  }

  if (item.type === "TITLE UNLOCKED") {
    const title = TITLES.find(
      title => title.name === item.name
    );

    overlay.classList.add("royal-title-up");

    if (title) {
      $("achievement-emblem").replaceChildren(
        royalEmblem(
          title.image,
          title.name,
          title.icon
        )
      );
    }
  }
};

$("achievement-close").onclick =
  showNextAchievement;

// ===== 10連カードの高さ統一 =====

const previousDrawResult = makeDrawResult;

makeDrawResult = function(entry) {
  const card = previousDrawResult(entry);

  if (!entry.isNew) {
    const slot = card.firstElementChild;

    if (slot) {
      slot.replaceChildren();
    }
  }

  return card;
};

// ===== デザイン =====

const kingdomImageStyle = element("style");

kingdomImageStyle.textContent = `
.royal-section-banner {
  display: block;
  width: 100%;
  max-width: 420px;
  height: auto;
  margin: 0 auto;
}

#rank-emblem {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 190px;
  max-width: 80%;
  height: auto;
  aspect-ratio: 1;
  margin: 8px auto 12px;
  background: none;
  border: none;
  box-shadow: none;
}

.royal-emblem-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  margin: auto;
}

#rank-emblem .royal-emblem-image {
  filter:
    drop-shadow(0 0 12px #e4b85c66);
}

#title-list {
  align-items: stretch;
}

.title-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  box-sizing: border-box;
  height: 100%;
  text-align: center;
}

.title-emblem {
  width: 100%;
  max-width: 145px;
  height: auto;
  aspect-ratio: 1;
  margin: 5px auto 10px;
  background: none;
  border: none;
  box-shadow: none;
}

.title-card.locked .royal-emblem-image {
  filter: grayscale(1) brightness(.45);
  opacity: .65;
}

.title-card.unlocked .royal-emblem-image {
  filter:
    drop-shadow(0 0 8px #edc16a77);
  opacity: 1;
}

.title-card .title-name {
  min-height: 2.8em;
  display: flex;
  align-items: center;
  justify-content: center;
}

.title-card .title-state {
  margin-top: auto;
  padding-top: 10px;
}

.title-card.unlocked .title-state {
  color: #f5d99b;
}

#achievement-overlay.royal-rank-up {
  background:
    linear-gradient(
      #160d2688,
      #160d2688
    ),
    url("images/gacha/rank-up-background.png")
    center / cover no-repeat;
}

#achievement-overlay .achievement-content {
  box-sizing: border-box;
  text-align: center;
  margin: auto;
  max-height: 90dvh;
  overflow-y: auto;
}

.royal-rank-up-logo {
  display: block;
  width: 100%;
  max-width: 300px;
  height: auto;
  margin: auto;
}

#achievement-overlay.royal-rank-up
#achievement-emblem,
#achievement-overlay.royal-title-up
#achievement-emblem {
  width: 190px;
  max-width: 75%;
  height: auto;
  aspect-ratio: 1;
  background: none;
  border: none;
  box-shadow: none;
  margin: 15px auto;
  animation: royalEmblemReveal .8s ease-out both;
}

#achievement-emblem .royal-emblem-image {
  filter:
    drop-shadow(0 0 15px #ffd78099);
}

@keyframes royalEmblemReveal {
  0% {
    opacity: 0;
    transform: scale(.45);
  }
  65% {
    opacity: 1;
    transform: scale(1.08);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

#achievement-close {
  display: block;
  margin: 15px auto 0;
}

#ten-results {
  align-items: stretch !important;
}

#ten-results .draw-result-card {
  display: flex !important;
  flex-direction: column;
  align-items: center;
  box-sizing: border-box;
  height: 100%;
  min-width: 0;
}

#ten-results .draw-result-card .card-title {
  width: 100%;
  height: 3em;
  min-height: 3em;
  max-height: 3em;
  line-height: 1.5;
  overflow: hidden;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  text-align: center;
}

#ten-results .draw-result-card > .card-state {
  margin-top: auto;
}

@media (prefers-reduced-motion: reduce) {
  #achievement-emblem {
    animation: none !important;
  }
}
`;

document.head.append(kingdomImageStyle);

// ===== 表示・BGM修正 Ver.24 =====



const fixedSeriesNames = seriesNames;

seriesNames = function(song) {
  const names = new Set(fixedSeriesNames(song));

  const playlists = [
    ...(song.playlists || []),
    ...(song.playlistTitles || [])
  ];

  if (playlists.some(name =>
    String(name).replace(/\s/g, "")
      .includes("和ノ彩")
  )) {
    names.add("和ノ彩");
  }

  if (names.has("和の彩")) {
    names.delete("和の彩");
    names.add("和ノ彩");
  }

  return [...names];
};

const fixedVisualCard = makeVisualCard;

makeVisualCard = function(song, locked = false) {
  const card = fixedVisualCard(song, locked);

  if (locked) return card;

  card.style.setProperty(
    "flex-shrink", "0", "important"
  );

  let title = card.querySelector(
    ".visual-card-title"
  );

  if (!title) {
    title = element(
      "div", "visual-card-title"
    );
    card.append(title);
  }

  title.textContent = song.title;

  const styles = {
    position: "absolute",
    display: "flex",
    visibility: "visible",
    opacity: "1",
    left: "16%",
    top: isMV(song) ? "76%" : "76%",
    width: "68%",
    height: "6%",
    margin: "0",
    padding: "0",
    "box-sizing": "border-box",
    "align-items": "center",
    "justify-content": "center",
    "text-align": "center",
    "font-weight": "700",
    "font-size": "var(--royal-title-size, 4cqw)",
    "line-height": "1.1",
    color: "#392448",
    "z-index": "50",
    "white-space": "normal",
    "overflow-wrap": "anywhere",
    "overflow": "hidden"
  };

  for (const [key, value] of
    Object.entries(styles)) {
    title.style.setProperty(
      key, value, "important"
    );
  }

  return card;
};

const navFix = element("style");

navFix.textContent = `
body .gacha-nav {
  align-items: center !important;
}

body #settings-button img {
  transform: scaleY(.83) !important;
  transform-origin: center !important;
}
`;

document.head.append(navFix);


// ===== リボン位置・設定ボタン修正 V25 =====

const ribbonFixedCard = makeVisualCard;

makeVisualCard = function(song, locked = false) {
  const card = ribbonFixedCard(song, locked);

  if (locked) return card;

  const title = card.querySelector(
    ".visual-card-title"
  );

  if (!title) return card;

  const gold = isMV(song);
  const length = [...song.title].length;

  const size =
    length <= 10 ? 5.5 :
    length <= 18 ? 4.5 :
    length <= 26 ? 3.6 :
    length <= 40 ? 2.9 :
    2.3;

  const styles = {
    left: gold ? "52.5%" : "50%",
    top: gold ? "80%" : "75%",
    width: "60%",
    height: "6%",
    transform: "translate(-50%, -50%)",
    padding: "0",
    margin: "0",
    "font-size": size + "cqw",
    "line-height": "1.15",
    "text-align": "center",
    "align-items": "center",
    "justify-content": "center",
    "box-sizing": "border-box",
    color: gold ? "#51351b" : "#392448"
  };

  for (const [key, value] of
    Object.entries(styles)) {
    title.style.setProperty(
      key, value, "important"
    );
  }

  // V29: 長い曲名の末尾の補足を独立した行に表示
  const parts = song.title.match(/^(.*?)\s*(【[^】]+】)\s*$/u);
  if (parts && parts[1].trim() && length > 12) {
    const main = element("span", "", parts[1].trim());
    const suffix = element("span", "", parts[2]);
    const mainLength = [...parts[1].trim()].length;
    const mainSize = Math.min(4.5, 56 / mainLength);
    Object.assign(main.style, {
      display: "block", maxWidth: "100%",
      fontSize: mainSize + "cqw", lineHeight: "1.1"
    });
    Object.assign(suffix.style, {
      display: "block", whiteSpace: "nowrap",
      fontSize: Math.min(3.3, 56 / [...parts[2]].length) + "cqw",
      lineHeight: "1.1"
    });
    title.replaceChildren(main, suffix);
    title.style.setProperty("flex-direction", "column", "important");
  }

  return card;
};


// ===== 設定ボタンのサイズ調整 V26 =====

const settingsFinalStyle = element("style");

settingsFinalStyle.textContent = `
body .gacha-nav #settings-button img {
  transform: scale(1.03, .83) !important;
  transform-origin: center !important;
}
`;

document.head.append(settingsFinalStyle);

// ===== 金色カードのサムネイル位置修正 V27 =====

const goldThumbnailCard = makeVisualCard;

makeVisualCard = function(song, locked = false) {
  const card = goldThumbnailCard(song, locked);

  if (!locked && isMV(song)) {
    const thumbnail = card.querySelector(
      ".royal-thumbnail"
    );

    if (thumbnail) {
      thumbnail.style.setProperty(
        "left", "14.5%", "important"
      );
    }
  }

  return card;
};

// 全修正の登録後に初期化
let profileAdmin=false;
let profileName="ゲスト", profileTitles=[], profileKey=null, profileIcon=null, profileFrame=null;
let selectedBadge=null;
function badgeItems(){return [...RANKS.map((r,i)=>({...r,id:"rank:"+i,available:profileAdmin||owned.length>=r.count})),...TITLES.map(t=>({...t,id:"badge:"+t.id,available:profileAdmin||unlockedTitles.includes(t.id)}))];}
function badgeStorageKey(){return kingdomMode?(profileKey?"towa-badge:"+profileKey:null):"towa-guest-badge";}
function readBadge(){try{const key=badgeStorageKey();return key?localStorage.getItem(key):selectedBadge;}catch{return selectedBadge;}}
function chooseBadge(id){selectedBadge=id;try{const key=badgeStorageKey();if(key)localStorage.setItem(key,id);}catch{}renderResidentDisplay();renderTitles();}
function renderResidentDisplay(){
  const root=$("resident-display"); root.replaceChildren();
  const choice=readBadge();
  try{const key=badgeStorageKey();if(key)localStorage.setItem(key+":available",JSON.stringify(badgeItems().filter(b=>b.available).map(b=>b.id)));}catch{}
  const badge=badgeItems().find(b=>b.id===choice&&b.available)||badgeItems().find(b=>b.id==="rank:"+RANKS.indexOf(getRank()));
  const emblem=$("rank-emblem"); emblem.replaceChildren(); emblem.hidden=!badge; if(badge) emblem.append(royalEmblem(badge.image,badge.name,badge.icon));
  $("rank-name").hidden=true;
  const identity=element("div","resident-identity");const avatar=element("span","resident-avatar","♙");if(profileIcon){const img=document.createElement("img");img.src=profileIcon;img.alt="";img.onload=()=>{avatar.replaceChildren(img);if(profileFrame){const frame=document.createElement("img");frame.src=profileFrame;frame.alt="";frame.className="resident-frame";avatar.append(frame);}};}identity.append(avatar,element("span","resident-name",profileName));root.append(identity);
  const title=profileTitles.find(t=>Number(t.is_equipped)===1);
  if(title){const row=element("div","resident-title-row");if(!title.image){row.textContent=title.name;root.append(row);return;}const img=document.createElement("img");img.src=title.image;img.alt=title.name;img.className="resident-banner";img.addEventListener("error",()=>row.remove(),{once:true});row.append(img);root.append(row);}
}
const v32Kingdom=renderKingdom;renderKingdom=function(){v32Kingdom();renderResidentDisplay();$("kingdom-title-count").textContent=badgeItems().filter(b=>b.available).length;};
renderTitles=function(){const items=badgeItems();$("title-count").textContent=items.filter(b=>b.available).length+" / "+items.length+" 個獲得";renderPage("title","title-list",items,b=>{const card=element("div","title-card "+(b.available?"unlocked":"locked"));card.append(royalEmblem(b.image,b.name,b.icon),element("p","title-name",b.name),element("p","title-description",b.description));if(b.available){const button=element("button","badge-choice",readBadge()===b.id?"装着中":"装着する");button.disabled=readBadge()===b.id;button.onclick=()=>chooseBadge(b.id);card.append(button);}else card.append(element("p","title-state","未獲得"));return card;},"バッジはまだありません");$("titles").hidden=false;const list=$("special-title-list");list.replaceChildren();for(const t of profileTitles){const box=element("div","",t.name);if(t.image){const img=document.createElement("img");img.src=t.image;img.alt=t.name;box.append(img);}list.append(box);}if(!profileTitles.length)list.textContent="獲得した特殊称号はまだありません";};renderers.title=renderTitles;
const clearBadge=element("button","badge-choice","バッジを外す");clearBadge.onclick=()=>chooseBadge("none");$("title-count").after(clearBadge);
for(const [id,name] of [["towa","猫トワ"],["suguru","犬スグル"],["melverl","蜂メルヴェル"],["lucidus","ルーキドゥス"],["aura","兎アウラ"]]){const box=element("div","title-card");box.append(image("character-"+id+".png",name),element("p","",name),element("small","","詳細プロフィール準備中"));$("character-library").append(box);}
init();