# Changelog

## Unreleased

### Added

- Theme setting in the popup and on the options page: follow the system (default), light or dark.

## v1.15.0 - 2026-12-11

### Added

- Re-download removed direct and HLS/DASH videos from the Helper tab, one at a time or for the current search and site filter. Downloads use their original names and folders. When a fresh link is needed, the source page opens and the download dialog fills in those details. Opening more than five pages requires confirmation.
- Media scan quality cards, single-quality media items, and finished video rows show the frame rate when available, rounded to a whole number. Quality cards show the bitrate when the frame rate is unknown and include both values in their tooltips when available.

### Changed

- Helper job rows list quality, frame rate, bitrate, size or download progress as separate cells, and show only the folder (the file name is already the title) with the date on its own line. The full path is in the folder's tooltip.

### Fixed

- The download dialog no longer closes while renaming: selecting the name with the mouse and releasing outside the dialog, or pressing Enter / Escape to confirm or cancel an input-method candidate, used to cancel or submit it.

## v1.14.0 - 2026-11-06

### Added

- Settings: connections per Bilibili download (4, 6 or 8; default 4). In tests with uncached video data, 8 connections were about a third faster than 4; already-cached data showed no gain.
- Quality grade for finished downloads: the helper reads each finished file with ffprobe (resolution, codec, bitrate; stored as `job.media`, one probe at a time, after the job shows as completed) and probes older finished jobs once on start. The Helper tab shows five cells and a word (Q5 Ultra … Q1 SD) from the resolution, lowered one or two steps when the bitrate is low for it (HEVC/AV1/VP9 count 1.5×), a grade-coloured edge, and "1080p 1920×1080 / 5.6 Mbps / 2.1 GB" under the name; a low bitrate is marked ▼. A Bilibili video's row shows its lowest part grade, how many parts are blurry, the parts' total size and the download date. Deleted files show "Unknown".
- Sort the download list by date, quality, size or name, ascending or descending; the choice is remembered. Each finished or stopped download shows its date ("11-06 09:05", or "2025-01-31" for an earlier year).

### Changed

- The Helper tab lists the 20 newest rows instead of the 20 newest jobs: a Bilibili video's parts count as one row, so a large set no longer pushes other downloads out of the list. The popup asks the helper for up to 200 jobs.

## v1.13.0 - 2026-10-30

### Added
- Bilibili videos: on a `bilibili.com/video/BV…` page the Media tab shows a Bilibili tile with the video's parts as a grid of numbered chips (the part open in the tab is ticked and outlined; the line under the grid names the part hovered or last clicked; Shift+click ticks or clears a range; Select all / Invert / Clear), a quality cap (best, ≤ 1080P, ≤ 720P, ≤ 480P) and a download button. The service worker asks Bilibili's API with the browser's own cookies, so a logged-in account gets the qualities it can watch; only H.264 video with AAC audio is chosen. Each part becomes one helper job: `POST /download` with `kind: "bilibili"` and a video and an audio track. The helper downloads both in parallel byte ranges (Referer `https://www.bilibili.com/`) and muxes them into one mp4 with ffmpeg. At most two Bilibili jobs download at a time (`BILIBILI_CONCURRENCY`); the rest wait as queued. Stop, failures and helper restarts keep the finished chunks for 24 hours; Resume asks the API again for fresh URLs of the same stream (`POST /jobs/:id/resume` with `tracks`).
- Bilibili parts of one video show as one row in the Helper tab, with the combined progress and how many parts are done, in progress or resumable; click it to see each part.
- "Resume all (n)" in the Helper tab resumes every resumable job, oldest first. A stream it cannot resume is counted as failed instead of opening its page (its own Resume button still does that). `GET /jobs` reports `stats.resumable`.
- Download folder per site: the download dialog can remember its folder for the current site ("Always save downloads from bilibili.com here"); later downloads from that site start in it. The Settings tab lists the remembered sites, each with Remove.
- Running helper downloads show their percentage next to the status, and direct files and Bilibili jobs show "downloaded / total · speed · time left" in the popup's language. The progress bar is thicker, with a gradient and a notch every 10%.

