import { AiStore } from "@avazal/ai/ai-store";
import { DraftStore } from "@avazal/ai/draft-store";
import { SecretBox } from "@avazal/auth/secret-box";
import { makeBrandedId, makeId } from "@avazal/ids";
import { DeliveryReports } from "@avazal/mail/delivery-reports";
import { MailMessageId } from "@avazal/mail/events";
import type { ProviderMessage } from "@avazal/mail/mail-provider";
import { type AccountSyncState, MailStore } from "@avazal/mail/mail-store";
import {
  Classification,
  Draft,
  DraftId,
  type DraftStatus,
  type LabelProbability,
  Probability,
  type SmartLabelId,
} from "@avazal/schema/mail-ai";
import { Duration, Effect } from "effect";
import { type SeedBody, seedBody } from "./seed-body";
import type {
  Person,
  SeedDraft,
  SeedLabel,
  SeedMessage,
  SeedThread,
  Triage,
} from "./seed-case";

export interface SeedMailbox {
  readonly account: AccountSyncState;
  readonly labels: ReadonlyMap<SeedLabel, SmartLabelId>;
  readonly now: Date;
  readonly owner: Person;
}

interface WrittenMessage {
  readonly at: Date;
  readonly body: SeedBody;
  readonly fromOwner: boolean;
  readonly message: SeedMessage;
  readonly messageId: MailMessageId;
  readonly providerMessageId: string;
}

const SEED_MODEL = "seed";
const ASSIGNED = Probability.make(0.92);
const NOT_ASSIGNED = Probability.make(0.04);

const CLASSIFIED: Record<
  Triage,
  Pick<Classification, "tab" | "source" | "fromPerson" | "needsReply">
> = {
  needs_reply: {
    tab: "needs_reply",
    source: "jev",
    fromPerson: Probability.make(0.96),
    needsReply: Probability.make(0.91),
  },
  other: {
    tab: "other",
    source: "jev",
    fromPerson: Probability.make(0.94),
    needsReply: Probability.make(0.18),
  },
  automated: {
    tab: "updates",
    source: "rule",
    fromPerson: null,
    needsReply: null,
  },
};

const address = (who: Person) => `${who.name} <${who.email}>`;
const addresses = (people: readonly Person[] = []) =>
  people.map(address).join(", ");
const domainOf = (email: string) => email.split("@")[1] ?? "avazal.test";
const messageIdHeader = (written: WrittenMessage) =>
  `<${written.providerMessageId}@${domainOf(written.message.from.email)}>`;

const providerLabels = (thread: SeedThread, written: WrittenMessage) => {
  if (written.fromOwner) {
    return ["SENT"];
  }
  if (thread.spam === true) {
    return ["SPAM", ...(written.message.unread === true ? ["UNREAD"] : [])];
  }
  return [
    ...(thread.archived === true ? [] : ["INBOX"]),
    ...(written.message.unread === true ? ["UNREAD"] : []),
    ...(thread.triage === "automated" ? ["CATEGORY_UPDATES"] : []),
  ];
};

const folderOf = (thread: SeedThread, written: WrittenMessage) => {
  if (written.fromOwner) {
    return "sent" as const;
  }
  if (thread.spam === true) {
    return "spam" as const;
  }
  return thread.archived === true ? ("archive" as const) : ("inbox" as const);
};

const toHeader = (
  thread: SeedThread,
  providerThreadId: string,
  written: WrittenMessage,
  earlier: readonly WrittenMessage[]
): ProviderMessage => {
  const previous = earlier.at(-1);
  const references = earlier.map(messageIdHeader).join(" ");
  return {
    providerMessageId: written.providerMessageId,
    providerThreadId,
    from: address(written.message.from),
    to: addresses(written.message.to),
    cc: addresses(written.message.cc),
    subject: previous === undefined ? thread.subject : `Re: ${thread.subject}`,
    snippet: written.body.snippet,
    folder: folderOf(thread, written),
    labelIds: providerLabels(thread, written),
    unread: written.message.unread === true,
    starred: false,
    internalDate: written.at,
    headers: {
      "message-id": messageIdHeader(written),
      ...(previous === undefined
        ? {}
        : { "in-reply-to": messageIdHeader(previous), references }),
      ...(written.fromOwner ? {} : thread.headers),
    },
  };
};

const labelProbabilities = (
  mailbox: SeedMailbox,
  thread: SeedThread
): readonly LabelProbability[] =>
  thread.triage === "automated"
    ? []
    : [...mailbox.labels].map(([name, labelId]) => ({
        labelId,
        probability: thread.labels?.includes(name) ? ASSIGNED : NOT_ASSIGNED,
      }));

const draftStatus = (draft: SeedDraft): DraftStatus => {
  if (draft._tag === "Failed") {
    return { _tag: "Failed", reason: draft.reason };
  }
  const gaps = draft._tag === "Ready" ? (draft.gaps ?? []) : [];
  return { _tag: "Ready", draft: new Draft({ body: draft.body, gaps }) };
};

