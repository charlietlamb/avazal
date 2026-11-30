# Slack sign-in without a captcha

29 November 2026 · baseline `cf01eb653`

## What happens today

Connecting Slack on desktop asks the user to sign in twice:

1. `connectChat` runs Slack OAuth in the default browser (`linkAcrossOrigins`). The user is usually already signed in to Slack there, so this step is one click.
2. When the workspace arrives, `noteWorkspaces` (`apps/web/src/chat/realtime/workspace-arrivals.ts`) immediately calls `signInToSlack`, which opens a modal Electron window on `<team>.slack.com` in the empty `persist:slack` partition. A polling script (`preparePage`) clicks the cookie banner and sets the email field. The user submits, solves a reCAPTCHA, waits for an emailed code, types it, and the window closes when the URL reaches `app.slack.com/client` or `/ssb/redirect`.

Full sync needs step 2 because the followed-threads, saved-items and draft APIs only accept the web client session (`d` cookie + `xoxc-` token), never the OAuth token.

## Reproduction

Headless Chrome against `avazal.slack.com` from a fresh profile, test user `charlielambdev@gmail.com`:

| Run | Email entry | Requests after submit | Result |
| --- | --- | --- | --- |
| A | `preparePage` script, as shipped | `signup.checkEmail` → `auth.passkeys.auth.shouldProceed` (`should_proceed:false`) → `auth.captcha` (`ok`, sitekey) → reCAPTCHA Enterprise anchor + bframe | "I'm not a robot" checkbox |
| B | Typed key by key, 90 ms per key | Same sequence | Same checkbox |

The captcha is decided by Slack's server (`auth.captcha`) for an email sign-in on a device it doesn't recognise. Prefilling the email does not cause it, and removing the prefill would not avoid it. Every user gets this, because the partition starts with no Slack cookies, and the user already proved who they are in their browser one step earlier. The cloud IP probably makes the challenge more likely here, but it also shows in the desktop app on a normal connection.

The saved Parity Tester session (`SLACK_PARITY_STATE`) has expired (`invalid_auth`), so the signed-in experiments below could not run here.

## Options

| Option | Captcha | Second sign-in | Works with SSO, Google, passkeys | Risk |
| --- | --- | --- | --- | --- |
| **Browser handoff** with Slack's desktop sign-in key | None | None, one click in a browser that's already signed in | Yes, the browser already passed them | Undocumented; must be proven live |
| OAuth inside the `persist:slack` window (b2fc15e33, reverted in 162c7c0df) | Yes, once | Merged into one | Google may refuse embedded windows | Known to work, but the captcha stays |
| Current window, cleaned up | Yes | Yes | Partly | Status quo |
| "Sign in on mobile" QR (`app.slack.com/t/<team>/login/z-app-…`) | None | Scan/paste | Yes | Slack hides the QR until the user has signed in on mobile (Slack support, Jan 2026); not reliable |
| Read the Slack desktop app's cookie and token from disk | None | None | Yes | Keychain prompt, decrypts another app's secrets; rejected |
| Solve or bypass the captcha | — | — | — | Never |

### Recommended: browser handoff

This is how Slack's own desktop app signs in. It opens the browser, the browser's session mints a single-use sign-in key `slack://<TEAM>/magic-login/<id>-<hex>`, and the app redeems it. If the browser can't launch the app, Slack's fallback page (`https://<team>.slack.com/ssb/signin_redirect/fallback`) shows a **Copy sign-in key** button, and the app reads the key from the clipboard when it regains focus.

Avazal can do the same:

1. **Turn on Full sync** opens `https://<team>.slack.com/ssb/signin_redirect/fallback` in the default browser. Use the fallback page so the official Slack app, which owns `slack://`, does not grab the key.
2. The user is already signed in there from the OAuth step. They click **Copy sign-in key**.
3. On the next main-window `focus`, the desktop app reads the clipboard once, accepts only `slack://<TEAM>/magic-login/<id>-<hex>` for the expected team, clears it, and redeems it in `persist:slack` in a hidden window. Then it mints the token with the existing `tokens.mint` and calls `slack.turnOnFullSync`.
4. The Avazal card shows "Waiting for Slack…" with **Paste sign-in key** for clipboard managers and **Sign in here instead**, which opens the existing window.

Unknowns to prove with a signed-in browser before building:

- **The redemption request.** The key is a `slack://` URL; we need the HTTPS request Slack's app makes with it. Capture it by running the official Slack desktop app with `--remote-debugging-port` and redeeming a key, or by checking whether `https://<team>.slack.com/ssb/redirect`, `/z-app-…/magic-login/<id>` or `auth.loginMagicBulk` accepts it.
- **The `revoke_parent_session_if_ssb=1` parameter.** Slack's redirect adds it. Confirm the browser stays signed in after the handoff.
- **Account and team.** The key carries the team; check `auth.test` matches `connection.account.memberId` before turning on Full sync, as `sessionTeam` already does.

If redemption can't be done reliably, fall back to the next option.

### Fallback: one sign-in, in Avazal

If the handoff fails, keep the in-app window but make it the only sign-in and stop fighting Slack's page:

- **One sign-in, not two.** Run OAuth inside the `persist:slack` window again, so one Slack sign-in yields both the OAuth link and the web session (the b2fc15e33 flow, including the `/desktop/return` completion fix). The captcha shows at most once per machine.
- **Leave Slack's page alone.** Delete `preparePage` (email fill and cookie-banner click) and its 40-try polling. It doesn't prevent the captcha and breaks when Slack changes `data-qa`. Show the window as soon as it renders instead of waiting for the stored-session check.
- **Lead with Google, Apple and SSO.** They skip the email-code path. Check each one renders in Electron, since Google rejects some embedded browsers.

## Handling fixes that apply either way

- **No surprise window.** `noteWorkspaces` opens the sign-in window as soon as OAuth lands, with nothing in Avazal saying why. Instead, show the existing `SidebarFullSync` card at that moment, and open the sign-in only when the user clicks.
- **Report the outcome.** `signInSlack` resolves `void`, and failures only reach `console.error`. Return `signed_in | cancelled | wrong_account | failed`, and have the card say which: "Signed in as someone else", "Couldn't reach Slack, try again". Today a failed mint looks like nothing happened.
- **No silent timeout.** The 15-minute `SIGN_IN_TIMEOUT_MS` closes the window without telling the user. Drop it for the handoff, which has no window, and surface it as `cancelled` for the window.
- **Switch account without wiping.** `fresh: true` clears the whole partition, which signs out every Slack team on the machine. Sign out of only the mismatched team.

## Validation

- Unit: key parsing (team match, malformed, other team), outcome mapping, the `noteWorkspaces` change.
- Desktop e2e with the Slack fake: handoff with a clipboard key, paste fallback, cancel, wrong account.
- Real Slack (`test:real-slack`, after recapturing `SLACK_PARITY_STATE`): handoff from a signed-in browser context to a fresh partition, then `auth.test` and `subscriptions.thread.getTimestamps` succeed with no captcha.
