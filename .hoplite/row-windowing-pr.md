## Summary
Window expensive Todo contents at the row level while retaining all fixed-height row shells. Rows near the viewport mount together; focused rows remain mounted through inline editing and portaled pickers. Keyboard reveal, editor traversal, and message-return restoration are scoped to the originating table so split panes do not steal focus.

Capture the source table before asynchronous message navigation, including jumps from Item details. Remove the older first-screen slicing boundary.

## Verification
- Repository format/lint, typecheck, knip, and unit tests pass after merging current main.
- Headless browser coverage exercises split layout, deep scrolling and stable scroll height, arrow/j/k navigation, Tab/Shift+Tab, saved inline drafts, portaled assignees, grouped List layout, and the deep Item-details message-return round trip.
- Independent read-only review found no actionable regressions.
- At 1440px, the 100-item fixture retains 100 row shells and a 3,668px scroll height. Mounted cells fall from the baseline's 500 to 140 before splitting, and from 200 to 58 after splitting. Render totals are timing-sensitive; mounted-cell counts and scroll geometry are the stable comparison.
- Existing document-picker e2e timeout was independently reproduced on the clean baseline; it is not treated as passing coverage here.
- The deep Item-details round trip opens Item actions by keyboard. Cold pointer activation was observed to wake the existing shared lazy-menu trigger without opening it; that shared-menu behavior is unchanged by this diff.
- No API changes or migrations. No visible Electron QA on the working desktop.

### Light
![Todo split, light](https://dlzlyg5a5kv7c.cloudfront.net/b6f587ecee894e4985d1ee65ae8cac9ad37d928dc9194222b55241645180afc7.png)

### Dark
![Todo split, dark](https://dlzlyg5a5kv7c.cloudfront.net/2a4404d0377a4d7398e716ade1cf8591a62f478d72414e8a8f087a4332de65ca.png)
