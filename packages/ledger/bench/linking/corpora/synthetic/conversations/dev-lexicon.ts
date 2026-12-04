import { type Lexicon, parseTerms } from "./lexicon";

export const devLexicon: Lexicon = {
  channels: [
    "billing-eng",
    "growth-pod",
    "platform-chat",
    "support-triage",
    "mobile-crew",
    "data-room",
  ],
  codes: ["QWK", "FRN", "BRM", "LTH", "VSP", "NRD"],
  repos: ["api", "web", "mobile", "worker"],
  verbs: parseTerms(`
Cap|cap|put a ceiling on
Retry|retry|run again
Dedupe|remove duplicates from|stop repeating
Backfill|fill in missing rows for|backfill
Mask|hide sensitive bits of|redact
Paginate|split into pages|chunk up
`),
  objects: parseTerms(`
invoice export|the invoice download|exported invoices
webhook delivery|outbound webhooks|webhook calls
audit log|the audit trail|activity history
seat count|the seat tally|licence counts
search index|search results|the search index
session token|login sessions|session cookies
email digest|the daily digest email|digest mails
csv import|spreadsheet uploads|csv uploads
`),
  quals: parseTerms(`
for archived workspaces|on archived workspaces|for closed workspaces
under load|when traffic spikes|during busy hours
on mobile|in the phone app|on phones
after timezone change|after someone changes timezone|when a user switches timezone
for trial accounts|on trial plans|for people still on trial
in the EU region|for european customers|on the eu cluster
`),
};
