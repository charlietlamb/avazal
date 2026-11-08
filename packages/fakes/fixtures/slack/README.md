# Slack fixtures

Captured, scrubbed real Slack responses and Socket Mode envelopes land here via:

```sh
bun --cwd packages/slack slack:capture
```

The fake's seed helpers may load `fixtures/*.json` when present. The default workspace does not depend on them.
