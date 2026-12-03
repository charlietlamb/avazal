import { describe, expect, test } from "bun:test";
import {
  type OrganizationRole,
  parseOrganizationRole,
  permits,
} from "@avazal/schema/access/org-permissions";
import { Connection } from "@avazal/schema/agents/connections/connection";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type { Fired } from "@avazal/schema/ambient/triggers/fired";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import { type Trigger, whenOf } from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { Member } from "@avazal/schema/principal";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { hostileText } from "@avazal/testing/property/strings";
import { Either, FastCheck, Option, Schema } from "effect";
import {
  type AdmitContext,
  admit,
  type MatchedThread,
} from "../../src/domain/triggers/admit";
import { keyProblem } from "../../src/domain/triggers/key-problem";

const KEY = AgentConnectionId.make("acred_fuzz");
const OTHER_KEY = AgentConnectionId.make("acred_other");
const ENABLED_AT = new Date("2026-11-20T00:00:00Z");
const DAY = 86_400_000;

const memberAs = (role: OrganizationRole) =>
  Schema.decodeSync(Member)({
    _tag: "Member",
    userId: "u_owner",
    organizationId: "org_a",
    memberId: "mem_owner",
    role,
  });

type KeyStatus = "ok" | "broken";

const keyWith = (id: AgentConnectionId, status: KeyStatus, shared: boolean) =>
  Schema.decodeSync(Connection)({
    id,
    harness: "capy",
    label: "Capy",
    principal: "capy",
    provider: "capy",
    access: { _tag: "Key", hint: "…123" },
    shared,
    mine: true,
    status,
    targets: [],
    createdAt: "2026-11-01T00:00:00.000Z",
  });

const sentAt = (at: Date): ChatMessage => ({
  conversationId: ConversationId.make("chcv_support"),
  id: ExternalId.make("m1"),
  sentAt: at,
  author: { _tag: "Member", memberId: ExternalId.make("U0ALICE") },
  kind: "message",
  system: null,
  content: plainRichText("Checkout fails"),
  attachments: [],
  thread: null,
  files: [],
  reactions: [],
  pinned: false,
  editedAt: null,
  restricted: null,
  deletedAt: null,
});

const threadOf = (message: ChatMessage): MatchedThread => {
  const page: ThreadPage = { root: message, replies: [], members: [] };
  return { message, page };
};

const triggerOf = (
  scope: Trigger["scope"],
  overrides: Partial<Trigger> = {}
): Trigger => ({
  id: TriggerId.make("trg_fuzz"),
  name: "Fuzz",
  scope,
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  agent: { _tag: "Connected", connectionId: KEY, targetId: "demo" },
  routes: [{ _tag: "Thread", mode: "draft" }],
  prompt: "Find the cause.",
  ownerId: "u_owner",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
  ...overrides,
});

const MATCHED: Fired = {
  _tag: "Matched",
  conversationId: ConversationId.make("chcv_support"),
  messageId: ExternalId.make("m1"),
};

const DUE: Fired = { _tag: "Due", slot: new Date("2026-11-30T09:00:00Z") };

const role = FastCheck.constantFrom<OrganizationRole>(
  "owner",
  "admin",
  "member"
);

const keys = FastCheck.constantFrom<readonly ReturnType<typeof keyWith>[]>(
  [],
  [keyWith(KEY, "ok", true)],
  [keyWith(KEY, "ok", false)],
  [keyWith(KEY, "broken", true)],
  [keyWith(KEY, "broken", false)],
  [keyWith(OTHER_KEY, "ok", true)],
  [keyWith(KEY, "broken", true), keyWith(KEY, "ok", true)]
);

const world = FastCheck.record({
  scope: FastCheck.constantFrom<Trigger["scope"]>("team", "personal"),
  enabled: FastCheck.boolean(),
  paused: FastCheck.boolean(),
  hasAgent: FastCheck.boolean(),
  fired: FastCheck.constantFrom(MATCHED, DUE),
  owner: FastCheck.option(role, { nil: undefined }),
  entitled: FastCheck.boolean(),
  keys,
  enabledAt: FastCheck.constantFrom<Date | null>(null, ENABLED_AT),
  sentOffset: FastCheck.integer({ min: -3 * DAY, max: 3 * DAY }),
  hasThread: FastCheck.boolean(),
});

type World = typeof world extends FastCheck.Arbitrary<infer W> ? W : never;

const triggerFor = (input: World) =>
  triggerOf(input.scope, {
    enabled: input.enabled,
    paused: input.paused
      ? { reason: "daily_limit", until: null, since: new Date(0) }
      : null,
    agent: input.hasAgent
      ? { _tag: "Connected", connectionId: KEY, targetId: "demo" }
      : null,
  });

const contextFor = (input: World): AdmitContext => ({
  owner: Option.map(Option.fromNullable(input.owner), memberAs),
  entitled: input.entitled,
  enabledAt: input.enabledAt,
  keys: input.keys,
  thread: input.hasThread
    ? Option.some(
        threadOf(sentAt(new Date(ENABLED_AT.getTime() + input.sentOffset)))
      )
    : Option.none(),
});

const outcome = (result: ReturnType<typeof admit>) =>
  Either.match(result, {
    onLeft: (refusal) => refusal._tag,
    onRight: () => "Admitted",
  });

const keyBroken = (input: World) => {
  const key = input.keys.find(({ id }) => id === KEY);
  return (
    !input.hasAgent ||
    key === undefined ||
    key.status !== "ok" ||
    (input.scope === "team" && !key.shared)
  );
};

