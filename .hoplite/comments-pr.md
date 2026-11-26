## Summary
- Preserve the optional newer-comments continuation from the merged backend contract and send opaque `comments:` cursors directly to the server, never desktop Slack's older-timestamp path.
- Show an honest partial-page explanation and Load newer action. Disable only continuation loading until the server deadline; older-page behavior remains unchanged.
- Keep loaded comments during pagination errors and preserve manual retry, auth, cancellation and background-refresh behavior.

## Compatibility and deployment
Frontend-only, additive follow-up to #669. Works with the currently deployed API, which omits continuation. Does not claim the backend fixes are deployed or explain every historical comments incident. Search #652 and Delete #667 remain on their explicit deployment holds.

## Verification
- Routing regression confirmed failing before fix. Ten focused read/query tests pass, including server-only opaque cursor routing and unchanged numeric desktop cursors.
- Five API-backed headless comments flows pass: light/dark forward continuation cooldown/error/retry/completion, older paging/posting, retained background-error cache/manual retry, and lost-response posting retry.
- Repository lint/format, typecheck (32 tasks), knip and tests pass (2,531 web tests).
- Independent read-only review found no actionable defects.
- Fresh running-app light/dark captures inspected. No real-user data or visible Electron QA.

![Light comments continuation](https://api.hoplite.sh/api/attachments/d15f1446c4a14afb922088d94940f0eb?w=466&h=950)
![Dark comments continuation](https://api.hoplite.sh/api/attachments/9625fbebca1545e298e0077135fe4705?w=466&h=950)
