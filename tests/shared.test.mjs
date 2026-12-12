import test from "node:test";
import assert from "node:assert/strict";
import {
  addUniqueMedia,
  canRedownload,
  classifyMedia,
  estimateBytes,
  fallbackBandwidthForQuality,
  ffmpegCommand,
  findRedownloadTarget,
  fpsLabel,
  highlightRanges,
  mergeSettings,
  siteKey,
  inferQualityLabel,
  jobProgressFraction,
  normalizeMediaItem,
  parseDashManifest,
  parseHlsManifest,
  redownloadOutput,
  sanitizeFilename,
  sortMediaByQuality
} from "../src/shared.js";

test("only removed direct and browser jobs can be re-downloaded", () => {
  assert.equal(canRedownload({ status: "missing", inputMode: "direct" }), true);
  assert.equal(canRedownload({ status: "missing", inputMode: "browser" }), true);
  assert.equal(canRedownload({ status: "missing", inputMode: "bilibili" }), false);
  assert.equal(canRedownload({ status: "completed", inputMode: "direct" }), false);
});

test("re-download output keeps the original base name and folder", () => {
  assert.deepEqual(redownloadOutput({ outputPath: "C:\\Videos\\Clip one.mp4" }), {
    filename: "Clip one", downloadDir: "C:\\Videos", extension: "mp4"
  });
  assert.deepEqual(redownloadOutput({ outputPath: "/v/a.b.webm", downloadDir: "/x" }), {
    filename: "a.b", downloadDir: "/x", extension: "webm"
  });
  assert.equal(redownloadOutput({ outputPath: "C:\\Clip.mp4" }).downloadDir, "C:\\");
  assert.equal(redownloadOutput({ outputPath: "/Clip.mp4" }).downloadDir, "/");
});

test("re-download targets match the selected variant path or a lone target on the page", () => {
  const now = Date.now();
  const sourcePageUrl = "https://site.example/watch";
  const first = { jobId: "first", sourcePageUrl, urlPath: "https://site.example/360.m3u8", savedAt: now };
  const second = { jobId: "second", sourcePageUrl, urlPath: "https://site.example/720.m3u8", savedAt: now };
  const master = "https://site.example/master.m3u8";
  const variant = `${second.urlPath}?signature=fresh`;

  assert.equal(findRedownloadTarget([first, second], sourcePageUrl, [master, variant], now), second);
  assert.equal(findRedownloadTarget([first, second], sourcePageUrl, [master], now), null);
  assert.equal(findRedownloadTarget([first, second], sourcePageUrl, [first.urlPath, variant], now), null);
  assert.equal(findRedownloadTarget([first, second], sourcePageUrl, ["invalid URL"], now), null);
  assert.equal(findRedownloadTarget([first], sourcePageUrl, [master], now), first);
  assert.equal(findRedownloadTarget([first], sourcePageUrl, [master], now + 24 * 60 * 60 * 1000 + 1), null);
  assert.equal(findRedownloadTarget([first], "https://site.example/other", [master], now), null);
});

test("classifyMedia detects direct URLs and manifests", () => {
  assert.deepEqual(classifyMedia("https://example.com/video.mp4"), { extension: "mp4", kind: "direct" });
  assert.deepEqual(classifyMedia("https://example.com/live/master.m3u8"), { extension: "m3u8", kind: "hls" });
  assert.deepEqual(classifyMedia("https://example.com/watch?src=https%3A%2F%2Fcdn.example.com%2Fmaster.m3u8"), { extension: "m3u8", kind: "hls" });
  assert.deepEqual(classifyMedia("https://example.com/manifest", "application/dash+xml"), { extension: "mpd", kind: "dash" });
  assert.equal(classifyMedia("https://example.com/page.html"), null);
});

test("normalizeMediaItem keeps a validated type for extensionless signed media URLs", () => {
  const item = normalizeMediaItem({
    url: "https://example.com/media/video/111086/720p?expires=123&signature=test",
    sourcePageUrl: "https://example.com/watch",
    title: "Signed video",
    extension: "mp4",
    kind: "direct"
  });
  assert.equal(item.extension, "mp4");
  assert.equal(item.kind, "direct");
  assert.equal(item.quality, "720p");
});

test("normalizeMediaItem and addUniqueMedia keep finite frame rates", () => {
  const media = { url: "https://site.example/clip.mp4" };
  assert.equal(normalizeMediaItem({ ...media, fps: 29.97 }).fps, 29.97);
  for (const fps of [undefined, "30", Infinity, NaN]) {
    assert.equal(normalizeMediaItem({ ...media, fps }).fps, null);
  }
  const first = addUniqueMedia([], [{ ...media, fps: 29.97 }]);
  assert.equal(addUniqueMedia(first, [media])[0].fps, 29.97);
  assert.equal(addUniqueMedia(first, [{ ...media, fps: 60 }])[0].fps, 60);
});

