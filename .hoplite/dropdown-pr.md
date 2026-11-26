## Summary
Focus shortcut targets before clicking, re-reading the ref after focus. This wakes a dormant shared dropdown through its existing focus path and clicks the upgraded trigger exactly once. Previously pressing F on a cold Todo sheet never opened Filter because programmatic click alone did not wake the lazy trigger.

Keep lazy mounting, normal pointer/keyboard behavior and disabled focus/click semantics. No new click replay or duplicate consumer callback.

## Verification
- Cold F-shortcut DOM regression failed before the fix. Enabled/disabled cases now pass, including exactly-once consumer click and disabled focus preservation.
- API-backed cold F filter shortcut passes without prewarming the Filter trigger.
- Light/dark status-picker keyboard, selection, clear and focus regressions pass (3 headless flows total).
- Repository lint/format, typecheck (32 tasks), knip and tests pass.
- Independent review endorsed focused shortcut activation rather than replaying a dormant click.
- No API or deployment change. Delete #667 and search #652 remain held for API deployment.
