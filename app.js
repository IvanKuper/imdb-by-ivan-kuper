// Font CSS starts as media=print so it does not hold up the first paint; switch it on once loaded.
document.querySelectorAll("link[data-async]").forEach((l) => {
  const on = () => (l.media = "all");
  if (l.sheet) on();
  else l.addEventListener("load", on);
});

// Star icon from Font Awesome Free 6.1.1 (CC BY 4.0)
const STAR_ICON =
  '<svg class="icon" viewBox="0 0 576 512" width="1.125em" height="1em" aria-hidden="true" focusable="false"><path d="M381.2 150.3L524.9 171.5C536.8 173.2 546.8 181.6 550.6 193.1C554.4 204.7 551.3 217.3 542.7 225.9L438.5 328.1L463.1 474.7C465.1 486.7 460.2 498.9 450.2 506C440.3 513.1 427.2 514 416.5 508.3L288.1 439.8L159.8 508.3C149 514 135.9 513.1 126 506C116.1 498.9 111.1 486.7 113.2 474.7L137.8 328.1L33.58 225.9C24.97 217.3 21.91 204.7 25.69 193.1C29.46 181.6 39.43 173.2 51.42 171.5L195 150.3L259.4 17.97C264.7 6.954 275.9-.0391 288.1-.0391C300.4-.0391 311.6 6.954 316.9 17.97L381.2 150.3z"/></svg>';

const elements = {
  input: document.getElementById("search-field"),
  searchBtn: document.getElementById("search-btn"),
  mainTitle: document.getElementById("movieTitle"),
  rating: document.getElementById("_rating"),
  poster: document.getElementById("mainPoster"),
  desc: document.getElementById("desc"),
  runTime: document.getElementById("runtime"),
  genre: document.getElementById("genre"),
  actors: document.getElementById("actors"),
  bottom: document.querySelector(".bottom"),
  loader: document.getElementById("loader"),
  sectionCenter: document.querySelector(".center"),
  status: document.getElementById("awards"),
  creators: document.getElementById("directors"),
  language: document.getElementById("language"),
  releaseDate: document.getElementById("releasedate"),
  sM: document.getElementById("smilier-title"),
  network: document.getElementById("productionCompany"),
  message: document.getElementById("message"),
  ribbon: document.querySelector(".ribbon-2"),
};

// TVmaze: free, no API key needed (the old imdb-api.com service is gone)
const API = "https://api.tvmaze.com";
const NO_POSTER = "imgs/logo.png";

const show = (el, on, display = "block") => (el.style.display = on ? display : "none");

const getJson = async (url) => {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
};

const stripHtml = (html) =>
  new DOMParser().parseFromString(html || "", "text/html").body.textContent.trim();

const hideResults = () => {
  show(elements.sectionCenter, false);
  show(elements.sM, false);
  show(elements.bottom, false);
};

let lastRequest = 0;

const loadData = async (query, id) => {
  const request = ++lastRequest; // a slow answer to an earlier search must not replace a newer one
  hideResults();
  elements.message.textContent = "";
  show(elements.loader, true);
  try {
    const embed = "embed[]=cast&embed[]=crew";
    const main = id
      ? await getJson(`${API}/shows/${id}?${embed}`)
      : await getJson(`${API}/singlesearch/shows?q=${encodeURIComponent(query)}&${embed}`);
    if (request !== lastRequest) return;
    if (!main) {
      elements.message.textContent = "No show found, try another name.";
      return;
    }
    // similar shows are an extra: without them the show itself still opens
    const others = await getJson(`${API}/search/shows?q=${encodeURIComponent(query || main.name)}`).catch(console.error);
    if (request !== lastRequest) return;
    updateElements(main, (others || []).map((r) => r.show).filter((s) => s.id !== main.id));
  } catch (err) {
    console.error(err);
    if (request !== lastRequest) return;
    elements.message.textContent = "Something went wrong, please try again.";
  } finally {
    if (request === lastRequest) show(elements.loader, false);
  }
};

