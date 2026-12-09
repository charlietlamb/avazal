import { triggerEvents } from "@avazal/ledger/triggers/catalogue";
import type {
  DashboardOperations,
  ServerInput,
} from "@/ledger/api/contract/server-operations";
import { LedgerError } from "@/ledger/api/ledger-error";
import { readFixture } from "@/ledger/api/mock/fixture";
import { found, type HandlersOf } from "@/ledger/api/mock/handler";
import {
  hashedId,
  recordedTriggerChannels,
  TRIGGER_CHANNELS,
} from "@/ledger/api/mock/seed/triggers";
import type { MockStore } from "@/ledger/api/mock/store";

type TriggerHandlers = Pick<
  HandlersOf<DashboardOperations>,
  | "runs.list"
  | "runs.retry"
  | "triggers.channels"
  | "triggers.recordedChannels"
  | "triggers.organizationChannels"
  | "triggers.create"
  | "triggers.delete"
  | "triggers.events"
  | "triggers.get"
  | "triggers.list"
  | "triggers.update"
>;

const triggerOf = (store: MockStore, id: string) =>
  found(
    "triggers.get",
    store.triggers.find((trigger) => trigger.id === id),
    id
  );

const postable = new Set(TRIGGER_CHANNELS.map(({ id }) => id));

const OR = new Intl.ListFormat("en", { type: "disjunction" });

const refuseUnpostable = (
  operation: "triggers.create" | "triggers.update",
  { refs = [] }: Pick<ServerInput<"triggers.create">, "refs">
) => {
  const problems = [
    ...new Set(
      refs.filter(({ id }) => !postable.has(id)).map(({ label }) => `#${label}`)
    ),
  ];
  if (problems.length > 0) {
    throw new LedgerError(operation, 422, {
      _tag: "TriggerUnsupported",
      problems,
      hint: `The Avazal bot isn't in ${OR.format(problems)}, so it can't post there.`,
    });
  }
};

const requireReadyMailbox = (
  operation: "triggers.create" | "triggers.update",
  { when }: Pick<ServerInput<"triggers.create">, "when">
) => {
  const [source] = when.sources;
  if (
    source._tag === "GmailReceived" &&
    source.mailboxId !== readFixture().gmailTriggerMailbox?.id
  ) {
    throw new LedgerError(operation, 422, {
      _tag: "TriggerUnsupported",
      problems: ["This Gmail mailbox isn't ready to receive trigger events."],
      hint: "Check your Gmail connection and try again.",
    });
  }
};

type TriggerDraft = ServerInput<"triggers.create">;

const gmailDm = (draft: TriggerDraft) =>
  draft.when.sources[0]._tag === "GmailReceived" &&
  draft.routes[0]._tag === "Me";

const requireGmailSlack = (
  operation: "triggers.create" | "triggers.update",
  store: MockStore,
  draft: TriggerDraft,
  previous?: TriggerDraft
) => {
  if (draft.when.sources[0]._tag !== "GmailReceived") {
    return;
  }
  const needsNote = !gmailDm(draft) && previous?.routes[0]._tag !== "InAvazal";
  const needsSlack =
    gmailDm(draft) &&
    !store.inboxSettings.slackConnected &&
    (previous === undefined || !gmailDm(previous));
  let hint: string | null = null;
  if (needsNote) {
    hint = "New Gmail triggers need a note to DM you.";
  } else if (needsSlack) {
    hint = "Connect Slack to get Gmail trigger DMs.";
  }
  if (hint !== null) {
    throw new LedgerError(operation, 422, {
      _tag: "TriggerUnsupported",
      problems: [hint],
      hint,
    });
  }
};

export const triggerHandlers: TriggerHandlers = {
  "triggers.list": (store) => ({ items: store.triggers }),
  "triggers.channels": () => ({ items: [...TRIGGER_CHANNELS] }),
  "triggers.recordedChannels": () => ({ items: recordedTriggerChannels() }),
  "triggers.organizationChannels": () => ({
    items: recordedTriggerChannels(),
  }),
  "triggers.events": () => {
    const { gmailTriggerMailbox, slackTriggers } = readFixture();
    return {
      items: triggerEvents(slackTriggers),
      ...(gmailTriggerMailbox === undefined
        ? {}
        : { gmailMailbox: gmailTriggerMailbox }),
    };
  },
  "triggers.get": (store, { id }) => triggerOf(store, id),
  "triggers.create": (store, draft) => {
    requireReadyMailbox("triggers.create", draft);
    requireGmailSlack("triggers.create", store, draft);
    refuseUnpostable("triggers.create", draft);
    const now = new Date().toISOString();
    const created = {
      ...draft,
      id: hashedId("trg"),
      ownerId: store.viewer.person.id,
      postIn: [],
      enabled: true,
      enabledAt: now,
      lastRunAt: null,
      createdAt: now,
    };
    store.triggers = [...store.triggers, created];
    return created;
  },
  "triggers.update": (store, { draft, enabled, id }) => {
    const current = triggerOf(store, id);
    if (draft !== undefined) {
      refuseUnpostable("triggers.update", draft);
      requireGmailSlack("triggers.update", store, draft, current);
    }
    if (
      (enabled ?? current.enabled) &&
      (draft !== undefined || !current.enabled)
    ) {
      requireReadyMailbox("triggers.update", draft ?? current);
    }
    const { condition: _, refs: __, ...required } = current;
    const next = {
      ...(draft === undefined ? current : { ...required, ...draft }),
      ...(enabled === undefined ? {} : { enabled }),
    };
    store.triggers = store.triggers.map((trigger) =>
      trigger.id === id ? next : trigger
    );
    return next;
  },
  "triggers.delete": (store, { id }) => {
    triggerOf(store, id);
    store.triggers = store.triggers.filter((trigger) => trigger.id !== id);
    store.runs = store.runs.filter(({ triggerId }) => triggerId !== id);
    return { id };
  },
  "runs.list": (store, { triggerId }) => ({
    items: store.runs.filter(
      (run) => triggerId === undefined || run.triggerId === triggerId
    ),
  }),
  "runs.retry": (store, { id }) => {
    const failed = found(
      "runs.retry",
      store.runs.find((run) => run.id === id),
      id
    );
    if (
      failed.status !== "not_sent" ||
      triggerOf(store, failed.triggerId).when.sources[0]._tag ===
        "GmailReceived"
    ) {
      throw new LedgerError("runs.retry", 409, {
        _tag: "RunNotRetryable",
        id,
        hint: "Only a run that wasn't sent can be retried. A message Slack may have delivered is never sent again.",
      });
    }
    const retried = {
      ...failed,
      status: "sent" as const,
      reason: null,
      settledAt: new Date().toISOString(),
    };
    store.runs = store.runs.map((run) => (run.id === id ? retried : run));
    return retried;
  },
};