const writeDraft = (
  mailbox: SeedMailbox,
  threadId: string,
  inbound: readonly WrittenMessage[],
  draft: SeedDraft
) =>
  Effect.gen(function* () {
    const drafts = yield* DraftStore;
    const latest = inbound.at(-1);
    const answered = draft._tag === "Stale" ? inbound.at(-2) : latest;
    if (latest === undefined || answered === undefined) {
      return yield* Effect.dieMessage(
        `seed draft needs inbound mail: ${threadId}`
      );
    }
    const ref = {
      id: yield* makeBrandedId(DraftId, "mdrf"),
      accountId: mailbox.account.accountId,
      organizationId: mailbox.account.organizationId,
      threadId,
    };
    const status = draftStatus(draft);
    yield* drafts.writeGenerated({
      ...ref,
      messageId: answered.messageId,
      status,
      model: SEED_MODEL,
      inputTokens: 0,
      outputTokens: 0,
      requestedAt: undefined,
      now: answered.at,
    });
    if (draft._tag === "Stale" && status._tag === "Ready") {
      yield* drafts.writeStatus({
        draft: ref,
        from: ["Ready"],
        status: {
          _tag: "Stale",
          draft: status.draft,
          before: {
            messageId: latest.messageId,
            from: latest.message.from.name,
            at: latest.at,
          },
        },
        now: mailbox.now,
      });
    }
  });

const classify = (
  mailbox: SeedMailbox,
  thread: SeedThread,
  threadId: string,
  inbound: readonly WrittenMessage[]
) =>
  Effect.gen(function* () {
    const ai = yield* AiStore;
    const labels = labelProbabilities(mailbox, thread);
    const assigned = labels.filter(
      ({ probability }) => probability === ASSIGNED
    );
    yield* Effect.forEach(inbound, (written, index) =>
      ai.writeClassification({
        accountId: mailbox.account.accountId,
        organizationId: mailbox.account.organizationId,
        threadId,
        classification: new Classification({
          messageId: written.messageId,
          labels,
          ...CLASSIFIED[thread.triage],
        }),
        assignments: index === inbound.length - 1 ? assigned : [],
        model: thread.triage === "automated" ? null : SEED_MODEL,
        now: mailbox.now,
      })
    );
  });

export const writeThread = (mailbox: SeedMailbox, thread: SeedThread) =>
  Effect.gen(function* () {
    const store = yield* MailStore;
    const box = yield* SecretBox;
    const threadId = yield* makeId("mthr");
    const providerThreadId = yield* makeId("sandbox_thr");
    const written = yield* Effect.forEach(thread.messages, (message) =>
      Effect.all({
        providerMessageId: makeId("sandbox_msg"),
        messageId: makeBrandedId(MailMessageId, "mmsg"),
      }).pipe(
        Effect.map(
          (ids): WrittenMessage => ({
            ...ids,
            message,
            body: seedBody(message),
            fromOwner: message.from.email === mailbox.owner.email,
            at: new Date(
              mailbox.now.getTime() - Duration.toMillis(message.ago)
            ),
          })
        )
      )
    );
    yield* store.applyChanges(
      mailbox.account,
      {
        headers: written.map((each, index) =>
          toHeader(thread, providerThreadId, each, written.slice(0, index))
        ),
        deleted: [],
        cursor: undefined,
        synced: "none",
      },
      written.map(({ messageId }) => ({ threadId, messageId })),
      mailbox.now
    );
    const bodies = yield* Effect.forEach(written, ({ messageId, body }) =>
      Effect.all({
        messageId: Effect.succeed(messageId),
        deliveryReport: Effect.succeed(body.deliveryReport !== undefined),
        attachments: Effect.succeed(body.attachments),
        sealedText: box.seal(body.text),
        sealedHtml:
          body.html === null ? Effect.succeed(null) : box.seal(body.html),
      })
    );
    yield* store.storeBodies(mailbox.account, bodies, mailbox.now);
    yield* (yield* DeliveryReports).record(
      mailbox.account,
      written.flatMap((each, index) => {
        const previous = written[index - 1];
        return each.body.deliveryReport === undefined
          ? []
          : [
              {
                reportMessageId: each.messageId,
                receivedAt: each.at,
                inReplyTo:
                  previous === undefined
                    ? undefined
                    : messageIdHeader(previous),
                entries: each.body.deliveryReport,
              },
            ];
      })
    );
    const inbound = written.filter(({ fromOwner }) => !fromOwner);
    yield* classify(mailbox, thread, threadId, inbound);
    if (thread.draft !== undefined) {
      yield* writeDraft(mailbox, threadId, inbound, thread.draft);
    }
    return threadId;
  }).pipe(Effect.annotateLogs({ subject: thread.subject }));
