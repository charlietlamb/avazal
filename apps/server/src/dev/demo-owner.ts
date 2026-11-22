import { Database } from "@avazal/db/client";
import { mailAccount, member, organization } from "@avazal/db/schema";
import { SANDBOX_PROVIDER_ID } from "@avazal/mail/services/providers/sandbox-provider";
import { toMailAccountId } from "@avazal/schema/mail/events";
import { Member } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { DemoUnavailable } from "./demo-errors";
import { TEST_ORGANIZATION } from "./seed/people";

interface Owner {
  readonly organizationId: string;
  readonly userId: string;
}

const missing = new DemoUnavailable({ reason: "test org mailbox missing" });

export const demoMailbox = Effect.gen(function* () {
  const db = yield* Database;
  const [row] = yield* Effect.promise(() =>
    db
      .select({
        id: mailAccount.id,
        organizationId: mailAccount.organizationId,
        userId: mailAccount.userId,
      })
      .from(mailAccount)
      .innerJoin(organization, eq(organization.id, mailAccount.organizationId))
      .where(
        and(
          eq(organization.slug, TEST_ORGANIZATION.slug),
          eq(mailAccount.provider, SANDBOX_PROVIDER_ID)
        )
      )
      .limit(1)
  );
  return row === undefined
    ? yield* missing
    : { ...row, accountId: toMailAccountId(row.id) };
});

export const memberOf = ({ organizationId, userId }: Owner) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: member.id, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, organizationId),
            eq(member.userId, userId)
          )
        )
    );
    return Schema.decodeUnknownSync(Member)({
      _tag: "Member",
      userId,
      organizationId,
      memberId: row?.id,
      role: row?.role,
    });
  });
