## Summary
Wake a dormant shared dropdown when a keyboard shortcut activates its trigger with programmatic click. Previously the trigger listened only for focus/pointer events, so pressing F on a cold Todo sheet never opened Filter. Reuse the existing press activation and focus path; keep lazy mounting and disabled behavior.

## Verification
- Cold programmatic-click regression failed before the fix, then both enabled/disabled DOM cases pass.
- API-backed cold F filter shortcut passes without focusing/prewarming the Filter trigger.
- Light/dark status-picker keyboard, selection, clear and focus regressions pass (3 headless flows total).
- Repository lint/format, typecheck (32 tasks), knip and tests pass.
- No API or deployment change. Delete #667 and search #652 remain held for API deployment.
