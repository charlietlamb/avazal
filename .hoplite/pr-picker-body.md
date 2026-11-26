## Summary
- Keep the Todo document picker responsive by loading the library before attachment selection and reusing its query cache.
- Reuse recent Slack access confirmations for library metadata while deduplicated, service-scoped background checks run with an eight-request limit. Missing/expired confirmations still block for authorization, denials invalidate confirmations, and busy responses never extend expiry. Document reads retain foreground authorization.
- Open attached documents in an Avazal app tab using existing tab routing, preserving the Todo tab, create draft, and any split pane.

## Verification
- Root fix, check, typecheck, knip, and test gates pass; the web test suite reports 2,490 passing tests.
- Focused access-confirmation tests: 15 passing, covering delayed checks, deduplication, bounded concurrency, expiry, denial, provider busy responses, and scope cleanup.
- Production-mode headless picker suite: 4/4 passing. The final screenshot/recording flow was rerun successfully after waiting for transitions; the document backlink regression also passed.
- Seeded library: 40 Slack canvases and 10 local documents. With 250ms Slack latency and 250ms file latency: list 180ms, cold picker 22ms, warm picker 27ms. With 250ms Slack latency and 1500ms file latency: list 154ms, cold picker 24ms, warm picker 27ms. Each warm-cache flow used one library request.
- Verified draft/title/attachment retention, attachment removal, document-tab reuse, Todo tab preservation, and split-pane preservation; no page errors in the attachment flow.
- Evidence uses hermetic fake-provider data; real Slack and native Electron were not exercised.

### Light picker
![Light picker](https://api.hoplite.sh/api/attachments/176657e658ca4e2897b4e3567386a6c6?w=1440&h=900)

### Dark picker
![Dark picker](https://api.hoplite.sh/api/attachments/d5a8c67f4b4e49d5afdd9a86a7da0b75?w=1440&h=900)

### Document app tab
![Document app tab](https://api.hoplite.sh/api/attachments/5f70ad6a3208459c9001ca9950f93c66?w=1440&h=900)

[Short attachment flow recording](/api/attachments/af1d8295243a4c1081a84f6d1f2d9cf7?media=video&w=1440&h=900)
