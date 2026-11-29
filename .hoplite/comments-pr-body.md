## Summary
Bound Todo comment reads so a hanging desktop bridge or normalization request cannot leave the pane waiting indefinitely. Desktop reading and normalization share a 30-second deadline before server fallback; server fallback also has a 30-second deadline. Query cancellation stops further stages and aborts HTTP reads.

Preserve existing comments on background refresh failure, visible errors, real manual retry and original authorization errors. No server changes or API contract changes. Desktop IPC cannot itself be cancelled, but late completion cannot continue into normalization or fallback after cancellation.

This fixes a demonstrated hanging-request failure mode; it does not establish that this was the cause of the reported production incident. Backend incident diagnosis remains separate.

## Verification
- Fail-first: both hanging desktop and normalization regressions timed out before the fix.
- Eight targeted tests cover deadlines, cancellation through fallback, original 403 errors, retained cache and genuine retry.
- Six headless comment tests passed; fresh focused background-refresh regression passed again against final code.
- Repository format/lint, typecheck, knip and tests pass; independent review found no actionable issues.
- Headless fake Slack only; live Slack and native desktop not exercised.

### Failed refresh retains comments
![Failed refresh retains comments](https://api.hoplite.sh/api/attachments/9f073914ecba46dc825551885881c859?w=466&h=950)

### Manual retry recovers
![Manual retry recovers](https://api.hoplite.sh/api/attachments/8db9252a57a74be196ebfccbbbee715a?w=466&h=950)