### Fixed
- Ranged downloads (direct files and Bilibili tracks) failed with `DIRECT_INCOMPLETE` after the server dropped a connection in the middle of a chunk: the retry fetched the chunk from its start again and counted those bytes twice. The retry now continues from the next missing byte.
- Bilibili jobs showed an empty progress bar for the whole download: they carried the video's duration, so progress followed ffmpeg's seconds, which only move while muxing. They now follow the downloaded bytes.
- Bilibili collections were named after the BV id instead of the video title: their metadata is larger than the old 1 MiB response limit. The limit is now 16 MiB.

## v1.12.0 - 2026-10-24

### Added
- Search box in the Helper tab: it searches the helper's whole job history by file name and folder (what each result shows; page and stream URLs carry random IDs and are not searched), not only the 20 most recent jobs. `GET /jobs` takes `q=`; it filters before paging, and `stats` stay global. Every word must match (case is ignored). The matched words are highlighted in each result's name and path. Esc clears the search. The progress tile and the summary keep showing all active downloads while searching.
- Site filter next to the job search: "All sites" plus every site in the history with its job count (the source page's host without `www.`/`www53.`, so mirrors group together). Each job shows its site as a tag; clicking it filters by that site. It combines with the search and is hidden while the history has a single site. `GET /jobs` takes `site=`, returns `sites` (all jobs) and a `site` on each job.
- Media type chips (All / HLS / DASH / Direct, with counts) above the media list when a page has more than one kind. Filtered items are hidden, not removed, so a running download keeps its status line.
- "Copy URL" and, for HLS/DASH, "Copy ffmpeg command" in the download dialog. The URL is the chosen quality's; the command sets only the page as Referer (no cookies) and writes to the dialog's file name.
- System notification when a helper download finishes or fails, also with the popup closed: while jobs run, the service worker checks the helper every 30 seconds (`alarms`). Clicking a "finished" notification opens the file's folder. Stopped jobs are not announced. New permissions: `alarms`, `notifications`.

### Removed
- The helper dashboard at http://127.0.0.1:8765 and the popup's Dashboard button. `/` is now a plain "helper is running" page; downloads are managed in the Helper tab. The unused dashboard background (`assets/app-background.webp`, `GET /assets/app-background.webp`) is gone too.

## v1.11.1 - 2026-10-10

### Fixed
- The settings page and the service worker's startup log showed v1.10.0 in the v1.11.0 release; both now show the current version. A test now checks that `manifest.json`, `package.json`, the startup log and the settings page carry the same version.

## v1.11.0 - 2026-10-09

### Added
- The download dialog lets you rename the file and choose the folder before the download starts, for HLS, DASH and direct files. The folder starts at the helper's download folder; a folder picked with Browse… applies to that download only and does not change the saved one. The extension is fixed by the output (`.mp4` for streams, the file's own type for direct files), and a typed name is used as is, without the hash suffix.
- Direct files are downloaded by the helper (new `kind: "direct"` on `POST /download`) instead of Chrome, so they can go to any folder and Chrome's Save As prompt no longer appears after the dialog. When the server supports byte ranges, the file is fetched in 8 MB chunks over 4 parallel connections (`DIRECT_CONNECTIONS`, `DIRECT_CHUNK_BYTES`); a 403/429 drops it to one connection. Servers without range support get a single connection. The file is written as `<name>.part` and renamed when complete.
- Ranged direct downloads can be resumed: Stop, a failure, a stall or a helper restart keeps the `.part` file and the list of finished chunks for 24 hours. Resume (new `POST /jobs/:id/resume`) or downloading the same file again fetches only the missing chunks; if the file on the server changed size, it starts over.
- "Download with browser" for direct files the helper cannot fetch (for example HTTP 403): offered in the notice when the download fails, and as a button on the failed job in the Helper tab, so it is still there after the popup was closed. It keeps the chosen file name and saves to Chrome's download folder without the Save As prompt.

