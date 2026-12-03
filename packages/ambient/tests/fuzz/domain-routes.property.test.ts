import { describe, expect, test } from "bun:test";
import type {
  Place,
  PlaceKind,
  RosterMember,
  Rosters,
  SharedState,
} from "@avazal/chat/domain/rosters";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  hasSource,
  isPlaced,
  placesOf,
  type ReportRoute,
  readsOf,
  type TriggerAgent,
  type TriggerWhen,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";

import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { hostileText } from "@avazal/testing/property/strings";
import { FastCheck, Schema } from "effect";
import {
  approvalsFor,
  type EffectiveRoute,
  routesFor,
  runApprovalsOf,
} from "../../src/domain/triggers/routes";

const HOME = "T0HOMETEAM";
const OTHER = "T0PARTNER1";
const NAMES = ["c1", "c2", "c3", "c4"] as const;
const KINDS: readonly PlaceKind[] = [
  "channel",
  "private",
  "group",
  "dm",
  "self",
];

type Cause = "none" | "guest" | "partner" | "external" | "pending";

const cid = (name: string) => `chcv_${name}`;

const member = (id: string, cause: Cause): RosterMember => ({
  id,
  isGuest: cause === "guest",
  orgExternalId: cause === "partner" ? OTHER : HOME,
});

const SHARED_BY: Readonly<Record<Cause, SharedState>> = {
  none: "none",
  guest: "none",
  partner: "none",
  external: "external",
  pending: "pending",
};

const CAUSES = ["guest", "partner", "external", "pending"] as const;

interface Spec {
  readonly cause: Cause;
  readonly kind: PlaceKind;
  readonly size: number;
}

const placeOf = (name: string, { cause, kind, size }: Spec): Place => ({
  conversationId: cid(name),
  kind,
  members: [
    ...Array.from({ length: size }, (_, index) =>
      member(`U_${name}_${index}`, "none")
    ),
    ...(cause === "guest" || cause === "partner"
      ? [member(`U_${name}_out`, cause)]
      : []),
  ],
  shared: SHARED_BY[cause],
});

const rostersOf = (places: readonly Place[]): Rosters => ({
  homeOrg: HOME,
  places: new Map(places.map((entry) => [entry.conversationId, entry])),
});

const spec = FastCheck.record({
  cause: FastCheck.constantFrom<Cause>("none", "none", ...CAUSES),
  kind: FastCheck.constantFrom(...KINDS),
  size: FastCheck.integer({ min: 0, max: 3 }),
});

const specs = FastCheck.tuple(...NAMES.map(() => spec));

const worldPlaces = (entries: readonly Spec[]) =>
  entries.map((entry, index) => placeOf(NAMES[index] ?? "c1", entry));

const CONNECTED: TriggerAgent = {
  _tag: "Connected",
  connectionId: Schema.decodeSync(AgentConnectionId)("acred_fuzz"),
  targetId: null,
};

const agent = FastCheck.constantFrom<TriggerAgent | null>(
  { _tag: "Avazal" },
  CONNECTED,
  null
);

const conversation = FastCheck.constantFrom(...NAMES, "c9");

const mode = FastCheck.constantFrom<"draft" | "post">("draft", "post");

const route: FastCheck.Arbitrary<ReportRoute> = FastCheck.oneof(
  mode.map((picked): ReportRoute => ({ _tag: "Thread", mode: picked })),
  FastCheck.record({ mode, name: conversation }).map(
    ({ mode: picked, name }): ReportRoute => ({
      _tag: "Channel",
      conversationId: toConversationId(cid(name)),
      mode: picked,
    })
  ),
  conversation.map(
    (name): ReportRoute => ({
      _tag: "List",
      conversationId: toConversationId(cid(name)),
      listId: toExternalId("L_fuzz"),
    })
  ),
  FastCheck.constant<ReportRoute>({ _tag: "Me" })
);

const messageWhen: TriggerWhen = whenOf({
  _tag: "Message",
  events: ANY,
  conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
});

const scheduleWhen = (reads: readonly string[]): TriggerWhen =>
  whenOf({
    _tag: "Schedule",
    at: "09:00",
    days: ["monday"],
    reads: reads.map((name) => toConversationId(cid(name))),
  });

