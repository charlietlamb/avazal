# Video player spec

Source: Paper file "Charlie 2", page "Avazal run", section 11, row 11 boards (y=20000): Inline states (111); Seek, volume, speed (112); Loading, errors, unavailable (113); Portrait, several, panes (114); Lightbox (115, landscape dark and portrait light); Fullscreen (116). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Status: Design ✓ · build. No product code has changed. `video-attachment.tsx` still uses native controls.

Decisions the boards carry:

- Poster first. A message shows the poster, the existing `PlayBadge` and the duration. No player code and no video bytes load until the pointer enters or play is pressed.
- Like Slack: press plays in place, controls live on the video, and expand opens a larger view. Nothing plays by itself.
- Player chrome uses `media-scrim` and `media-ink`, fixed in both themes because it sits on video. Everything off the video follows the theme: tooltips, the speed menu, skeletons, failure blocks, the lightbox header.
- The box is reserved from `imageSize` and never changes across any state.
- One video plays at a time. Starting another pauses the first. A video that scrolls fully out of view pauses and keeps its position.
- Volume, mute and speed are remembered per person on the device.
- Two or more media files in a message use `ImageGrid` and play in the lightbox.
- No brand button anywhere in the player. No accent colour on the scrub fill.

## Library

Recommendation: **Video.js 10** (`@videojs/react`), composing its primitives with our own Tailwind skin. Do not use its packaged skins.

The brief named Vidstack, Media Chrome and Plyr. Their teams merged into Video.js 10 at Mux in January 2026, and it reached GA on 1 October 2026. npm now marks both Vidstack and Plyr deprecated.

Sizes were measured on 4 November 2026: esbuild, minified, gzip -9, React external, hls.js excluded, importing only what this design needs. They are rough comparisons, not build output.

| Option | Status | Gzip | Styling | HLS | Keyboard and accessibility |
|---|---|---|---|---|---|
| Video.js 10.3.0 | Active, Apache-2.0, 263k downloads a week. GA five weeks ago. | 60 KB primitives, 77 KB packaged skin before CSS | Unstyled parts with `data-*` state, so Tailwind 4 variants work | `HlsVideo`, `HlsJsVideo`, `NativeHlsVideo` as swappable media components | `Hotkey`, `StatusAnnouncer`, accessible buttons and sliders |
| Media Chrome 4.19.4 | Active, not deprecated, 5.6M downloads a week. Its team now focuses on Video.js. | 38 KB | Web components, styled through CSS variables and parts. React wrappers exist but the docs call them clunky at times. | Separate media element, not checked here | Built in |
| Vidstack 1.15.7 | Deprecated. Security fixes only until January 2028. | 99 KB | Headless, the closest fit, but a dead end | Built in | Built in |
| Plyr 3.8.5 | Deprecated. Security updates only. | 34 KB plus CSS | Own look, restyled through CSS variables, not composable | Wire up hls.js yourself | Built in |
| Thin layer over `<video>` | Ours to maintain | A few KB | Full control | Wire up hls.js yourself | All ours: sliders, focus, announcements, hotkeys |

Why Video.js: it is where these teams now work, it is the only live option that is headless and React-native, and it ships every part this design draws (`Container`, `Controls`, `Poster`, `TimeSlider`, `VolumePopover`, `Thumbnail`, `BufferingIndicator`, `Hotkey`, `StatusAnnouncer`). The media component is swappable, so the delivery work in the "Speed up video and media loading in chat" session can move between MP4 and HLS without touching the skin.

The 60 KB is not paid in the stream, because the player chunk is lazy. hls.js (184 KB gzip) loads only if the delivery path needs it.

Risks to settle in a short spike before building:

- It is young. 10.3.0 was published on 4 November 2026. Pin the exact version.
- Hotkeys. Source binds them to the player container, but the migration guide says the first registered player takes the key when several are on a page. Confirm that a focused player gets the key in a stream of many.
- Base UI menu inside fullscreen. The shared speed menu must portal into `Container`, or it won't show.
- Tailwind. The installed skin source needs Tailwind 4.3 and the repo is on 4.2.1. Composing primitives shouldn't need a bump, but this is unconfirmed.
- Not tested in Electron 45 or in the app. Nothing in this section has been run.

Gaps against Vidstack we build ourselves: saved preferences (a small wrapper) and the download button (a plain link to the file route).

## Composition

| Part | Built from | Notes |
|---|---|---|
| `VideoAttachment` | Existing file, `MEDIA_FRAME`, `PlayBadge`, `fitBox` | Renders the poster with no player code. Loads the player chunk on pointer enter or press. |
| `VideoPlayer` compound | `packages/ui`: `Container`, `Video`, `Controls`, parts below | One component for inline, file preview and lightbox. No boolean modes; the compact bar comes from a container query. |
| Scrub | `TimeSlider` | Tooltip uses the shared tooltip look. |
| Speed | Shared `Menu` (`MENU_SURFACE`, `MENU_ITEM`, `MENU_LABEL`) driving the player store | Not `PlaybackRateRadioGroup` styled by hand. No native `<select>`. |
| Volume | `VolumePopover`, `VolumeSlider`, `MuteButton` | |
| Failures | The board 54 block, shared with `ImageUnavailable` | Same glyph size, title and note. |
| Grid | `ImageGrid` | Video tiles add `PlayBadge` and the duration pill. |
| Lightbox | Header composition from `FilePreview`, `Dialog` | The same `<video>` moves in, so playback doesn't restart. |
| File preview | `Stage` in `file-preview-stage.tsx` | Replaces its native `<video>` with `VideoPlayer`. |

