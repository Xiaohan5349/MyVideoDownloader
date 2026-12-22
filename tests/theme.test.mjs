import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

// Runs theme.js as a page would: head script first, then DOMContentLoaded.
function openPage({ saved, systemLight = false } = {}) {
  const store = new Map(saved === undefined ? [] : [["theme", saved]]);
  const listeners = {};
  const on = (target) => (type, handler) => { listeners[`${target}:${type}`] = handler; };
  const media = { matches: systemLight, addEventListener: on("media") };
  const select = { value: "", addEventListener: on("select") };
  const root = { dataset: {} };
  let parsed = false;
  vm.runInNewContext(read("theme.js"), {
    window: { matchMedia: () => media, addEventListener: on("window") },
    localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    document: { documentElement: root, querySelector: () => (parsed ? select : null), addEventListener: on("document") }
  });
  const beforePaint = root.dataset.theme;
  parsed = true;
  listeners["document:DOMContentLoaded"]();
  return { root, media, select, store, listeners, beforePaint };
}

test("theme: follows the system by default, also when it changes", () => {
  const page = openPage({ systemLight: true });
  assert.equal(page.beforePaint, "light");
  assert.equal(page.select.value, "system");
  page.media.matches = false;
  page.listeners["media:change"]();
  assert.equal(page.root.dataset.theme, "dark");
});

test("theme: a saved choice applies before paint and ignores the system", () => {
  const page = openPage({ saved: "light", systemLight: false });
  assert.equal(page.beforePaint, "light");
  assert.equal(page.select.value, "light");
  page.listeners["media:change"]();
  assert.equal(page.root.dataset.theme, "light");
});

test("theme: choosing one saves it; system goes back to following", () => {
  const page = openPage();
  page.listeners["select:change"]({ target: { value: "light" } });
  assert.equal(page.store.get("theme"), "light");
  assert.equal(page.root.dataset.theme, "light");
  page.listeners["select:change"]({ target: { value: "system" } });
  assert.equal(page.root.dataset.theme, "dark");
});

test("theme: an unknown saved value counts as system", () => {
  assert.equal(openPage({ saved: "sepia", systemLight: true }).beforePaint, "light");
});

test("theme: both pages load it in <head> and offer the choice", () => {
  for (const file of ["popup.html", "options.html"]) {
    const html = read(file);
    assert.match(html.split("</head>")[0], /<script src="theme\.js"><\/script>/, file);
    assert.match(html, /id="themeSelect"/, file);
  }
});
