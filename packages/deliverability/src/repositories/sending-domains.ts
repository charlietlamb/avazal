import { Database } from "@avazal/db/client";
import { mailSendingDomain } from "@avazal/db/schema";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { DomainChecks, SendingDomain } from "../domain/records";

export interface SendingDomainsShape {
  readonly get: (
    organizationId: string,
    domain: string
  ) => Effect.Effect<Option.Option<SendingDomain>>;
  readonly save: (domain: SendingDomain) => Effect.Effect<SendingDomain>;
}

export class SendingDomains extends Context.Tag(
  "@avazal/deliverability/SendingDomains"
)<SendingDomains, SendingDomainsShape>() {}

const decode = Schema.decodeUnknownSync(SendingDomain);
const encodeChecks = Schema.encodeSync(DomainChecks);

export const SendingDomainsLive = Layer.effect(
  SendingDomains,
  Effect.gen(function* () {
    const db = yield* Database;
    const query = <A>(name: string, run: () => Promise<A>) =>
      Effect.promise(run).pipe(Effect.withSpan(`SendingDomains.${name}`));

    return SendingDomains.of({
      get: (organizationId, domain) =>
        query("get", () =>
          db
            .select()
            .from(mailSendingDomain)
            .where(
              and(
                eq(mailSendingDomain.organizationId, organizationId),
                eq(mailSendingDomain.domain, domain)
              )
            )
        ).pipe(
          Effect.map((rows) =>
            Option.map(Option.fromNullable(rows[0]), decode)
          ),
          Effect.annotateLogs({ organizationId, domain })
        ),
      save: (sending) =>
        query("save", () => {
          const checks = encodeChecks(sending.checks);
          return db
            .insert(mailSendingDomain)
            .values({
              organizationId: sending.organizationId,
              domain: sending.domain,
              checks,
              checkedAt: sending.checkedAt,
            })
            .onConflictDoUpdate({
              target: [
                mailSendingDomain.organizationId,
                mailSendingDomain.domain,
              ],
              set: { checks, checkedAt: sending.checkedAt },
            })
            .returning();
        }).pipe(
          Effect.map(([row]) => decode(row)),
          Effect.annotateLogs({
            organizationId: sending.organizationId,
            domain: sending.domain,
          })
        ),
    });
  })
);
