# Demo videos

One command records a polished feature video against the local demo environment: reset, sign in through **Use test org**, play a scripted storyboard with an eased on-screen cursor, click ripples, slow typing and captions, then export a video.

```bash
E2E_WEB_MODE=dev bun run demo:up
bun run demo:record --list
```

Start with the [browser setup](README.md#using-it); a production-mode stack cannot use the recorder's sign-in step. Pass one name from the list to `bun run demo:record`. For a dark take without captions, add `--dark --no-captions --out ~/Desktop/avazal`.

- `hero`, `inbox-triage`, `ai-draft`, and `live-email` still [target the retired pill markup](../../apps/web/e2e/demo-videos/targets.ts) and need to target the current Inbox navigation links.
- `canvas-files`, `todo-lists`, and `live-slack` need an explicit step to open #design rather than assuming Home opens it.
- `command-menu` searches for `northwind`, which has no match in Brindle. The first menu stays open, so the second ⌘K closes it instead of reopening it. Use a seeded search result and wait for selection to close the menu before opening it again.

The default Brindle seed has no Pilot plan tab, so it cannot supply every storyboard in `all`. For `canvas-files` once its navigation is updated, start a stopped stack with `E2E_WEB_MODE=dev DEMO_SCENARIO=canonical bun run demo:up`, or switch a running dev stack with `DEMO_SCENARIO=canonical bun run demo:reset --reseed`. Restore the [default Brindle seed](README.md#seed-data) with `DEMO_SCENARIO=demo bun run demo:reset --reseed`. Ordinary recorder resets restore the current snapshot; they do not switch scenarios.

With FFmpeg and `libx264` on `PATH`, videos land in `.e2e/demo/videos/` (gitignored) as `<storyboard>.mp4`, or `<storyboard>-dark.mp4` with `--dark`. The recorder can export a partial video after a failed step; check its exit status and watch the take before using it. Use system FFmpeg rather than relying on the [experimental WebM attempt](#how-it-works).

| Flag | Default | What it does |
| - | - | - |
| `--dark` | light | Records in dark mode |
| `--no-captions` | captions on | Hides the lower-third titles |
| `--out <dir>` | `.e2e/demo/videos` | Output folder, relative to the repo root |
| `--scale 1\|2` | 2 on macOS, 1 elsewhere | Device scale; 2 records 3840×2160 frames of the 1920×1080 viewport. Without a GPU, as in a cloud sandbox, 2x renders at about 7 fps and the cursor looks choppy, so 1 is the default there |
| `--fps <n>` | 30 | Output frame rate |
| `--no-reset` | reset on | Skips `demo:reset`, for iterating on a storyboard |

## Storyboards

These are the intended takes, not a list of verified recordings.

| Name | Shows |
| - | - |
| `hero` | About 70 s: triage, a live email arriving with its draft, send with undo, Slack threads, ⌘K |
| `inbox-triage` | Tabs sort mail by what it needs; J/E triage from the keyboard |
| `ai-draft` | Open a thread, review the reply Avazal drafted, tweak and send with undo |
| `live-email` | Fires `email-investor` mid-take, waits for the first row's text to change, then opens that row. It doesn't verify that a draft is ready. |
| `slack-chat` | Channel, thread pane, a reaction and a thread reply |
| `live-slack` | `slack-design` posts into #design live, then `slack-reply-design` threads under it |
| `agents` | Start a run on the scripted agent; it streams, asks "Should I open a pull request?", and is answered |
| `todo-lists` | The Q4 launch tracker list as a todo sheet: tick an item done, open another's details |
| `canvas-files` | The Pilot plan canvas in canonical chat, then a new Files document typed live. Brindle has no Pilot plan; use the canonical seed after fixing channel navigation. |
| `command-menu` | ⌘K across mail and Slack, then a command by name |

The [Brindle demo](README.md#demo-story) seeds calendar events and starts the GitHub fake for merge-to-Todo. Calendar and scheduling and GitHub merge-to-Todo still need storyboards, not new fixtures.

## How it works

Everything lives in `apps/web/e2e/demo-videos`.

- `cli.ts` parses flags, checks the demo is up and records each storyboard in turn. Each one starts from `demo:reset` and a fresh browser context signed in with **Use test org**.
- `storyboards/*.ts` are declarative step lists built from `steps.ts` (`caption`, `click`, `hover`, `type`, `press`, `waitFor`, `settle`, `hold`, `fireAndAwait`). A storyboard can also `prepare` the signed-in page before recording starts, as `agents` does to connect the scripted agent key. Feature storyboards export their scenes so `hero.ts` can reuse them. Targets come from `targets.ts` and pick UI by role, `data-design` hooks and state, such as the row marked "Draft ready", rather than seed names.
- `director.ts` runs the steps. It waits for each target to be visible and still for three reads before acting, scrolls it to the centre if it is near an edge, glides the cursor along a curved, eased path (`glide.ts`, seeded per storyboard so takes repeat), and types with human-like delays.
- `overlay.ts` draws the cursor, click ripples and captions in a shadow root above the app.
- `capture.ts` records CDP screencast frames with their timestamps. `encode.ts` cuts to the first and last step, resamples to a constant frame rate and encodes H.264 (CRF 16, `+faststart`). If FFmpeg with `libx264` is missing, the recorder tries `brew` or `apt-get`, then attempts `.webm` with Playwright's FFmpeg. On the tested Linux bundle, that path fails with `Unknown encoder 'vp8'`: the binary provides `libvpx-vp9`, but the recorder does not select it. Put a system FFmpeg with `libx264` on `PATH` and rerun.
- `session.ts` records with a macOS Chrome user agent, so shortcut hints read ⌘, and `system-font.ts` maps the system font stack to Inter on Linux so recordings look like macOS rather than DejaVu.

## Live moments

`fireAndAwait(preset, target)` fires a preset from `apps/server/src/dev/demo-presets.ts` through the demo trigger API (`POST /api/dev/demo/fire`, in `live.ts`), then waits until the target's text changes, so the take moves on when the event is on screen rather than after a fixed sleep. Any preset listed by `bun run demo:trigger --list` works.

## Writing a storyboard

1. Add `storyboards/<name>.ts` exporting a `Storyboard` with `name`, `title`, `summary` and `steps`, and add it to `storyboards/index.ts`.
2. Wait for real UI states with `waitFor`, then add deliberate holds: about 600 ms between actions, 1.5–2.5 s on a moment the viewer should read.
3. Iterate with `bun run demo:record <name> --no-reset --scale 1`, then record the final take without the flags.
