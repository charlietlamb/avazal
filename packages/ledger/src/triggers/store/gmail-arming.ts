import { sql } from "drizzle-orm";
import { type Context, Duration, Effect, Option, Schema } from "effect";
import type { GmailFeed } from "../../sources/gmail/gmail-feed";
import type { LedgerDb, LedgerReader, LedgerTx } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import type { ViewerShape } from "../../store/viewer";
import { lockWatermark } from "../../store/watermark";
import { PinnedGmailArm } from "../gmail-arm";

const Binding = Schema.Struct({
  mailboxId: Schema.String,
  sourceId: Schema.String,
  visibilitySeq: Schema.String,
  email: Schema.String,
});

const bindings = (
  db: LedgerReader,
  orgId: string,
  userId: string,
  ownerId: string,
  mailboxId?: string
) =>
  select(
    db,
    Binding,
    sql`
    select m.mailbox_id as "mailboxId", s.id as "sourceId", s.visibility_seq::text as "visibilitySeq", m.email
    from ledger.gmail_mailboxes m
    join ledger.sources s on s.org_id = m.org_id and s.id = m.source_id
    where m.org_id = ${orgId} and m.user_id = ${userId}
      and ${mailboxId === undefined ? sql`true` : sql`m.mailbox_id = ${mailboxId}`}
      and m.state = 'active' and m.labels @> array['INBOX']::text[]
      and s.kind = 'gmail' and s.enabled and s.private_to = ${ownerId}
    limit 2
  `
  );

export const gmailArmOf = Effect.fn("TriggerStore.gmailArmOf")(function* (
  db: LedgerDb,
  feed: Context.Tag.Service<typeof GmailFeed>,
  viewer: ViewerShape,
  mailboxId?: string
) {
  if (
    !viewer.session ||
    viewer.person === undefined ||
    feed.arm === undefined
  ) {
    return;
  }
  const { orgId, principal, person } = viewer;
  const [binding, another] = yield* bindings(
    db,
    orgId,
    principal,
    person,
    mailboxId
  );
  if (binding === undefined || another !== undefined) {
    return;
  }
  const boundary = yield* feed
    .arm({ orgId, userId: principal, mailboxId: binding.mailboxId })
    .pipe(
      Effect.timeoutOption(Duration.seconds(5)),
      Effect.map(Option.getOrUndefined)
    );
  if (
    boundary?.mailboxId !== binding.mailboxId ||
    boundary.userId !== principal ||
    boundary.email !== binding.email
  ) {
    return;
  }
  return yield* Schema.decodeUnknown(PinnedGmailArm)({
    ...boundary,
    sourceId: binding.sourceId,
    visibilitySeq: binding.visibilitySeq,
  }).pipe(Effect.catchTag("ParseError", () => Effect.succeed(undefined)));
});

export const lockGmailArm = async (
  tx: LedgerTx,
  orgId: string,
  person: string,
  arm: PinnedGmailArm
) => {
  await lockWatermark(tx, orgId);
  const { rows } = await tx.execute(sql`
    select public.gmail_in_avazal_can_settle(
      ${orgId}, ${arm.userId}, ${arm.mailboxId}, ${arm.oauthId},
      ${arm.grantGeneration}::uuid, ${arm.email}, null::text, ${arm.historyId},
      ${arm.notBefore}::timestamptz, ${arm.credentialVersion}::uuid
    ) as allowed
    from ledger.gmail_mailboxes m
    join ledger.sources s on s.org_id = m.org_id and s.id = m.source_id
    where m.org_id = ${orgId} and m.mailbox_id = ${arm.mailboxId}
      and m.user_id = ${arm.userId} and m.email = ${arm.email} and m.state = 'active'
      and m.labels @> array['INBOX']::text[]
      and s.id = ${arm.sourceId} and s.visibility_seq::text = ${arm.visibilitySeq}
      and s.kind = 'gmail' and s.enabled and s.private_to = ${person}
    for share of m, s
  `);
  return rows.length === 1 && rows[0]?.allowed === true;
};