test("fpsLabel rounds positive frame rates and omits unknown values", () => {
  assert.equal(fpsLabel(59.94), "60fps");
  assert.equal(fpsLabel("29.97"), "30fps");
  for (const fps of [undefined, null, 0, -1, "invalid"]) {
    assert.equal(fpsLabel(fps), "");
  }
});

test("sanitizeFilename strips invalid path characters and adds extension", () => {
  assert.equal(sanitizeFilename('bad:/name*"test"', "mp4"), "bad name test.mp4");
  assert.equal(sanitizeFilename("clip.webm", ".webm"), "clip.webm");
  assert.equal(sanitizeFilename("", "mp4"), "video.mp4");
});

test("addUniqueMedia preserves enriched variants and sizes on re-detection", () => {
  const first = addUniqueMedia([], [{
    url: "https://cdn.example.com/master.m3u8",
    sourcePageUrl: "https://site.example",
    title: "Stream",
    extension: "m3u8",
    kind: "hls",
    variants: [{ url: "https://cdn.example.com/720p.m3u8", quality: "720p" }],
    estimatedSize: 5000000,
    durationSeconds: 100,
    quality: "720p"
  }]);
  const second = addUniqueMedia(first, [{
    url: "https://cdn.example.com/master.m3u8",
    sourcePageUrl: "https://site.example",
    title: "video",
    extension: "m3u8",
    kind: "hls"
  }]);

  assert.equal(second.length, 1);
  assert.equal(second[0].quality, "720p");
  assert.equal(second[0].estimatedSize, 5000000);
  assert.equal(second[0].durationSeconds, 100);
  assert.equal(second[0].variants.length, 1);
});

test("sanitizeFilename avoids Windows reserved device names", () => {
  assert.equal(sanitizeFilename("CON", "mp4"), "_CON.mp4");
  assert.equal(sanitizeFilename("nul", "mp4"), "_nul.mp4");
  assert.equal(sanitizeFilename("COM1", "mp4"), "_COM1.mp4");
  assert.equal(sanitizeFilename("CON.video", "mp4"), "_CON.video.mp4");
});

test("addUniqueMedia deduplicates by page and URL", () => {
  const first = addUniqueMedia([], [
    { url: "https://cdn.example.com/a.mp4", sourcePageUrl: "https://site.example", title: "A" }
  ]);
  const second = addUniqueMedia(first, [
    { url: "https://cdn.example.com/a.mp4", sourcePageUrl: "https://site.example", title: "A updated" }
  ]);
  assert.equal(second.length, 1);
  assert.equal(second[0].title, "A updated");
});

test("addUniqueMedia keeps network source when the same URL is redetected by DOM", () => {
  const networkFirst = addUniqueMedia([], [{
    url: "https://cdn.example.com/video.mp4",
    sourcePageUrl: "https://site.example",
    title: "Video",
    extension: "mp4",
    kind: "direct",
    source: "network"
  }]);
  const afterDom = addUniqueMedia(networkFirst, [{
    url: "https://cdn.example.com/video.mp4",
    sourcePageUrl: "https://site.example",
    title: "Video",
    extension: "mp4",
    kind: "direct",
    source: "dom"
  }]);
  assert.equal(afterDom[0].source, "network");

  const domFirst = addUniqueMedia([], [{
    url: "https://cdn.example.com/video.mp4",
    sourcePageUrl: "https://site.example",
    title: "Video",
    extension: "mp4",
    kind: "direct",
    source: "dom"
  }]);
  const afterNetwork = addUniqueMedia(domFirst, [{
    url: "https://cdn.example.com/video.mp4",
    sourcePageUrl: "https://site.example",
    title: "Video",
    extension: "mp4",
    kind: "direct",
    source: "network"
  }]);
  assert.equal(afterNetwork[0].source, "network");
});

test("addUniqueMedia keeps different direct URLs even when title/size match", () => {
  const items = addUniqueMedia([], [
    { url: "https://cdn.example.com/a.mp4", sourcePageUrl: "https://site.example", title: "Same", extension: "mp4", kind: "direct", quality: "360p", size: null },
    { url: "https://cdn.example.com/b.mp4", sourcePageUrl: "https://site.example", title: "Same", extension: "mp4", kind: "direct", quality: "720p", size: null },
    { url: "https://cdn.example.com/c.mp4", sourcePageUrl: "https://site.example", title: "Same", extension: "mp4", kind: "direct", size: 12345 },
    { url: "https://cdn.example.com/d.mp4", sourcePageUrl: "https://site.example", title: "Same", extension: "mp4", kind: "direct", size: 12345 },
    { url: "https://cdn.example.com/a.mp4", sourcePageUrl: "https://site.example", title: "Same", extension: "mp4", kind: "direct" }
  ]);
  assert.equal(items.length, 4);
  assert.deepEqual(items.map((item) => item.url).sort(), [
    "https://cdn.example.com/a.mp4",
    "https://cdn.example.com/b.mp4",
    "https://cdn.example.com/c.mp4",
    "https://cdn.example.com/d.mp4"
  ]);
});

