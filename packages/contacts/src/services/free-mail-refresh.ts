import { Database } from "@avazal/db/client";
import { isFreeEmailDomain } from "@avazal/schema/mail/sending/email-domain";
import { Effect, Option, Stream } from "effect";
import { domainOf } from "../domain/eligibility";
import { companyContactPage } from "../repositories/contacts/company-contacts";
import { contactAddresses } from "../repositories/contacts/contacts";
import { sealedRows } from "../repositories/types";
import { ContactProjection } from "./contact-projection";

const PAGE = 200;

/* Contacts projected before free-mail domains were shared with auth can
   still call a gmx.de or yahoo.co.uk peer a colleague at "Gmx". */
export const refreshFreeMailContacts = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* sealedRows;
  const projection = yield* ContactProjection;
  const onFreeMail = (contactIds: readonly string[]) =>
    Effect.map(contactAddresses(db, sealed, contactIds), (rows) => [
      ...new Set(
        rows
          .filter((row) => isFreeEmailDomain(domainOf(row.address)))
          .map((row) => row.contactId)
      ),
    ]);
  return yield* Stream.paginateEffect("", (after: string) =>
    Effect.promise(() => companyContactPage(db, after, PAGE)).pipe(
      Effect.map(
        (contactIds) =>
          [contactIds, Option.fromNullable(contactIds.at(-1))] as const
      )
    )
  ).pipe(
    Stream.mapEffect(onFreeMail),
    Stream.tap((stale) => projection.recompute(stale)),
    Stream.runFold(0, (total, stale) => total + stale.length),
    Effect.tap((refreshed) =>
      Effect.logInfo("free-mail contacts refreshed").pipe(
        Effect.annotateLogs({ refreshed })
      )
    ),
    Effect.withSpan("ContactProjection.refreshFreeMail")
  );
});