### Changed
- With the helper offline, direct files fall back to Chrome's downloader without the Save As prompt, keeping the name from the dialog.
- The Helper tab's progress tile shows every active download instead of only the newest: with more than one, it switches to the next every 4 seconds (paused while the pointer is over it), and a ‹ 1/3 › stepper switches by hand. Dots under the progress bar show which download is on screen.
- `POST /pick-folder` accepts `initialDir` (the picker opens there) and `persist: false` (return the folder without saving it). Because the picker closes the popup, the popup saves the open download dialog first and reopens with it, and the chosen folder, after the picker closes.

### Fixed
- Sizes could still stay unknown after the scan finished and appear only when the popup was opened again. The page's size was discarded while the helper's probe was still running past the scan's 8 seconds, and any result that arrived later was dropped. Now the first probe to find a size wins, results that arrive after the scan are still stored, and the open popup updates its list from them (also showing media detected while it is open). Media detected while a scan was waiting is probed too; before, it was listed but never probed, which usually left the last item without a size. An item still without a size is probed again up to twice, at least 5 seconds apart, since its first probe may have run before the page's cookies and referer were captured.
- A file's size could show as unknown after the scan finished, and appear only when the popup was opened again. The resolution probe ran after the size probe and shared its 8-second budget, so a slow probe discarded the size as well. Both probes now run in parallel, and a slow resolution probe only drops the resolution.

## v1.10.0 - 2026-10-09

### Added
- DASH (`.mpd`) downloads now run in the browser like HLS: extension mode first, then page mode, with Stop/Resume. The best video track (or the quality you pick) is paired with an audio track and muxed into one MP4. Supports SegmentTemplate (`$Number$` / `$Time$` / SegmentTimeline), SegmentList and SegmentBase (sidx) layouts. Live, multi-period and WebM-only MPDs fall back to the helper's ffmpeg download; DRM-protected MPDs are refused.
- Resolution for media that does not state one: direct files and single-quality HLS playlists are read with `ffprobe` by the helper (new `POST /probe-quality`, results cached for 10 minutes) and labelled like `1080p` (short side, so portrait and landscape compare directly). HLS playlists labelled this way also get an estimated size.

- The popup shows "scanning…" with a sliding bar on the count tile, and disables Rescan, while it reads the page's media; it switches back to "detected" when the list is complete.

### Changed
- Detected media is sorted by quality, highest first, then by size, largest first. A stream counts as its best quality option; items with unknown quality go last.
- DASH quality options list only video qualities, best first, instead of every representation including audio.
- Resuming a DASH job only reuses segments downloaded for the same video/audio tracks.

## v1.9.0 - 2026-10-07

### Changed
- New "Bento Grid" look for the popup, the settings page and the helper dashboard: content sits on tiles of different sizes in a grid, status is shown as a coloured dot plus a word, and file names, paths and progress logs use a monospaced font.
- Light and dark themes. They follow the browser's appearance setting (System, Light or Dark in Chrome); there is no separate switch.
- Popup Media tab: the number of detected items is shown large; quality options list bitrate and size on two lines; media with quality options, a running download, or a lock take a full-width tile.
- Popup Helper tab: the newest active download is shown at the top with its percentage.
- Unknown progress is shown as a sliding bar instead of a full striped bar.
- Text contrast is at least 4.5:1 in both themes.

## v1.8.0 - 2026-10-06

### Added
- Extension mode: HLS segments are fetched by an offscreen document instead of the video page, so downloads keep running when the tab is in the background, frozen by Energy Saver, discarded by Memory Saver, or closed. A session rule replays the page's Referer, Origin and Cookie, and applies only to requests made outside tabs to the stream's hosts.
- Automatic fallback to page mode: if the video server refuses extension mode before the download starts (HTTP 401/403, an HTML page, or bytes that are not media), the page downloads it as before; if it refuses midway, the page continues from the segments already downloaded.
- Resume button on resumable jobs in the popup. It retries the stored stream; if the link has expired or the site only allows page downloads, it opens the video page so one click on download continues the job.
- The popup shows whether a running job uses extension mode or page mode.

