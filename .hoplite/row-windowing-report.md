# Todo follow-up report

## Row windowing
All row shells remain mounted; expensive contents are viewport-windowed, focused rows remain live through inline/portaled editing, and focus/reveal/scroll restoration use table scope. Latest deep Item-details round trip passes with exact scroll and row focus restored. Independent review found no actionable regressions in the row-windowing diff. Current main was merged into the feature branch before final checks. No new API or migrations.

Fresh screenshots and measurements are in .hoplite/artifacts/row-windowing. Mounted cells in the 100-row fixture: baseline 500 before/200 after split, current 140 before/58 after; scroll height stays 3668px and all 100 shells stay present. Render counts depend on timing; final current run counted 5485 renders, historical baseline probe 12803.

Verification: six row-windowing browser checks passed together, then the corrected Item-details deep-scroll check passed independently. Repository fix/check/typecheck/knip/tests pass. Existing document-picker timeout was reproduced on baseline and is not counted as passing. No visible Electron QA.

A separate shared lazy-menu cold-pointer activation problem was reproduced: dormant Item actions becomes a live trigger with aria-expanded=false after the click. Keyboard opening works; the final deep-scroll regression uses keyboard menu opening. Shared dropdown code is unchanged in this PR. The event-order cause remains unconfirmed.

## Comments PR #654
Merged; bounded and cancellable Todo comment reads with cached-comment retention on background failure, authorization visibility, manual retry, and cancellation of subsequent stages. Desktop read + normalization share a 30-second deadline before server fallback; fallback has its own 30-second deadline. Eight targeted tests and prior fresh headless regressions passed. The hanging bridge/normalization behavior was reproduced; its connection to the original reported production incident is NOT confirmed. No backend comments diagnosis changes were made.

## Message-picker PR #652
Remains open and unmerged pending supported branch API deployment verification. Run 45089298567 job 137415341846 has no steps and annotation: The job was not started because recent account payments have failed or your spending limit needs to be increased. Its retry already repeated that failure. No repeated retry or billing bypass attempted. Direct AWS deployment lacked credentials; executor MCP returned HTTP 401. Current PR checks being green does not verify the API deployment.

## Landing outcome
Row-windowing PR #656 merged by squash on 2026-11-23 at 01:17:49 UTC, commit aa698de04. Exact PR head had successful Vercel and Preview Comments checks, CLEAN/MERGEABLE state, no reviews or unresolved review threads. The merged main tree matches the locally verified feature tree. Post-merge production Vercel rollout was still pending at the final inspection; no production UI verification is claimed. PR review/check update subscriptions are registered. Message-picker #652 is still OPEN at its unchanged head.
