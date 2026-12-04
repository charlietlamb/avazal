import { HttpApiSchema } from "@effect/platform";
import { Context, type Effect, Schema } from "effect";
import type { EventInput, LedgerEvent } from "./event";
import type {
  ChainQuery,
  ChainResult,
  PeopleQuery,
  PeopleResult,
  SearchQuery,
  SearchResult,
  TimelineQuery,
  TimelineResult,
  WriteQuery,
  WriteResult,
} from "./read";
import type { DeployMatch, TriggerQuery, TriggerResult } from "./trigger";

export class StoreError extends Schema.TaggedError<StoreError>()(
  "StoreError",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 500 })
) {}

export class NotFound extends Schema.TaggedError<NotFound>()(
  "NotFound",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class InvalidQuery extends Schema.TaggedError<InvalidQuery>()(
  "InvalidQuery",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class Viewer extends Context.Tag("@avazal/ledger/Viewer")<
  Viewer,
  {
    readonly orgId: string;
  }
>() {}

type Operation<Q, A, E = never> = (
  query: Q
) => Effect.Effect<A, StoreError | E, Viewer>;

export interface AppendOptions {
  readonly bases?: ReadonlyArray<
    ReadonlyArray<"asserted" | "derived" | "verified"> | undefined
  >;
  readonly summaryOnly?: boolean;
}

export class EventStore extends Context.Tag("@avazal/ledger/EventStore")<
  EventStore,
  {
    readonly people: Operation<
      typeof PeopleQuery.Type,
      typeof PeopleResult.Type
    >;
    readonly timeline: Operation<
      typeof TimelineQuery.Type,
      typeof TimelineResult.Type,
      InvalidQuery
    >;
    readonly chain: Operation<
      typeof ChainQuery.Type,
      typeof ChainResult.Type,
      NotFound
    >;
    readonly search: Operation<
      typeof SearchQuery.Type,
      typeof SearchResult.Type,
      InvalidQuery
    >;
    readonly write: Operation<typeof WriteQuery.Type, typeof WriteResult.Type>;
    readonly append: (
      sourceId: string,
      events: readonly EventInput[],
      options?: AppendOptions
    ) => Effect.Effect<typeof WriteResult.Type, StoreError, Viewer>;
    readonly matchDeploy: Operation<
      Pick<LedgerEvent, "id" | "type">,
      readonly (typeof DeployMatch.Type)[]
    >;
    readonly trigger: Operation<
      typeof TriggerQuery.Type,
      typeof TriggerResult.Type,
      NotFound
    >;
  }
>() {}
