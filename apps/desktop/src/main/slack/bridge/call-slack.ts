import type { Schema } from "effect";
import { Effect } from "effect";
import { SlackWeb } from "../transport/web-api";

/* Handlers run with the bridge's SlackWeb provided; this spares each one the lookup. */
export const callSlack = <A, I>(
  teamId: string,
  method: string,
  params: Readonly<Record<string, string>>,
  schema: Schema.Schema<A, I>
) =>
  Effect.flatMap(SlackWeb, (web) => web.call(teamId, method, params, schema));
