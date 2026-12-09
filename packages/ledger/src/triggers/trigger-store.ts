import { Context, type Effect } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { FireId, TriggerId } from "../schema/ids";
import type {
  GmailTriggerMailbox,
  LedgerTrigger,
  LedgerTriggerDraft,
  LedgerWhen,
  RecordedTriggerChannel,
  TriggerChannel,
  TriggerUpdate,
} from "../schema/trigger";
import type {
  OrganizationAdminRequired,
  RunNotFound,
  RunNotRetryable,
  TriggerNotFound,
  TriggerQuotaReached,
  TriggerUnsupported,
} from "../schema/trigger-errors";
import type { PastMatches, Run, RunsQuery } from "../schema/trigger-runs";
import type { Viewer } from "../store/viewer";

type Call<A, E = never> = Effect.Effect<A, E | StoreUnavailable, Viewer>;

export class TriggerStore extends Context.Tag("@avazal/ledger/TriggerStore")<
  TriggerStore,
  {
    readonly eventTriggers: boolean;
    readonly gmailMailbox: Call<typeof GmailTriggerMailbox.Type | undefined>;
    readonly semanticConditions: boolean;
    readonly recordedChannels: Call<
      readonly (typeof RecordedTriggerChannel.Type)[]
    >;
    readonly organizationChannels: Call<
      readonly (typeof RecordedTriggerChannel.Type)[]
    >;
    readonly list: Call<readonly LedgerTrigger[]>;
    readonly channels: Call<readonly TriggerChannel[]>;
    readonly get: (id: TriggerId) => Call<LedgerTrigger, TriggerNotFound>;
    readonly create: (
      draft: LedgerTriggerDraft
    ) => Call<
      LedgerTrigger,
      OrganizationAdminRequired | TriggerUnsupported | TriggerQuotaReached
    >;
    readonly update: (
      update: TriggerUpdate
    ) => Call<
      LedgerTrigger,
      OrganizationAdminRequired | TriggerNotFound | TriggerUnsupported
    >;
    readonly remove: (
      id: TriggerId
    ) => Call<void, OrganizationAdminRequired | TriggerNotFound>;
    readonly preview: (
      when: LedgerWhen
    ) => Call<PastMatches, TriggerUnsupported>;
    readonly runs: (query: RunsQuery) => Call<readonly Run[]>;
    readonly retry: (id: FireId) => Call<Run, RunNotFound | RunNotRetryable>;
  }
>() {}
