import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { Directory } from "../../api/directory";
import { appendIdentities } from "../../links/store/identity-repository";
import { ActorKey } from "../../schema/envelope";
import type { OrganizationId } from "../../schema/ids";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select, storeCall } from "../../store/store-call";
import { emailActor } from "./gmail-adapter";
import type { GmailDelivery } from "./gmail-message";

export const MEMBER_EMAIL_METHOD = "member-email";

const Joined = Schema.Struct({ actor: Schema.String });

const addressesOf = (messages: readonly GmailDelivery[]) => [
  ...new Set(
    messages.flatMap((message) =>
      [message.from, ...message.to, ...message.cc].map(({ email }) =>
        email.toLowerCase()
      )
    )
  ),
];

export const joinMembers = (
  db: LedgerDb,
  directory: typeof Directory.Service,
  orgId: string,
  messages: readonly GmailDelivery[]
) =>
  Effect.gen(function* () {
    const addresses = new Set(addressesOf(messages));
    if (addresses.size === 0) {
      return;
    }
    const members = yield* directory.members(orgId as OrganizationId);
    const matched = members.items.filter((member) =>
      addresses.has(member.email.toLowerCase())
    );
    if (matched.length === 0) {
      return;
    }
    const joined = new Set(
      (yield* select(
        db,
        Joined,
        sql`select actor from ledger.identities where org_id = ${orgId}
          and actor = any(${textArray(matched.map((member) => emailActor(member.email)))})
          and applied and until_seq is null`
      )).map(({ actor }) => actor)
    );
    const fresh = matched.filter(
      (member) => !joined.has(emailActor(member.email))
    );
    if (fresh.length > 0) {
      yield* storeCall(() =>
        appendIdentities(
          db,
          orgId,
          fresh.map((member) => ({
            actor: ActorKey.make(emailActor(member.email)),
            personId: member.personId,
            op: "assert" as const,
            tier: "verified" as const,
            confidence: 1,
            method: MEMBER_EMAIL_METHOD,
          }))
        )
      );
    }
  }).pipe(Effect.withSpan("GmailPeople.joinMembers"));
