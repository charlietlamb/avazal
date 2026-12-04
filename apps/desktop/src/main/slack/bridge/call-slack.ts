import type { Schema } from "effect";
import { Effect } from "effect";
import { SlackWeb } from "../transport/web-api";

export const callSlack = <A, I>(
  teamId: string,
  method: string,
  params: Readonly<Record<string, string>>,
  schema: Schema.Schema<A, I>
) =>
  Effect.flatMap(SlackWeb, (web) => web.call(teamId, method, params, schema));
