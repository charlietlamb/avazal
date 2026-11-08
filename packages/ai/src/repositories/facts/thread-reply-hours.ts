import { ContactEmails } from "@avazal/contacts/repositories/sealing/sealed-tables";
import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { contact, contactEmail } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { and, eq, or } from "drizzle-orm";
import { Effect } from "effect";

type Db = typeof Database.Service;

export const replyHours = (
  db: Db,
  sealed: SealedTablesShape,
  viewer: Session,
  waited: readonly (string | null)[]
) =>
  Effect.gen(function* () {
    const addresses = [
      ...new Set(
        waited.flatMap((address) => (address === null ? [] : [address]))
      ),
    ];
    if (addresses.length === 0) {
      return new Map<string, number | null>();
    }
    const matches = yield* Effect.forEach(addresses, (address) =>
      sealed.lookup(
        ContactEmails,
        "addressLookup",
        viewer.organizationId,
        address
      )
    );
    const rows = yield* Effect.promise(() =>
      db
        .select({
          organizationId: contactEmail.organizationId,
          userId: contactEmail.userId,
          address: contactEmail.address,
          addressLookup: contactEmail.addressLookup,
          hours: contact.typicalReplyHours,
        })
        .from(contactEmail)
        .innerJoin(contact, eq(contact.id, contactEmail.contactId))
        .where(
          and(
            eq(contactEmail.organizationId, viewer.organizationId),
            eq(contactEmail.userId, viewer.userId),
            or(...matches)
          )
        )
    );
    const opened = yield* sealed.open(ContactEmails, rows);
    return new Map(opened.map((row) => [row.address, row.hours]));
  });