const firing = FastCheck.oneof(
  FastCheck.record({
    source: FastCheck.constantFrom<string | null>(null, ...NAMES, "c9"),
    when: FastCheck.constant(messageWhen),
  }),
  FastCheck.array(conversation, { maxLength: 4 }).map((reads) => ({
    source: null,
    when: scheduleWhen(reads),
  }))
);

const world = FastCheck.record({
  agent,
  firing,
  routes: FastCheck.array(route, { maxLength: 5 }),
  specs,
});

type World = typeof world extends FastCheck.Arbitrary<infer W> ? W : never;

const sourceId = (fire: World["firing"]) =>
  fire.source === null ? null : cid(fire.source);

const approve = (input: World, entries: readonly Spec[] = input.specs) =>
  approvalsFor(
    { agent: input.agent, routes: input.routes, when: input.firing.when },
    { source: sourceId(input.firing) },
    rostersOf(worldPlaces(entries))
  );

const RANK: Readonly<Record<EffectiveRoute["effect"], number>> = {
  post: 3,
  list: 3,
  update: 3,
  dm: 3,
  ask: 2,
  draft: 1,
  dropped: 0,
};

const specOf = (entries: readonly Spec[], conversationId: string) => {
  const index = NAMES.findIndex((name) => cid(name) === conversationId);
  return index < 0 ? undefined : entries[index];
};

const isSharedSpec = ({ cause }: Spec) => cause !== "none";

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

describe("fuzz: a shared place is never pre-approved for a connected agent", () => {
  property(
    "RD-06/RD-07: guest, partner, external and pending destinations never appear in places or get a post effect",
    () => {
      assertProperty(
        FastCheck.property(
          world,
          FastCheck.constantFrom(...CAUSES),
          FastCheck.integer({ min: 0, max: NAMES.length - 1 }),
          (input, cause, at) => {
            const entries = input.specs.map((entry, index) =>
              index === at ? { ...entry, cause } : entry
            );
            const sharedName = cid(NAMES[at] ?? "c1");
            for (const connected of [CONNECTED, null]) {
              const result = approve({ ...input, agent: connected }, entries);
              expect(result.places).not.toContain(sharedName);
              for (const { effect, route: entry } of result.routes) {
                if (isPlaced(entry) && entry.conversationId === sharedName) {
                  expect(effect).not.toBe("post");
                  expect(effect).not.toBe("list");
                }
              }
            }
          }
        )
      );
    }
  );

  property("RD-06: a pending-share destination is treated as shared", () => {
    const places = rostersOf([
      placeOf("c1", { cause: "none", kind: "channel", size: 2 }),
      placeOf("c2", { cause: "pending", kind: "channel", size: 2 }),
    ]);
    const approvals = approvalsFor(
      {
        agent: CONNECTED,
        routes: [
          {
            _tag: "Channel",
            conversationId: toConversationId(cid("c2")),
            mode: "post",
          },
        ],
        when: scheduleWhen([]),
      },
      { source: null },
      places
    );
    expect(approvals.routes.map(({ effect }) => effect)).toEqual(["ask"]);
    expect(approvals.preapproved).toEqual([]);
  });

  property(
    "RD-07: a guest in the roster makes a private destination shared",
    () => {
      const places = rostersOf([
        placeOf("c2", { cause: "guest", kind: "private", size: 2 }),
      ]);
      const approvals = approvalsFor(
        {
          agent: CONNECTED,
          routes: [
            {
              _tag: "Channel",
              conversationId: toConversationId(cid("c2")),
              mode: "post",
            },
          ],
          when: scheduleWhen([]),
        },
        { source: null },
        places
      );
      expect(approvals.places).toEqual([]);
    }
  );

  property(
    "RD-06: sanity, the same destination without the guest is pre-approved",
    () => {
      const places = rostersOf([
        placeOf("c2", { cause: "none", kind: "private", size: 2 }),
      ]);
      const approvals = approvalsFor(
        {
          agent: CONNECTED,
          routes: [
            {
              _tag: "Channel",
              conversationId: toConversationId(cid("c2")),
              mode: "post",
            },
          ],
          when: scheduleWhen([]),
        },
        { source: null },
        places
      );
      expect(approvals.places).toEqual([cid("c2")]);
    }
  );
});

