import { GITHUB_CONNECT_PROVIDER_ID } from "@avazal/auth/connections/github-provider";
import type { Database } from "@avazal/db/client";
import {
  account,
  githubInstallation,
  githubInstallIntent,
  member,
  session,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import {
  parseOrganizationRole,
  permits,
} from "@avazal/schema/access/org-permissions";
import { and, count, eq, gt, isNull, or } from "drizzle-orm";

interface Actor {
  readonly organizationId: string;
  readonly sessionId: string;
  readonly userId: string;
}

interface Grant {
  readonly githubOwnerId: string;
  readonly repositoryIds: readonly string[];
}

const query = tracedQuery("GitHubInstallation");
const pending = (actor: Actor, state: string, now: Date) =>
  and(
    eq(githubInstallIntent.id, state),
    eq(githubInstallIntent.organizationId, actor.organizationId),
    eq(githubInstallIntent.userId, actor.userId),
    eq(githubInstallIntent.sessionId, actor.sessionId),
    gt(githubInstallIntent.expiresAt, now)
  );

const linked = (userId: string) =>
  and(
    eq(account.userId, userId),
    eq(account.providerId, GITHUB_CONNECT_PROVIDER_ID)
  );

export const githubInstallStore = (db: typeof Database.Service) => ({
  count: (organizationId: string) =>
    query("count")(async () => {
      const [row] = await db
        .select({ total: count() })
        .from(githubInstallation)
        .where(eq(githubInstallation.organizationId, organizationId));
      return row?.total ?? 0;
    }),
  link: (userId: string) =>
    query("link")(() =>
      db
        .select({ accountId: account.accountId })
        .from(account)
        .where(linked(userId))
        .limit(2)
    ),
  begin: (actor: Actor, expiresAt: Date) =>
    query("begin")(async () => {
      const [intent] = await db
        .insert(githubInstallIntent)
        .values({ ...actor, expiresAt })
        .returning();
      return intent?.id;
    }),
  prepare: (actor: Actor, state: string, now: Date, githubAccountId: string) =>
    query("prepare")(async () => {
      const [intent] = await db
        .update(githubInstallIntent)
        .set({ githubAccountId })
        .where(
          and(
            pending(actor, state, now),
            or(
              isNull(githubInstallIntent.githubAccountId),
              eq(githubInstallIntent.githubAccountId, githubAccountId)
            )
          )
        )
        .returning({ id: githubInstallIntent.id });
      return intent !== undefined;
    }),
  ready: (actor: Actor, state: string, now: Date, githubAccountId: string) =>
    query("ready")(async () => {
      const [intent] = await db
        .select({ id: githubInstallIntent.id })
        .from(githubInstallIntent)
        .where(
          and(
            pending(actor, state, now),
            eq(githubInstallIntent.githubAccountId, githubAccountId)
          )
        );
      return intent !== undefined;
    }),
  bind: (
    actor: Actor,
    state: string,
    now: Date,
    githubAccountId: string,
    installationId: string,
    grant: Grant
  ) =>
    query("bind")(() =>
      db.transaction(async (tx) => {
        const [authorized] = await tx
          .select({ role: member.role })
          .from(member)
          .innerJoin(
            session,
            and(
              eq(session.id, actor.sessionId),
              eq(session.userId, member.userId),
              eq(session.activeOrganizationId, member.organizationId),
              gt(session.expiresAt, now)
            )
          )
          .innerJoin(
            account,
            and(linked(actor.userId), eq(account.accountId, githubAccountId))
          )
          .where(
            and(
              eq(member.userId, actor.userId),
              eq(member.organizationId, actor.organizationId)
            )
          )
          .for("share");
        if (
          !(
            authorized &&
            permits(parseOrganizationRole(authorized.role), {
              connection: ["connect"],
            })
          )
        ) {
          return "forbidden";
        }
        const [consumed] = await tx
          .delete(githubInstallIntent)
          .where(
            and(
              pending(actor, state, now),
              eq(githubInstallIntent.githubAccountId, githubAccountId)
            )
          )
          .returning({ id: githubInstallIntent.id });
        if (!consumed) {
          return "forbidden";
        }
        const [bound] = await tx
          .insert(githubInstallation)
          .values({
            id: installationId,
            organizationId: actor.organizationId,
            boundAt: now,
            ...grant,
          })
          .onConflictDoUpdate({
            target: githubInstallation.id,
            set: { ...grant, boundAt: now },
            setWhere: eq(
              githubInstallation.organizationId,
              actor.organizationId
            ),
          })
          .returning({ id: githubInstallation.id });
        return bound ? "bound" : "conflict";
      })
    ),
});