### Changed
- Both modes share one HLS download loop (`src/hls-download.js`); the content script no longer carries its own copy.
- New permissions: `offscreen` and `declarativeNetRequestWithHostAccess`.
- Stop now pauses browser-fed HLS downloads: the downloaded segments are kept for 24 hours and the job shows Resume. Remove still deletes them immediately.

### Fixed
- A job interrupted while muxing (for example by a helper restart) could not be resumed, because its stream URL had been replaced by the local playlist path. Resume and re-downloading the same video now pick it up.

## v1.7.0 - 2026-10-06

### Added
- Browser-fed HLS downloads can now resume. A job that fails for a recoverable reason (stall, source page closed, helper restart, failed segments) keeps its downloaded segments for 24 hours. Clicking download on the same video again picks up the same job and fetches only the missing segments.
- A retry counts as the same video when the manifest path (query string ignored, so refreshed CDN tokens still match), the source page URL, the segment count, and the duration (within 1 second) all match.

### Fixed
- Closing, reloading, or navigating the source page now fails the download immediately as `SOURCE_PAGE_CLOSED` instead of after the 10-minute stall timeout.
- The source tab is marked non-discardable while a download runs, so Memory Saver no longer kills the download loop.
- The content script replies to the background as soon as the helper job exists, so a long download no longer keeps the service worker waiting, and a dropped message port no longer starts a duplicate helper-direct download.
- Server tests no longer leave `ds-video-browser-*` folders in the system temp directory.
- The popup job summary showed "undefined jobs" because it read the total job count from the wrong field.

## v1.6.9 - 2026-08-16

### Fixed
- Stall timeout messages now show the actual timeout instead of always saying 2 minutes.
- Helper-direct jobs receive a 2x stall timeout and browser-fed jobs a minimum 10-minute timeout, reducing false DOWNLOAD_STALLED failures during transient CDN slowdowns.

## v1.6.8 - 2026-08-16

### Fixed
- Partial direct-video responses without `Content-Range` no longer use the downloaded chunk size as the full file size and disappear behind the minimum-size filter.
- Direct video responses with image-like URL suffixes are classified by their media response type instead of being discarded as HLS segments.

## v1.6.7 - 2026-08-16

### Fixed
- Network-detected media no longer loses its source when the same URL is later detected by DOM scan.
- MAIN-world discoveries are now tagged as `main` and preserved during Rescan, matching network media.

## v1.6.6 - 2026-08-16

### Fixed
- Rescan now keeps webRequest-discovered media that DOM scanning cannot replay, while replacing DOM-scan results.

## v1.6.5 - 2026-08-16

### Fixed
- Unknown direct sizes now use page and helper probes in parallel, with captured request headers available to the helper fallback.
- Direct-size probes reject HTML/JSON/XML responses instead of reporting login or error page sizes.
- Rescan waits for detected media to reach background storage before refreshing the popup.
- Reloading the same URL now clears stale tab media before new requests are detected.

## v1.6.4 - 2026-08-16

### Fixed
- Direct media with unknown size now gets probed from page context via HEAD / Range when the popup loads.
- Rescan now clears the previous page cache before scanning, so old results are replaced instead of merged.

## v1.6.3 - 2026-08-16

### Fixed
- Removed fuzzy direct-media deduplication that could hide different 360p/720p/1080p MP4 URLs.
- Manifest enrichment now merges into the latest media list inside the same per-tab mutation queue as detection, so new videos detected during inspection are no longer overwritten.
- Stale enrichment results are filtered by the current tab URL, so navigating away cannot revive old-page media.

### Changed
- Direct-media titles display quality/size when available to make duplicate candidates distinguishable.

## v1.6.2 - 2026-08-16