## Inline (111)

| Element | Value |
|---|---|
| Box | `fitBox(imageSize, { width: 480, height: 360 })`, `max-w-full`, `rounded-md`, `MEDIA_FRAME` ring, `bg-black`. 16:9 is 480 × 270, 4:3 is 480 × 360, 9:16 is 203 × 360. `MAX_BOX` goes from 300 to 360 tall so portrait controls fit. |
| Play badge | `PlayBadge` unchanged: 48px `rounded-full`, `media-scrim`, `ring-edge`, 18px glyph `media-ink`. |
| Duration | 8px from the bottom right. 20px tall, `px-1.5`, `rounded-tile`, `media-scrim`. 12 / 16 medium `media-ink`, tabular. Hidden once playback starts. |
| Actions | 8px from the top right, 4px gap. 28px, `rounded-sm`, `media-scrim`, 14px glyph `media-ink`. Download, Open in Slack. Shown on hover, focus and pause. |
| Bar | Bottom of the box. Scrim gradient from transparent to `media-scrim` at 55%. `pt-6 px-2 pb-1.5`. |
| Scrub | 16px hit area, 3px track `rounded-2xs`. Track `media-ink` at 25%, buffered 35%, fill 100%. |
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
| Keys | Only on the focused player: Space or K play, ← → 5s, ↑ ↓ volume, M mute, F expand, Esc close. |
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
| Open | Expand, F, or a grid tile. |
| Stage | Whole window, black in both themes. Video fits within 64px sides and 57px top and bottom. |
| Header | 48px, `panel`, `border` rule. Name 13 / 20 medium `ink`, meta 12 / 16 `ink-subtle`. Right: count 12 / 16 `ink-faint`, Go to message (`quiet`), Download, Open in Slack, Close (28px). 84px left padding clears the macOS window controls in Electron; 20px on the web. |
| Previous and next | 36px `rounded-full` `media-scrim`, `ring-edge`, 14px from the edges, vertically centred. Only with several items, hidden at the ends. ← → move between items unless the player has focus. |
| Bar | The inline bar with Expand swapped for Fullscreen. |
| Fullscreen | OS fullscreen of the player `Container` from the lightbox. Letterboxed, no header, exit glyph. Esc leaves fullscreen first, then the lightbox. |
| Close | Esc or Close returns to the message. Playback continues inline at the same position. |

## Loading speed

The "Speed up video and media loading in chat" session owns delivery. This spec fixes only what the design needs: a poster that loads without the video, a known box, and a media component that can change without touching the skin. `preload` should be `none` inline; the poster and the duration come from data. Today it is `metadata`, which fetches from the video.

## Data

| Surface | Reads | Writes |
|---|---|---|
| Box | `ChatFile.imageSize` | None |
| Poster | `GET /v1/chat/workspaces/:ws/files/:fileId?variant=thumb` | None |
| Playback | `GET …/files/:fileId?variant=full`, with range requests through `fileRange` | None |
| Duration | **Parked.** Once metadata loads the player's own value is used. | None |
| Download | `GET …/files/:fileId?variant=full&download=1` | None |
| Open in Slack | `…/messages/:id/link` through `fetchPermalink` and `openInProvider`, as in the message menu | None |
| Go to message | `FileEntry.conversationId`, `FileEntry.messageId` | None |
| Unavailable | `ChatFile.deletedAt`, `ChatFile.access`, the file route's status | None |
| Volume, mute, speed | Device storage | Device storage |

Gaps (Parked on the boards or below):

- **Duration on the poster.** `ChatFile` has no duration and the Slack file schema doesn't parse one. Needs a `durationMs` field. Until then the pill is absent before metadata loads, and `preload="none"` means absent until play. Confirm the Slack field against a real payload.
- **Scrub preview.** Needs a WebVTT storyboard and sprite per video. Nothing produces one. Video.js `Thumbnail` is ready for it.
- **Captions.** Not drawn. Today's empty `<track>` should go. Slack may offer transcripts; unconfirmed.
- **Picture in picture.** Not drawn. Supported by the library if wanted.
- **Open in Slack without a message.** Hidden when `messageId` is null.

## Open questions

1. Two or more videos go to the grid and lightbox. Slack stacks them full size. Is the grid right?
2. Should a video keep playing when scrolled away? The boards pause it. A floating mini player or picture in picture is the alternative.
3. Is raising the box limit to 360 tall acceptable? It makes 4:3 video larger too.
4. Is a black lightbox stage in light mode right, with only the header following the theme?
5. Add `durationMs` to `ChatFile` now, or ship without the poster pill first?
6. Is the scrub preview worth a storyboard pipeline? That belongs with the delivery work if so.

## Verification

Preview on `/dev/chat` in light and dark at 1440. Check that no state changes the box, that one video plays at a time, that keys reach only the focused player, and that the lightbox keeps position. Native Electron checks go in a separate desktop session, per `AGENTS.md`.
