import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/slack/auth/scopes";
import { Effect, Runtime } from "effect";
import { runUnwrapped } from "../run-unwrapped";
import {
  accessApproved,
  autoJoinOrganizationId,
  type Db,
  existingMember,
  findMember,
  findUser,
  type MemberRow,
  type Reader,
  signsInOnlyWith,
  teamOrganizationId,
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
   holders must stay well below DATABASE_POOL_MAX (30 by default). */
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
    domainOrganizationId: await autoJoinOrganizationId(
      tx,
      userId,
      autoJoinLookupDomain(found)
    ),
    guest:
      (await signsInOnlyWith(tx, userId, SLACK_SIGNIN_PROVIDER_ID)) &&
      !(await accessApproved(tx, userId)),
    teamOrganizationId: await teamOrganizationId(tx, userId),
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
    case "Guest":
      return;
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
