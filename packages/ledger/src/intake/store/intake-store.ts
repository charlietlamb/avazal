import {
  Context,
  type Duration,
  type Effect,
  type Option,
  type Redacted,
} from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { OrganizationId, SourceId } from "../../schema/ids";
import type { Mapping } from "../../sources/generic/mapping";
import type { DoorResult, NewDelivery, StoredPayload } from "../delivery";
import type {
  GithubAppActive,
  SlackReinstallRequired,
  SourceNotRemovable,
  SourceQuotaReached,
} from "../intake-errors";
import type { ClaimedRow, Finished, Output } from "./delivery-claims";
import type { DeliveryPage, DeliveryQuery } from "./delivery-listing";
import type { LastEvent } from "./last-events";
import type { NewSource, SourcePatch, SourceRecord } from "./source-record";

export interface Claimed {
  readonly payload: Option.Option<StoredPayload>;
  readonly row: ClaimedRow;
  readonly token: string;
}

export class IntakeStore extends Context.Tag("@avazal/ledger/IntakeStore")<
  IntakeStore,
  {
    readonly locate: (
      sourceId: string
    ) => Effect.Effect<Option.Option<OrganizationId>, StoreUnavailable>;
    readonly source: (
      orgId: string,
      sourceId: string,
      includeInternal?: boolean
    ) => Effect.Effect<Option.Option<SourceRecord>, StoreUnavailable>;
    readonly createSource: (
      orgId: string,
      source: NewSource
    ) => Effect.Effect<
      SourceId,
      StoreUnavailable | SourceQuotaReached | GithubAppActive
    >;
    readonly sources: (
      orgId: string
    ) => Effect.Effect<readonly SourceRecord[], StoreUnavailable>;
    readonly lastEvents: (
      orgId: string,
      sourceIds: readonly string[]
    ) => Effect.Effect<ReadonlyMap<string, LastEvent>, StoreUnavailable>;
    readonly updateSource: (
      orgId: string,
      sourceId: string,
      patch: SourcePatch
    ) => Effect.Effect<
      boolean,
      StoreUnavailable | GithubAppActive | SlackReinstallRequired
    >;
    readonly removeSource: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<boolean, StoreUnavailable | SourceNotRemovable>;
    readonly rotateSecret: (
      orgId: string,
      sourceId: string,
      fresh: Redacted.Redacted<string>
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly deliveries: (
      orgId: string,
      sourceId: string,
      query: DeliveryQuery
    ) => Effect.Effect<Option.Option<DeliveryPage>, StoreUnavailable>;
    readonly store: (
      orgId: string,
      delivery: NewDelivery
    ) => Effect.Effect<DoorResult, StoreUnavailable>;
    readonly claim: (
      limit: number
    ) => Effect.Effect<readonly Claimed[], StoreUnavailable>;
    readonly finish: (
      claimed: Claimed,
      finished: Finished
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly defer: (
      claimed: Claimed,
      wait: Duration.Duration
    ) => Effect.Effect<void, StoreUnavailable>;
    readonly slots: (
      orgId: string,
      deliveryId: string
    ) => Effect.Effect<ReadonlyMap<string, string>, StoreUnavailable>;
    readonly currents: (
      orgId: string,
      logicalIds: readonly string[]
    ) => Effect.Effect<ReadonlyMap<string, string>, StoreUnavailable>;
    readonly remap: (
      orgId: string,
      sourceId: string,
      mapping: Mapping | undefined
    ) => Effect.Effect<Option.Option<string>, StoreUnavailable>;
    readonly record: (
      orgId: string,
      deliveryId: string,
      outputs: readonly Output[]
    ) => Effect.Effect<void, StoreUnavailable>;
  }
>() {}