const expected = (input: World): string => {
  if (!input.enabled || input.paused || !input.hasAgent) {
    return "Off";
  }
  if (input.owner === undefined) {
    return "NoOwner";
  }
  if (input.scope === "team" && input.owner === "member") {
    return "NotAdmin";
  }
  if (!input.entitled) {
    return "FeatureOff";
  }
  if (input.fired._tag === "Matched") {
    if (!input.hasThread) {
      return "Unreadable";
    }
    if (input.enabledAt === null || input.sentOffset < 0) {
      return "BeforeEnabled";
    }
  }
  return keyBroken(input) ? "KeyBroken" : "Admitted";
};

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

describe("fuzz: admit refuses in a fixed order and never admits by accident", () => {
  property(
    "PD-02/PD-04/PD-06/TP-08: admit equals the independent oracle for every trigger, owner, key and entitlement",
    () => {
      assertProperty(
        FastCheck.property(world, (input) => {
          expect(
            outcome(admit(triggerFor(input), input.fired, contextFor(input)))
          ).toBe(expected(input));
        })
      );
    }
  );

  property(
    "PD-02: a team trigger whose owner has dropped to member is refused at the next fire",
    () => {
      assertProperty(
        FastCheck.property(
          world.map((input) => ({
            ...input,
            scope: "team" as const,
            enabled: true,
            paused: false,
            hasAgent: true,
            owner: "member" as const,
          })),
          (input) => {
            expect(
              outcome(admit(triggerFor(input), input.fired, contextFor(input)))
            ).toBe("NotAdmin");
          }
        )
      );
    }
  );

  property(
    "PD-02: the same trigger admits once the owner is an admin again",
    () => {
      const base: World = {
        scope: "team",
        enabled: true,
        paused: false,
        hasAgent: true,
        fired: DUE,
        owner: "member",
        entitled: true,
        keys: [keyWith(KEY, "ok", true)],
        enabledAt: ENABLED_AT,
        sentOffset: DAY,
        hasThread: false,
      };
      expect(outcome(admit(triggerFor(base), DUE, contextFor(base)))).toBe(
        "NotAdmin"
      );
      const promoted = { ...base, owner: "admin" as const };
      expect(
        outcome(admit(triggerFor(promoted), DUE, contextFor(promoted)))
      ).toBe("Admitted");
    }
  );

  property(
    "PD-06: a revoked or broken key is refused as KeyBroken for every scope",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.constantFrom<Trigger["scope"]>("team", "personal"),
          FastCheck.constantFrom<readonly ReturnType<typeof keyWith>[]>(
            [],
            [keyWith(KEY, "broken", true)],
            [keyWith(KEY, "broken", false)],
            [keyWith(OTHER_KEY, "ok", true)]
          ),
          FastCheck.constantFrom(MATCHED, DUE),
          (scope, held, fired) => {
            const input: World = {
              scope,
              enabled: true,
              paused: false,
              hasAgent: true,
              fired,
              owner: "owner",
              entitled: true,
              keys: held,
              enabledAt: ENABLED_AT,
              sentOffset: DAY,
              hasThread: true,
            };
            expect(
              outcome(admit(triggerFor(input), fired, contextFor(input)))
            ).toBe("KeyBroken");
          }
        )
      );
    }
  );

  property(
    "TP-08: a personal trigger accepts an unshared key and a team trigger refuses it",
    () => {
      expect(
        Option.isNone(
          keyProblem([keyWith(KEY, "ok", false)], "personal", {
            connectionId: KEY,
            targetId: null,
          })
        )
      ).toBe(true);
      expect(
        keyProblem([keyWith(KEY, "ok", false)], "team", {
          connectionId: KEY,
          targetId: null,
        })
      ).toEqual(Option.some("unshared"));
    }
  );

  property(
    "PD-04: a message that landed exactly when the trigger was enabled is admitted, one millisecond earlier is not",
    () => {
      const input: World = {
        scope: "personal",
        enabled: true,
        paused: false,
        hasAgent: true,
        fired: MATCHED,
        owner: "member",
        entitled: true,
        keys: [keyWith(KEY, "ok", true)],
        enabledAt: ENABLED_AT,
        sentOffset: 0,
        hasThread: true,
      };
      expect(
        outcome(admit(triggerFor(input), MATCHED, contextFor(input)))
      ).toBe("Admitted");
      const earlier = { ...input, sentOffset: -1 };
      expect(
        outcome(admit(triggerFor(earlier), MATCHED, contextFor(earlier)))
      ).toBe("BeforeEnabled");
    }
  );
});

describe("fuzz: stored roles never escalate", () => {
  const ROLES = ["owner", "admin", "member"] as const;

  const stored = FastCheck.oneof(
    hostileText(),
    FastCheck.array(
      FastCheck.constantFrom(
        "owner",
        "admin",
        "member",
        "Owner",
        "ADMIN",
        "superadmin",
        "administrator",
        " admin ",
        "",
        "owner;admin"
      ),
      { maxLength: 4 }
    ).map((parts) => parts.join(","))
  );

  property(
    "PD-02: a stored role string parses to a known role, and unknown tokens never grant admin",
    () => {
      assertProperty(
        FastCheck.property(stored, (raw) => {
          const parsed = parseOrganizationRole(raw);
          expect(ROLES).toContain(parsed);
          const tokens = raw.split(",").map((token) => token.trim());
          expect(parsed).toBe(
            ROLES.find((each) => tokens.includes(each)) ?? "member"
          );
          expect(permits(parsed, { agent: ["manage"] })).toBe(
            parsed !== "member"
          );
        })
      );
    }
  );

  property(
    "PD-02: sanity, a mixed-case or look-alike role is a plain member",
    () => {
      for (const raw of [
        "Admin",
        "OWNER",
        "administrator",
        "owner;admin",
        "",
      ]) {
        expect(parseOrganizationRole(raw)).toBe("member");
      }
    }
  );
});