### Fixed
- Concurrent media detections could overwrite each other and lose scan results.
- Service-worker restarts no longer clear cached tab media.
- Re-detecting an HLS stream no longer erases already parsed variants, quality, or size estimates.
- HTTP 206 responses now use Content-Range total size instead of the chunk Content-Length.
- m3u8 URLs with image-looking query parameters are no longer filtered out.
- Popup media loading no longer waits indefinitely for slow manifest inspections.
- BYTERANGE downloads now validate 206 ranges and handle servers that ignore Range.

### Changed
- Duplicate direct-media entries with the same title and size are collapsed in the popup.
- Direct-media titles now show quality and size when available.

## v1.6.1 - 2026-08-16

### Fixed
- Fixed media detected on a previous page remaining in the popup after a full-page navigation to another path on the same site.
- Main-frame navigations now clear the previous tab media cache, and items are filtered by the tracked top-level page URL.

## v1.6.0 - 2026-08-16

### Added
- Paginated `GET /jobs` with `limit` / `offset` and global dashboard stats.
- Dashboard job pagination with Prev / Next controls.
- 5000-record history protection cap; only oldest `File missing` records are pruned.

### Changed
- Popup fetches only the latest 20 helper jobs and uses server-side stats.
- Browser segment concurrency now adapts to device memory (3-6 workers).
- MAIN-world scan serialization is bounded by node count and string length.

### Fixed
- Eliminated simultaneous same-segment upload double-counting with per-job upload locks.
- Fixed cancel/ffmpeg-close persistence ordering so `etaSeconds` and `exitCode` are saved correctly.
- Persistence failures now emit a warning instead of failing silently.

## v1.5.0 - 2026-08-15

### Added
- Added `Clear missing` action to the extension popup and helper dashboard; removes all `File missing` history records.
- Added helper auth token (`GET /auth` + `X-DS-Token`) so web pages cannot use the local helper without the token.

### Changed
- HLS segment downloads now retry failed segments in two additional passes before failing the job.
- Segment fetch retries increased from 3 to 5 with exponential backoff and jitter.
- Browser-fed HLS jobs now use a more lenient stall timeout (3x the regular timeout).
- `tabs.sendMessage` now targets the detecting frame explicitly to avoid duplicate downloads on pages with iframes.

### Fixed
- Fixed popup helper-job list failing to render on initial popup open (`helperJobNodes` TDZ error).
- Fixed DRM-protected stream errors being incorrectly reported as `HELPER_OFFLINE`.
- Fixed malformed percent-encoded URLs crashing media detection.
- Fixed stale version strings in service worker and options page.

## v1.4.6 - 2026-07-18

### Fixed
- Fixed detection of signed, extensionless media routes when the page declares a valid media type such as `video/mp4`.
- Preserved validated media extension metadata across content-script and background normalization passes.

## v1.4.5 - 2026-07-12

### Changed
- Consolidated `Remove file` and `Remove record` into one `Remove` action in the helper dashboard and extension popup.
- Jobs with an existing output now offer `Remove file`, `Remove record`, or `Remove both`.
- Jobs without an output remove their history record directly; active jobs must still be stopped first.
- `Open folder` is now available for any non-active job whose output file exists, including stopped partial downloads.

## v1.4.4 - 2026-07-12

### Changed
- Enabled `Remove record` for completed, failed, stopped, and missing jobs in both the helper dashboard and extension popup.
- Active queued or downloading jobs must still be stopped before their history can be removed.
- Removing a completed record continues to preserve its downloaded media file.

## v1.4.3 - 2026-07-12

### Changed
- Updated the dashboard and popup typography to Bahnschrift with matched Windows UI CJK fallbacks for a cleaner, more architectural flat-transparent interface.
- Kept Cascadia Code for paths, sizes, speeds, and other instrument-style metadata.

## v1.4.2 - 2026-07-12

### Changed
- Made the dashboard queue, rows, summary metrics, service bar, and controls flat transparent so the background remains continuous across the page.
- Applied the same border-led transparent treatment to popup media cards, job rows, tabs, settings, notices, and buttons.
- Reduced the global background tint and panel blur while preserving text contrast and clear hover states.

