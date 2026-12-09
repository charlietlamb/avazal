import { sql } from "drizzle-orm";
import { type Context, Duration, Effect, Option, Schema } from "effect";
import type { GmailFeed } from "../../sources/gmail/gmail-feed";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { rowsOf, storeCall } from "../../store/store-call";
import { GMAIL_RECEIVED_PICK, GMAIL_RECEIVED_TYPE } from "../catalogue";
import { destinationsOf, IN_AVAZAL } from "../destinations";
import type { ClaimedFire } from "./fires-repository";
import { eligibleGmailEvents } from "./gmail-event-matches";
import { type StoredTrigger, triggerById } from "./trigger-repository";

const SeqRow = Schema.Struct({ seq: Schema.NumberFromString });
const GRANT_PROBE_TIMEOUT = Duration.seconds(5);

export const isGmailFire = (fire: ClaimedFire) =>
  fire.destination === IN_AVAZAL ||
  fire.cause === GMAIL_RECEIVED_PICK ||
  fire.type === GMAIL_RECEIVED_TYPE;

const liveCredentialVersion = (
  feed: Context.Tag.Service<typeof GmailFeed>,
  fire: ClaimedFire,
  trigger: StoredTrigger
) =>
  Effect.gen(function* () {
    const arm = trigger.gmailArm;
    if (
      feed.arm === undefined ||
      !trigger.enabled ||
      arm === undefined ||
      fire.revision !== trigger.revision ||
      fire.armedAt?.getTime() !== trigger.enabledAt?.getTime() ||
      fire.type !== GMAIL_RECEIVED_TYPE ||
      destinationsOf(trigger.draft)[0] !== fire.destination ||
      fire.cause !== GMAIL_RECEIVED_PICK
    ) {
      return;
    }
    const result = yield* feed
      .arm({
        orgId: fire.orgId,
        userId: arm.userId,
        mailboxId: arm.mailboxId,
      })
      .pipe(Effect.timeoutOption(GRANT_PROBE_TIMEOUT));
    const live = Option.getOrUndefined(result);
    if (
      live?.oauthId === arm.oauthId &&
      live.grantGeneration === arm.grantGeneration &&
      live.userId === arm.userId &&
      live.mailboxId === arm.mailboxId &&
      live.email === arm.email &&
      BigInt(live.historyId) >= BigInt(arm.historyId)
    ) {
      return live.credentialVersion;
    }
  });

const authorized = async (
  tx: LedgerTx,
  fire: ClaimedFire,
  trigger: StoredTrigger,
  credentialVersion: string
) => {
  if (
    !fire.perEvent ||
    fire.cause !== GMAIL_RECEIVED_PICK ||
    fire.chainWorkId !== undefined ||
    fire.workId !== fire.eventId ||
    fire.revision !== trigger.revision ||
    fire.armedAt === undefined
  ) {
    return false;
  }
  const { orgId, eventId } = fire;
  const rule = await tx.execute(sql`
    select event_armed_seq::text as seq from ledger.triggers
    where org_id = ${orgId} and id = ${fire.triggerId} and owner_id = ${trigger.ownerId}
      and enabled and enabled_at = ${fire.armedAt} and encode(sha256(spec), 'hex') = ${fire.revision}
    for share`);
  const [arm] = rowsOf(SeqRow)(rule.rows);
  if (arm === undefined) {
    return false;
  }
  const watermark = await tx.execute(sql`
    select seq::text as seq from ledger.watermarks where org_id = ${orgId} for share`);
  const [live] = rowsOf(SeqRow)(watermark.rows);
  if (live === undefined) {
    return false;
  }
  const { rows } = await tx.execute(
    eligibleGmailEvents(
      orgId,
      trigger,
      { armSeq: arm.seq, upTo: live.seq, destination: fire.destination },
      sql`e.id = ${eventId}`,
      credentialVersion
    )
  );
  return rows.length === 1;
};

export const gmailAuthorization = (
  feed: Context.Tag.Service<typeof GmailFeed>,
  fire: ClaimedFire,
  trigger: StoredTrigger
) =>
  Effect.map(liveCredentialVersion(feed, fire, trigger), (version) =>
    version === undefined
      ? undefined
      : (tx: LedgerTx) => authorized(tx, fire, trigger, version)
  );

export const settleGmailFire = (
  db: LedgerDb,
  feed: Context.Tag.Service<typeof GmailFeed>,
  fire: ClaimedFire,
  token: string,
  enabled: boolean
) =>
  Effect.gen(function* () {
    const trigger = yield* triggerById(db, fire.orgId, fire.triggerId);
    const authorize =
      enabled && fire.destination === IN_AVAZAL && Option.isSome(trigger)
        ? yield* gmailAuthorization(feed, fire, trigger.value)
        : undefined;
    const lease = sql`org_id = ${fire.orgId} and id = ${fire.id} and state = 'leased'
      and outcome is null and lease_token = ${token} and lease_until > clock_timestamp()`;
    yield* storeCall(() =>
      db.transaction(async (tx) => {
        const held = await tx.execute(
          sql`select id from ledger.fires where ${lease} for update`
        );
        if (held.rows.length === 0) {
          return;
        }
        const allowed = authorize !== undefined && (await authorize(tx));
        await tx.execute(sql`
          update ledger.fires
          set state = 'done', outcome = ${allowed ? "sent" : "not_sent"},
            reason = ${allowed ? null : "no_longer_matches"}, settled_at = clock_timestamp(),
            delivery = null, lease_until = null, lease_token = null
          where ${lease}`);
      })
    );
  });
