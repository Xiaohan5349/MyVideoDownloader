export const MESSAGE = Object.freeze({
  MEDIA_ADD_DETECTED: "media:addDetected",
  MEDIA_GET_FOR_TAB: "media:getForTab",
  MEDIA_ENRICH: "media:enrich",
  DOWNLOADS_START: "downloads:start",
  DOWNLOADS_JOB_GET: "downloads:jobGet",
  DOWNLOADS_JOB_SHOW: "downloads:jobShow",
  DOWNLOADS_JOB_DELETE: "downloads:jobDelete",
  DOWNLOADS_JOB_FORGET: "downloads:jobForget",
  DOWNLOADS_JOB_CANCEL: "downloads:jobCancel",
  DOWNLOADS_JOB_RESUME: "downloads:jobResume",
  DOWNLOADS_JOBS_RESUME_ALL: "downloads:jobsResumeAll",
  DOWNLOADS_JOBS_REDOWNLOAD: "downloads:jobsRedownload",
  REDOWNLOAD_OPEN_PAGES: "downloads:redownloadOpenPages",
  DOWNLOADS_JOBS_CLEAR_MISSING: "downloads:jobClearMissing",
  HELPER_STATUS_GET: "helper:statusGet",
  HELPER_SETTINGS_UPDATE: "helper:settingsUpdate",
  HELPER_FOLDER_PICK: "helper:folderPick",
  STREAM_VARIANTS_GET: "streams:getVariants",
  BILIBILI_INFO_GET: "bilibili:infoGet",
  BILIBILI_DOWNLOAD: "bilibili:download",
  SETTINGS_GET: "settings:get",
  SETTINGS_UPDATE: "settings:update"
});

export const REDOWNLOAD_TARGETS_KEY = "redownloadTargets";
export const REDOWNLOAD_TARGET_TTL_MS = 24 * 60 * 60 * 1000;
export const REDOWNLOAD_PAGE_LIMIT = 5;

export function canRedownload(job) {
  return job?.status === "missing" && (job.inputMode === "direct" || job.inputMode === "browser");
}

export function redownloadOutput(job) {
  const path = job.outputPath || "";
  const separator = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  const basename = path.slice(separator + 1);
  const dot = basename.lastIndexOf(".");
  // Keep the separator for a POSIX root or a Windows drive root.
  const root = separator === 0 || (separator === 2 && path[1] === ":");
  return {
    filename: dot > 0 ? basename.slice(0, dot) : basename,
    downloadDir: job.downloadDir || path.slice(0, root ? separator + 1 : Math.max(0, separator)),
    extension: dot > 0 ? basename.slice(dot + 1) : ""
  };
}