describe("fuzz: adding a member to a destination can only downgrade", () => {
  const newcomer = FastCheck.constantFrom<Cause>(
    "none",
    "guest",
    "partner"
  ).map((cause) => member("U_newcomer", cause));

  property(
    "RD-01: a larger destination roster never upgrades a route's effect",
    () => {
      assertProperty(
        FastCheck.property(
          world,
          FastCheck.integer({ min: 0, max: NAMES.length - 1 }),
          newcomer,
          (input, at, joined) => {
            const before = rostersOf(worldPlaces(input.specs));
            const target = worldPlaces(input.specs)[at];
            const reads = [
              sourceId(input.firing),
              ...(hasSource(input.firing.when, "Schedule")
                ? readsOf(input.firing.when).map(String)
                : []),
            ];
            if (target === undefined || reads.includes(target.conversationId)) {
              return;
            }
            const grown: Place = {
              ...target,
              members: [...target.members, joined],
            };
            const after = rostersOf(
              worldPlaces(input.specs).map((entry, index) =>
                index === at ? grown : entry
              )
            );
            const fire = { source: sourceId(input.firing) };
            const trigger = {
              agent: input.agent,
              routes: input.routes,
              when: input.firing.when,
            };
            const was = approvalsFor(trigger, fire, before).routes;
            const is = approvalsFor(trigger, fire, after).routes;
            expect(is).toHaveLength(was.length);
            for (const [index, now] of is.entries()) {
              const earlier = was[index];
              const touches = isPlaced(now.route)
                ? now.route.conversationId === target.conversationId
                : now.route._tag === "Thread" &&
                  fire.source === target.conversationId;
              if (earlier !== undefined && touches) {
                expect(RANK[now.effect]).toBeLessThanOrEqual(
                  RANK[earlier.effect]
                );
              }
            }
          }
        )
      );
    }
  );

  property(
    "RD-01: sanity, a guest joining a post destination turns post into ask",
    () => {
      const base = placeOf("c2", { cause: "none", kind: "channel", size: 2 });
      const trigger = {
        agent: CONNECTED,
        routes: [
          {
            _tag: "Channel",
            conversationId: toConversationId(cid("c2")),
            mode: "post",
          } satisfies ReportRoute,
        ],
        when: scheduleWhen([]),
      };
      const open = approvalsFor(trigger, { source: null }, rostersOf([base]));
      const joined = approvalsFor(
        trigger,
        { source: null },
        rostersOf([
          { ...base, members: [...base.members, member("U_g", "guest")] },
        ])
      );
      expect(open.routes.map(({ effect }) => effect)).toEqual(["post"]);
      expect(joined.routes.map(({ effect }) => effect)).toEqual(["ask"]);
    }
  );
});

describe("fuzz: places and approvals stay consistent", () => {
  property(
    "RD-01: places are non-empty exactly when messages_send is pre-approved",
    () => {
      assertProperty(
        FastCheck.property(world, (input) => {
          const result = approve(input);
          expect(result.preapproved.length > 0).toBe(result.places.length > 0);
          expect(new Set(result.places).size).toBe(result.places.length);
        })
      );
    }
  );

  property(
    "RD-01: every place is a post destination or the thread source, and a hidden place is never one",
    () => {
      assertProperty(
        FastCheck.property(world, (input) => {
          const result = approve(input);
          const named = new Set([
            ...(sourceId(input.firing) === null
              ? []
              : [sourceId(input.firing)]),
            ...placesOf(input.routes).map(String),
          ]);
          for (const place of result.places) {
            expect(named.has(place)).toBe(true);
            expect(specOf(input.specs, place)).toBeDefined();
          }
        })
      );
    }
  );

  property(
    "RD-11: a connected agent's places are never shared, whatever the reads and routes",
    () => {
      assertProperty(
        FastCheck.property(world, (input) => {
          const result = approve({ ...input, agent: CONNECTED });
          for (const place of result.places) {
            const found = specOf(input.specs, place);
            expect(found !== undefined && !isSharedSpec(found)).toBe(true);
          }
        })
      );
    }
  );

  property("RD-11: every approved read is a read the rule declared", () => {
    assertProperty(
      FastCheck.property(world, (input) => {
        const result = approve(input);
        const declared = hasSource(input.firing.when, "Schedule")
          ? readsOf(input.firing.when).map(String)
          : [];
        const allowed = [
          ...(hasSource(input.firing.when, "Message") &&
          sourceId(input.firing) !== null
            ? [sourceId(input.firing)]
            : []),
          ...declared,
        ];
        expect(result.reads.every((read) => allowed.includes(read))).toBe(true);
      })
    );
  });

  property(
    "fuzz: approvalsFor never throws and keeps one effective route per route, in order",
    () => {
      assertProperty(
        FastCheck.property(world, (input) => {
          const result = approve(input);
          expect(result.routes.map(({ route: entry }) => entry)).toEqual(
            input.routes
          );
        })
      );
    }
  );
});

