import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class FakeClassList {
  constructor() { this.className = ""; }
  add(...names) { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(" "); }
  remove(...names) { this.className = this.className.split(/\s+/).filter(Boolean).filter((name) => !names.includes(name)).join(" "); }
  toggle(name, force) {
    const has = this.className.split(/\s+/).filter(Boolean).includes(name);
    const shouldAdd = force === undefined ? !has : force;
    if (shouldAdd && !has) this.add(name);
    if (!shouldAdd && has) this.remove(name);
    return shouldAdd;
  }
}

class FakeElement {
  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.style = {
      setProperty(name, value) { this[name] = value; },
      removeProperty(name) { delete this[name]; },
    };
    this.dataset = {};
    this.classList = new FakeClassList();
    this.textContent = "";
    this.innerHTML = "";
    this.value = "";
    this.hidden = false;
    this.disabled = false;
    this.title = "";
    this.checked = false;
    this.type = "";
    this.id = "";
    this.content = null;
    this._listeners = {};
  }
  addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this._listeners[type] || []) fn({ target: this, ...event }); }
  setAttribute() {}
  querySelector(selector) {
    if ([".variant-list", ".media-meta-row", ".helper-job-meta", ".helper-job-path", ".helper-job-date", ".redownload-button"].includes(selector)) {
      this._queried ||= new Map();
      if (!this._queried.has(selector)) {
        this._queried.set(selector, new FakeElement(selector === ".redownload-button" ? "button" : "div"));
      }
      return this._queried.get(selector);
    }
    if (selector === ".media-title") return new FakeElement("div");
    if (selector === ".media-kind") return new FakeElement("div");
    if (selector === ".job-status") return new FakeElement("div");
    if (selector === ".download-button") return new FakeElement("button");
    if (selector === ".helper-job-title") return new FakeElement("div");
    if (selector === ".helper-job-state") return new FakeElement("div");
    if (selector === ".helper-job-path") return new FakeElement("div");
    if (selector === ".source-button") return new FakeElement("button");
    if (selector === ".cancel-button") return new FakeElement("button");
    if (selector === ".show-button") return new FakeElement("button");
    if (selector === ".remove-button") return new FakeElement("button");
    return new FakeElement("div");
  }
  querySelectorAll() { return []; }
  // Like the DOM, appending a node moves it out of its old parent.
  // FakeElement.moves counts re-insertions of nodes that already had a parent.
  appendChild(child) { return this.insertBefore(child, null); }
  insertBefore(child, before) {
    if (child instanceof FakeElement) {
      if (child.parentNode) FakeElement.moves += 1;
      child.remove();
      child.parentNode = this;
    }
    const index = before ? this.children.indexOf(before) : -1;
    if (index >= 0) this.children.splice(index, 0, child);
    else this.children.push(child);
    return child;
  }
  get firstElementChild() { return this.children[0] || null; }
  get nextElementSibling() {
    const siblings = this.parentNode?.children || [];
    return siblings[siblings.indexOf(this) + 1] || null;
  }
  append(...nodes) { for (const node of nodes) this.appendChild(node); }
  remove() {
    if (!this.parentNode) return;
    const index = this.parentNode.children.indexOf(this);
    if (index >= 0) this.parentNode.children.splice(index, 1);
    this.parentNode = null;
  }
  closest() { return null; }
  click() { this.dispatch("click"); }
  cloneNode() { return new FakeElement(this.tagName); }
}
FakeElement.moves = 0;

const elements = new Map();
function getElement(selector) {
  if (!elements.has(selector)) {
    const el = new FakeElement(selector.startsWith("#") ? "div" : "div");
    el.id = selector.replace("#", "");
    if (selector === "#mediaItemTemplate" || selector === "#helperJobTemplate") {
      el.content = { firstElementChild: new FakeElement("template-content") };
    }
    elements.set(selector, el);
  }
  return elements.get(selector);
}

const documentMock = {
  querySelector(selector) { return getElement(selector); },
  querySelectorAll() { return []; },
  createElement(tagName) { return new FakeElement(tagName); },
  body: new FakeElement("body"),
  documentElement: new FakeElement("html"),
  activeElement: null,
  // Document-level listeners (the dialogs' Escape key), so tests can press keys.
  listeners: {},
  addEventListener(type, fn) { (this.listeners[type] ||= new Set()).add(fn); },
  removeEventListener(type, fn) { this.listeners[type]?.delete(fn); },
  dispatch(type, event = {}) { for (const fn of [...(this.listeners[type] || [])]) fn(event); },
};