const search = () => {
  const value = elements.input.value.trim();
  if (!value) {
    elements.message.textContent = "Please enter a show name!";
    return;
  }
  elements.input.value = "";
  loadData(value);
};

elements.searchBtn.addEventListener("click", search);
elements.input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") search();
});

// Poster card that opens the show; a real button, so the keyboard works too
const showCard = (m) => {
  const box = document.createElement("button");
  box.type = "button";
  box.className = "movieBox";
  const img = document.createElement("img");
  img.className = "poster";
  img.src = m.image?.medium || NO_POSTER;
  img.alt = "";
  img.loading = "lazy";
  img.width = 210;
  img.height = 295;
  const title = document.createElement("span");
  title.className = "movieTitle";
  title.textContent = m.name;
  box.append(img, title);
  if (m.rating?.average) {
    const badge = document.createElement("span");
    badge.className = "badge-rating";
    badge.innerHTML = STAR_ICON;
    badge.append(` ${m.rating.average}`);
    box.append(badge);
  }
  box.addEventListener("click", () => {
    loadData(null, m.id);
    window.scrollTo({ top: 0, behavior: "instant" }); // Bootstrap makes the default smooth, and Safari on a phone or tablet loses a smooth scroll when the results change meanwhile
  });
  return box;
};

const updateElements = (s, similars) => {
  const year = s.premiered ? ` (${s.premiered.slice(0, 4)})` : "";
  const cast = s._embedded?.cast || [];
  const creators = (s._embedded?.crew || []).filter((c) => c.type === "Creator");
  const runtime = s.runtime || s.averageRuntime;

  elements.message.textContent = ""; // Enter pressed twice leaves "Please enter a show name!"
  elements.mainTitle.textContent = s.name + year;
  elements.rating.textContent = "";
  elements.poster.src = s.image?.original || s.image?.medium || NO_POSTER;
  elements.poster.alt = `${s.name} poster`;
  elements.desc.textContent = stripHtml(s.summary) || "No description.";
  elements.genre.textContent = s.genres.join(", ") || "-";
  elements.runTime.textContent = runtime ? `${runtime} min per episode` : "-";
  elements.language.textContent = s.language || "-";
  elements.releaseDate.textContent = s.premiered || "-";
  elements.network.textContent = (s.network || s.webChannel)?.name || "-";
  elements.status.textContent = s.ended ? `${s.status} (${s.ended.slice(0, 4)})` : s.status || "-";
  elements.creators.textContent = creators.map((c) => c.person.name).join(", ") || "-";
  elements.actors.textContent =
    cast.slice(0, 3).map((c) => `${c.person.name} as ${c.character.name}`).join(", ") || "-";
  elements.ribbon.innerHTML = "";
  if (s.rating?.average) {
    elements.ribbon.innerHTML = STAR_ICON;
    elements.ribbon.append(` ${s.rating.average}`);
  }

  elements.bottom.replaceChildren(...similars.slice(0, 8).map(showCard));

  show(elements.sectionCenter, true);
  show(elements.sM, similars.length > 0);
  show(elements.bottom, similars.length > 0, "grid");
};

// Today's US schedule, one card per show, most popular first (TVmaze "weight")
const loadToday = async () => {
  try {
    const episodes = await getJson(`${API}/schedule?country=US`);
    const shows = new Map();
    (episodes || []).forEach((e) => e.show?.image && shows.set(e.show.id, e.show));
    const top = [...shows.values()].sort((a, b) => b.weight - a.weight).slice(0, 12);
    if (!top.length) return;
    document.getElementById("todayGrid").replaceChildren(...top.map(showCard));
    document.getElementById("today").hidden = false;
  } catch (err) {
    console.error(err); // the section just stays hidden
  }
};

hideResults();
show(elements.loader, false);
loadToday();
