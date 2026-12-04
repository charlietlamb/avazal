import { parseConcept, parseQualifier } from "./phrase-book";

export const testConcepts = [
  [
    "Add a grace period before suspending unpaid accounts|Delay suspension when an invoice is overdue|keep unpaid accounts active for a few days|overdue-grace",
    "Support purchase order numbers on invoices|Capture a PO reference at checkout|put our PO number on the invoice|po-number",
    "Offer annual discounts at renewal|Apply a loyalty percentage when a yearly plan renews|give a discount when an annual plan renews|renewal-discount",
    "Export receipts as PDF in bulk|Zip up customer receipts for download|download all receipts in one go|bulk-receipts",
    "Convert currencies using the daily rate|Use the end-of-day FX rate for multi-currency totals|price in the customer's currency at the daily rate|fx-daily-rate",
    "Split an invoice between two cost centers|Allow allocating one invoice across departments|divide a bill across departments|cost-center-split",
    "Warn when a coupon is about to lapse|Flag promo codes nearing their end date|highlight a coupon that's close to expiring|coupon-expiry",
  ],
  [
    "Add a read replica for reporting queries|Route analytics reads to the follower database|send reports to the replica|reporting-replica",
    "Compress large payloads in the queue|Gzip oversized messages before publishing|shrink big queue messages|queue-compression",
    "Add structured request ids to every log line|Propagate a correlation id through the services|trace one request across services|correlation-id",
    "Delete orphaned uploads nightly|Sweep unreferenced blobs on a schedule|clean up files nobody points at|orphan-sweep",
    "Surface slow queries in the admin console|Show the top offenders from the query log|see which queries are slow|slow-query-panel",
    "Pin the worker image by digest|Reference container images via sha instead of tag|deploy the exact worker image|image-digest",
    "Support IPv6 for the public endpoints|Listen on dual stack for the edge load balancer|reach the API over IPv6|ipv6-edge",
  ],
  [
    "Add a compact density option for tables|Offer a tighter row height in data grids|fit more rows on screen|compact-tables",
    "Allow uploading a custom avatar|Let members replace their profile picture|set my own profile photo|custom-avatar",
    "Show unread counts in the browser tab|Reflect the notification badge in the page title|see unread numbers in the tab|tab-badge",
    "Turn on autosave for long forms|Save drafts of lengthy forms as people type|not lose my work in a long form|form-autosave",
    "Add a skip-to-content link|Improve keyboard navigation with a skip link|jump past the navigation with the keyboard|skip-link",
    "Display relative dates with a tooltip for exact time|Hover to reveal the full timestamp|check the precise time on hover|date-tooltip",
    "Localize the onboarding checklist|Translate the getting-started steps|read the setup steps in my language|onboarding-i18n",
  ],
].map((area) => area.map(parseConcept));

export const testQualifiers = [
  "for agency clients|for customers managed by agencies",
  "for nonprofit orgs|for charitable accounts",
  "on legacy plans|for the older pricing tiers",
  "for APAC customers|in the Asia-Pacific region",
  "for read-only members|for viewer seats",
  "on the tablet app|in the iPad layout",
  "during the invite-only beta|for early-access testers",
  "in sandbox environments|for test-mode accounts",
  "for reseller tenants|for white-label workspaces",
  "once a workspace is archived|after an account is closed",
].map(parseQualifier);
