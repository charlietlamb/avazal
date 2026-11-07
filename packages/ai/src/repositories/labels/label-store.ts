import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { tracedQuery } from "@avazal/db/traced-query";
import { MailMessages } from "@avazal/mail/repositories/sealing/sealed-tables";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import {
  type SmartLabel,
  SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail/ai";
import {
  type MailAccountId,
  type MailMessageId,
  toMailAccountId,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Context, DateTime, Effect, Layer, Runtime } from "effect";
import type { LabelOverrides } from "../../domain/labels/label-questions";
import { SEED_LABELS } from "../../domain/labels/seed-labels";
import {
  accountOwner,
  type InboundWindow,
  userInbound,
} from "../facts/user-inbound";
import { type LabelsWrite, writeLabels } from "./label-assignments";
import {
  clearSenderLabel,
  type SenderLabelWrite,
  senderLabelOverrides,
  writeSenderLabel,
} from "./label-overrides";
import {
  createLabel,
  type LabelWrite,
  listLabels,
  removeLabel,
  seedLabels,
  updateLabel,
} from "./label-rows";

export interface AccountLabels {
  readonly labels: readonly SmartLabel[];
  readonly owner: Session;
}

export interface LabelStoreShape {
  readonly clearSenderLabel: (
    clear: Omit<SenderLabelWrite, "mode" | "now" | "organizationId">
  ) => Effect.Effect<readonly MailMessageId[]>;
  readonly create: (
    owner: Session,
    input: SmartLabelInput
  ) => Effect.Effect<LabelWrite>;
  readonly forAccount: (
    accountId: string
  ) => Effect.Effect<AccountLabels | undefined>;
  readonly inbound: (
    userId: string,
    window: InboundWindow
  ) => Effect.Effect<
    readonly { accountId: MailAccountId; messageId: MailMessageId }[]
  >;
  readonly list: (owner: Session) => Effect.Effect<readonly SmartLabel[]>;
  readonly remove: (
    owner: Session,
    labelId: SmartLabelId
  ) => Effect.Effect<boolean>;
  readonly senderOverrides: (
    accountId: string,
    senderEmail: string
  ) => Effect.Effect<LabelOverrides>;
  readonly update: (
    owner: Session,
    labelId: SmartLabelId,
    input: SmartLabelInput
  ) => Effect.Effect<LabelWrite>;
  readonly writeLabels: (write: LabelsWrite) => Effect.Effect<boolean>;
  readonly writeSenderLabel: (write: SenderLabelWrite) => Effect.Effect<number>;
}

export class LabelStore extends Context.Tag("@avazal/ai/LabelStore")<
  LabelStore,
  LabelStoreShape
>() {}

const newLabelId = makeBrandedId(SmartLabelId, "slbl");

export const LabelStoreLive = Layer.effect(
  LabelStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    const fromSender = (label: { accountId: string; senderEmail: string }) =>
      sealed.lookup(
        MailMessages,
        "fromLookup",
        label.accountId,
        label.senderEmail
      );
    const query = tracedQuery("LabelStore");

    const seeded = (owner: Session) =>
      Effect.gen(function* () {
        const seeds = yield* Effect.forEach(SEED_LABELS, (seed) =>
          Effect.map(newLabelId, (id) => ({ ...seed, id }))
        );
        const at = yield* DateTime.nowAsDate;
        yield* seedLabels(db, sealed, owner, seeds, at).pipe(
          Effect.withSpan("LabelStore.seed")
        );
      });

    const list = (owner: Session) =>
      Effect.zipRight(
        seeded(owner),
        listLabels(db, sealed, owner.userId).pipe(
          Effect.withSpan("LabelStore.list")
        )
      ).pipe(Effect.annotateLogs({ userId: owner.userId }));

    return LabelStore.of({
      list,
      forAccount: (accountId) =>
        Effect.gen(function* () {
          const owner = yield* query("accountOwner")(() =>
            accountOwner(db, accountId)
          );
          return owner === undefined
            ? undefined
            : { owner, labels: yield* list(owner) };
        }).pipe(Effect.annotateLogs({ accountId })),
      create: (owner, input) =>
        Effect.gen(function* () {
          yield* seeded(owner);
          const label = { ...input, id: yield* newLabelId };
          const at = yield* DateTime.nowAsDate;
          return yield* createLabel(db, sealed, run, owner, label, at).pipe(
            Effect.withSpan("LabelStore.create")
          );
        }).pipe(Effect.annotateLogs({ userId: owner.userId })),
      update: (owner, labelId, input) =>
        Effect.gen(function* () {
          yield* seeded(owner);
          const at = yield* DateTime.nowAsDate;
          return yield* updateLabel(
            db,
            sealed,
            run,
            owner,
            { ...input, id: labelId },
            at
          ).pipe(Effect.withSpan("LabelStore.update"));
        }).pipe(Effect.annotateLogs({ labelId })),
      remove: (owner, labelId) =>
        query("remove")(() => removeLabel(db, owner.userId, labelId)).pipe(
          Effect.annotateLogs({ labelId })
        ),
      senderOverrides: (accountId, senderEmail) =>
        senderLabelOverrides(db, sealed, accountId, senderEmail).pipe(
          Effect.withSpan("LabelStore.senderOverrides"),
          Effect.annotateLogs({ accountId })
        ),
      writeSenderLabel: (write) =>
        Effect.flatMap(fromSender(write), (sender) =>
          writeSenderLabel(db, sealed, sender, write).pipe(
            Effect.withSpan("LabelStore.writeSenderLabel")
          )
        ).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            labelId: write.labelId,
          })
        ),
      clearSenderLabel: (clear) =>
        Effect.flatMap(fromSender(clear), (sender) =>
          clearSenderLabel(db, sealed, sender, clear).pipe(
            Effect.withSpan("LabelStore.clearSenderLabel")
          )
        ).pipe(
          Effect.map((ids) => ids.map((id) => toMailMessageId(id))),
          Effect.annotateLogs({
            accountId: clear.accountId,
            labelId: clear.labelId,
          })
        ),
      writeLabels: (write) =>
        query("writeLabels")(() => writeLabels(db, write)).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            messageId: write.messageId,
          })
        ),
      inbound: (userId, window) =>
        query("inbound")(() => userInbound(db, userId, window)).pipe(
          Effect.map((rows) =>
            rows.map((row) => ({
              accountId: toMailAccountId(row.accountId),
              messageId: toMailMessageId(row.messageId),
            }))
          ),
          Effect.annotateLogs({ userId })
        ),
    });
  })
);