test("parseHlsManifest extracts variants and DRM state", () => {
  const parsed = parseHlsManifest(
    [
      "#EXTM3U",
      "#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360",
      "low/index.m3u8",
      "#EXT-X-STREAM-INF:BANDWIDTH=1400000,RESOLUTION=1280x720",
      "mid/index.m3u8",
      "#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1920x1080",
      "https://cdn.example.com/high/index.m3u8"
    ].join("\n"),
    "https://cdn.example.com/master.m3u8"
  );
  assert.equal(parsed.hasDrm, false);
  assert.equal(parsed.variants.length, 3);
  assert.equal(parsed.variants[0].url, "https://cdn.example.com/low/index.m3u8");
  assert.equal(parsed.variants[0].quality, "360p");
  assert.equal(parsed.variants[1].quality, "720p");
  assert.equal(parsed.variants[2].quality, "1080p");
});

test("parseHlsManifest reads valid variant frame rates", () => {
  const parsed = parseHlsManifest([
    "#EXTM3U",
    "#EXT-X-STREAM-INF:BANDWIDTH=2500000,FRAME-RATE=59.940",
    "high.m3u8",
    "#EXT-X-STREAM-INF:BANDWIDTH=1400000",
    "mid.m3u8",
    "#EXT-X-STREAM-INF:BANDWIDTH=800000,FRAME-RATE=invalid",
    "low.m3u8"
  ].join("\n"), "https://site.example/master.m3u8");
  assert.deepEqual(parsed.variants.map((variant) => variant.fps), [59.94, null, null]);
});

test("parseHlsManifest reads media playlist duration for estimates", () => {
  const parsed = parseHlsManifest("#EXTM3U\n#EXTINF:4.0,\nseg0.ts\n#EXTINF:6.5,\nseg1.ts");
  assert.equal(parsed.durationSeconds, 10.5);
  assert.equal(estimateBytes(parsed.durationSeconds, 800000), 1050000);
});

test("fallbackBandwidthForQuality gives usable HLS estimates", () => {
  assert.equal(fallbackBandwidthForQuality("720p"), 2800000);
  assert.equal(fallbackBandwidthForQuality("1080p"), 5000000);
  assert.equal(fallbackBandwidthForQuality("unknown"), null);
});

test("parseHlsManifest marks DRM-style encrypted streams as protected", () => {
  const parsed = parseHlsManifest("#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI=\"skd://key\"\nsegment.ts");
  assert.equal(parsed.hasDrm, true);
});

test("parseHlsManifest keeps DRM state when later keys are plain AES-128", () => {
  const parsed = parseHlsManifest([
    "#EXTM3U",
    "#EXT-X-KEY:METHOD=SAMPLE-AES,URI=\"skd://key\"",
    "#EXTINF:4.0,",
    "segment0.ts",
    "#EXT-X-KEY:METHOD=AES-128,URI=\"key.bin\"",
    "#EXTINF:4.0,",
    "segment1.ts"
  ].join("\n"));
  assert.equal(parsed.hasDrm, true);
});

test("parseHlsManifest allows accessible AES-128 HLS keys", () => {
  const parsed = parseHlsManifest("#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"key.key\"\n#EXTINF:4.0,\nsegment.ts");
  assert.equal(parsed.hasDrm, false);
});

test("parseDashManifest extracts representations and DRM state", () => {
  const parsed = parseDashManifest(
    '<MPD><Period><AdaptationSet><ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"/><Representation bandwidth="1200000" width="1280" height="720"/></AdaptationSet></Period></MPD>',
    "https://cdn.example.com/stream.mpd"
  );
  assert.equal(parsed.hasDrm, true);
  assert.deepEqual(parsed.variants[0], {
    url: "https://cdn.example.com/stream.mpd",
    quality: "720p",
    bandwidth: 1200000,
    fps: null
  });
});

test("mergeSettings keeps defaults and applies local overrides", () => {
  const defaults = mergeSettings();
  assert.equal(defaults.minSizeBytes, 1024 * 1024);

  const settings = mergeSettings({ minSizeBytes: 2048 });
  assert.equal(settings.minSizeBytes, 2048);
  assert.equal(settings.showUnsupported, true);
});