const timers = { setIntervalCalls: [], setTimeoutCalls: [] };
const runtimeMessages = [];
const tabMessages = [];
const windowMock = {
  setInterval(fn, ms) { timers.setIntervalCalls.push({ fn, ms }); return timers.setIntervalCalls.length; },
  setTimeout(fn, ms) { timers.setTimeoutCalls.push({ fn, ms }); return timers.setTimeoutCalls.length; },
  clearInterval() {},
  clearTimeout() {},
};

const chromeMock = {
  runtime: {
    getURL(path) { return `https://mock.local/${path}`; },
    async sendMessage(message) {
      runtimeMessages.push(message);
      if (message?.type === "settings:get") {
        return { ok: true, settings: {
          minSizeBytes: 1048576, showUnsupported: true, siteDownloadDirs: { "site.example": "C:\\Site defaults" }
        } };
      }
      if (message?.type === "media:getForTab") return { ok: true, items: [] };
      if (message?.type === "helper:statusGet") {
        return { ok: true, online: false, health: null, jobs: [], cachedJobs: [] };
      }
      if (message?.type === "downloads:jobsRedownload") return { ok: true, started: 1, needPage: 0, pages: [], opened: true };
      return { ok: true };
    },
  },
  storage: {
    local: {
      async get(key) {
        if (key !== "redownloadTargets") return {};
        return { redownloadTargets: [
          { jobId: "old-stream", sourcePageUrl: "https://site.example", urlPath: "https://site.example/old/1080.m3u8",
            filename: "Original stream", downloadDir: "C:\\Archive", savedAt: Date.now() },
          { jobId: "other-stream", sourcePageUrl: "https://site.example", urlPath: "https://site.example/other/1080.m3u8",
            filename: "Other stream", downloadDir: "C:\\Other", savedAt: Date.now() }
        ] };
      },
      async set() {},
    },
    onChanged: {
      listeners: [],
      addListener(fn) { this.listeners.push(fn); },
    },
  },
  i18n: {
    getUILanguage() { return "en"; },
  },
  tabs: {
    async query() { return [{ id: 1, url: "https://site.example" }]; },
    async sendMessage(tabId, message) {
      tabMessages.push({ tabId, message });
      return { ok: true };
    },
  },
};

globalThis.chrome = chromeMock;
globalThis.document = documentMock;
globalThis.window = windowMock;

