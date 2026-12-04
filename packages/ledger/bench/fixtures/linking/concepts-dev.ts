import { parseConcept, parseQualifier } from "./phrase-book";

export const devConcepts = [
  [
    "Send a reminder before a card on file expires|Notify customers ahead of card expiry|email people before their card expires|card-expiry-reminder",
    "Allow partial refunds from the invoice page|Support refunding part of an invoice amount|refund only part of an invoice|partial-refund",
    "Show proration preview when changing plans|Preview the prorated charge before a plan switch|preview what a plan change will cost|proration-preview",
    "Group usage charges by project on the statement|Break usage line items down per project|split usage lines by project|usage-by-project",
    "Pause billing for a customer on request|Add a billing hold switch for accounts|put an account's billing on hold|billing-hold",
    "Round line totals to the currency minor unit|Apply minor-unit rounding to each invoice line|round every line to the currency's minor unit|minor-unit-rounding",
    "Retry failed payments on a smarter schedule|Space out dunning retries with backoff|retry declined cards with a backoff|dunning-backoff",
  ],
  [
    "Cap concurrent exports per workspace|Add a per-workspace limit on running exports|limit how many exports run at once|export-concurrency",
    "Make background jobs resumable after a deploy|Persist job progress so restarts continue where they left off|resume jobs after a restart|resumable-jobs",
    "Rotate API keys without downtime|Support overlapping old and new API keys during rotation|rotate a key without breaking clients|key-rotation",
    "Add audit entries for permission changes|Record role edits in the audit trail|log every role change|role-audit",
    "Expire stale invite links|Invalidate pending invitations after seven days|auto-expire old invites|invite-expiry",
    "Throttle webhook retries per endpoint|Back off webhook redelivery when an endpoint keeps failing|slow down retries to a failing endpoint|webhook-throttle",
    "Return a clear error when a quota is exceeded|Surface quota exhaustion as a 429 with details|tell callers when they hit a quota|quota-error",
  ],
  [
    "Remember the last used filter on the activity page|Persist activity filters between visits|keep the filter I picked last time|sticky-filter",
    "Add keyboard shortcuts to the command bar|Wire up hotkeys for the quick switcher|open the switcher from the keyboard|switcher-hotkey",
    "Show an empty state for new workspaces|Add a first-run empty view to the dashboard|greet a brand new workspace with something useful|first-run-empty",
    "Let people reorder pinned items|Support drag-to-reorder for pins in the sidebar|drag pinned items into a new order|pin-reorder",
    "Make the settings page work on narrow screens|Fix the cramped settings layout on small viewports|use the settings page on a phone|settings-responsive",
    "Add a dark variant of the status badges|Ship dark-theme colors for status chips|read the status badges in dark mode|badge-dark",
    "Preview attachments without downloading them|Open file previews inline in the viewer|look at an attachment without downloading|inline-preview",
  ],
].map((area) => area.map(parseConcept));

export const devQualifiers = [
  "for enterprise accounts|for large customers",
  "on trial workspaces|during the free trial",
  "for sub-accounts|for child organizations",
  "in the EU region|for European tenants",
  "for admins only|behind an admin check",
  "on mobile|in the phone layout",
  "for self-serve customers|for the self-service tier",
  "for internal tenants|on staff workspaces",
  "for partner resellers|for channel partners",
  "after a plan downgrade|when a plan is lowered",
].map(parseQualifier);
