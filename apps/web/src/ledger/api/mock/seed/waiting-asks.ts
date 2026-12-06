import { at } from "@/ledger/api/mock/clock";
import {
  type AskItem,
  chain,
  eng,
  support,
  waiting,
} from "@/ledger/api/mock/seed/ask-builders";
import { dan, maya, priya } from "@/ledger/api/mock/seed/people";

export const WAITING_ASKS: readonly AskItem[] = [
  waiting(
    "01halcyonssorenewal",
    "Any date for SSO? Halcyon won't renew without it",
    at(1, "10:40"),
    undefined,
    { source: "slack", name: "#sales" },
    chain("ENG-415", "SSO for Halcyon")
  ),
  waiting(
    "01acmerefundstwice",
    "Can Acme's refunds stop firing twice?",
    at(2, "10:50"),
    maya,
    support,
    chain("ENG-412", "Retry failed webhooks once")
  ),
  waiting(
    "01backfillarchived",
    "Will the backfill skip archived channels?",
    at(3, "10:50"),
    priya,
    eng,
    chain("ENG-418", "Backfill Slack history")
  ),
  waiting(
    "01digestweekends",
    "Can the digest skip weekends?",
    at(4, "10:50"),
    dan,
    eng,
    chain("ENG-424", "Unread counts for views")
  ),
];
