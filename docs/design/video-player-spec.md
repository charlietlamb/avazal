# Video player spec

Source: Paper file "Charlie 2", page "Avazal run", section 11, row 11 boards (y=20000): Inline states (111); Seek, volume, speed (112); Loading, errors, unavailable (113); Portrait, several, panes (114); Lightbox (115, landscape dark and portrait light); Fullscreen (116). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Status: Built ✓ (pending Charlie's review of the screenshots in `docs/design/video-player-screenshots/`). Decisions changed in the build are marked **Changed in build** below; Paper could not be updated from the cloud session, so the boards need them.

Decisions the boards carry:

- Poster first. A message shows the poster, the existing `PlayBadge` and the duration. No player code and no video bytes load until the pointer enters or play is pressed.
- Like Slack: press plays in place, controls live on the video, and expand opens a larger view. Nothing plays by itself.
- Player chrome uses `media-scrim` and `media-ink`, fixed in both themes because it sits on video. Everything off the video follows the theme: tooltips, the speed menu, skeletons, failure blocks, the lightbox header.
- The box is reserved from `imageSize` and never changes across any state.
- One video plays at a time. Starting another pauses the first. A video that scrolls fully out of view pauses and keeps its position.
- Volume, mute and speed are remembered per person on the device.
- Two or more media files in a message use `ImageGrid` and play in the lightbox. A single image opens the same lightbox, as in Slack's media viewer.
- No brand button anywhere in the player. No accent colour on the scrub fill.

## Library

Decision: **a thin layer of our own over `<video>`** (`VideoPlayer` in `packages/ui`). **Changed in build:** the design-time pick was Video.js 10; the benchmark below reversed it.

All five candidates were built as the same minimal player (play, scrub with buffer, current and total time, speed, mute, fullscreen, Space/K/←/→/M keys) on a throwaway route, built with the app's own Vite production build, served with range requests, and driven by Playwright with real clicks. Each figure is the median of 5 runs. "Stream" is 24 players mounted in a scrolling message list, one of them playing; "1 player" is the same with one. Main-thread time is CDP `TaskDuration`; commits are React commits counted through the DevTools hook. The throwaway route and the four libraries were removed afterwards.

| Library (version) | Lazy JS over the wire | First frame after press | Mount 24 players | Heap, 24 mounted | React commits, 3s playing | Main thread, 3s playing (24 · 1) | Seek, press to `seeked` | Keys reach only the focused player |
|---|---|---|---|---|---|---|---|---|
| Thin layer (bench) | 2.0 KB | 372 ms | 291 ms | 8.1 MB | 11 | 44 ms · 36 ms | 11 ms | Yes |
| Video.js 10.3.0 | 27.7 KB | 373 ms | 457 ms | 10.6 MB | 182 | 590 ms · 467 ms | 14 ms | Yes |
| Media Chrome 4.19.4 | 36.4 KB | 374 ms | 552 ms | 9.1 MB | 0 (web components) | 571 ms · 231 ms | 16 ms | Yes |
| Vidstack 1.15.7 (deprecated) | 69.6 KB | 351 ms | 523 ms | 12.1 MB | 2 | 330 ms · 202 ms | 15 ms | Yes |
| Plyr 3.8.5 (deprecated) | 34.4 KB + 5.2 KB CSS | 375 ms | 470 ms | 9.2 MB | 0 (own DOM) | 85 ms · 42 ms | no seek on track click | Yes, once focus is inside its controls |
| **Shipped `VideoPlayer`** | 14.6 KB in the app (66 KB on the bare bench page, which also had to load Base UI's menu and tooltip) | 355 ms | 434 ms | 13.1 MB | 4 | 115 ms · 81 ms (125 ms · 94 ms with the bar showing; Video.js 628 ms · 438 ms) | 16 ms | Yes |

Electron 45 (the app's own binary, same script, 24 players) agrees: Video.js 182 commits and 613 ms per 3s of playback, Media Chrome 633 ms, Vidstack 340 ms, Plyr 99 ms, thin 44 ms; first frames 338 to 369 ms for all. The shipped player in Electron 45: 4 commits and 119 ms per 3s of playback with 24 mounted, first frame 357 ms.

Production chunk sizes (gzip -9 of the Vite build output): Video.js 32.0 KB, Media Chrome 45.4 KB, Plyr 34.3 KB + 5.2 KB CSS, Vidstack 75.9 KB plus provider chunks, thin 2.2 KB. The shipped player is `video-player` 12.3 KB plus the inline (2.4 KB) or stage (2.3 KB) chunk; it reuses Base UI's menu and tooltip, which the app already loads.

Why: first frame and seek are the same for everyone (the network and decoder dominate). The difference is what happens while a video plays. Video.js drives its UI from a store that updates every animation frame, so one playing player commits React 60 times a second and spends 15 to 20 % of the main thread; Media Chrome and Vidstack do similar per-frame work outside React. In a chat stream that is the cost that matters. The thin layer updates React only when a value people read changes (whole seconds, play state) and moves the scrub fill with a compositor transition between the media's own `timeupdate` events, painting every frame only while the pointer is on the scrub.

Spike results:

- Keys with many players: every candidate, and the shipped player, sends Space and K only to the focused player in a stream of 24 (`39-video-player.spec.ts`).
- Base UI speed menu in fullscreen: the shared `DropdownMenuContent` now takes `container`; portalled into the player it stays inside the fullscreen element and is hit-testable (checked with `elementFromPoint` in Chromium and Electron 45).
- Tailwind 4.2.1: Video.js primitives' `data-*` variants compiled and applied in the production build, so a bump was not needed either way.
- Electron 45: the desktop app's permission handler only allowed notifications and clipboard writes, which blocks HTML fullscreen. `fullscreen` is now allowed (`apps/desktop/src/main/security.ts`), covered by `apps/desktop/e2e/specs/21-video-player.spec.ts`.

Built ourselves, as the thin layer requires: the media store (`lib/media-store.ts`), sliders with `aria-valuetext` in words, keyboard handling scoped to the focused player, a live region for announcements, saved preferences, and the download link.

## Composition

| Part | Built from | Notes |
|---|---|---|
| `VideoAttachment` | `video-attachment.tsx`, `video/inline-video.tsx`, `VideoFrame` (`MEDIA_FRAME`), `VideoPoster` (`PlayBadge`, duration pill, actions), `videoBox` | Renders the poster with no player code. Warms the player chunk on pointer enter or focus, mounts it on press. |
| `VideoPlayer` compound | `packages/ui/src/components/video-player/video-player.tsx` over `lib/media-store.ts` | One component for inline, file preview and lightbox. The variants are `InlineVideoPlayer` (Expand, overlay actions) and `StageVideoPlayer` (Fullscreen); the compact bar comes from a container query. |
| Scrub | `VideoPlayer.Scrub` | Time tooltip uses the shared tooltip look. |
| Speed | `VideoPlayer.Speed`: shared `DropdownMenu` (`MENU_SURFACE`, `MENU_ITEM`, `MENU_LABEL`) with `container` set to the player | No native `<select>`. |
| Volume | `VideoPlayer.Volume`: mute button and hover popover with a vertical slider | |
| Failures | `MediaFailure` (`components/chat/media-failure.tsx`), shared with `ImageUnavailable` | Same glyph size, title, note and `line` action. |
| Grid | `ImageGrid` with `VideoTile` | Video tiles add `PlayBadge` and the duration pill; with a video in the grid every tile opens the lightbox. |
| Lightbox | `Lightbox` (`packages/ui/src/components/lightbox/lightbox.tsx`) composed by `video/media-lightbox.tsx` | The same `<video>` moves in through `video/video-host.tsx`, so playback doesn't restart. |
| File preview | `Stage` in `file-preview-stage.tsx` | Renders `StageVideo` (the stage player, no autoplay) instead of the native `<video>`. |

## Inline (111)

| Element | Value |
|---|---|
| Box | `fitBox(imageSize, { width: 480, height: 360 })`, `max-w-full`, `rounded-md`, `MEDIA_FRAME` ring, `bg-black`, ratio kept with `aspect-ratio` when the column is narrower. 16:9 is 480 × 270, 4:3 is 480 × 360, 9:16 is 203 × 360. `MAX_BOX` goes from 300 to 360 tall so portrait controls fit. **Changed in build:** the box is at least 200 × 112 (letterboxed), so a 64 × 36 clip or a 20000 × 10 strip still has room for the bar (`chat/video-box.ts`). |
| Play badge | `PlayBadge` unchanged: 48px `rounded-full`, `media-scrim`, `ring-edge`, 18px glyph `media-ink`. |
| Duration | 8px from the bottom right. 20px tall, `px-1.5`, `rounded-tile`, `media-scrim`. 12 / 16 medium `media-ink`, tabular. Hidden once playback starts. |
| Actions | 8px from the top right, 4px gap. 28px, `rounded-sm`, `media-scrim`, 14px glyph `media-ink`. Download, Open in Slack. Shown on hover, focus and pause. |
| Bar | Bottom of the box. Scrim gradient from transparent to `media-scrim` at 55%. `pt-6 px-2 pb-1.5`. |
| Scrub | 16px hit area, 3px track `rounded-2xs`. Track `media-ink` at 25%, buffered 35%, fill 100%. The fill moves on the media's `timeupdate` with a 250 ms linear glide (none with reduced motion), and every frame while the pointer is on the scrub. |
| Row | 28px, 2px gap: Play 28, Time, spacer, Speed 36, Volume 28, Expand 28. 16px glyphs. |
| Time | 12 / 16 medium `media-ink`, tabular, "0:42 / 2:14", 4px left padding. |

| State | Behaviour |
|---|---|
| Poster | Badge and duration. Press anywhere plays. |
| Hover | Adds actions. Badge and duration stay. |
| Playing | Bar and actions while the pointer is over the video. Press toggles pause. |
| Idle | Bar and actions fade after 2s without movement, 150ms. No fade with reduced motion. |
| Paused | Bar, actions and badge stay until the pointer leaves. |
| Buffering | Spinner replaces the badge glyph after 300ms, same 48px slot. Also covers press to first frame, with the poster still showing. |

## Seek, volume, speed (112)

| Element | Value |
|---|---|
| Seeking | Track 5px, 12px `media-ink` thumb, shared tooltip above the pointer showing the time. |
| Scrub preview | **Parked.** 168px tile, 4px padding, 160 × 90 frame `rounded-sm`, time under it, tooltip surface. Falls back to the time tooltip. |
| Volume | Hover on the speaker opens a 36 × 112 `media-scrim` popover, `rounded-md`, 4px track, 12px thumb. Slot fill `media-ink` at 12%. Press mutes. |
| Muted | Same slot, muted glyph. Volume 0 looks the same. |
| Speed | Shared menu, opens upward, 128px. "Speed" label, then 0.5×, 1×, 1.25×, 1.5×, 1.75×, 2×. Check on the current row. The slot shows the current speed. |
| Focus | Controls use a 2px inset `media-ink` ring at 70%. `FOCUS_RING` at 30% `ring` isn't visible on video, so this is a media-only exception. |
| Keys | Only on the focused player: Space or K play, ← → 5s, ↑ ↓ volume, M mute, F expand (full screen in the lightbox), Esc close. Space stays with a focused button and arrows with a focused slider. Double-click expands, like Slack. Modified keys pass through to the app. |
| Announcements | `StatusAnnouncer` for play, pause, mute and seek. Scrub and volume are sliders with `aria-valuetext` in words. |

## Loading, errors, unavailable (113)

| State | Trigger | Look | Copy | Action |
|---|---|---|---|---|
| Loading | Poster pending | Flat `alpha-4` block, exact box. No shimmer, no spinner. | | |
| No poster or size | No thumb, or `imageSize` null | Black 480 × 270, badge, no duration. Video letterboxes. | | Press plays |
| Error | `MediaError` network or decode, or a failed fetch | Failure block, same box | "Couldn't play this video" / "Slack didn't answer in time." | Try again, resumes at the last position |
| Format | `MediaError` unsupported source | Failure block, same box | "This format can't play here" / "Download {name} to watch it." | Download |
| Deleted | `deletedAt` set | Failure block, 160px tall when no size | "Video unavailable" / "{name} was deleted in Slack." | None |
| No access or expired | `access: "check"`, or the file route returns 403, 404 or 410 | Failure block, same box | "Video unavailable" / "This file has expired, or you don't have access to it." | None |

Failure block, board 54 values: `fill-card`, 1px `border` inset, `rounded-md`, 6px gap, 20px glyph, title 13 / 20 medium `ink-body`, note 12 / 16 `ink-faint`, 30px `line` button. These replace today's fallback to `SentFileChip`. `isVideoFile` must stop excluding deleted files, or tombstones keep rendering as chips.

## Portrait, several, panes (114)

| Case | Value |
|---|---|
| Compact bar | Below 320px of container width: no Speed, Volume is a mute toggle with no popover. Below 240px, Time shows the current time only. |
| Thread pane | Same player, narrowed to the column with the ratio kept. Compact bar. |
| Two or more | `ImageGrid`: 420px wrap, 208 × 128 tiles, 4px gap, four tiles at most, +N on the last. Video tiles add the badge and duration; images don't. |
| Grid press | Opens the lightbox at that item. Videos don't play inside tiles. |

## Lightbox (115) and fullscreen (116)

| Element | Value |
|---|---|
| Open | Expand, F, a grid tile, or a press on an inline image. Images never download or open a tab from the message; Download lives in the header. |
| Stage | Whole window, black in both themes. Video fits within 64px sides and 57px top and bottom. |
| Header | **Changed in build (16 Nov):** like Slack's media viewer. 56px `media-scrim` bar in both themes. Left: 32px sender avatar, sender 13 / 20 semibold `media-ink`, then "file name · day · size" 12 / 16 `media-ink` 60% (the file name is the title when there is no message). Right: count, then 28px `media-ink` icon actions with tooltips: Go to message, Download, Open in Slack, a divider, Close. On desktop the bar is a window drag region and its links and buttons are `no-drag`; it sits over the tab strip's drag region, which otherwise swallowed clicks on Download. 84px left padding clears the macOS window controls in Electron; 16px on the web. |
| Previous and next | 36px `rounded-full` `media-scrim`, `ring-edge`, 14px from the edges, vertically centred. Only with several items, hidden at the ends. ← → move between items unless the player has focus. |
| Bar | The inline bar with Expand swapped for Fullscreen. |
| Fullscreen | OS fullscreen of the player `Container` from the lightbox. Letterboxed, no header, exit glyph. Esc leaves fullscreen first, then the lightbox. |
| Close | Esc, Close or a press on the black area outside the video returns to the message, as in Slack. Playback continues inline at the same position. A press that started on the video, or one that only dismisses an open menu, doesn't close it. |

## Loading speed

The "Speed up video and media loading in chat" session owns delivery. This spec fixes only what the design needs: a poster that loads without the video, a known box, and a media component that can change without touching the skin. `preload` should be `none` inline; the poster and the duration come from data. Today it is `metadata`, which fetches from the video.

## Data

| Surface | Reads | Writes |
|---|---|---|
| Box | `ChatFile.imageSize` | None |
| Poster | `GET /v1/chat/workspaces/:ws/files/:fileId?variant=thumb` | None |
| Playback | `GET …/files/:fileId?variant=full`, with range requests through `fileRange` | None |
| Duration | `ChatFile.durationMs`, from Slack's `duration_ms` (confirmed on a real `files.info` and `conversations.history` payload on 4 November 2026: 14547 for a 14.55 s clip), stored in `chat_files.duration_ms` (migration `chat_file_duration`). Once metadata loads the player's own value is used. | None |
| Download | `GET …/files/:fileId?variant=full&download=1` | None |
| Open in Slack | `…/messages/:id/link` through `fetchPermalink` and `openInProvider`, as in the message menu | None |
| Go to message | `FileEntry.conversationId`, `FileEntry.messageId` | None |
| Unavailable | `ChatFile.deletedAt`, `ChatFile.access`, and after a media error the file route's status from a `Range: bytes=0-0` probe (403, 404, 410 unavailable; any other failure error; reachable with an unsupported source format) | None |
| Volume, mute, speed | `localStorage` `avazal:video-player` | Same, on the element's own `volumechange` and `ratechange` |

Gaps (Parked on the boards or below):

- **Duration on the poster.** Unparked: `durationMs` is on `ChatFile`. Files stored before this change have no duration until Slack sends them again (new messages, history refetches, file events); the pill is absent for those until play.
- **Scrub preview.** Still parked. Slack's file payload has no storyboard or sprite (fields seen: `thumb_video`, `mp4`, `hls`, `hls_embed`, `duration_ms`, `transcription`), so there is no data source. The store and scrub could take one later.
- **Captions and transcripts.** Still parked. Slack's real payload carries `transcription: { status }`; the test workspace returned `"none"` for an uploaded clip with speech, so no `vtt` or preview could be confirmed. Slack documents captions and transcripts for clips (help article 4406235165587). Next step when a workspace returns `status: "complete"`: parse the transcript fields and add a captions button and track. Today's empty `<track>` is gone.
- **HLS.** Slack sends `hls` and `hls_embed`. Delivery belongs to the "Speed up video and media loading in chat" session; the player only needs a `src`, so moving to HLS does not touch the skin.
- **Picture in picture.** Not drawn; `disablePictureInPicture` is set until it is.
- **Open in Slack without a message.** Hidden when the player has no message (file preview uses View message instead).

## Slack parity

| Slack's player does | Avazal | Notes |
|---|---|---|
| Plays in place from the message, poster first | Matched | Poster, badge and `duration_ms` pill with no player code until hover or press |
| Play, pause, scrub with buffered range, time | Matched | |
| Volume and mute | Matched | Remembered per device |
| Playback speed | Matched (0.5× to 2×) | Slack's clip menu has also offered 0.25× and 0.75×; the board's six rates were kept |
| Full screen | Matched | From the lightbox, as the boards draw |
| Larger view with previous and next for several files | Matched | Lightbox, also from the grid |
| Download and Open in Slack | Matched | On the video, in the lightbox header |
| One video at a time | Matched | Slack behaves the same on desktop |
| Keyboard control | Matched | Focused player only |
| Captions and transcript | Not matched | No transcript in the test workspace's payload; parked above |
| Scrub thumbnails | Not matched | No data source in the Slack API |
| HLS adaptive streaming | Not matched | Owned by the delivery session |
| Picture in picture | Not matched | Not drawn |

## Open questions

Each was built with the spec's default; Charlie to confirm.

1. Two or more videos go to the grid and lightbox (Slack stacks them full size). Built: grid.
2. A video scrolled fully out of view pauses and keeps its position. Built: pause.
3. The box limit is 360 tall, which makes 4:3 video larger too. Built: 360.
4. The lightbox is an 80% black `media-backdrop` overlay with a background blur in both themes, with only the header following the theme. Built: translucent overlay.
5. `durationMs` was added now rather than shipping without the pill.
6. No storyboard pipeline; the scrub preview stays parked.

## Verification

Every state is a fixture at `/dev/chat?conversation=chcv_c0video` ([fixture source](../../apps/web/src/components/dev/chat/fixtures/chat-video-fixtures.ts), real H.264 clips in `apps/web/public/dev/video/`), with screenshots in light and dark in `docs/design/video-player-screenshots/`. Web specs: `apps/web/e2e/specs/39-video-player.spec.ts` and `39-video-lightbox.spec.ts`; desktop: `apps/desktop/e2e/specs/21-video-player.spec.ts`. Native macOS checks still go in a separate desktop session, per `AGENTS.md`: green-button full screen moving the window to its own Space, the 84px header clearance next to the traffic lights, and media keys.