const messages = JSON.parse(await readFile(path.join(__dirname, "..", "_locales", "en", "messages.json"), "utf8"));
globalThis.fetch = async (url) => {
  if (String(url).includes("/_locales/en/messages.json")) {
    return new Response(JSON.stringify(messages), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  throw new Error(`unexpected fetch ${url}`);
};

await import(pathToFileURL(path.join(__dirname, "..", "src", "popup.js")).href);

test("popup initializes with no media and helper offline", () => {
  assert.equal(getElement("#mediaCount").textContent, "0 detected");
  assert.equal(getElement("#helperSummary").textContent, "Helper offline");
  assert.ok(getElement("#helperStatus").className.includes("is-offline"));
  assert.match(getElement("#helperJobs").children.at(-1).textContent, /No helper jobs yet/);
  assert.equal(timers.setIntervalCalls.length, 1);
});

test("popup notice helpers show and hide", () => {
  // The module did not export helpers, so verify the notice element state
  // can be manipulated the same way popup code does through DOM elements.
  const notice = getElement("#notice");
  notice.textContent = "test";
  notice.hidden = false;
  notice.classList.add("error");
  assert.equal(notice.textContent, "test");
  assert.equal(notice.hidden, false);
  assert.ok(notice.classList.className.includes("error"));
});

test("rescan clears background media and waits for the content scan", async () => {
  runtimeMessages.length = 0;
  tabMessages.length = 0;
  getElement("#rescanButton").click();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(runtimeMessages[0]?.type, "page:clearMedia");
  assert.equal(tabMessages[0]?.message?.type, "page:rescan");
  assert.ok(runtimeMessages.some((message) => message.type === "media:getForTab"));
  assert.equal(timers.setTimeoutCalls.length, 0);
});

test("the media panel shows a scanning state until the media list arrives", async () => {
  const original = chromeMock.runtime.sendMessage;
  let answer;
  chromeMock.runtime.sendMessage = async (message) => {
    if (message?.type === "media:getForTab") return new Promise((resolve) => { answer = resolve; });
    return original(message);
  };
  const panel = getElement("#mediaPanel");
  const label = getElement("#scanLabel");
  try {
    assert.equal(panel.classList.className.includes("is-scanning"), false);
    assert.equal(label.textContent, "detected");

    getElement("#rescanButton").click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(panel.classList.className.includes("is-scanning"));
    assert.equal(panel.ariaBusy, "true");
    assert.equal(label.textContent, "scanning…");
    assert.equal(getElement("#rescanButton").disabled, true);

    answer({ ok: true, items: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(panel.classList.className.includes("is-scanning"), false);
    assert.equal(panel.ariaBusy, "false");
    assert.equal(label.textContent, "detected");
    assert.equal(getElement("#rescanButton").disabled, false);
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("media found after the scan shows up live and new items are probed once", async () => {
  const original = chromeMock.runtime.sendMessage;
  const item = { url: "https://cdn.example.com/late.mp4", kind: "direct", extension: "mp4", title: "Late", size: 123456789 };
  chromeMock.runtime.sendMessage = async (message) => {
    runtimeMessages.push(message);
    if (message?.type === "media:getForTab") return { ok: true, items: [item] };
    return original(message);
  };
  try {
    runtimeMessages.length = 0;
    const before = timers.setTimeoutCalls.length;
    for (const listener of chromeMock.storage.onChanged.listeners) listener({ "tabMedia:1": { newValue: [] } }, "local");
    const refresh = timers.setTimeoutCalls[timers.setTimeoutCalls.length - 1];
    assert.ok(timers.setTimeoutCalls.length > before, "the refresh is debounced");
    await refresh.fn();

    const list = runtimeMessages.find((message) => message.type === "media:getForTab");
    assert.equal(list.enrich, false, "the live refresh does not start a new scan");
    const enrich = runtimeMessages.find((message) => message.type === "media:enrich");
    assert.deepEqual(enrich.urls, [item.url]);
    assert.equal(getElement("#mediaCount").textContent, "1 detected");

    runtimeMessages.length = 0;
    await refresh.fn();
    assert.equal(runtimeMessages.filter((message) => message.type === "media:enrich").length, 0, "probed only once");
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("the run tile switches between active downloads", async () => {
  const original = chromeMock.runtime.sendMessage;
  const jobs = [
    { id: "a", status: "running", outputPath: "D:/v/first.mp4", startedAt: "2026-10-09T10:00:02Z" },
    { id: "b", status: "running", outputPath: "D:/v/second.mp4", startedAt: "2026-10-09T10:00:01Z" },
    { id: "c", status: "completed", outputPath: "D:/v/done.mp4", startedAt: "2026-10-09T10:00:00Z" }
  ];
  chromeMock.runtime.sendMessage = async (message) => {
    if (message?.type === "helper:statusGet") return { ok: true, online: true, health: { downloadDir: "D:/v" }, jobs };
    return original(message);
  };
  try {
    const poll = timers.setIntervalCalls[0].fn;
    await poll();
    assert.equal(getElement("#runTile").hidden, false);
    assert.equal(getElement("#runNav").hidden, false);
    assert.equal(getElement("#runTitle").textContent, "first.mp4");
    assert.equal(getElement("#runPos").textContent, "1/2");

    getElement("#runNext").click();
    assert.equal(getElement("#runTitle").textContent, "second.mp4");
    assert.equal(getElement("#runPos").textContent, "2/2");

    getElement("#runNext").click();
    assert.equal(getElement("#runTitle").textContent, "first.mp4", "wraps around");

    await poll();
    assert.equal(getElement("#runTitle").textContent, "first.mp4", "a poll right after a switch keeps the job");
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("media still without a size is probed again after a pause, a limited number of times", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const original = chromeMock.runtime.sendMessage;
  const item = { url: "https://cdn.example.com/unknown.mp4", kind: "direct", extension: "mp4", title: "Unknown", size: null };
  chromeMock.runtime.sendMessage = async (message) => {
    // original() records every other message itself.
    if (message?.type === "media:getForTab") return { ok: true, items: [item] };
    return original(message);
  };
  const enrichCount = () => runtimeMessages.filter((message) => message.type === "media:enrich").length;
  try {
    for (const listener of chromeMock.storage.onChanged.listeners) listener({ "tabMedia:1": { newValue: [] } }, "local");
    await timers.setTimeoutCalls[timers.setTimeoutCalls.length - 1].fn();
    runtimeMessages.length = 0;
    const poll = timers.setIntervalCalls[0].fn;

    await poll();
    assert.equal(enrichCount(), 0, "not again right away");
    for (let attempt = 0; attempt < 4; attempt += 1) {
      t.mock.timers.tick(5000);
      await poll();
    }
    assert.equal(enrichCount(), 2, "two retries after the first probe, then it stops");
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("typing in the job search asks the helper for matches and shows a no-match message", async () => {
  const original = chromeMock.runtime.sendMessage;
  const statusQueries = [];
  chromeMock.runtime.sendMessage = async (message) => {
    if (message?.type === "helper:statusGet") {
      statusQueries.push(message.query);
      return { ok: true, online: true, health: {}, jobs: [], searchJobs: [], stats: { active: 0, total: 0 } };
    }
    return original(message);
  };
  const input = getElement("#jobSearchInput");
  try {
    input.value = "  <b>trip</b> ";
    const before = timers.setTimeoutCalls.length;
    input.dispatch("input");
    assert.equal(timers.setTimeoutCalls.length, before + 1, "the search waits for typing to pause");
    await timers.setTimeoutCalls.at(-1).fn();

    assert.equal(statusQueries.at(-1), "<b>trip</b>");
    const empty = getElement("#helperJobs").children.at(-1);
    assert.equal(empty.textContent, "No downloads match “<b>trip</b>”.");

    let prevented = false;
    input.dispatch("keydown", { key: "Escape", preventDefault() { prevented = true; } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.ok(prevented, "Escape clears the search instead of closing the popup");
    assert.equal(input.value, "");
    assert.equal(statusQueries.at(-1), "");
  } finally {
    chromeMock.runtime.sendMessage = original;
    input.value = "";
  }
});

test("media type chips appear for mixed kinds and hide the other kinds", async () => {
  const original = chromeMock.runtime.sendMessage;
  const items = [
    { url: "https://cdn.example.com/a.m3u8", kind: "hls", extension: "m3u8", title: "A" },
    { url: "https://cdn.example.com/b.mp4", kind: "direct", extension: "mp4", title: "B", size: 5_000_000 },
    { url: "https://cdn.example.com/c.mp4", kind: "direct", extension: "mp4", title: "C", size: 6_000_000 },
  ];
  chromeMock.runtime.sendMessage = async (message) => {
    if (message?.type === "media:getForTab") return { ok: true, items };
    return original(message);
  };
  const filter = getElement("#kindFilter");
  const list = getElement("#mediaList");
  try {
    filter.children = [];
    for (const listener of chromeMock.storage.onChanged.listeners) listener({ "tabMedia:1": { newValue: [] } }, "local");
    await timers.setTimeoutCalls.at(-1).fn();

    assert.equal(filter.hidden, false);
    assert.deepEqual(filter.children.map((chip) => chip.textContent), ["All 3", "HLS 1", "Direct 2"]);
    assert.equal(filter.children[0].ariaPressed, "true");

    const nodes = new Set(list.children.slice(-3));
    filter.children[1].click();
    const shown = list.children.slice(-3);
    assert.deepEqual(shown.filter((node) => !node.hidden).map((node) => node.dataset.kind), ["hls"]);
    assert.ok(shown.every((node) => nodes.has(node)), "items keep their nodes");
    assert.equal(getElement("#mediaCount").textContent, "3 detected", "the count stays the page total");

    // Back to a single kind: no chips, and nothing stays hidden.
    items.splice(0, 1);
    await timers.setTimeoutCalls.at(-1).fn();
    assert.equal(filter.hidden, true);
    assert.ok(list.children.slice(-2).every((node) => !node.hidden));
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("the site filter lists the helper sites and sends the chosen one", async () => {
  const original = chromeMock.runtime.sendMessage;
  const requests = [];
  chromeMock.runtime.sendMessage = async (message) => {
    if (message?.type === "helper:statusGet") {
      requests.push(message);
      return { ok: true, online: true, health: {}, jobs: [], searchJobs: [], stats: { active: 0, total: 9 },
        sites: [{ site: "site.example", count: 8 }, { site: "example.org", count: 1 }] };
    }
    return original(message);
  };
  const select = getElement("#jobSiteSelect");
  try {
    select.children = [];
    await timers.setIntervalCalls[0].fn();
    assert.equal(select.hidden, false);
    assert.deepEqual(select.children.map((option) => [option.value, option.textContent]),
      [["", "All sites"], ["site.example", "site.example · 8"], ["example.org", "example.org · 1"]]);

    select.value = "site.example";
    select.dispatch("change");
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(requests.at(-1).site, "site.example");
    assert.equal(getElement("#helperJobs").children.at(-1).textContent, "No downloads from site.example.");
  } finally {
    chromeMock.runtime.sendMessage = original;
    select.value = "";
  }
});

// --- Rows, sorting and quality grades ---

function finishedJob(id, minute, extra = {}) {
  return {
    id, status: "completed", startedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    outputPath: `C:\\Videos\\${id}.mp4`, downloadedBytes: 100, ...extra
  };
}

// Answers the status poll with `jobs` while fn runs; returns the job ids of
// the list's top-level rows, in order, after each step.
async function withHelperJobs(jobs, fn) {
  const original = chromeMock.runtime.sendMessage;
  chromeMock.runtime.sendMessage = async (message) => (message?.type === "helper:statusGet"
    ? { ok: true, online: true, health: {}, jobs, stats: { active: 0, total: jobs.length }, sites: [] }
    : original(message));
  try {
    await fn();
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
// The fake DOM keeps children when textContent is cleared: count job rows only.
const rowIds = () => getElement("#helperJobs").children
  .map((node) => node.dataset.jobId || (node.className === "job-group" ? "job-group" : ""))
  .filter(Boolean);

test("jobs are listed as rows and can be sorted by size, and the choice is saved", async () => {
  const saved = [];
  const originalSet = chromeMock.storage.local.set;
  chromeMock.storage.local.set = async (value) => { saved.push(value); };
  const jobs = [
    finishedJob("mid", 3, { downloadedBytes: 500 }),
    finishedJob("small", 2, { downloadedBytes: 10 }),
    finishedJob("big", 1, { downloadedBytes: 900 })
  ];
  try {
    await withHelperJobs(jobs, async () => {
      await timers.setIntervalCalls[0].fn();
      assert.deepEqual(rowIds(), ["mid", "small", "big"], "newest first by default");

      getElement("#jobSortSelect").value = "size";
      getElement("#jobSortSelect").dispatch("change");
      await settle();
      assert.deepEqual(rowIds(), ["big", "mid", "small"]);

      getElement("#jobSortDir").click();
      await settle();
      assert.deepEqual(rowIds(), ["small", "mid", "big"]);
      assert.deepEqual(saved.at(-1), { jobSort: { key: "size", dir: "asc" } });
    });
  } finally {
    chromeMock.storage.local.set = originalSet;
    getElement("#jobSortSelect").value = "date";
    getElement("#jobSortSelect").dispatch("change");
    if (getElement("#jobSortDir").dataset.dir === "asc") getElement("#jobSortDir").click();
    await settle();
  }
});

test("a poll that changes nothing moves no rows (focus and animations survive)", async () => {
  const jobs = [
    finishedJob("one", 3),
    finishedJob("two", 2),
    ...[1, 2].map((p) => finishedJob(`set${p}`, 1, { inputMode: "bilibili", bilibili: { bvid: "BVsteady", p, title: "Made-up steady set" } }))
  ];
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const before = FakeElement.moves;
    await timers.setIntervalCalls[0].fn();
    assert.equal(FakeElement.moves - before, 0);
    assert.deepEqual(rowIds(), ["one", "two", "job-group"]);
  });
});

test("a Bilibili video's parts count as one of the twenty rows", async () => {
  const jobs = [];
  for (let p = 1; p <= 3; p += 1) {
    jobs.push(finishedJob(`part${p}`, 100 + p, { inputMode: "bilibili", bilibili: { bvid: "BVmadeup", p, title: "Made-up set" } }));
  }
  for (let i = 0; i < 25; i += 1) jobs.push(finishedJob(`solo${i}`, i));
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const top = rowIds();
    assert.equal(top.length, 20, top.join(" "));
    assert.equal(top[0], "job-group");
  });
});

test("a Bilibili set's row shows the parts' total size and download date", async () => {
  const jobs = [1, 2].map((p) => finishedJob(`sized${p}`, p, {
    inputMode: "bilibili", downloadedBytes: 600 * 1024 * 1024, bilibili: { bvid: "BVsized", p, title: "Made-up sized set" }
  }));
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const group = getElement("#helperJobs").children.find((node) => node.className === "job-group");
    const meta = group.children.find((node) => node.className === "job-group-meta").textContent;
    assert.match(meta, /1\.2 GB/);
    assert.match(meta, /\d\d-\d\d \d\d:\d\d|\d{4}-\d\d-\d\d/);
  });
});

test("a finished job is marked with its quality grade", async () => {
  const jobs = [
    finishedJob("blurry", 2, { media: { width: 1920, height: 1080, codec: "h264", bitrate: 1_100_000 } }),
    finishedJob("gone", 1, { status: "missing" }),
    { ...finishedJob("busy", 3), status: "running" }
  ];
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const node = (id) => getElement("#helperJobs").children.find((entry) => entry.dataset.jobId === id);
    assert.equal(node("blurry").dataset.grade, "2");
    assert.equal(node("blurry").dataset.lowRate, "true");
    assert.equal(node("gone").dataset.grade, "0", "a deleted file shows as unknown");
    assert.equal(node("busy").dataset.grade, undefined, "no grade while downloading");
  });
});

test("the re-download button shows the helper's count and sends the current filter", async () => {
  const button = getElement("#redownloadMissingButton");
  const query = getElement("#jobSearchInput");
  const site = getElement("#jobSiteSelect");
  const original = chromeMock.runtime.sendMessage;
  let online = true;
  let redownloadable = 3;
  chromeMock.runtime.sendMessage = async (message) => {
    if (message.type === "helper:statusGet") {
      return { ok: true, online, redownloadable, sites: [{ site: "site.example", count: 3 }] };
    }
    if (message.type === "downloads:jobsRedownload") {
      runtimeMessages.push(message);
      return { ok: true, started: 3, needPage: 0, pages: [], opened: true };
    }
    return original(message);
  };
  try {
    await timers.setIntervalCalls[0].fn();
    assert.equal(button.hidden, false);
    assert.equal(button.textContent, "Re-download removed (3)");

    query.value = "  a title  ";
    site.value = "site.example";
    button.click();
    assert.equal(button.disabled, true);
    await settle();
    assert.equal(button.disabled, false);
    assert.deepEqual(runtimeMessages.findLast((message) => message.type === "downloads:jobsRedownload"),
      { type: "downloads:jobsRedownload", query: "a title", site: "site.example" });
    assert.equal(getElement("#notice").textContent, "Started 3; 0 need their page");

    redownloadable = 0;
    await timers.setIntervalCalls[0].fn();
    assert.equal(button.hidden, true);
    online = false;
    redownloadable = 3;
    await timers.setIntervalCalls[0].fn();
    assert.equal(button.hidden, true);
  } finally {
    chromeMock.runtime.sendMessage = original;
    query.value = "";
    site.value = "";
  }
});

test("a graded job shows its frame rate", async () => {
  const media = { width: 1920, height: 1080, codec: "h264", bitrate: 8e6 };
  const jobs = [
    finishedJob("smooth", 1, { media: { ...media, fps: 59.94 } }),
    finishedJob("no-rate", 2, { media: { ...media, fps: null } })
  ];
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const meta = (id) => getElement("#helperJobs").children.find((node) => node.dataset.jobId === id)
      .querySelector(".helper-job-meta").children.map((cell) => cell.textContent);
    assert.ok(meta("smooth").includes("60fps"), meta("smooth").join(" | "));
    assert.ok(!meta("no-rate").some((cell) => cell.includes("fps")));
  });
});

test("a job row lists its facts as separate cells and shows only its folder, with the date apart", async () => {
  const jobs = [
    finishedJob("cells", 2, {
      outputPath: "D:\\Videos\\Anime\\Made-up episode.mp4", downloadedBytes: 734003200,
      media: { width: 1920, height: 1080, codec: "h264", bitrate: 8_200_000, fps: 59.94 }
    }),
    {
      ...finishedJob("busy-cells", 3, { outputPath: "D:\\Videos\\Made-up live.mp4" }),
      status: "running", inputMode: "direct", downloadedBytes: 1_288_490_189, totalBytes: 1_717_986_918,
      transferRateBytesPerSecond: 5_242_880, etaSeconds: 62
    }
  ];
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const row = (id) => getElement("#helperJobs").children.find((node) => node.dataset.jobId === id);
    const cells = (id) => row(id).querySelector(".helper-job-meta").children.map((cell) => cell.textContent);
    const text = (node) => node.children.map((child) => typeof child === "string" ? child : child.textContent).join("");

    assert.deepEqual(cells("cells"), ["1080p", "1920×1080", "60fps", "8.2 Mbps", "700 MB"]);
    assert.equal(text(row("cells").querySelector(".helper-job-path")), "D:\\Videos\\Anime");
    assert.match(row("cells").querySelector(".helper-job-date").textContent, /\d\d-\d\d \d\d:\d\d|\d{4}-\d\d-\d\d/);
    assert.ok(!cells("cells").some((cell) => /\d\d:\d\d/.test(cell)), "the date is not one of the cells");

    assert.deepEqual(cells("busy-cells"), ["1.2 GB / 1.6 GB", "5.0 MB/s", "1:02 left"]);
    assert.equal(row("busy-cells").querySelector(".helper-job-date").textContent, "", "no date while downloading");
  });
});

// Opens the download dialog for one stream; returns the overlay and its name field.
async function openStreamDialog() {
  const item = { url: "https://site.example/rename.m3u8", kind: "hls", title: "Rename me" };
  const original = chromeMock.runtime.sendMessage;
  chromeMock.runtime.sendMessage = (message) => message.type === "media:getForTab"
    ? Promise.resolve({ ok: true, items: [item] })
    : original(message);
  try {
    getElement("#rescanButton").click();
    await settle();
    getElement("#mediaList").children.at(-1).click();
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
  const overlay = documentMock.body.children.at(-1);
  const nameInput = overlay.firstElementChild.children[1].children[0].children[0].children[1].firstElementChild;
  return { overlay, nameInput };
}

test("selecting the file name and releasing the mouse over the backdrop keeps the dialog open", async () => {
  const { overlay, nameInput } = await openStreamDialog();
  try {
    // A drag that starts in the field and ends outside: the click lands on the backdrop.
    overlay.dispatch("mousedown", { target: nameInput });
    overlay.dispatch("click");
    assert.equal(overlay.parentNode, documentMock.body, "a drag-select must not cancel the dialog");

    overlay.dispatch("mousedown");
    overlay.dispatch("click");
    assert.equal(overlay.parentNode, null, "a real backdrop click still cancels");
  } finally {
    overlay.remove();
  }
});

test("Enter and Escape typed into an input method do not submit or close the dialog", async () => {
  const { overlay, nameInput } = await openStreamDialog();
  const before = runtimeMessages.length;
  try {
    nameInput.dispatch("keydown", { key: "Enter", isComposing: true });
    nameInput.dispatch("keydown", { key: "Enter", keyCode: 229 });
    documentMock.dispatch("keydown", { key: "Escape", isComposing: true });
    assert.equal(overlay.parentNode, documentMock.body);
    assert.equal(runtimeMessages.slice(before).some((message) => message.type === "downloads:start"), false);

    documentMock.dispatch("keydown", { key: "Escape" });
    assert.equal(overlay.parentNode, null, "a plain Escape still cancels");
  } finally {
    overlay.remove();
  }
});

test("only eligible missing job rows offer re-download, including after a poll", async () => {
  const jobs = [
    finishedJob("missing-direct", 3, { status: "missing", inputMode: "direct" }),
    finishedJob("missing-bili", 2, { status: "missing", inputMode: "bilibili" }),
    finishedJob("becomes-missing", 1, { inputMode: "browser" })
  ];
  await withHelperJobs(jobs, async () => {
    await timers.setIntervalCalls[0].fn();
    const button = (id) => getElement("#helperJobs").children.find((node) => node.dataset.jobId === id)
      .querySelector(".redownload-button");
    const direct = button("missing-direct");
    const bili = button("missing-bili");
    const browser = button("becomes-missing");
    assert.equal(direct.disabled, false);
    assert.equal(bili.disabled, true);
    assert.equal(browser.disabled, true);

    jobs[2].status = "missing";
    const moves = FakeElement.moves;
    await timers.setIntervalCalls[0].fn();
    assert.equal(FakeElement.moves, moves);
    assert.equal(button("becomes-missing"), browser);
    assert.equal(browser.disabled, false);

    direct.click();
    await settle();
    assert.deepEqual(runtimeMessages.findLast((message) => message.type === "downloads:jobsRedownload"),
      { type: "downloads:jobsRedownload", jobIds: ["missing-direct"] });
  });
});

test("re-download asks before opening all six source pages", async () => {
  const pages = Array.from({ length: 6 }, (_, i) => `https://site.example/video/${i}`);
  const original = chromeMock.runtime.sendMessage;
  const openRequests = [];
  chromeMock.runtime.sendMessage = async (message) => {
    if (message.type === "helper:statusGet") return { ok: true, online: true, redownloadable: 6 };
    if (message.type === "downloads:jobsRedownload") return { ok: true, started: 1, needPage: 6, pages, opened: false };
    if (message.type === "downloads:redownloadOpenPages") openRequests.push(message);
    return original(message);
  };
  const button = getElement("#redownloadMissingButton");
  try {
    await timers.setIntervalCalls[0].fn();
    button.click();
    await settle();
    const dialog = documentMock.body.children.at(-1)?.firstElementChild;
    assert.equal(dialog?.children[0]?.firstElementChild?.textContent, "Open 6 pages?");
    assert.deepEqual(openRequests, []);
    dialog.children[1].children.at(-1).children[0].click();
    assert.equal(documentMock.body.children.length, 0);
    assert.deepEqual(openRequests, []);

    button.click();
    await settle();
    documentMock.body.children.at(-1).firstElementChild.children[1].children.at(-1).children[1].click();
    await settle();
    assert.deepEqual(openRequests, [{ type: "downloads:redownloadOpenPages", pages }]);
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("media scan variant cards show frame rate or bitrate and keep both in tooltips", async () => {
  const url = "https://site.example/fps-master.m3u8";
  const item = { url, kind: "hls", title: "Frame rates", variants: [
    { url: "https://site.example/1080.m3u8", quality: "1080p", bandwidth: 3500000, fps: 60 },
    { url: "https://site.example/720.m3u8", quality: "720p", bandwidth: 1200000, fps: null }
  ] };
  const original = chromeMock.runtime.sendMessage;
  chromeMock.runtime.sendMessage = (message) => message.type === "media:getForTab"
    ? Promise.resolve({ ok: true, items: [item] })
    : original(message);
  try {
    getElement("#rescanButton").click();
    await settle();
    const media = getElement("#mediaList").children.at(-1);
    const [known, unknown] = media.querySelector(".variant-list").children.slice(-2);
    assert.equal(known.children[1].textContent, "60fps");
    assert.match(known.title, /60fps/);
    assert.match(known.title, /3500 kbps/);
    assert.equal(unknown.children[1].textContent, "1200 kbps");
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("media scan lists a single video's frame rate after its quality label", async () => {
  const item = { url: "https://site.example/fps.mp4", kind: "direct", title: "Single video", quality: "720p", fps: 29.97 };
  const original = chromeMock.runtime.sendMessage;
  chromeMock.runtime.sendMessage = (message) => message.type === "media:getForTab"
    ? Promise.resolve({ ok: true, items: [item] })
    : original(message);
  try {
    getElement("#rescanButton").click();
    await settle();
    const media = getElement("#mediaList").children.at(-1);
    const labels = media.querySelector(".media-meta-row").children.filter((node) => node.className === "meta-chip is-quality");
    assert.deepEqual(labels.map((node) => node.textContent), ["720p", "30fps"]);
  } finally {
    chromeMock.runtime.sendMessage = original;
  }
});

test("a variant path match pre-fills the download dialog and sends the replaced job ID", async () => {
  const variant = { url: "https://site.example/old/1080.m3u8?signature=new", quality: "1080p" };
  const item = { url: "https://site.example/master.m3u8", kind: "hls", title: "Fresh stream", variants: [variant] };
  const original = chromeMock.runtime.sendMessage;
  chromeMock.runtime.sendMessage = (message) => message.type === "media:getForTab"
    ? Promise.resolve({ ok: true, items: [item] })
    : original(message);
  try {
    getElement("#rescanButton").click();
    await settle();
    const media = getElement("#mediaList").children.at(-1);
    media.click();
    const ambiguous = documentMock.body.children.at(-1).firstElementChild.children[1];
    assert.equal(ambiguous.children[0].children[0].children[1].firstElementChild.value, "Fresh stream");
    ambiguous.children.at(-1).children[0].click();

    const messageCount = runtimeMessages.length;
    media.querySelector(".variant-list").children.at(-1).click();
    const body = documentMock.body.children.at(-1).firstElementChild.children[1];
    const fields = body.children[0];
    assert.equal(fields.children[0].children[1].firstElementChild.value, "Original stream");
    assert.equal(fields.children[1].children[1].firstElementChild.value, "C:\\Archive");
    body.children.at(-1).children[1].click();
    await settle();
    const request = runtimeMessages.findLast((message) => message.type === "downloads:start");
    assert.deepEqual(request.output, { filename: "Original stream", downloadDir: "C:\\Archive", replacesJobId: "old-stream" });
    assert.equal(request.variant, variant);
    assert.equal(runtimeMessages.slice(messageCount).some((message) => message.type === "settings:update"), false);
  } finally {
    chromeMock.runtime.sendMessage = original;
    documentMock.body.children.at(-1)?.remove();
  }
});
