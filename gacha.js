const $ = id => document.getElementById(id);

let songs = [];
let current = null;
let collectionPage = 1;
let drawing = false;

const PAGE_SIZE = 24;

function load(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

let collection = load("towa-collection");
let favorites = load("towa-favorites");

function save() {
  try {
    localStorage.setItem(
      "towa-collection",
      JSON.stringify(collection)
    );

    localStorage.setItem(
      "towa-favorites",
      JSON.stringify(favorites)
    );
  } catch {
    $("status").textContent =
      "端末への保存ができませんでした";
  }
}

function classify(song) {
  if (
    song.type === "instrumental" ||
    song.type === "vocal"
  ) {
    return song.type;
  }

  const text = [
    song.title,
    ...(song.tags || [])
  ].join(" ").toLowerCase();

  if (
    /フリーbgm|インスト|instrumental|off vocal|オフボーカル/.test(text)
  ) {
    return "instrumental";
  }

  if (
    /ボカロ|vocaloid|歌って|歌詞|歌唱|vocal|歌あり/.test(text)
  ) {
    return "vocal";
  }

  return "unknown";
}

function genres(song) {
  const text = [
    song.title,
    ...(song.tags || [])
  ].join(" ").toLowerCase();

  const result = new Set();

  const genreMap = {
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
    denpa: "電波",
    edm: "EDM"
  };

  if (genreMap[song.genre]) {
    result.add(genreMap[song.genre]);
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
    if (pattern.test(text)) {
      result.add(name);
    }
  }

  return result.size
    ? [...result]
    : ["未分類"];
}

function typeLabel(song) {
  const type = classify(song);

  if (type === "instrumental") {
    return "インスト";
  }

  if (type === "vocal") {
    return "歌あり";
  }

  return "楽曲タイプ未分類";
}

function makeCard(song) {
  const card = document.createElement("div");
  card.className = "song-card";

  const img = document.createElement("img");
  img.src = song.thumbnail;
  img.alt = song.title;
  img.loading = "lazy";

  const title = document.createElement("p");
  title.textContent = song.title;

  const info = document.createElement("small");
  info.textContent =
    typeLabel(song) + " / " +
    genres(song).join(" / ");

  const button = document.createElement("button");
  button.textContent = "聴く";
  button.onclick = () => showSong(song, true);

  card.append(img, title, info, button);

  return card;
}

function makeCollectionCard(song, index) {
  const owned = collection.includes(song.id);

  const card = document.createElement("div");

  card.className = owned
    ? "collection-card"
    : "collection-card locked";

  const number = document.createElement("div");
  number.className = "card-number";

  number.textContent =
    "No." + String(index + 1).padStart(3, "0");

  const art = document.createElement("div");
  art.className = "card-art";

  const title = document.createElement("p");
  title.className = "card-title";

  const state = document.createElement("div");
  state.className = "card-state";

  if (owned) {
    const img = document.createElement("img");

    img.src = song.thumbnail;
    img.alt = song.title;
    img.loading = "lazy";

    art.append(img);

    title.textContent = song.title;
    state.textContent = "獲得済み";

    card.append(number, art, title, state);

    if (favorites.includes(song.id)) {
      const heart = document.createElement("span");
      heart.className = "card-heart";
      heart.textContent = "♥";
      card.append(heart);
    }

    const button = document.createElement("button");
    button.textContent = "聴く";
    button.onclick = () => showSong(song, true);

    card.append(button);

  } else {
    art.classList.add("locked-art");

    const secret = document.createElement("span");
    secret.className = "secret-mark";
    secret.textContent = "？";

    const lock = document.createElement("span");
    lock.className = "lock-mark";
    lock.textContent = "🔒";

    art.append(secret, lock);

    title.textContent = "？？？";
    state.textContent = "未獲得";

    card.append(number, art, title, state);
  }

  return card;
}

function showSong(song, scroll = false) {
  current = song;

  $("result").replaceChildren();

  const title = document.createElement("h3");
  title.textContent = song.title;

  const info = document.createElement("p");

  info.textContent =
    typeLabel(song) + " / " +
    genres(song).join(" / ");

  $("result").append(title, info);

  const player = document.createElement("iframe");

  player.src =
    "https://www.youtube.com/embed/" +
    encodeURIComponent(song.id);

  player.title = song.title;

  player.allow =
    "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";

  player.allowFullscreen = true;

  $("player").replaceChildren(player);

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

function emptyMessage(target, message) {
  const p = document.createElement("p");
  p.className = "empty-message";
  p.textContent = message;
  target.append(p);
}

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
    ownedCount + " / " +
    songs.length + " 曲獲得";

  $("collection-percent").textContent =
    percent.toFixed(1) + "%";

  $("progress-fill").style.width =
    percent + "%";

  $("collection-progress").setAttribute(
    "aria-valuenow",
    percent.toFixed(1)
  );

  const filter = $("collection-filter").value;

  const indexed = songs.map(
    (song, index) => ({ song, index })
  );

  const filtered = indexed.filter(({ song }) => {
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

  const start =
    (collectionPage - 1) * PAGE_SIZE;

  const pageItems = filtered.slice(
    start,
    start + PAGE_SIZE
  );

  for (const { song, index } of pageItems) {
    list.append(
      makeCollectionCard(song, index)
    );
  }

  if (!pageItems.length) {
    emptyMessage(
      list,
      "該当するカードがありません"
    );
  }

  $("page-info").textContent =
    collectionPage + " / " + totalPages;

  $("prev-page").disabled =
    collectionPage <= 1;

  $("next-page").disabled =
    collectionPage >= totalPages;
}

function renderFavorites() {
  const list = $("favorite-list");

  list.replaceChildren();

  const favoriteSongs = songs.filter(
    song => favorites.includes(song.id)
  );

  for (const song of favoriteSongs) {
    list.append(makeCard(song));
  }

  if (!favoriteSongs.length) {
    emptyMessage(
      list,
      "お気に入りの楽曲を登録しよう！"
    );
  }
}

function renderLists() {
  renderCollection();
  renderFavorites();
}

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

function setupTypes() {
  $("song-type").replaceChildren();

  const options = [
    ["all", "すべての楽曲"],
    ["vocal", "歌あり"],
    ["instrumental", "インスト・歌なし"],
    ["unknown", "未分類"]
  ];

  for (const [value, label] of options) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    $("song-type").append(option);
  }
}

function setupGenres() {
  $("genre").replaceChildren();

  const all = document.createElement("option");
  all.value = "all";
  all.textContent = "すべてのジャンル";

  $("genre").append(all);

  const names = [...new Set(
    songs.flatMap(song => genres(song))
  )].sort();

  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    $("genre").append(option);
  }
}

function getPool() {
  const type = $("song-type").value;
  const genre = $("genre").value;

  return songs.filter(song => {
    return (
      type === "all" ||
      classify(song) === type
    ) && (
      genre === "all" ||
      genres(song).includes(genre)
    );
  });
}

function updatePoolCount() {
  const count = getPool().length;

  $("status").textContent = count
    ? count + " 曲から抽選できます！"
    : "該当する楽曲がありません";

  $("draw-button").disabled =
    drawing || count === 0;
}

function draw() {
  if (drawing) return;

  const pool = getPool();

  if (!pool.length) {
    updatePoolCount();
    return;
  }

  drawing = true;

  $("draw-button").disabled = true;
  $("song-type").disabled = true;
  $("genre").disabled = true;

  $("status").textContent = "抽選中……";

  $("gacha-machine").classList.add("shake");

  setTimeout(() => {
    const song = pool[
      Math.floor(Math.random() * pool.length)
    ];

    const isNew = !collection.includes(song.id);

    if (isNew) {
      collection.push(song.id);
    }

    $("gacha-machine").classList.remove("shake");

    $("status").textContent = isNew
      ? "NEW！ 新しい楽曲を獲得！"
      : "獲得済みの楽曲です！";

    showSong(song);
    save();
    renderLists();

    drawing = false;

    $("draw-button").disabled = false;
    $("song-type").disabled = false;
    $("genre").disabled = false;

  }, 900);
}

$("draw-button").onclick = draw;

$("song-type").onchange = updatePoolCount;
$("genre").onchange = updatePoolCount;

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

async function fetchSongs() {
  const sources = [
    "https://raw.githubusercontent.com/enoutowa/official-site/main/gacha-videos.json",
    "gacha-videos.json"
  ];

  for (const url of sources) {
    try {
      const response = await fetch(
        url,
        { cache: "no-store" }
      );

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

async function init() {
  $("draw-button").disabled = true;
  $("song-type").disabled = true;
  $("genre").disabled = true;

  $("status").textContent =
    "楽曲読み込み中……";

  try {
    const data = await fetchSongs();

    songs = data.filter(song => {
      const text = [
        song.title,
        ...(song.tags || [])
      ].join(" ");

      return !/#shorts\b|ショート動画/i.test(text);
    });

    songs.sort((a, b) => {
      return String(a.publishedAt || "")
        .localeCompare(String(b.publishedAt || ""))
        || a.id.localeCompare(b.id);
    });

    if (!songs.length) {
      throw new Error("No songs");
    }

    setupTypes();
    setupGenres();
    dailySong();
    renderLists();

    $("song-type").disabled = false;
    $("genre").disabled = false;

    updatePoolCount();

  } catch (error) {
    $("status").textContent =
      "楽曲データを読み込めませんでした";

    console.error(error);
  }
}


// ===== 新しい楽曲分類・シリーズ対応 =====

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

const previousGenres = genres;

genres = function(song) {
  const result = new Set();

  const values = [
    song.genre,
    ...(song.genres || [])
  ];

  for (const value of values) {
    if (GENRE_LABELS[value]) {
      result.add(GENRE_LABELS[value]);
    }
  }

  for (const name of previousGenres(song)) {
    if (name !== "未分類") {
      result.add(name);
    }
  }

  return result.size
    ? [...result]
    : ["未分類"];
};

function seriesNames(song) {
  return Array.isArray(song.series)
    ? song.series
    : [];
}

function songInfo(song) {
  const parts = [
    typeLabel(song),
    ...genres(song),
    ...seriesNames(song)
  ];

  return [...new Set(parts)].join(" / ");
}

const seriesSelect = document.createElement("select");

seriesSelect.id = "series";
seriesSelect.setAttribute(
  "aria-label",
  "シリーズ"
);

seriesSelect.disabled = true;

$("genre").after(seriesSelect);

function setupSeries() {
  seriesSelect.replaceChildren();

  const all = document.createElement("option");
  all.value = "all";
  all.textContent = "すべてのシリーズ";

  seriesSelect.append(all);

  const names = [...new Set(
    songs.flatMap(song => seriesNames(song))
  )].sort((a, b) => a.localeCompare(b, "ja"));

  for (const name of names) {
    const option = document.createElement("option");

    option.value = name;
    option.textContent = name;

    seriesSelect.append(option);
  }

  seriesSelect.disabled = false;
}

const previousSetupGenres = setupGenres;

setupGenres = function() {
  previousSetupGenres();
  setupSeries();
};

const previousGetPool = getPool;

getPool = function() {
  const series = seriesSelect.value;

  return previousGetPool().filter(song => {
    return (
      series === "all" ||
      seriesNames(song).includes(series)
    );
  });
};

seriesSelect.onchange = updatePoolCount;

const previousMakeCard = makeCard;

makeCard = function(song) {
  const card = previousMakeCard(song);
  const info = card.querySelector("small");

  if (info) {
    info.className = "song-info";
    info.textContent = songInfo(song);
  }

  return card;
};

const previousShowSong = showSong;

showSong = function(song, scroll = false) {
  previousShowSong(song, scroll);

  const info = $("result").querySelector("p");

  if (info) {
    info.textContent = songInfo(song);
  }
};

const previousDraw = draw;

$("draw-button").onclick = () => {
  previousDraw();

  if (drawing) {
    seriesSelect.disabled = true;

    setTimeout(() => {
      seriesSelect.disabled = false;
    }, 950);
  }
};

init();
