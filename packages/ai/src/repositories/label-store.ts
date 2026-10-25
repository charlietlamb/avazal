import { SealedTables } from "@avazal/crypto/sealed-tables";
import { sealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { type MailMessageId, toMailMessageId } from "@avazal/mail/events";
import { MailMessages } from "@avazal/mail/sealed-tables";
import {
  type SmartLabel,
  SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail-ai";
import type { Session } from "@avazal/schema/principal";
import { Clock, Context, Effect, Layer } from "effect";
import type { LabelOverrides } from "../domain/label-questions";
import { SEED_LABELS } from "../domain/seed-labels";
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
import { accountOwner, type InboundWindow, userInbound } from "./user-inbound";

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
const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const LabelStoreLive = Layer.effect(
  LabelStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const sealedAsync = yield* sealedTablesAsync;
    const fromSender = (label: { accountId: string; senderEmail: string }) =>
      sealed.lookup(
        MailMessages,
        "fromLookup",
        label.accountId,
        label.senderEmail
      );
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`LabelStore.${name}`));

    const seeded = (owner: Session) =>
      Effect.gen(function* () {
        const seeds = yield* Effect.forEach(SEED_LABELS, (seed) =>
          Effect.map(newLabelId, (id) => ({ ...seed, id }))
        );
        const at = yield* now;
        yield* query("seed", () =>
          seedLabels(db, sealedAsync, owner, seeds, at)
        );
      });

    const list = (owner: Session) =>
      Effect.zipRight(
        seeded(owner),
        query("list", () => listLabels(db, sealedAsync, owner.userId))
      ).pipe(Effect.annotateLogs({ userId: owner.userId }));

    return LabelStore.of({
      list,
      forAccount: (accountId) =>
        Effect.gen(function* () {
          const owner = yield* query("accountOwner", () =>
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
          const at = yield* now;
          return yield* query("create", () =>
            createLabel(db, sealedAsync, owner, label, at)
          );
        }).pipe(Effect.annotateLogs({ userId: owner.userId })),
      update: (owner, labelId, input) =>
        Effect.gen(function* () {
          yield* seeded(owner);
          const at = yield* now;
          return yield* query("update", () =>
            updateLabel(db, sealedAsync, owner, { ...input, id: labelId }, at)
          );
        }).pipe(Effect.annotateLogs({ labelId })),
      remove: (owner, labelId) =>
        query("remove", () => removeLabel(db, owner.userId, labelId)).pipe(
          Effect.annotateLogs({ labelId })
        ),
      senderOverrides: (accountId, senderEmail) =>
        query("senderOverrides", () =>
          senderLabelOverrides(db, sealedAsync, accountId, senderEmail)
        ).pipe(Effect.annotateLogs({ accountId })),
      writeSenderLabel: (write) =>
        Effect.flatMap(fromSender(write), (sender) =>
          query("writeSenderLabel", () =>
            writeSenderLabel(db, sealedAsync, sender, write)
          )
        ).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            labelId: write.labelId,
          })
        ),
      clearSenderLabel: (clear) =>
        Effect.flatMap(fromSender(clear), (sender) =>
          query("clearSenderLabel", () =>
            clearSenderLabel(db, sealedAsync, sender, clear)
          )
        ).pipe(
          Effect.map((ids) => ids.map((id) => toMailMessageId(id))),
          Effect.annotateLogs({
            accountId: clear.accountId,
            labelId: clear.labelId,
          })
        ),
      writeLabels: (write) =>
        query("writeLabels", () => writeLabels(db, write)).pipe(
          Effect.annotateLogs({
            accountId: write.accountId,
            messageId: write.messageId,
          })
        ),
      inbound: (userId, window) =>
        query("inbound", () => userInbound(db, userId, window)).pipe(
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
