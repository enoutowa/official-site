const $ = id => document.getElementById(id);

let songs = [];
let current = null;

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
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
  const text = [
    song.title,
    ...(song.tags || [])
  ].join(" ").toLowerCase();

  if (/フリーbgm|インスト|instrumental|off vocal|オフボーカル/.test(text)) {
    return "instrumental";
  }

  if (/ボカロ|vocaloid|歌って|歌詞|歌唱|vocal|歌あり/.test(text)) {
    return "vocal";
  }

  return "unknown";
}

function genres(song) {
  const text = [
    song.title,
    ...(song.tags || [])
  ].join(" ").toLowerCase();

  const rules = [
    ["V系", /v系|ヴィジュアル系|visual kei/],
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

  const result = rules
    .filter(rule => rule[1].test(text))
    .map(rule => rule[0]);

  return result.length ? result : ["未分類"];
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

  const button = document.createElement("button");
  button.textContent = "聴く";
  button.onclick = () => showSong(song, true);

  card.append(img, title, button);
  return card;
}

function showSong(song, scroll = false) {
  current = song;

  $("result").replaceChildren();

  const title = document.createElement("h3");
  title.textContent = song.title;

  const info = document.createElement("p");
  info.textContent = genres(song).join(" / ");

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

function renderLists() {
  $("collection-list").replaceChildren();
  $("favorite-list").replaceChildren();

  const owned = songs.filter(
    song => collection.includes(song.id)
  );

  $("collection-count").textContent =
    owned.length + " / " + songs.length + " 曲獲得";

  for (const song of owned) {
    $("collection-list").append(makeCard(song));
  }

  for (const song of songs) {
    if (favorites.includes(song.id)) {
      $("favorite-list").append(makeCard(song));
    }
  }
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

function setupGenres() {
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

function draw() {
  const type = $("song-type").value;
  const genre = $("genre").value;

  const pool = songs.filter(song => {
    return (
      type === "all" || classify(song) === type
    ) && (
      genre === "all" || genres(song).includes(genre)
    );
  });

  if (!pool.length) {
    $("status").textContent =
      "該当する楽曲がありません";
    return;
  }

  $("draw-button").disabled = true;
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

    $("draw-button").disabled = false;
  }, 900);
}

$("draw-button").onclick = draw;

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

async function init() {
  $("draw-button").disabled = true;
  $("status").textContent = "楽曲読み込み中……";

  try {
    const response = await fetch(
      "gacha-videos.json",
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error("Load failed");
    }

    const data = await response.json();

    songs = data.filter(song => {
      const text = [
        song.title,
        ...(song.tags || [])
      ].join(" ");

      return !/#shorts\b|ショート動画/i.test(text);
    });

    if (!songs.length) {
      throw new Error("No songs");
    }

    setupGenres();
    dailySong();
    renderLists();

    $("status").textContent =
      songs.length + " 曲から抽選できます！";

    $("draw-button").disabled = false;

  } catch (error) {
    $("status").textContent =
      "楽曲データを読み込めませんでした";

    console.error(error);
  }
}

init();