test("inferQualityLabel reads common HLS quality URL patterns", () => {
  assert.equal(inferQualityLabel("https://cdn.example.com/hls/1080p/index.m3u8"), "1080p");
  assert.equal(inferQualityLabel("https://cdn.example.com/video/1280x720/playlist.m3u8"), "720p");
  assert.equal(inferQualityLabel("https://cdn.example.com/stream_360/index.m3u8"), "360p");
  assert.equal(inferQualityLabel("https://cdn.example.com/hls/180p/video.m3u8"), "180p");
  assert.equal(inferQualityLabel("https://cdn.example.com/master.m3u8"), "");
});

test("inferQualityLabel and normalizeMediaItem tolerate malformed percent encoding", () => {
  assert.equal(inferQualityLabel("https://cdn.example.com/a%zz/video.m3u8"), "");
  const item = normalizeMediaItem({ url: "https://cdn.example.com/a%zz/video", contentType: "video/mp4" });
  assert.equal(item.kind, "direct");
  assert.equal(item.extension, "mp4");
  assert.equal(item.quality, "");
});

test("jobProgressFraction prefers segments, then media time, then bytes", () => {
  assert.equal(jobProgressFraction({ status: "running", receivedSegments: 25, totalSegments: 100, downloadedBytes: 1, totalBytes: 2 }), 0.25);
  assert.equal(jobProgressFraction({ status: "running", downloadedSeconds: 30, durationSeconds: 120, downloadedBytes: 9, totalBytes: 10 }), 0.25);
  assert.equal(jobProgressFraction({ status: "running", downloadedBytes: 50, totalBytes: 200 }), 0.25);
});

test("jobProgressFraction caps running jobs below 100% and returns null when unknown", () => {
  // Estimated totals can undershoot; a running job must not look finished.
  assert.equal(jobProgressFraction({ status: "running", downloadedBytes: 300, totalBytes: 200 }), 0.99);
  assert.equal(jobProgressFraction({ status: "completed", downloadedBytes: 300, totalBytes: 200 }), 1);
  assert.equal(jobProgressFraction({ status: "running", downloadedBytes: -5, totalBytes: 200 }), 0);
  assert.equal(jobProgressFraction({ status: "running", downloadedBytes: 100 }), null);
  assert.equal(jobProgressFraction({ status: "queued" }), null);
  assert.equal(jobProgressFraction(), null);
});

test("sortMediaByQuality puts the sharpest first, then the largest", () => {
  const items = [
    { id: "unknown", quality: "", size: 900 },
    { id: "720-small", quality: "720p", size: 100 },
    { id: "1080-est", quality: "1080p", estimatedSize: 300 },
    { id: "720-big", quality: "720p", size: 500 },
    { id: "master", quality: "", variants: [{ quality: "360p" }, { quality: "1080p", estimatedSize: 800 }] },
    { id: "nothing" }
  ];
  assert.deepEqual(sortMediaByQuality(items).map((item) => item.id), [
    "master", "1080-est", "720-big", "720-small", "unknown", "nothing"
  ]);
});

test("ffmpegCommand quotes every value and leaves out a missing Referer", () => {
  assert.equal(
    ffmpegCommand("https://cdn.example/v/index.m3u8?t=1&s=2", "https://site.example/watch?v=1", "My \"Clip\".mp4"),
    'ffmpeg -referer "https://site.example/watch?v=1" -i "https://cdn.example/v/index.m3u8?t=1&s=2" -c copy "My \\"Clip\\".mp4"'
  );
  assert.equal(ffmpegCommand("https://cdn.example/a.mpd", "", "a.mp4"), 'ffmpeg -i "https://cdn.example/a.mpd" -c copy "a.mp4"');
});

test("highlightRanges finds every word, ignoring case, and merges overlaps", () => {
  assert.deepEqual(highlightRanges("ABCD-484 旅行记.mp4", ["abcd", "旅行"]), [[0, 4], [9, 11]]);
  assert.deepEqual(highlightRanges("CAWB-040 cawb", ["cawb"]), [[0, 4], [9, 13]], "every occurrence");
  assert.deepEqual(highlightRanges("Holiday Trip", ["holi", "liday"]), [[0, 7]], "overlaps merge");
  assert.deepEqual(highlightRanges("abc", ["x", ""]), []);
});

test("siteKey groups a site's hosts like the helper's site filter", () => {
  assert.equal(siteKey("https://www.bilibili.com/video/BV1xx411c7mD/?p=2"), "bilibili.com");
  assert.equal(siteKey("https://www53.site.example/watch"), "site.example");
  assert.equal(siteKey("https://m.bilibili.com/video/x"), "m.bilibili.com");
  assert.equal(siteKey("chrome://extensions"), "");
  assert.equal(siteKey("not a url"), "");
});
