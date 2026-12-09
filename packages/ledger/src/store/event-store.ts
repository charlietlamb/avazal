import { Context, type Effect, type Stream } from "effect";
import type {
  CursorRejected,
  EventNotFound,
  StoreUnavailable,
  WorkNotFound,
} from "../schema/errors";
import type { EventQuery } from "../schema/events-get";
import type { SearchQuery, SearchResult } from "../schema/events-search";
import type { TailResult } from "../schema/events-tail";
import type { WriteItem } from "../schema/events-write";
import type { OrganizationId } from "../schema/ids";
import type { Format, LedgerEvent, ListFormat } from "../schema/ledger-event";
import type { LogFilter } from "../schema/log-filters";
import type { TimelineQuery, TimelineResult } from "../schema/timeline-get";
import type { WorkQuery, WorkView } from "../schema/work-get";
import type { WorkListQuery, WorkListResult } from "../schema/work-list";
import type { ActorSeen } from "./actors-seen";
import type { AppendRequest } from "./append-request";
import type { Viewer } from "./viewer";

export class EventStore extends Context.Tag("@avazal/ledger/EventStore")<
  EventStore,
  {
    readonly append: (
      orgId: OrganizationId,
      request: AppendRequest
    ) => Effect.Effect<readonly WriteItem[], StoreUnavailable>;
    readonly timeline: (
      query: TimelineQuery
    ) => Effect.Effect<
      TimelineResult,
      StoreUnavailable | CursorRejected,
      Viewer
    >;
    readonly event: (
      query: EventQuery
    ) => Effect.Effect<LedgerEvent, StoreUnavailable | EventNotFound, Viewer>;
    readonly work: (
      query: WorkQuery
    ) => Effect.Effect<WorkView, StoreUnavailable | WorkNotFound, Viewer>;
    readonly workList: (
      query: WorkListQuery
    ) => Effect.Effect<
      WorkListResult,
      StoreUnavailable | CursorRejected,
      Viewer
    >;
    readonly search: (
      query: SearchQuery
    ) => Effect.Effect<SearchResult, StoreUnavailable | CursorRejected, Viewer>;
    readonly tailAfter: (
      afterSeq: number,
      limit: number,
      format: ListFormat,
      filter: LogFilter
    ) => Effect.Effect<TailResult, StoreUnavailable, Viewer>;
    readonly actors: () => Effect.Effect<
      readonly ActorSeen[],
      StoreUnavailable,
      Viewer
    >;
    readonly watch: (
      afterSeq: number,
      waitMs: number
    ) => Effect.Effect<number, StoreUnavailable, Viewer>;
    readonly tail: (
      afterSeq: number,
      format: Format
    ) => Stream.Stream<LedgerEvent, StoreUnavailable, Viewer>;
  }
>() {}
