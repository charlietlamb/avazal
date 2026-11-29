import type {
  Grant,
  GrantList,
  ShareBackend,
  ShareCandidates,
  ShareRequest,
} from "@/access/share-api";
import { granteeKey } from "@/access/share-recipients";
import type { ShareFixture } from "@/components/dev/dev-states";
import { settle } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";

const CANDIDATES: ShareCandidates = {
  me: "u-charlie",
  organization: { name: "Autumn", size: 23 },
  people: [
    {
      userId: "u-charlie",
      name: "Charlie Lamb",
      email: "charlie@useautumn.com",
      image: null,
    },
    {
      userId: "u-priya",
      name: "Priya Raman",
      email: "priya@useautumn.com",
      image: null,
    },
    {
      userId: "u-cushla",
      name: "Cushla Byrne",
      email: "cushla@useautumn.com",
      image: null,
    },
    {
      userId: "u-daniel",
      name: "Daniel Ortiz",
      email: "daniel@useautumn.com",
      image: null,
    },
  ],
  channels: [
    {
      conversationId: "c-cs",
      name: "customer-success",
      memberCount: 14,
      external: false,
    },
    {
      conversationId: "c-mint",
      name: "customers-mintlify",
      memberCount: 9,
      external: true,
    },
    {
      conversationId: "c-support",
      name: "support",
      memberCount: 31,
      external: false,
    },
  ],
};

const OWNER = {
  userId: "u-charlie",
  name: "Charlie Lamb",
  email: "charlie@useautumn.com",
};

const SEEDED: readonly Grant[] = [
  {
    id: "g-cs",
    to: { _tag: "Conversation", conversationId: "c-cs" },
    level: "view",
    name: "customer-success",
    detail: "14 members",
    sharedBy: "Priya Raman",
  },
  {
    id: "g-priya",
    to: { _tag: "Person", userId: "u-priya" },
    level: "manage",
    name: "Priya Raman",
    detail: "priya@useautumn.com",
  },
];

const grantFor = (request: ShareRequest, id: string): Grant => {
  const { to } = request;
  switch (to._tag) {
    case "Conversation": {
      const channel = CANDIDATES.channels.find(
        (candidate) => candidate.conversationId === to.conversationId
      );
      return {
        id,
        to,
        level: request.level,
        name: channel?.name ?? "",
        detail: `${channel?.memberCount ?? 0} members`,
      };
    }
    case "Person": {
      const person = CANDIDATES.people.find(
        (candidate) => candidate.userId === to.userId
      );
      return {
        id,
        to,
        level: request.level,
        name: person?.name ?? "",
        detail: person?.email ?? "",
      };
    }
    default:
      return {
        id,
        to,
        level: request.level,
        name: "Autumn",
        detail: "23 people",
      };
  }
};

export const createShareFixtureBackend = (
  state: ShareFixture
): ShareBackend => {
  let grants = [...SEEDED];
  let next = 0;
  const list = (): GrantList => ({
    owner: OWNER,
    viewer:
      state === "viewer"
        ? { userId: "u-priya", level: "reply", canShare: false }
        : { userId: OWNER.userId, level: "manage", canShare: true },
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
      const grant = grantFor(request, existing?.id ?? `g-${next}`);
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