## v1.4.1 - 2026-07-12

### Changed
- Reworked completed-job actions to show `Source`, `Open folder`, and `Remove file`.
- Failed and missing jobs now show `Source` and `Remove record`; unavailable file actions are hidden.
- Removing a completed file keeps its source history, changes the job to `File missing`, and makes `Remove record` available.
- Redesigned the popup and dashboard around a flat transparent visual system with thin light borders and a muted original landscape background.

### Added
- Added an optimized 44 KB WebP background asset generated specifically for the downloader UI.
- Added a cached helper route for the dashboard background asset.

## v1.4.0 - 2026-07-12

### Added
- Added a separate `Remove record` action for failed and missing jobs in the helper dashboard and extension popup.
- Added `DELETE /jobs/:id/history`; it removes only failed or missing history and never deletes a media file.

### Changed
- Redesigned the extension popup as a compact, neutral download manager with clearer typography, simpler tabs, stable dimensions, and contextual actions.
- Redesigned the helper dashboard with a compact service bar, restrained summary strip, scan-friendly job rows, and responsive action toolbars.
- Removed remote popup fonts, decorative gradients, clipped corners, glow effects, oversized display type, and nonfunctional thumbnail decoration.

## v1.3.2 - 2026-07-12

### Fixed
- Browser-fed HLS downloads now fetch and locally rewrite accessible AES-128 key URIs, including keys whose remote filenames misleadingly end in `.ts`.
- The active content-script path now preserves HLS initialization maps and real segment extensions through the shared tested asset planner.
- Jable-style AES-128 playlists no longer reach ffmpeg with a missing local key file.

### Changed
- The content script and offscreen downloader now share the same HLS asset-planning implementation instead of maintaining divergent key/map/segment logic.

## v1.3.1 - 2026-07-12

### Added
- Added `npm run helper:start` to start the helper as a hidden background process.
- Added per-user Windows auto-start install, status, and removal commands using Task Scheduler.

### Changed
- Background start is idempotent and will not create a duplicate helper process when port 8765 is already active.

## v1.3.0 - 2026-07-12

### Added
- Added bounded retries and 30-second timeouts for browser-fed HLS segment requests.
- Added a helper watchdog that stops jobs after two minutes without real byte or media-time progress.
- Added source-page links to new helper jobs in both the dashboard and extension popup.

### Changed
- Completed job history is reconciled with files on disk whenever jobs are read.
- Deleting an output now retains its history and source link with a clear `File missing` state.
- Helper tests now use isolated settings and history files instead of the user's live helper data.

### Fixed
- Failed HLS segments can no longer be silently ignored and passed to ffmpeg as an incomplete playlist.
- Interrupted jobs loaded after a helper restart are marked failed instead of remaining stuck as downloading.
- File actions now reject sibling paths that merely share the download directory's name prefix.

## v1.2.9 - 2026-07-05

### Added
- **Content-script-driven HLS downloads**: all external HTTP requests (manifest fetch, segment download) now go through the content script which runs in the page context, bypassing Cloudflare TLS fingerprint checks. The helper server only handles local ffmpeg muxing.
- **MAIN world injection** (`src/inject-main.js`): scans page JS variables for stream URLs and sends them to the content script via CustomEvent.
- **Parallel segment fetching**: 8 concurrent segment downloads from the content script context.

### Changed
- Browser-first download strategy: content script fetches manifest + segments, uploads to helper for muxing.
- WebRequest detection is now more selective: skips localhost traffic, analytics, CDN assets, `.ts` segment files, and obfuscated segment patterns.
- Content script no longer scans `<a href>` elements (too many false positives on listing pages).
- Content script skips `.ts` files entirely (they are always HLS segments).
- Stale tab media is cleared on navigation and on service worker startup.
- Media list per tab capped at 30 items.

### Fixed
- Helper ffmpeg no longer passes `-reconnect` flags when muxing local browser-fed playlists.
- Content script fetch no longer uses `credentials: "include"` + custom headers (triggered CORS preflight → "Failed to fetch").
- Internal helper traffic (`127.0.0.1`) no longer pollutes the media list.
- Segment files (`.m4s`, `.jpeg`, numbered/hex-named `.ts`) are filtered from webRequest detection.

