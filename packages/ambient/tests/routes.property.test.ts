import { describe, expect, test } from "bun:test";
import {
  canSee,
  type Place,
  type RosterMember,
  type Rosters,
} from "@avazal/chat/domain/rosters";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  hasSource,
  isPlaced,
  type ReportRoute,
  readsOf,
  type Trigger,
  type TriggerAgent,
  type TriggerWhen,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";

import { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import {
  coversRoster,
  type RosterMember as HarnessMember,
  HOME_TEAM,
  isInternal,
  roster,
  rosterPair,
} from "@avazal/testing/property/rosters";
import { assertProperty } from "@avazal/testing/property/runs";
import {
  graphemes,
  hasLoneSurrogate,
  hostileText,
  isGraphemePrefix,
  oversizedText,
} from "@avazal/testing/property/strings";
import { FastCheck, Schema } from "effect";
import { approvalsFor, listRowTitle } from "../src/domain/triggers/routes";

const NAMES = ["c1", "c2", "c3", "c4"];
const MISSING = "c9";
const TITLE_LIMIT = 200;

interface Spec {
  readonly kind: ConversationKind;
  readonly members: readonly HarnessMember[];
  readonly shared: SharedState;
}

const cid = (name: string) => `chcv_${name}`;

const toMember = (member: HarnessMember): RosterMember => ({
  id: member.userId,
  isGuest: member.isGuest,
  orgExternalId: member.teamId,
});

const toPlace = (name: string, entry: Spec): Place => ({
  conversationId: cid(name),
  kind: entry.kind,
  members: entry.members.map(toMember),
  shared: entry.shared,
});

const rostersOf = (places: readonly Place[]): Rosters => ({
  homeOrg: HOME_TEAM,
  places: new Map(places.map((entry) => [entry.conversationId, entry])),
});

const kind = FastCheck.constantFrom(...ConversationKind.literals);
const shared = FastCheck.constantFrom(...SharedState.literals);

const spec = (pool: readonly HarnessMember[]) =>
  FastCheck.record({
    kind,
    members: FastCheck.subarray([...pool]),
    shared,
  });

const sharedOracle = ({ members, shared: state }: Spec) =>
  state !== "none" || !isInternal(members);

const canSeeOracle = (read: Spec, destination: Spec) => {
  const openToAll =
    read.kind === "channel" &&
    !sharedOracle(read) &&
    !sharedOracle(destination);
  const covered =
    destination.members.length > 0 &&
    coversRoster(read.members, destination.members);
  return destination.kind === "channel" ? openToAll : openToAll || covered;
};

const specPair = roster().chain((pool) =>
  FastCheck.tuple(spec(pool), spec(pool))
);

describe("canSee table", () => {
  test("RD-01 matches the R/D visibility table across kinds, sharing and roster subsets", () => {
    const scenario = FastCheck.record({
      dKind: kind,
      dShared: shared,
      outsiders: roster({ maxSize: 2 }),
      pair: rosterPair(),
      rKind: kind,
      rShared: shared,
      withOutsiders: FastCheck.boolean(),
    });
    assertProperty(
      FastCheck.property(scenario, (input) => {
        const readMembers = input.pair.members;
        const destMembers = [
          ...input.pair.object,
          ...(input.withOutsiders ? input.outsiders : []),
        ];
        const read = toPlace("read", {
          kind: input.rKind,
          members: readMembers,
          shared: input.rShared,
        });
        const destination = toPlace("dest", {
          kind: input.dKind,
          members: destMembers,
          shared: input.dShared,
        });
        const everyoneInside =
          input.rKind === "channel" &&
          input.rShared === "none" &&
          input.dShared === "none" &&
          isInternal(readMembers) &&
          isInternal(destMembers);
        const covered =
          destMembers.length > 0 && coversRoster(readMembers, destMembers);
        const expected =
          input.dKind === "channel"
            ? everyoneInside
            : everyoneInside || covered;
        expect(canSee(read, destination, rostersOf([read, destination]))).toBe(
          expected
        );
      })
    );
  });

  test("RD-01 matches the oracle when sharing comes from the roster", () => {
    assertProperty(
      FastCheck.property(specPair, ([read, dest]) => {
        const from = toPlace("read", read);
        const to = toPlace("dest", dest);
        expect(canSee(from, to, rostersOf([from, to]))).toBe(
          canSeeOracle(read, dest)
        );
      })
    );
  });

  test("RD-01 a private read never reaches a public destination", () => {
    assertProperty(
      FastCheck.property(specPair, ([read, dest]) => {
        const from = toPlace("read", { ...read, kind: "private" });
        const to = toPlace("dest", { ...dest, kind: "channel" });
        expect(canSee(from, to, rostersOf([from, to]))).toBe(false);
      })
    );
  });
});

const CONNECTED: TriggerAgent = {
  _tag: "Connected",
  connectionId: Schema.decodeSync(AgentConnectionId)("acred_prop"),
  targetId: null,
};

const agent = FastCheck.constantFrom<TriggerAgent | null>(
  { _tag: "Avazal" },
  CONNECTED,
  null
);

const conversation = FastCheck.constantFrom(...NAMES, MISSING);

const route = FastCheck.oneof(
  FastCheck.constantFrom<"draft" | "post">("draft", "post").map(
    (mode): ReportRoute => ({ _tag: "Thread", mode })
  ),
  FastCheck.record({
    mode: FastCheck.constantFrom<"draft" | "post">("draft", "post"),
    name: conversation,
  }).map(
    ({ mode, name }): ReportRoute => ({
      _tag: "Channel",
      conversationId: toConversationId(cid(name)),
      mode,
    })
  ),
  conversation.map(
    (name): ReportRoute => ({
      _tag: "List",
      conversationId: toConversationId(cid(name)),
      listId: toExternalId("L_prop"),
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
    source: FastCheck.constantFrom<string | null>(null, ...NAMES, MISSING),
    when: FastCheck.constant(messageWhen),
  }),
  FastCheck.array(conversation, { maxLength: 4 }).map((reads) => ({
    source: null,
    when: scheduleWhen(reads),
  }))
);

const specs = roster().chain((pool) =>
  FastCheck.tuple(...NAMES.map(() => spec(pool)))
);

const world = FastCheck.record({
  agent,
  firing,
  routes: FastCheck.array(route, { maxLength: 5 }),
  specs,
});

const placesOf = (entries: readonly Spec[]) =>
  entries.map((entry, index) => toPlace(NAMES[index] ?? MISSING, entry));

const specNamed = (entries: readonly Spec[], conversationId: string) =>
  entries.find((_, index) => cid(NAMES[index] ?? MISSING) === conversationId);

const destinationOf = (entry: ReportRoute) =>
  isPlaced(entry) ? entry.conversationId : null;

describe("approvalsFor invariants", () => {
  test("preapproved is messages_create exactly when some effective route is a post", () => {
    assertProperty(
      FastCheck.property(
        world,
        ({ agent: who, firing: fire, routes, specs: entries }) => {
          const trigger: Pick<Trigger, "agent" | "routes" | "when"> = {
            agent: who,
            routes,
            when: fire.when,
          };
          const result = approvalsFor(
            trigger,
            { source: fire.source === null ? null : cid(fire.source) },
            rostersOf(placesOf(entries))
          );
          const posts = result.routes.filter(({ effect }) => effect === "post");
          expect(result.preapproved).toEqual(
            posts.length > 0 ? ["messages_create"] : []
          );
          expect(result.routes.map(({ route: entry }) => entry)).toEqual(
            routes
          );
        }
      )
    );
  });

  test("places are exactly the effective post targets, and a connected agent never has a shared one", () => {
    assertProperty(
      FastCheck.property(
        world,
        ({ agent: who, firing: fire, routes, specs: entries }) => {
          const source = fire.source === null ? null : cid(fire.source);
          const result = approvalsFor(
            { agent: who, routes, when: fire.when },
            { source },
            rostersOf(placesOf(entries))
          );
          const postTargets = result.routes.flatMap(
            ({ effect, route: entry }) => {
              if (effect !== "post") {
                return [];
              }
              if (entry._tag === "Channel") {
                return [String(entry.conversationId)];
              }
              return entry._tag === "Thread" && source !== null ? [source] : [];
            }
          );
          expect([...result.places].sort()).toEqual(
            [...new Set(postTargets)].sort()
          );
          if (who?._tag !== "Avazal") {
            for (const entry of result.places) {
              const target = specNamed(entries, entry);
              expect(target !== undefined && !sharedOracle(target)).toBe(true);
            }
          }
        }
      )
    );
  });

  test("a post or list never survives a hidden read, a shared list or a connected agent in a shared place", () => {
    assertProperty(
      FastCheck.property(
        world,
        ({ agent: who, firing: fire, routes, specs: entries }) => {
          const source = fire.source === null ? null : cid(fire.source);
          const result = approvalsFor(
            { agent: who, routes, when: fire.when },
            { source },
            rostersOf(placesOf(entries))
          );
          const declared = readsOf(fire.when).map(String);
          const reads = [
            ...(hasSource(fire.when, "Message") && source !== null
              ? [source]
              : []),
            ...declared,
          ];
          for (const { effect, route: entry } of result.routes) {
            const destination = destinationOf(entry);
            const target =
              destination === null
                ? undefined
                : specNamed(entries, destination);
            if (effect === "post" && entry._tag === "Channel") {
              expect(target).toBeDefined();
              for (const read of reads) {
                const from = specNamed(entries, read);
                expect(
                  from !== undefined &&
                    target !== undefined &&
                    canSeeOracle(from, target)
                ).toBe(true);
              }
              expect(
                who?._tag === "Avazal" ||
                  (target !== undefined && !sharedOracle(target))
              ).toBe(true);
            }
            if (effect === "list") {
              expect(target !== undefined && !sharedOracle(target)).toBe(true);
            }
            if (entry._tag === "Thread" && hasSource(fire.when, "Schedule")) {
              expect(effect).toBe("dropped");
            }
          }
          for (const read of result.reads) {
            expect(reads).toContain(read);
          }
        }
      )
    );
  });
});

const codePointCount = (text: string) => Array.from(text).length;

const firstLineOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

const singleLine = (text: string) => text.replace(/\s+/g, " ");

const lines = FastCheck.oneof(
  hostileText(),
  oversizedText(TITLE_LIMIT + 100),
  oversizedText(TITLE_LIMIT + 100).map(singleLine),
  FastCheck.constantFrom("", "  ", "\t")
);

const report = FastCheck.tuple(
  FastCheck.array(lines, { maxLength: 4 }),
  FastCheck.constantFrom("\n", "\r\n", "\n  \n")
).map(([parts, separator]) => parts.join(separator));

describe("listRowTitle", () => {
  test("LR-01 stays within 200 code points, keeps whole graphemes and stops only when the next one would overflow", () => {
    assertProperty(
      FastCheck.property(report, (text) => {
        const title = listRowTitle(text);
        const line = firstLineOf(text);
        expect(codePointCount(title)).toBeLessThanOrEqual(TITLE_LIMIT);
        expect(line.startsWith(title)).toBe(true);
        expect(hasLoneSurrogate(title)).toBe(false);
        expect(isGraphemePrefix(line, title)).toBe(true);
        const next = graphemes(line)[graphemes(title).length];
        if (next !== undefined) {
          expect(codePointCount(title) + codePointCount(next)).toBeGreaterThan(
            TITLE_LIMIT
          );
        }
      })
    );
  });

  test("LR-01 a line that fits is returned whole", () => {
    assertProperty(
      FastCheck.property(report, (text) => {
        const line = firstLineOf(text);
        if (codePointCount(line) <= TITLE_LIMIT) {
          expect(listRowTitle(text)).toBe(line);
        }
      })
    );
  });
});