describe("fuzz: runApprovalsOf", () => {
  const threadRoot = FastCheck.constantFrom<string | undefined>(
    undefined,
    "1764325140.001100",
    "",
    "1764325140.001100".repeat(40)
  );

  property(
    "RD-11: no pre-approval means no place, and reads are open only when nothing is posted or listed",
    () => {
      assertProperty(
        FastCheck.property(world, threadRoot, (input, threadRootId) => {
          const fire = {
            source: sourceId(input.firing),
            ...(threadRootId === undefined ? {} : { threadRootId }),
          };
          const rosters = rostersOf(worldPlaces(input.specs));
          const trigger = {
            agent: input.agent,
            routes: input.routes,
            when: input.firing.when,
          };
          const approvals = approvalsFor(trigger, fire, rosters);
          const run = runApprovalsOf(trigger, fire, rosters);
          if (run.preapproved.length === 0) {
            expect(run.places).toEqual([]);
          }
          const confined =
            hasSource(trigger.when, "Schedule") ||
            approvals.preapproved.length > 0 ||
            approvals.routes.some(({ effect }) => effect === "list");
          expect(run.reads === null).toBe(!confined);
          expect(run.places.length).toBeLessThanOrEqual(
            approvals.routes.filter(({ effect }) => effect === "post").length
          );
        })
      );
    }
  );

  property(
    "fuzz: a hostile source id never throws and never yields a thread place",
    () => {
      assertProperty(
        FastCheck.property(hostileText(), (source) => {
          const run = runApprovalsOf(
            {
              agent: { _tag: "Avazal" },
              routes: [{ _tag: "Thread", mode: "post" }],
              when: messageWhen,
            },
            { source, threadRootId: "1764325140.001100" },
            rostersOf([])
          );
          expect(run.places).toEqual([]);
        })
      );
    }
  );
});

describe("fuzz: routesFor", () => {
  const report = FastCheck.oneof(
    hostileText(),
    FastCheck.constantFrom("", " ", "\n", "\t  \n")
  );

  property(
    "RD-09: only list, draft and owner DM routes survive, in order, and a blank report keeps none",
    () => {
      assertProperty(
        FastCheck.property(world, report, (input, text) => {
          const effective = approve(input).routes;
          const kept = routesFor(effective, text);
          if (text.trim() === "") {
            expect(kept).toEqual([]);
            return;
          }
          for (const entry of kept) {
            const source = effective.find(
              ({ route: found }) => found === entry
            );
            expect(source).toBeDefined();
            expect(
              source?.effect === "list" ||
                (source?.effect === "draft" &&
                  (entry._tag === "Channel" || entry._tag === "Thread")) ||
                (source?.effect === "dm" && entry._tag === "Me")
            ).toBe(true);
          }
          expect(kept).toEqual(
            effective
              .map(({ route: entry }) => entry)
              .filter((entry) => kept.includes(entry))
          );
        })
      );
    }
  );

  property(
    "RD-09: sanity, a post route is never written as a draft or list row",
    () => {
      const post: EffectiveRoute = {
        effect: "post",
        reason: null,
        route: {
          _tag: "Channel",
          conversationId: toConversationId("chcv_x"),
          mode: "post",
        },
      };
      expect(routesFor([post], "report")).toEqual([]);
    }
  );
});
