import { type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { personOf } from "../../schema/person-of";
import type { LedgerReader } from "../../store/ledger-db";
import { select } from "../../store/store-call";
import { audienceOf, visible } from "../../store/visible";
import { GMAIL_RECEIVED_PICK, GMAIL_RECEIVED_TYPE } from "../catalogue";
import { destinationsOf, IN_AVAZAL, ME } from "../destinations";
import type { NewEventFire } from "./fires-repository";
import { liveCandidate } from "./live-candidate";
import type { StoredTrigger } from "./trigger-repository";

const GMAIL_PREFIX = "gmail:";
const EventIdRow = Schema.Struct({ id: Schema.String });

export const eligibleGmailEvents = (
  orgId: string,
  trigger: StoredTrigger,
  {
    armSeq,
    after = armSeq,
    upTo,
    destination,
  }: {
    readonly armSeq: number;
    readonly after?: number;
    readonly upTo: number;
    readonly destination: string;
  },
  where: SQL,
  credentialVersion?: string
) => {
  const { draft, gmailArm: arm, ownerId } = trigger;
  const [source] = draft.when.sources;
  if (
    !trigger.enabled ||
    arm === undefined ||
    personOf(arm.userId) !== ownerId ||
    source._tag !== "GmailReceived" ||
    source.mailboxId !== arm.mailboxId ||
    draft.scope !== "personal" ||
    draft.condition !== undefined ||
    (draft.refs?.length ?? 0) > 0 ||
    !(destination === ME || destination === IN_AVAZAL) ||
    destinationsOf(draft)[0] !== destination
  ) {
    return sql`select null::text as id where false`;
  }
  return sql`
    with eligible as materialized (
      select e.id, e.seq, e.org_id, m.user_id, m.mailbox_id, m.email,
        substr(e.subject, ${GMAIL_PREFIX.length + 1}) as provider_message_id
      from ledger.events e
      join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
      join ledger.gmail_mailboxes m on m.org_id = e.org_id and m.source_id = e.source_id
      where e.type = ${GMAIL_RECEIVED_TYPE}
        and e.source_id = ${arm.sourceId}
        and e.seq > ${Math.max(after, armSeq)}
        and starts_with(e.subject, ${GMAIL_PREFIX})
        and length(e.subject) > ${GMAIL_PREFIX.length}
        and s.kind = 'gmail' and s.enabled and s.private_to = ${ownerId}
        and s.visibility_seq::text = ${arm.visibilitySeq}
        and m.state = 'active' and m.mailbox_id = ${arm.mailboxId}
        and m.user_id = ${arm.userId} and m.email = ${arm.email}
        and m.labels @> array['INBOX']::text[]
        and ${visible(audienceOf({ orgId, person: ownerId }), upTo)}
        and ${liveCandidate(upTo)}
        and ${where}
      ${credentialVersion === undefined ? sql`` : sql`for share of m, s`}
    )
    select id from eligible
    where public.gmail_in_avazal_can_settle(
      org_id, user_id, mailbox_id, ${arm.oauthId}, ${arm.grantGeneration}::uuid,
      email, provider_message_id, ${arm.historyId}, ${arm.notBefore}::timestamptz,
      ${credentialVersion ?? null}::uuid
    ) is true
    order by seq`;
};

export const gmailEventMatches = (
  db: LedgerReader,
  orgId: string,
  trigger: StoredTrigger,
  armSeq: number,
  after: number,
  upTo: number
) =>
  Effect.gen(function* () {
    const { enabledAt: armedAt, revision, id: triggerId } = trigger;
    const [destination] = destinationsOf(trigger.draft);
    if (armedAt === undefined || destination === undefined) {
      return [];
    }
    const rows = yield* select(
      db,
      EventIdRow,
      eligibleGmailEvents(
        orgId,
        trigger,
        { armSeq, after, upTo, destination },
        sql`true`
      )
    );
    return rows.map(
      ({ id: eventId }): NewEventFire => ({
        armedAt,
        cause: GMAIL_RECEIVED_PICK,
        destination,
        eventId,
        revision,
        triggerId,
        workId: eventId,
      })
    );
  });
