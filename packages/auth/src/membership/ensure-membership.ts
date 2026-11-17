import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { Effect, Runtime } from "effect";
import { runUnwrapped } from "../run-unwrapped";
import {
  autoJoinOrganizationId,
  type Db,
  existingMember,
  findMember,
  findUser,
  type MemberRow,
  type Reader,
} from "./member-queries";
import {
  autoJoinLookupDomain,
  type MembershipPlan,
  planMembership,
  workspaceName,
  workspaceSlug,
} from "./membership-plan";

interface MembershipApi {
  readonly addMember: (input: {
    readonly body: {
      readonly organizationId: string;
      readonly role: "member";
      readonly userId: string;
    };
  }) => Promise<MemberRow | null>;
  readonly createOrganization: (input: {
    readonly body: {
      readonly name: string;
      readonly slug: string;
      readonly userId: string;
    };
  }) => Promise<{
    readonly members: readonly (MemberRow | undefined)[];
  } | null>;
}

const SLUG_SUFFIX_LENGTH = 6;

/* Each lock holder keeps a pooled connection while it needs more, so the
   holders must stay well below the pool's ten connections. */
const LOCK_HOLDERS = Effect.unsafeMakeSemaphore(3);

const withLockSlot = <A>(work: () => Promise<A>): Promise<A> =>
  runUnwrapped(
    LOCK_HOLDERS.withPermits(1)(
      Effect.tryPromise({ try: work, catch: (cause) => cause })
    ),
    Runtime.defaultRuntime
  );

const settleMembership = async (
  tx: Reader,
  api: () => MembershipApi,
  userId: string
): Promise<MemberRow | undefined> => {
  const existing = await existingMember(tx, userId);
  if (existing) {
    return existing;
  }
  const found = await findUser(tx, userId);
  if (!found) {
    return;
  }
  const plan: MembershipPlan = planMembership({
    emailVerified: found.emailVerified,
    domainOrganizationId: await autoJoinOrganizationId(
      tx,
      userId,
      autoJoinLookupDomain(found)
    ),
  });
  switch (plan._tag) {
    case "Join":
      return (
        (await api().addMember({
          body: { userId, organizationId: plan.organizationId, role: "member" },
        })) ?? undefined
      );
    case "Create": {
      const name = workspaceName(found);
      const created = await api().createOrganization({
        body: {
          name,
          slug: workspaceSlug(
            name,
            crypto.randomUUID().slice(0, SLUG_SUFFIX_LENGTH)
          ),
          userId,
        },
      });
      return created?.members[0];
    }
    default:
      return plan satisfies never;
  }
};

const makeEnsureMembership =
  (db: Db, api: () => MembershipApi) =>
  async (userId: string): Promise<MemberRow | undefined> =>
    (await existingMember(db, userId)) ??
    withLockSlot(() =>
      db.transaction(async (tx) => {
        await advisoryXactLock(tx, `membership:${userId}`, "hashtext");
        return settleMembership(tx, api, userId);
      })
    );

export const makeMemberResolver = (db: Db, api: () => MembershipApi) => {
  const ensure = makeEnsureMembership(db, api);
  return async (
    userId: string,
    activeOrganizationId: string | null | undefined
  ): Promise<MemberRow | undefined> =>
    (activeOrganizationId
      ? await findMember(db, userId, activeOrganizationId)
      : undefined) ?? ensure(userId);
};

export const makeVerifiedEmailJoiner =
  (db: Db, api: () => MembershipApi) =>
  async (userId: string): Promise<void> => {
    await withLockSlot(() =>
      db.transaction(async (tx) => {
        await advisoryXactLock(tx, `membership:${userId}`, "hashtext");
        const found = await findUser(tx, userId);
        if (!found) {
          return;
        }
        const organizationId = await autoJoinOrganizationId(
          tx,
          userId,
          autoJoinLookupDomain(found)
        );
        if (!organizationId || (await findMember(tx, userId, organizationId))) {
          return;
        }
        await api().addMember({
          body: { userId, organizationId, role: "member" },
        });
      })
    );
  };
