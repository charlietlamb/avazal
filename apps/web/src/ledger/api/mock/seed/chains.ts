import type { ChainSummary } from "@/ledger/api/contract/chain";
import type { PersonRef } from "@/ledger/api/contract/person";
import { at } from "@/ledger/api/mock/clock";
import { charlie, dan, maya, priya } from "@/ledger/api/mock/seed/people";

const chris: PersonRef = { id: "per_chris", name: "Chris Vega" };

export const CHAIN_PARTICIPANTS: Readonly<
  Record<string, readonly PersonRef[]>
> = { "ENG-412": [charlie, chris, priya, maya] };

export const seedChains = (): ChainSummary[] => [
  {
    id: "ENG-418",
    key: "ENG-418",
    title: "Backfill Slack history",
    state: "in_review",
    sources: ["linear", "capy", "github"],
    people: [dan, charlie, priya],
    lastEventAt: at(0, "10:20"),
  },
  {
    id: "ENG-409",
    key: "ENG-409",
    title: "Retry failed webhooks once",
    state: "deploy_failed",
    sources: ["linear", "slack", "vercel"],
    people: [dan],
    lastEventAt: at(0, "09:31"),
  },
  {
    id: "ENG-421",
    key: "ENG-421",
    title: "Person merge rules",
    state: "in_progress",
    sources: ["linear", "github"],
    people: [priya, maya],
    lastEventAt: at(1, "12:10"),
  },
  {
    id: "ENG-424",
    key: "ENG-424",
    title: "Unread counts for views",
    state: "todo",
    sources: ["linear", "slack"],
    people: [maya],
    lastEventAt: at(2, "15:30"),
  },
  {
    id: "ENG-412",
    key: "ENG-412",
    title: "Ledger ingest for Linear",
    state: "shipped",
    sources: ["linear", "github", "vercel", "slack"],
    people: [charlie, priya, maya],
    lastEventAt: at(0, "10:51"),
  },
  {
    id: "ENG-398",
    key: "ENG-398",
    title: "Blind index for Slack search",
    state: "shipped",
    sources: ["linear", "capy", "github", "vercel"],
    people: [priya],
    lastEventAt: at(3, "16:05"),
  },
  {
    id: "ENG-401",
    key: "ENG-401",
    title: "Neutral focus ring",
    state: "shipped",
    sources: ["linear", "github", "vercel"],
    people: [charlie],
    lastEventAt: at(3, "11:20"),
  },
];
