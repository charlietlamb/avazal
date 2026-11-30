import type {
  Grant,
  GrantAudience,
  GrantList,
} from "@avazal/schema/access/api";
import type { GrantId } from "@avazal/schema/access/ids";
import type { Level } from "@avazal/schema/access/level";
import type { Grantee, ShareableRef } from "@avazal/schema/access/object-ref";
import { ConversationId } from "@avazal/schema/chat/ids";
import { UserId } from "@avazal/schema/principal";
import { DateTime } from "effect";
import type { ShareBackend, ShareCandidates } from "@/access/share-api";
import { granteeKey } from "@/access/share-recipients";
import type { ShareFixture } from "@/components/dev/dev-states";
import { settle } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";

const CANDIDATES: ShareCandidates = {
  me: UserId.make("u-charlie"),
  organization: { name: "Autumn", size: 23 },
  people: [
    {
      userId: UserId.make("u-charlie"),
      name: "Charlie Lamb",
      email: "charlie@useautumn.com",
      image: null,
    },
    {
      userId: UserId.make("u-priya"),
      name: "Priya Raman",
      email: "priya@useautumn.com",
      image: null,
    },
    {
      userId: UserId.make("u-cushla"),
      name: "Cushla Byrne",
      email: "cushla@useautumn.com",
      image: null,
    },
    {
      userId: UserId.make("u-daniel"),
      name: "Daniel Ortiz",
      email: "daniel@useautumn.com",
      image: null,
    },
  ],
  channels: [
    {
      conversationId: ConversationId.make("chcv_cs"),
      name: "customer-success",
      memberCount: 14,
      external: false,
    },
    {
      conversationId: ConversationId.make("chcv_mint"),
      name: "customers-mintlify",
      memberCount: 9,
      external: true,
    },
    {
      conversationId: ConversationId.make("chcv_support"),
      name: "support",
      memberCount: 31,
      external: false,
    },
  ],
};

const THREAD: ShareableRef = { _tag: "MailThread", id: "mthr_fixture" };
const PRIYA = { userId: UserId.make("u-priya"), name: "Priya Raman" };

const audienceOf = (to: Grantee): GrantAudience => {
  switch (to._tag) {
    case "Conversation": {
      const channel = CANDIDATES.channels.find(
        (candidate) => candidate.conversationId === to.conversationId
      );
      return {
        ...to,
        name: channel?.name ?? "",
        kind: "channel",
        memberCount: channel?.memberCount ?? 0,
      };
    }
    case "Person": {
      const person = CANDIDATES.people.find(
        (candidate) => candidate.userId === to.userId
      );
      return {
        ...to,
        name: person?.name ?? "",
        email: person?.email ?? "",
        image: person?.image ?? null,
      };
    }
    default:
      return {
        ...to,
        name: CANDIDATES.organization.name,
        memberCount: CANDIDATES.organization.size,
      };
  }
};

const grantOf = (
  id: GrantId,
  to: Grantee,
  level: Level,
  sharedBy: Grant["sharedBy"] = null
): Grant => ({
  id,
  ref: THREAD,
  to: audienceOf(to),
  level,
  sharedBy,
  createdAt: DateTime.unsafeNow(),
  card: null,
});

const SEEDED: readonly Grant[] = [
  grantOf(
    "grt_cs",
    { _tag: "Conversation", conversationId: ConversationId.make("chcv_cs") },
    "view",
    PRIYA
  ),
  grantOf(
    "grt_priya",
    { _tag: "Person", userId: UserId.make("u-priya") },
    "manage"
  ),
];

const RECEIVED = grantOf(
  "grt_me",
  { _tag: "Person", userId: UserId.make("u-charlie") },
  "reply",
  PRIYA
);

export const createShareFixtureBackend = (
  state: ShareFixture
): ShareBackend => {
  let grants = state === "viewer" ? [...SEEDED, RECEIVED] : [...SEEDED];
  let next = 0;
  const list = (): GrantList => ({
    access:
      state === "viewer"
        ? { level: "reply", canShare: false }
        : { level: "manage", canShare: true },
    grants,
  });
  return {
    fetchCandidates: () => settle(CANDIDATES),
    fetchGrants: () => settle(list()),
    share: async (request) => {
      if (state === "failing") {
        await settle(null);
        throw new ApiError("/v1/access/grants", 502);
      }
      next += 1;
      const existing = grants.find(
        (grant) => granteeKey(grant.to) === granteeKey(request.to)
      );
      const grant = grantOf(
        existing?.id ?? `grt_${next}`,
        request.to,
        request.level
      );
      grants = existing
        ? grants.map((candidate) =>
            candidate === existing
              ? { ...existing, level: request.level }
              : candidate
          )
        : [...grants, grant];
      return settle(grant);
    },
    revoke: async (grantId) => {
      grants = grants.filter((grant) => grant.id !== grantId);
      await settle(null);
    },
  };
};