export function urlPath(value) {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

export function findRedownloadTarget(targets, pageUrl, mediaUrls, now = Date.now()) {
  if (!pageUrl) return null;
  const candidates = targets.filter((target) => target.sourcePageUrl === pageUrl &&
    now - target.savedAt < REDOWNLOAD_TARGET_TTL_MS);
  if (candidates.length === 1) return candidates[0];

  const paths = new Set(mediaUrls.map(urlPath).filter(Boolean));
  const matching = candidates.filter((target) => paths.has(target.urlPath));
  return matching.length === 1 ? matching[0] : null;
}

export const DEFAULT_SETTINGS = Object.freeze({
  minSizeBytes: 1024 * 1024,
  showUnsupported: true,
  filenameTemplate: "{title}",
  // Connections per Bilibili job (up to two jobs run at once).
  bilibiliConnections: 4,
  // siteKey -> folder the download dialog starts in for that site.
  siteDownloadDirs: {}
});

// A page's site: its host without "www."/"www53.", so mirrors share one
// entry (the helper's jobSite does the same). "" for non-web pages.
export function siteKey(pageUrl = "") {
  try {
    const url = new URL(pageUrl);
    return /^https?:$/.test(url.protocol) ? url.hostname.toLowerCase().replace(/^www\d*\./, "") : "";
  } catch {
    return "";
  }
}

export const DIRECT_EXTENSIONS = new Set([
  "mp4",
  "webm",
  "mov",
  "m4v",
  "mkv",
  "avi",
  "flv",
  "wmv",
  "mpg",
  "mpeg",
  "3gp",
  "m2ts",
  "mts",
  "ts",
  "mp3",
  "m4a",
  "aac",
  "flac",
  "ogg",
  "wav"
]);

export const MANIFEST_EXTENSIONS = new Set(["m3u8", "mpd"]);

// Segment files: HLS/DASH fragments that should NOT show as standalone media.
// These are downloaded as part of a stream, not useful individually.
export const SEGMENT_EXTENSIONS = new Set([
  "m4s",  // DASH segment
  "jpeg", // obfuscated HLS segment (used by some CDNs)
  "jpg",
  "png",
  "gif",
  "webp",
  "mp2t"
]);

export function isSegmentFile(url = "", contentType = "") {
  const contentExtension = detectExtension("", contentType);
  if (contentExtension && DIRECT_EXTENSIONS.has(contentExtension)) return false;
  try {
    const path = new URL(url).pathname.toLowerCase();
    // Image/segment extensions used as obfuscated video segments
    if (/\.(m4s|jpeg|jpg|png|gif|webp|mp2t|vtt)(?:[?#]|$)/.test(path)) return true;
    // Numbered .ts segments (e.g. /602930.ts)
    if (/\/\d+\.ts(?:[?#]|$)/.test(path)) return true;
    // Named .ts segments (e.g. /seg-000001.ts, /segment_42.ts)
    if (/\/seg(?:ment)?[-_]?\d+\.ts(?:[?#]|$)/i.test(path)) return true;
    // Hex-named .ts segments (e.g. /98639578bfa59372.ts)
    if (/\/[0-9a-f]{8,}\.ts(?:[?#]|$)/i.test(path)) return true;
    // Non-video .ts files (e.g. /thumbvtt.ts)
    if (/\/(?:thumb|subtitle|caption|vtt|key|init)\.ts/i.test(path)) return true;
  } catch {}
  const ext = detectExtension(url, contentType);
  return ext ? SEGMENT_EXTENSIONS.has(ext) : false;
}

const MIME_TYPES = [
  ["application/vnd.apple.mpegurl", "m3u8"],
  ["application/x-mpegurl", "m3u8"],
  ["audio/mpegurl", "m3u8"],
  ["application/dash+xml", "mpd"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
  ["video/quicktime", "mov"],
  ["video/x-matroska", "mkv"],
  ["audio/mpeg", "mp3"],
  ["audio/mp4", "m4a"],
  ["audio/aac", "aac"],
  ["audio/flac", "flac"],
  ["audio/ogg", "ogg"],
  ["audio/wav", "wav"]
];

export function detectExtension(url = "", contentType = "") {
  const cleanContentType = contentType.toLowerCase().split(";")[0].trim();
  for (const [mime, extension] of MIME_TYPES) {
    if (cleanContentType === mime) return extension;
  }

  try {
    const parsed = new URL(url);
    const match = parsed.pathname.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
    if (match?.[1]) return match[1];
    const decoded = decodeURIComponent(parsed.href).toLowerCase();
    const embeddedMatch = decoded.match(/\.(m3u8|mpd|mp4|webm|mov|m4v)(?:[?#&]|$)/);
    if (embeddedMatch?.[1]) return embeddedMatch[1];
  } catch {
    const match = String(url).toLowerCase().split("?")[0].match(/\.([a-z0-9]{2,5})$/);
    if (match?.[1]) return match[1];
  }

  return null;
}

export function classifyMedia(url = "", contentType = "") {
  const extension = detectExtension(url, contentType);
  if (!extension) return null;
  if (extension === "m3u8") return { extension, kind: "hls" };
  if (extension === "mpd") return { extension, kind: "dash" };
  if (DIRECT_EXTENSIONS.has(extension)) return { extension, kind: "direct" };
  return null;
}

// The popup's "Copy ffmpeg command": stream copy into fileName, with the
// page as Referer when there is one.
export function ffmpegCommand(url, referer, fileName) {
  const quote = (value) => `"${String(value).replace(/"/g, '\\"')}"`;
  return ["ffmpeg", referer ? `-referer ${quote(referer)}` : "", `-i ${quote(url)}`, "-c copy", quote(fileName)]
    .filter(Boolean).join(" ");
}

// Search highlighting: the [start, end) spans of text that contain any of
// words (already lowercase), in order, with overlapping spans merged.
export function highlightRanges(text, words) {
  const lower = String(text).toLowerCase();
  const ranges = [];
  for (const word of words) {
    if (!word) continue;
    for (let at = lower.indexOf(word); at >= 0; at = lower.indexOf(word, at + word.length)) {
      ranges.push([at, at + word.length]);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

export function sanitizeFilename(name = "video", extension = "") {
  let base = String(name || "video")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "video";
  // Windows reserved device names are invalid even with an extension (e.g. CON.mp4).
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base = `_${base}`;
  const cleanExtension = String(extension || "").replace(/^\./, "").toLowerCase();
  return cleanExtension && !base.toLowerCase().endsWith(`.${cleanExtension}`)
    ? `${base}.${cleanExtension}`
    : base;
}

export function makeMediaId(url, sourcePageUrl = "") {
  return `${sourcePageUrl || "unknown"}::${url}`;
}

export function mergeSettings(raw = {}) {
  return {
    ...DEFAULT_SETTINGS,
    ...Object.fromEntries(
      Object.entries(raw).filter(([, value]) => value !== undefined && value !== null)
    )
  };
}

export function normalizeMediaItem(input, fallback = {}) {
  if (!input?.url || typeof input.url !== "string") return null;
  const declaredExtension = String(input.extension || "").replace(/^\./, "").toLowerCase();
  const classified = classifyMedia(input.url, input.contentType || "") ||
    (declaredExtension ? classifyMedia(`https://media.invalid/file.${declaredExtension}`) : null);
  if (!classified) return null;
  const sourcePageUrl = input.sourcePageUrl || fallback.sourcePageUrl || "";
  const title = input.title || fallback.title || "video";
  const extension = declaredExtension || classified.extension;

  return {
    id: input.id || makeMediaId(input.url, sourcePageUrl),
    url: input.url,
    sourcePageUrl,
    pageUrl: typeof input.pageUrl === "string" ? input.pageUrl : "",
    source: typeof input.source === "string" ? input.source : "dom",
    title,
    extension,
    kind: input.kind || classified.kind,
    frameId: Number.isInteger(input.frameId) && input.frameId >= 0 ? input.frameId : null,
    tabId: Number.isInteger(input.tabId) && input.tabId >= 0 ? input.tabId : null,
    quality: input.quality || inferQualityLabel(input.url) || "",
    fps: Number.isFinite(input.fps) ? input.fps : null,
    size: Number.isFinite(input.size) ? input.size : null,
    estimatedSize: Number.isFinite(input.estimatedSize) ? input.estimatedSize : null,
    sizeSource: input.sizeSource || "",
    durationSeconds: Number.isFinite(input.durationSeconds) ? input.durationSeconds : null,
    bandwidth: Number.isFinite(input.bandwidth) ? input.bandwidth : null,
    headers: Array.isArray(input.headers) ? input.headers : [],
    variants: Array.isArray(input.variants) ? input.variants : [],
    detectedAt: input.detectedAt || Date.now(),
    isProtected: Boolean(input.isProtected),
    unsupportedReason: input.unsupportedReason || ""
  };
}

export function addUniqueMedia(existing = [], additions = []) {
  const byId = new Map(existing.map((item) => [item.id || makeMediaId(item.url, item.sourcePageUrl), item]));
  for (const addition of additions) {
    const item = normalizeMediaItem(addition);
    if (!item) continue;
    const previous = byId.get(item.id);
    byId.set(item.id, previous ? mergeMediaItems(previous, item) : item);
  }
  return Array.from(byId.values()).sort((a, b) => b.detectedAt - a.detectedAt);
}

const SOURCE_PRIORITY = { network: 3, main: 2, dom: 1 };

function mergeMediaItems(previous, incoming) {
  const previousPriority = SOURCE_PRIORITY[previous.source] || 1;
  const incomingPriority = SOURCE_PRIORITY[incoming.source] || 1;
  return {
    ...previous,
    ...incoming,
    url: incoming.url || previous.url,
    source: incomingPriority >= previousPriority ? incoming.source : previous.source,
    sourcePageUrl: incoming.sourcePageUrl || previous.sourcePageUrl,
    pageUrl: incoming.pageUrl || previous.pageUrl || "",
    title: incoming.title && incoming.title !== "video" ? incoming.title : previous.title || incoming.title,
    extension: incoming.extension || previous.extension,
    kind: incoming.kind || previous.kind,
    frameId: incoming.frameId ?? previous.frameId,
    tabId: incoming.tabId ?? previous.tabId,
    quality: incoming.quality || previous.quality || "",
    fps: incoming.fps ?? previous.fps,
    size: incoming.size ?? previous.size ?? null,
    estimatedSize: incoming.estimatedSize || previous.estimatedSize || null,
    sizeSource: incoming.sizeSource || previous.sizeSource || "",
    durationSeconds: incoming.durationSeconds ?? previous.durationSeconds,
    bandwidth: incoming.bandwidth ?? previous.bandwidth,
    headers: incoming.headers?.length ? incoming.headers : previous.headers || [],
    variants: incoming.variants?.length ? incoming.variants : previous.variants || [],
    isProtected: Boolean(previous.isProtected || incoming.isProtected),
    unsupportedReason: incoming.isProtected ? incoming.unsupportedReason : previous.unsupportedReason || "",
    detectedAt: incoming.detectedAt || Date.now()
  };
}

export function parseHlsManifest(text = "", manifestUrl = "") {
  const lines = String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const variants = [];
  let pendingVariant = null;
  let hasDrm = false;

  for (const line of lines) {
    if (line.startsWith("#EXT-X-KEY")) {
      hasDrm = hasDrm || isProtectedHlsKey(line);
      continue;
    }
    if (line.startsWith("#EXT-X-STREAM-INF")) {
      const frameRate = readAttribute(line, "FRAME-RATE");
      const fps = /^[\d.]+$/.test(frameRate) ? Number(frameRate) : 0;
      pendingVariant = {
        bandwidth: readAttribute(line, "BANDWIDTH"),
        resolution: readAttribute(line, "RESOLUTION"),
        fps: Number.isFinite(fps) && fps > 0 ? Number(fps.toFixed(2)) : null
      };
      continue;
    }
    if (!line.startsWith("#") && pendingVariant) {
      variants.push({
        url: resolveUrl(line, manifestUrl),
        quality: qualityLabel(pendingVariant.resolution, pendingVariant.bandwidth),
        bandwidth: pendingVariant.bandwidth ? Number(pendingVariant.bandwidth) : null,
        fps: pendingVariant.fps,
        estimatedSize: null,
        durationSeconds: null
      });
      pendingVariant = null;
    }
  }

  const durationSeconds = parseHlsDurationSeconds(lines);
  return { hasDrm, variants, durationSeconds };
}

export function safeDecodeURIComponent(value = "") {
  try {
    return decodeURIComponent(value);
  } catch {
    return String(value);
  }
}

export function inferQualityLabel(value = "") {
  const text = safeDecodeURIComponent(String(value)).toLowerCase();
  const direct = text.match(/(?:^|[^0-9])((?:2160|1440|1080|720|576|540|480|360|240|180|144))p(?:[^0-9]|$)/);
  if (direct?.[1]) return `${direct[1]}p`;

  const resolution = text.match(/(?:^|[^0-9])(\d{3,5})x((?:2160|1440|1080|720|576|540|480|360|240|180|144))(?:[^0-9]|$)/);
  if (resolution?.[2]) return `${resolution[2]}p`;

  const folder = text.match(/(?:\/|_|-)((?:2160|1440|1080|720|576|540|480|360|240|180|144))(?:\/|_|-|$)/);
  if (folder?.[1]) return `${folder[1]}p`;

  return "";
}

// Video qualities only (audio tracks are paired automatically), best first.
export { listDashVariants as parseDashManifest } from "./dash-browser.js";

export function fpsLabel(fps) {
  return Number(fps) > 0 ? `${Math.round(fps)}fps` : "";
}

function readAttribute(line, key) {
  const match = line.match(new RegExp(`${key}=([^,]+)`, "i"));
  return match?.[1]?.replace(/^"|"$/g, "") || "";
}

function isProtectedHlsKey(line) {
  return /METHOD=SAMPLE-AES/i.test(line) ||
    /KEYFORMAT=/i.test(line) ||
    /URI=["']?skd:\/\//i.test(line);
}

function bitrateLabel(value) {
  const bitrate = Number(value);
  return Number.isFinite(bitrate) && bitrate > 0 ? `${Math.round(bitrate / 1000)} kbps` : "";
}

function qualityLabel(resolution, bandwidth) {
  const match = String(resolution || "").match(/(\d{2,5})x(\d{2,5})/i);
  if (match?.[2]) return `${match[2]}p`;
  return bitrateLabel(bandwidth);
}

// Popup order: sharpest first, then largest. A stream counts as its best
// variant; items with no known quality or size go last.
export function sortMediaByQuality(items = []) {
  const rank = (item) => {
    const options = [item, ...(item.variants || [])];
    return {
      height: Math.max(0, ...options.map((option) => Number(String(option.quality || "").match(/(\d+)p/)?.[1]) || 0)),
      bytes: Math.max(0, ...options.map((option) => option.size || option.estimatedSize || 0))
    };
  };
  return items
    .map((item) => ({ item, ...rank(item) }))
    .sort((a, b) => b.height - a.height || b.bytes - a.bytes)
    .map((entry) => entry.item);
}

export function estimateBytes(durationSeconds, bandwidth) {
  const duration = Number(durationSeconds);
  const bitrate = Number(bandwidth);
  return Number.isFinite(duration) && duration > 0 && Number.isFinite(bitrate) && bitrate > 0
    ? Math.round((duration * bitrate) / 8)
    : null;
}

export function fallbackBandwidthForQuality(quality = "") {
  const height = Number(String(quality).match(/(\d+)p/)?.[1]);
  if (!Number.isFinite(height)) return null;
  if (height >= 2160) return 16_000_000;
  if (height >= 1440) return 8_000_000;
  if (height >= 1080) return 5_000_000;
  if (height >= 720) return 2_800_000;
  if (height >= 480) return 1_400_000;
  if (height >= 360) return 800_000;
  return 450_000;
}

function parseHlsDurationSeconds(lines) {
  const total = lines
    .filter((line) => line.startsWith("#EXTINF"))
    .map((line) => Number(line.match(/^#EXTINF:([\d.]+)/i)?.[1]))
    .reduce((sum, duration) => Number.isFinite(duration) ? sum + duration : sum, 0);
  return total > 0 ? total : null;
}

function resolveUrl(url, baseUrl) {
  try {
    return new URL(url, baseUrl).href;
  } catch {
    return url;
  }
}

// Fraction (0..1) of a helper job that is done, for progress bars. Prefers the
// most precise signal the helper reports: browser segment counts, then ffmpeg
// media time, then bytes. Returns null when progress is unknown. Estimated
// totals can undershoot, so a running job is capped just below 100%.
export function jobProgressFraction(job = {}) {
  let fraction = null;
  if (Number(job.totalSegments) > 0) {
    fraction = Number(job.receivedSegments || 0) / Number(job.totalSegments);
  } else if (Number(job.durationSeconds) > 0 && Number.isFinite(Number(job.downloadedSeconds))) {
    fraction = Number(job.downloadedSeconds) / Number(job.durationSeconds);
  } else if (Number(job.totalBytes) > 0 && Number.isFinite(Number(job.downloadedBytes))) {
    fraction = Number(job.downloadedBytes) / Number(job.totalBytes);
  }
  if (fraction === null || !Number.isFinite(fraction)) return null;
  const cap = job.status === "completed" ? 1 : 0.99;
  return Math.min(cap, Math.max(0, fraction));
}

// --- Download quality grade (Q1-Q5) from the helper's ffprobe facts ---

// Bitrate a video of this short side needs to look sharp in H.264.
const REFERENCE_BITRATES = [[2160, 16e6], [1440, 8e6], [1080, 5e6], [720, 2.8e6], [480, 1.4e6], [360, 0.8e6]];
// Newer codecs look as sharp with less data.
const EFFICIENT_CODECS = new Set(["hevc", "h265", "av1", "vp9"]);

// media: { width, height, codec, bitrate } as stored in job.media.
// Returns { grade: 0-5 (0 = no facts), tier: "1080p", lowBitrate }.
export function qualityGrade(media) {
  const width = Number(media?.width);
  const height = Number(media?.height);
  if (!(width > 0 && height > 0)) return { grade: 0, tier: "", lowBitrate: false };
  const side = Math.min(width, height);
  const base = side >= 2160 ? 5 : side >= 1080 ? 4 : side >= 720 ? 3 : side >= 540 ? 2 : 1;
  const tier = side >= 2160 ? "4K" : `${side}p`;
  const bitrate = Number(media.bitrate);
  if (!(bitrate > 0)) return { grade: base, tier, lowBitrate: false };
  const reference = (REFERENCE_BITRATES.find(([minSide]) => side >= minSide) || REFERENCE_BITRATES.at(-1))[1];
  const ratio = bitrate * (EFFICIENT_CODECS.has(String(media.codec).toLowerCase()) ? 1.5 : 1) / reference;
  const penalty = ratio < 0.35 ? 2 : ratio < 0.6 ? 1 : 0;
  return { grade: Math.max(1, base - penalty), tier, lowBitrate: penalty > 0 };
}

// --- Job list rows: one row per job, or per Bilibili video with several parts ---

export const DEFAULT_JOB_SORT = { key: "date", dir: "desc" };

// Rows keep the jobs' order of first appearance.
export function jobRows(jobs = []) {
  const byVideo = new Map();
  for (const job of jobs) {
    const bvid = job.inputMode === "bilibili" ? job.bilibili?.bvid : "";
    if (bvid) byVideo.set(bvid, [...(byVideo.get(bvid) || []), job]);
  }
  const rows = [];
  const placed = new Set();
  for (const job of jobs) {
    const bvid = job.inputMode === "bilibili" ? job.bilibili?.bvid : "";
    const parts = bvid ? byVideo.get(bvid) : null;
    if (parts?.length > 1) {
      if (placed.has(bvid)) continue;
      placed.add(bvid);
      rows.push(makeRow(`bv:${bvid}`, [...parts].sort((a, b) => Number(a.bilibili.p) - Number(b.bilibili.p))));
    } else {
      rows.push(makeRow(job.id, [job]));
    }
  }
  return rows;
}

function makeRow(key, jobs) {
  const graded = jobs
    .map((job) => ({ job, ...qualityGrade(job.status === "completed" ? job.media : null) }))
    .filter((entry) => entry.grade > 0);
  const worst = graded.reduce((low, entry) => (!low || entry.grade < low.grade ? entry : low), null);
  return {
    key,
    jobs,
    startedAt: jobs.reduce((latest, job) => ((job.startedAt || "") > latest ? job.startedAt : latest), ""),
    bytes: jobs.reduce((sum, job) => sum + (Number(job.downloadedBytes) || 0), 0),
    grade: worst?.grade || 0,
    bitrate: Number(worst?.job.media.bitrate) || 0,
    blurryCount: graded.filter((entry) => entry.grade <= 2 || entry.lowBitrate).length
  };
}

// A job's start time as "11-06 09:05" in the local time zone; "2025-01-31"
// for an earlier year. Language-neutral, like the sizes next to it.
export function jobDateLabel(iso, now = new Date()) {
  const date = new Date(iso || NaN);
  if (Number.isNaN(date.getTime())) return "";
  const two = (n) => String(n).padStart(2, "0");
  const day = `${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return date.getFullYear() === now.getFullYear()
    ? `${day} ${two(date.getHours())}:${two(date.getMinutes())}`
    : `${date.getFullYear()}-${day}`;
}

// The newest `limit` rows.
export function recentRows(jobs, limit) {
  return jobRows(jobs).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit);
}

// sort: { key: "date" | "quality" | "size" | "name", dir: "asc" | "desc" }.
// Rows without a grade stay last when sorting by quality. Ties: newest first.
export function sortRows(rows, sort = DEFAULT_JOB_SORT, titleOf = (row) => row.key) {
  const sign = sort?.dir === "asc" ? 1 : -1;
  const compare = {
    date: (a, b) => a.startedAt.localeCompare(b.startedAt),
    size: (a, b) => a.bytes - b.bytes,
    name: (a, b) => String(titleOf(a)).localeCompare(String(titleOf(b)), undefined, { numeric: true }),
    quality: (a, b) => a.grade - b.grade || a.bitrate - b.bitrate
  }[sort?.key] || ((a, b) => a.startedAt.localeCompare(b.startedAt));
  return [...rows].sort((a, b) => {
    if (sort?.key === "quality" && !a.grade !== !b.grade) return a.grade ? -1 : 1;
    return sign * compare(a, b) || b.startedAt.localeCompare(a.startedAt);
  });
}
