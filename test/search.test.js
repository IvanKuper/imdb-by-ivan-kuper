// Run: node --test   (no packages and no network: the page and TVmaze are replaced by small stand-ins)
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const element = () => ({
  on: {},
  style: {},
  children: [],
  value: "",
  textContent: "",
  addEventListener(type, fn) { this.on[type] = fn; },
  replaceChildren(...c) { this.children = c; },
  append() {},
  setAttribute() {},
});

const settle = () => new Promise((done) => setImmediate(done));

function open() {
  const els = {};
  const get = (id) => (els[id] ??= element());
  const waiting = [];
  const scrolls = [];
  vm.runInNewContext(read("app.js"), {
    document: { getElementById: get, querySelector: get, querySelectorAll: () => [], createElement: element },
    DOMParser: class { parseFromString = (s) => ({ body: { textContent: s } }); },
    console: { error() {} },
    window: { scrollTo: (to) => scrolls.push(to) },
    fetch: (url) => new Promise((resolve) => waiting.push({ url: decodeURIComponent(url), resolve })),
  });
  return {
    get,
    scrolls,
    search: (text) => { get("search-field").value = text; get("search-btn").on.click(); },
    asked: (part) => waiting.some((w) => w.url.includes(part)),
    answer: async (part, status, body) => {
      const i = waiting.findIndex((w) => w.url.includes(part));
      assert.notStrictEqual(i, -1, `no request for ${part}`);
      waiting.splice(i, 1)[0].resolve({ ok: status === 200, status, json: async () => body });
      await settle();
    },
  };
}

const show = (id, name) => ({ id, name, genres: [], summary: "" });

test("a slow answer to an earlier search does not replace the newer one", async () => {
  const p = open();
  p.search("slow");
  p.search("fast");
  await p.answer("singlesearch/shows?q=fast", 200, show(2, "Fast"));
  await p.answer("search/shows?q=fast", 200, []);
  assert.strictEqual(p.get("movieTitle").textContent, "Fast");
  await p.answer("singlesearch/shows?q=slow", 200, show(1, "Slow"));
  if (p.asked("search/shows?q=slow")) await p.answer("search/shows?q=slow", 200, []);
  assert.strictEqual(p.get("movieTitle").textContent, "Fast");
  assert.strictEqual(p.get(".center").style.display, "block");
});

test("an earlier search that finds nothing does not hide the newer one", async () => {
  const p = open();
  p.search("nothing");
  p.search("fast");
  await p.answer("singlesearch/shows?q=nothing", 404);
  assert.strictEqual(p.get("message").textContent, "");
  assert.strictEqual(p.get("loader").style.display, "block");
});

test("the show opens even when the list of similar shows is refused", async () => {
  const p = open();
  p.search("lost");
  await p.answer("singlesearch/shows?q=lost", 200, show(3, "Lost"));
  await p.answer("search/shows?q=lost", 429);
  assert.strictEqual(p.get("movieTitle").textContent, "Lost");
  assert.strictEqual(p.get(".center").style.display, "block");
  assert.strictEqual(p.get("message").textContent, "");
});

test("Enter pressed twice: the found show is not left with an error above it", async () => {
  const p = open();
  p.search("lost");
  p.search("");
  await p.answer("singlesearch/shows?q=lost", 200, show(3, "Lost"));
  await p.answer("search/shows?q=lost", 200, []);
  assert.strictEqual(p.get("movieTitle").textContent, "Lost");
  assert.strictEqual(p.get("message").textContent, "");
});

test("opening a similar show jumps to the top at once: Safari loses a smooth scroll when the results change under it", async () => {
  const p = open();
  p.search("lost");
  await p.answer("singlesearch/shows?q=lost", 200, show(3, "Lost"));
  await p.answer("search/shows?q=lost", 200, [{ show: show(4, "Lost Girl") }]);
  p.get(".bottom").children[0].on.click();
  assert.strictEqual(p.scrolls.length, 1);
  assert.strictEqual(p.scrolls[0].top, 0);
  assert.strictEqual(p.scrolls[0].behavior, "instant");
});

test("the page credits TVmaze with a link, as its licence asks", () => {
  assert.match(read("index.html"), /<a href="https:\/\/www\.tvmaze\.com\/"/);
});
