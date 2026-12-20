import type {
  MailAccountStatus,
  MailAccountStatusTag,
} from "@avazal/schema/mail/events";
import { Schema } from "effect";

type StatusTag = MailAccountStatusTag;

export const SYNCING_STATUSES = [
  "Backfilling",
  "Live",
  "Degraded",
] as const satisfies readonly StatusTag[];

export const BACKFILLING_STATUSES = [
  "Connecting",
  "Backfilling",
  "Degraded",
] as const satisfies readonly StatusTag[];

export const INACTIVE_STATUSES = [
  "ReauthRequired",
  "Disconnected",
] as const satisfies readonly StatusTag[];

const inactive: ReadonlySet<StatusTag> = new Set(INACTIVE_STATUSES);

export const isActive = (status: MailAccountStatus) =>
  !inactive.has(status._tag);

export const GMAIL_SCOPE_MISSING = "gmail scope missing";

export const AccountSignal = Schema.Union(
  Schema.TaggedStruct("BackfillStarted", {}),
  Schema.TaggedStruct("BackfillCompleted", {}),
  Schema.TaggedStruct("SyncFailed", { reason: Schema.String }),
  Schema.TaggedStruct("SyncRecovered", {}),
  Schema.TaggedStruct("AuthRevoked", {
    reason: Schema.optional(Schema.Literal(GMAIL_SCOPE_MISSING)),
  }),
  Schema.TaggedStruct("Reconnected", {}),
  Schema.TaggedStruct("Disconnect", {})
);
export type AccountSignal = typeof AccountSignal.Type;
type SignalTag = AccountSignal["_tag"];
type SignalOf<T extends SignalTag> = Extract<AccountSignal, { _tag: T }>;

const status = <T extends StatusTag>(
  value: Extract<MailAccountStatus, { _tag: T }>
): MailAccountStatus => value;

const connecting = status({ _tag: "Connecting" });
const backfilling = status({ _tag: "Backfilling" });
const live = status({ _tag: "Live" });
const reauthRequired = status({ _tag: "ReauthRequired" });
const disconnected = status({ _tag: "Disconnected" });
const degraded = (signal: SignalOf<"SyncFailed">) =>
  status({ _tag: "Degraded", reason: signal.reason });

const transitions = {
  Connecting: {
    BackfillStarted: () => backfilling,
    AuthRevoked: () => reauthRequired,
    Disconnect: () => disconnected,
  },
  Backfilling: {
    BackfillCompleted: () => live,
    SyncFailed: degraded,
    AuthRevoked: () => reauthRequired,
    Disconnect: () => disconnected,
  },
  Live: {
    SyncFailed: degraded,
    AuthRevoked: () => reauthRequired,
    Disconnect: () => disconnected,
  },
  Degraded: {
    BackfillCompleted: () => live,
    SyncFailed: degraded,
    SyncRecovered: () => live,
    AuthRevoked: () => reauthRequired,
    Disconnect: () => disconnected,
  },
  ReauthRequired: {
    AuthRevoked: (signal: SignalOf<"AuthRevoked">) =>
      signal.reason === GMAIL_SCOPE_MISSING ? reauthRequired : undefined,
    Reconnected: () => connecting,
    Disconnect: () => disconnected,
  },
  Disconnected: {},
} satisfies {
  readonly [S in StatusTag]: {
    readonly [G in SignalTag]?: (
      signal: SignalOf<G>
    ) => MailAccountStatus | undefined;
  };
};

type Transitions = typeof transitions;

export type SignalFor<S extends MailAccountStatus> = S extends MailAccountStatus
  ? SignalOf<keyof Transitions[S["_tag"]] & SignalTag>
  : never;

export const transition = <S extends MailAccountStatus>(
  current: S,
  signal: SignalFor<S>
): MailAccountStatus | undefined => {
  const table: Partial<
    Record<SignalTag, (signal: never) => MailAccountStatus | undefined>
  > = transitions[current._tag];
  return table[signal._tag]?.(signal as never);
};
