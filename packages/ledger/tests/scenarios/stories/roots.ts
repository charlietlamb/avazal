import { Effect } from "effect";
import type { Org } from "../harness/synthetic-org";
import { globexAsked, globexParked } from "./globex";
import { halcyonAsked, retriesReviewAsked } from "./questions";

export const halcyonAsk = (org: Org) =>
  Effect.map(halcyonAsked(org), (ask) => ({ ask: ask.subject }));

export const globexAsk = (org: Org) =>
  Effect.map(globexAsked(org), (ask) => ({ ask: ask.subject }));

export const globexPark = (org: Org) =>
  Effect.map(globexParked(org), ({ ask }) => ({ ask: ask.subject }));

export const retriesReview = (org: Org) =>
  Effect.map(retriesReviewAsked(org), (pull) => ({ pull }));
