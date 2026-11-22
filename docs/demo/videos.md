# Demo videos

One command records a polished feature video against the local demo environment: reset, sign in through **Use test org**, play a scripted storyboard with an eased on-screen cursor, click ripples, slow typing and captions, then export an MP4.

```bash
bun run demo:up                       # once
bun run demo:record --list            # storyboards
bun run demo:record hero              # one video
bun run demo:record all               # every storyboard
bun run demo:record ai-draft --dark --no-captions --out ~/Desktop/avazal
```

Videos land in `.e2e/demo/videos/` (gitignored) as `<storyboard>.mp4`, or `<storyboard>-dark.mp4` with `--dark`.

| Flag | Default | What it does |
| - | - | - |
| `--dark` | light | Records in dark mode |
| `--no-captions` | captions on | Hides the lower-third titles |
| `--out <dir>` | `.e2e/demo/videos` | Output folder, relative to the repo root |
| `--scale 1\|2` | 2 on macOS, 1 elsewhere | Device scale; 2 records 3840×2160 frames of the 1920×1080 viewport. Without a GPU, as in a cloud sandbox, 2x renders at about 7 fps and the cursor looks choppy, so 1 is the default there |
| `--fps <n>` | 30 | Output frame rate |
| `--no-reset` | reset on | Skips `demo:reset`, for iterating on a storyboard |

## Storyboards

| Name | Shows |
| - | - |
| `hero` | 60–90 s overview stringing together the best moments below |
| `inbox-triage` | Tabs sort mail by what it needs; J/E triage from the keyboard |
| `ai-draft` | Open a thread, review the reply Avazal drafted, tweak and send with undo |
| `slack-chat` | Channel, thread pane, a reaction and a thread reply |
| `command-menu` | ⌘K across mail and Slack, then a command by name |

## How it works

Everything lives in `apps/web/e2e/demo-videos`.

- `cli.ts` parses flags, checks the demo is up and records each storyboard in turn. Each one starts from `demo:reset` and a fresh browser context signed in with **Use test org**.
- `storyboards/*.ts` are declarative step lists built from `steps.ts` (`caption`, `click`, `hover`, `type`, `press`, `waitFor`, `scrollTo`, `settle`, `hold`, `fire`). Feature storyboards export their scenes so `hero.ts` can reuse them. Targets come from `targets.ts` and pick UI by role, `data-design` hooks and state, such as the row marked "Draft ready", rather than seed names.
- `director.ts` runs the steps. It waits for each target to be visible and still for three reads before acting, scrolls it to the centre if it is near an edge, glides the cursor along a curved, eased path (`glide.ts`, seeded per storyboard so takes repeat), and types with human-like delays.
- `overlay.ts` draws the cursor, click ripples and captions in a shadow root above the app.
- `capture.ts` records CDP screencast frames with their timestamps. `encode.ts` cuts them to the first and last step, so there are no dead frames at either end, resamples to a constant frame rate and encodes H.264 (CRF 16, `+faststart`). Without an H.264 ffmpeg it tries `brew` or `apt-get`, then falls back to WebM with Playwright's bundled ffmpeg.
- `session.ts` records with a macOS Chrome user agent, so shortcut hints read ⌘, and `system-font.ts` maps the system font stack to Inter on Linux so recordings look like macOS rather than DejaVu.

## Live moments

Storyboards fire live events with `fire(...)` through `live.ts`, the single adapter. It injects through the fakes' control servers (Gmail 3043 `POST /deliver`, Slack 3045 `POST /post`) today. `DEMO_LIVE=trigger` sends the same events to the demo trigger API (`/api/dev/demo/next` and `/api/dev/demo/fire`) instead; once that API is on main, make it the default by changing the `ROUTE` line.

## Writing a storyboard

1. Add `storyboards/<name>.ts` exporting a `Storyboard` with `name`, `title`, `summary` and `steps`, and add it to `storyboards/index.ts`.
2. Wait for real UI states with `waitFor`, then add deliberate holds: about 600 ms between actions, 1.5–2.5 s on a moment the viewer should read.
3. Iterate with `bun run demo:record <name> --no-reset --scale 1`, then record the final take without the flags.