## v1.1.4 - 2026-07-04

### Added
- Added a browser-fed HLS fallback path inspired by the lawful architecture pattern in Video DownloadHelper: when the helper cannot fetch an HLS stream directly, an MV3 offscreen document fetches accessible HLS playlists/segments in extension browser context and uploads local bytes to the helper for ffmpeg muxing.
- Added helper `/browser-downloads/*` endpoints for browser-fed jobs, segment uploads, local playlist completion, and failure reporting.
- Added HLS media playlist planning tests for segment/key/init-map discovery and local playlist rewriting.

### Fixed
- HLS DRM detection now keeps a DRM-positive state if a later plain AES-128 key appears in the same playlist.

### Notes
- This does not copy paid entitlement code, call private vendor servers, or bypass DRM/bot protection. It only changes the download path for media URLs the extension can fetch normally.

## v1.1.3 - 2026-07-04

### Fixed
- Added script-text media discovery so HLS/DASH URLs embedded in page JavaScript are detected like richer downloader extensions do.
- Cached captured request headers by URL, not just request id, so DOM/script-discovered media can reuse browser-observed request context later.
- Helper requests now receive safe fallback page context headers (`Accept`, `Referer`, `Origin`, `User-Agent`, `Accept-Language`) when captured headers are missing.
- Variant downloads now look up cached headers for the selected variant URL.
- URL classification now recognizes media extensions embedded in decoded query strings.

## v1.1.2 - 2026-07-04

### Fixed
- Stream variant inspection now falls back to the local helper when extension-side manifest fetch is blocked.
- `180p` HLS quality labels are recognized in shared, content-script, and helper parsing paths.
- Captured `Range` request headers are preserved for helper inspection/download requests.

## v1.1.1 - 2026-06-16

### Fixed
- Folder button opening wrong directory on Windows (replaced fragile `explorer /select,<path>` with `path.dirname()` directory open)
- Race condition in `loadHelperStatus` where 2s poll and post-download refresh could interleave and clear the job list
- Removed `windowsHide: true` from explorer.exe spawn that may prevent window from opening

### Added
- Console log diagnostics in `loadHelperStatus` and `startDownload` for easier debugging
- Null-check guard for `helperJobTemplate` in `renderHelperJobs`

## v1.1.0 - 2026-06-16

### Added
- Download history persistence: `helper-jobs.json` on disk + `chrome.storage` cache, survives helper restarts
- Confirmation dialog before each download
- Click-to-download on media items (no separate download button needed)
- Incremental DOM updates in helper job list for faster UI

### Fixed
- Optimistic download feedback (button disable, "Starting..." text) with double-click guard
- Parallelized popup load (`Promise.all` instead of sequential awaits)
- Cross-drive path safety in `isSafeDownloadPath`
- Folder button now spawns `explorer.exe` directly instead of PowerShell
- Empty download queue state not clearing when jobs appear

### Changed
- Version bump from 1.0.1 to 1.1.0

## v1.0.1 - 2026-06-16

### Added
- Chinese (Simplified) i18n support with ~80 translated messages
- Language switcher in options page
- i18n locale validation tests (8 tests)
- Server HTTP API integration tests (15 tests)
- Vue documentation in `PROJECT.md`

### Fixed
- Version sync between `manifest.json` and `package.json`
- CLAUDE.md file map updated with i18n/options/locale files
- Code duplication sync comments added to `content.js` and `server.js`

## v1.0.0 - Initial Release

### Added
- Chrome MV3 browser extension with popup UI
- Local Node.js helper server on port 8765
- HLS/DASH stream detection and download via ffmpeg
- Direct media download via Chrome downloads API
- Tactical HUD / anime visual theme
- English i18n
- Helper web dashboard at http://127.0.0.1:8765
- 12 unit tests for shared utilities
