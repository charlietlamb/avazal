---
name: promo-video
description: Make a premium, Linear-style teaser video of a web page or product UI. The camera sits close on a tilted panel, follows one live element at a constant slow pace, with depth of field, grain and a cool grade. Use when asked for a promo, teaser, launch or X/Twitter video, a slanted or isometric recording, or a "clean recording" of the website or app.
---

# Promo video (slanted, Linear-style)

The pipeline has three stages:

1. **Capture.** Playwright records the page frame by frame on virtual time, so every animation is exact at 60 fps.
2. **Compose.** Remotion puts each shot on a tilted 3D plane with a camera move, a focus mask and light.
3. **Finish.** ffmpeg applies the grade and grain and encodes for X.

Each shot's `PLAN` is a JSON of page scroll keys in seconds. `capture.js` launches Chromium from `CHROMIUM` (default `/usr/local/bin/chromium`; on macOS point it at a local Chrome). After `npx remotion skills add`, read its `remotion-markup` and `transitions` skills. Serve frames detached; `Story.tsx` loads `http://localhost:8099/story/<shot>/`. The final decode check must print nothing.

Files here: `scripts/capture.js` and `scripts/vt.js` for capture, `scripts/slack-fades.css` as an example of overriding animations at capture time, and `remotion/` with `Story.tsx` (shots, camera, crossfades, end card), `Root.tsx` and `index.ts`.

## What makes it look premium (learned the hard way)

Charlie rejected each of these before landing on the final cut (ATMN-2211, 23 Nov 2026):

- **Follow one live element.** Pick something that animates, like a chart building, a chat thread streaming or a counter. Sit close on it and keep the panel bleeding off the frame. A full page floating as a card on black, or a tour of the whole page, reads as cheap.
- **Use a long lens and a gentle tilt.** rotateX about 35–42°, a slight rotateZ, and perspective about 7000 px at 4K. A strong perspective looks like a phone photo of a monitor.
- **Keep the camera at a constant pace.** Interpolate the path linearly between two keys per shot. Easing between several keys causes stop-start sweeps. Each shot can rotate slowly to the right (rotateZ about -20° to -10°) and straighten slightly while it travels.
- **End on a chosen frame.** Ask which frame the person wants each shot to stop on. Compute the camera state at that frame and make it the shot's end key. That also slows the move.
- **Slow the UI, not the camera.** Capture with `TS=0.45–0.6` so UI animations play at about half speed and read clearly.
- **Fake depth of field on the plane.** Stack a pre-blurred copy of the frames (half resolution, gblur sigma 9) under the sharp frames. Mask the sharp layer with a radial ellipse that follows the focus point. Never use one screen-space blur band.
- **Add light and grade.** Put a soft cool gradient across the panel, use a `#050505` background, a slightly cool grade with a little contrast, and fine moving grain (`noise=alls=3:allf=t`). Avoid heavy vignettes and brightness cuts: they crush the frame.
- **Cuts and ends.** Use 12-frame crossfades (`TransitionSeries` with `fade()`), not dips to black. Open already moving (skip the first 0.5 s of empty build). Close on a 1.5 s logo end card with no copy.
- **Clean fades.** If the site's own reveal is snappy (around 180 ms) or pops word by word, override it at capture time with injected CSS, as in `slack-fades.css`: a longer opacity, rise and blur fade with overlapping word fades. The site code stays untouched.

## 1. Capture

Run the app locally; never use a sleeping preview. For Avazal, capture the web app (`apps/web`) or a `/dev/*` fixture route so the UI shows static, deterministic data. Use `git worktree add` for the branch, run `bun install`, then start the web app detached and point `URL` at it. Restart it after any machine sleep.

```sh
npm i playwright-core
echo '{"duration":7.5,"keys":[[0,4350],[7.5,4350]]}' > slack.json
URL=http://localhost:3004/ OUT=frames/slack PLAN=slack.json THEME=dark TS=0.45 \
  DPR=2 VH=900 CSCALE=1.5 CLIP='{"x":20,"y":40,"w":1400,"h":860}' \
  CSS=slack-fades.css node capture.js
ffmpeg -start_number 0 -i frames/slack/%05d.png -vf scale=iw/2:ih/2,gblur=sigma=9 -q:v 3 -start_number 0 frames/slack-blur/%05d.jpg
```

- `DPR` × `CSCALE` is the capture scale. 2 × 1.5 = 3× gives text that stays sharp at 4K.
- `CLIP` is a viewport rectangle around the section. Frames are `CLIP × 3` pixels.
- `THEME=dark` emulates `prefers-color-scheme`. The script also clicks a "Dark" button if the page has one, and hides fixed side navs and review toggles.
- Run shots in parallel with `&`. Each takes about 2–3 minutes on 8 cores.

How `vt.js` and `capture.js` keep time exact:
- `vt.js` replaces `performance.now`, `Date`, timers and `requestAnimationFrame` with a virtual clock before page scripts load, so libraries that capture `requestAnimationFrame` at import still work.
- CSS transitions are paused, and each is driven from 0 the first frame it's seen.
- `capture.js` also sets CDP `Animation.setPlaybackRate(0)`, so React-started transitions can't run on real time between frames. Without this, messages appear instantly.
- Pass `--force-device-scale-factor`. Playwright's `deviceScaleFactor` alone is ignored by CDP screenshots.

## 2. Compose (Remotion)

```sh
npm i remotion @remotion/cli @remotion/transitions react react-dom
npx remotion skills add
python3 -m http.server 8099 --bind 127.0.0.1
```

Edit `SHOTS` in `Story.tsx`:
- `frames`, `skip` (capture frames to drop at the start)
- `w`/`h` (the clip size)
- `keys` as `[frame, focusX, focusY, zoom]`, start and end only
- `rx`/`rz` as `[start, end]` degrees

Put the logo in `public/logo.svg` (Avazal's mark is in `apps/web/public/favicon.svg`).

Check stills before rendering:
`npx remotion still src/index.ts story-1440 s.png --frame=N --browser-executable=/usr/local/bin/chromium`

Render at 1440p and downscale to 1080p. Each iteration takes about 4–5 minutes on 8 cores:

```sh
npx remotion render src/index.ts story-1440 out/raw.mp4 --codec=h264 --crf=10 --x264-preset=fast \
  --image-format=jpeg --jpeg-quality=100 --concurrency=7 --timeout=120000 --browser-executable=/usr/local/bin/chromium
```

Use `story-4k` only for the final master.

## 3. Finish

```sh
ffmpeg -i out/raw.mp4 -vf "scale=1920:1080:flags=lanczos,colorbalance=rs=-0.02:bs=0.03:rm=-0.01:bm=0.02,eq=contrast=1.05:brightness=0.01,noise=alls=3:allf=t,format=yuv420p" \
  -c:v libx264 -preset medium -crf 16 -maxrate 18M -bufsize 36M -profile:v high -r 60 -movflags +faststart out/final-1080p.mp4
ffmpeg -v error -i out/final-1080p.mp4 -f null -
```

## Pitfalls

- **Keep the frame server up.** If it dies mid-render (machine sleep), Remotion fails with `ERR_CONNECTION_REFUSED` and can leave a corrupt mp4 that ffmpeg still re-encodes. Restart the server, render to a fresh file, and always run the decode check.
- **Two renders writing the same file corrupt it.** Never start a render while another is running.
- **Never pair `-loop 1` (a still input) with `-shortest` in ffmpeg.** It hangs. Use `-frames:v N`.
- **No CSS blur or feTurbulence grain in Remotion at 4K.** They're extremely slow on CPU Chrome. Do blur and grain in ffmpeg or pre-blur the frames.
- **Don't `pkill -f capture.js` from a command that contains "capture.js".** It kills itself.
- **Check pace with numbers.** Measure average frame-to-frame difference per shot (`tblend=all_mode=difference,signalstats`). Shots with matching values feel equally paced.
- **On X:** 1080p60 H.264 at about 12 Mbps uploads cleanly. Keep the grain so dark gradients survive X's re-encode.
