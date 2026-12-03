import { describe, expect, test } from "bun:test";
import {
  canSee,
  type Place,
  type PlaceKind,
  type RosterMember,
  type Rosters,
  type SharedState,
} from "@avazal/chat/domain/rosters";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type ListRoute,
  type ReportRoute,
  type Trigger,
  type TriggerAgent,
  type TriggerWhen,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import {
  approvalsFor,
  type Downgrade,
  draftedRoutes,
  type EffectiveRoute,
  hasPost,
  listRowTitle,
  placesNamed,
  type RouteSnapshot,
  routesFor,
  runApprovalsOf,
  settledEffects,
  snapshotPlaces,
} from "../src/domain/triggers/routes";

const HOME = "T_home";

const member = (
  id: string,
  overrides: Partial<RosterMember> = {}
): RosterMember => ({
  id,
  isGuest: false,
  orgExternalId: null,
  ...overrides,
});

const people = (...ids: string[]) => ids.map((id) => member(id));

const place = (
  name: string,
  kind: PlaceKind,
  members: readonly RosterMember[],
  shared: SharedState = "none"
): Place => ({ conversationId: cid(name), kind, members, shared });

const cid = (name: string) => `chcv_${name}`;

const rostersOf = (...places: Place[]): Rosters => ({
  homeOrg: HOME,
  places: new Map(places.map((entry) => [entry.conversationId, entry])),
});

const AVAZAL: TriggerAgent = { _tag: "Avazal" };

const CONNECTED: TriggerAgent = {
  _tag: "Connected",
  connectionId: Schema.decodeSync(AgentConnectionId)("acred_a"),
  targetId: null,
};

const messageWhen = (): TriggerWhen =>
  whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  });

const scheduleWhen = (...reads: string[]): TriggerWhen =>
  whenOf({
    _tag: "Schedule",
    at: "09:00",
    days: ["monday"],
    reads: reads.map((name) => toConversationId(cid(name))),
  });

const thread = (mode: "draft" | "post"): ReportRoute => ({
  _tag: "Thread",
  mode,
});

const channel = (name: string, mode: "draft" | "post"): ReportRoute => ({
  _tag: "Channel",
  conversationId: toConversationId(cid(name)),
  mode,
});

const list = (name: string): ListRoute => ({
  _tag: "List",
  conversationId: toConversationId(cid(name)),
  listId: toExternalId("L_leads"),
});

const triggerOf = (
  when: TriggerWhen,
  agent: TriggerAgent | null,
  ...routes: ReportRoute[]
): Pick<Trigger, "agent" | "routes" | "when"> => ({ agent, routes, when });

const approve = (
  trigger: Pick<Trigger, "agent" | "routes" | "when">,
  source: string | null,
  rosters: Rosters
) => approvalsFor(trigger, { source: source && cid(source) }, rosters);

const effects = (routes: readonly EffectiveRoute[]) =>
  routes.map(({ effect }) => effect);

const reasons = (routes: readonly EffectiveRoute[]) =>
  routes.map(({ reason }) => reason);

const hidden = (name: string): Downgrade => ({
  _tag: "HiddenRead",
  conversationId: cid(name),
});

describe("canSee", () => {
  const triage = place("triage", "private", people("a", "b", "c"));
  const engPublic = place("eng", "channel", people("a", "b"));
  const engPrivate = place("eng", "private", people("a", "b"));
  const rosters = rostersOf(triage, engPublic);

  test("RD-02 private read into a public destination is hidden even when every member overlaps", () => {
    expect(canSee(triage, engPublic, rosters)).toBe(false);
  });

  test("RD-03 private read into a private destination passes when its members are a subset", () => {
    expect(canSee(triage, engPrivate, rosters)).toBe(true);
    expect(
      canSee(triage, place("eng", "private", people("a", "z")), rosters)
    ).toBe(false);
  });

  test("RD-04 public internal read into a public internal destination passes", () => {
    const readPublic = place("triage", "channel", people("a"));
    expect(canSee(readPublic, engPublic, rosters)).toBe(true);
    expect(canSee(readPublic, engPrivate, rosters)).toBe(true);
  });

  test("RD-04 a public shared read never passes a public destination", () => {
    const readShared = place("triage", "channel", people("a"), "external");
    expect(canSee(readShared, engPublic, rosters)).toBe(false);
  });

  test("RD-05 a shared destination passes only against the read's own roster", () => {
    const readPublic = place("triage", "channel", people("a", "b"));
    const sharedPrivate = place(
      "eng",
      "private",
      [member("a"), member("g", { isGuest: true })],
      "none"
    );
    expect(canSee(readPublic, sharedPrivate, rosters)).toBe(false);
    const readWithGuest = place("triage", "private", [
      member("a"),
      member("g", { isGuest: true }),
    ]);
    expect(canSee(readWithGuest, sharedPrivate, rosters)).toBe(true);
  });

  test("RD-05 a shared public destination never passes", () => {
    const readPublic = place("triage", "channel", people("a"));
    const sharedPublic = place("eng", "channel", people("a"), "external");
    expect(canSee(readPublic, sharedPublic, rosters)).toBe(false);
  });

  test("RD-06 a pending destination counts as shared", () => {
    const readPublic = place("triage", "channel", people("a", "b"));
    const pendingPrivate = place("eng", "private", people("a"), "pending");
    expect(canSee(readPublic, pendingPrivate, rosters)).toBe(true);
    const outsider = place("eng", "private", people("a", "z"), "pending");
    expect(canSee(readPublic, outsider, rosters)).toBe(false);
    expect(
      canSee(
        readPublic,
        place("eng", "channel", people("a"), "pending"),
        rosters
      )
    ).toBe(false);
  });

  test("RD-06 a pending read counts as shared", () => {
    const pendingRead = place("triage", "channel", people("a"), "pending");
    expect(canSee(pendingRead, engPublic, rosters)).toBe(false);
  });

  test("RD-07 a roster holding a guest makes the place shared", () => {
    const readPublic = place("triage", "channel", people("a"));
    const withGuest = place("eng", "channel", [
      member("a"),
      member("g", { isGuest: true }),
    ]);
    expect(canSee(readPublic, engPublic, rosters)).toBe(true);
    expect(canSee(readPublic, withGuest, rosters)).toBe(false);
  });

  test("RD-07 a member of another org makes the place shared, a member of the home org does not", () => {
    const readPublic = place("triage", "channel", people("a"));
    const foreign = place("eng", "channel", [
      member("a", { orgExternalId: "T_other" }),
    ]);
    const home = place("eng", "channel", [
      member("a", { orgExternalId: HOME }),
    ]);
    expect(canSee(readPublic, foreign, rosters)).toBe(false);
    expect(canSee(readPublic, home, rosters)).toBe(true);
  });

  test("RD-07 a foreign member in the read's roster makes the read shared", () => {
    const readForeign = place("triage", "channel", [
      member("a", { orgExternalId: "T_other" }),
    ]);
    expect(canSee(readForeign, engPublic, rosters)).toBe(false);
  });

  test("a private destination with no known members never passes by subset", () => {
    expect(canSee(triage, place("eng", "private", []), rostersOf(triage))).toBe(
      false
    );
  });
});

describe("schedule posting", () => {
  const publicTriage = place("triage", "channel", people("a", "b"));
  const privateTriage = place("triage", "private", people("a", "b", "c"));
  const publicEng = place("eng", "channel", people("a", "b", "c"));
  const privateEng = place("eng", "private", people("a", "b"));

  test("a private channel read into a public one drafts even when every member overlaps", () => {
    const result = approve(
      triggerOf(scheduleWhen("triage"), AVAZAL, channel("eng", "post")),
      null,
      rostersOf(privateTriage, publicEng)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([hidden("triage")]);
    expect(result.preapproved).toEqual([]);
    expect(result.places).toEqual([]);
    expect(result.reads).toEqual([cid("triage")]);
  });

  test("a private channel read into a private one with a subset roster posts", () => {
    const result = approve(
      triggerOf(scheduleWhen("triage"), AVAZAL, channel("eng", "post")),
      null,
      rostersOf(privateTriage, privateEng)
    );
    expect(effects(result.routes)).toEqual(["post"]);
    expect(result.preapproved).toEqual(["messages_create"]);
    expect(result.places).toEqual([cid("eng")]);
    expect(result.reads).toEqual([cid("triage")]);
  });

  test("a public internal read into a public internal channel posts", () => {
    const result = approve(
      triggerOf(scheduleWhen("triage"), AVAZAL, channel("eng", "post")),
      null,
      rostersOf(publicTriage, publicEng)
    );
    expect(effects(result.routes)).toEqual(["post"]);
    expect(result.preapproved).toEqual(["messages_create"]);
  });

  test("a shared customer channel read stays a draft in an internal channel", () => {
    const customers = place("support", "channel", people("a"), "external");
    const result = approve(
      triggerOf(scheduleWhen("support"), AVAZAL, channel("eng", "post")),
      null,
      rostersOf(customers, publicEng)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([hidden("support")]);
  });

  test("an unknown read fails closed", () => {
    const result = approve(
      triggerOf(scheduleWhen("ghost"), AVAZAL, channel("eng", "post")),
      null,
      rostersOf(publicEng)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([hidden("ghost")]);
  });

  test("an unknown destination fails closed", () => {
    const result = approve(
      triggerOf(scheduleWhen(), AVAZAL, channel("ghost", "post")),
      null,
      rostersOf(publicEng)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([{ _tag: "UnknownPlace" }]);
    expect(result.preapproved).toEqual([]);
  });

  test("a schedule with no declared reads posts to an internal channel", () => {
    const result = approve(
      triggerOf(scheduleWhen(), AVAZAL, channel("eng", "post")),
      null,
      rostersOf(publicEng)
    );
    expect(effects(result.routes)).toEqual(["post"]);
  });

  test("only the declared reads that pass every destination are kept", () => {
    const other = place("ops", "private", people("a", "b"));
    const result = approve(
      triggerOf(
        scheduleWhen("triage", "ops"),
        AVAZAL,
        channel("eng", "post"),
        channel("ops2", "post")
      ),
      null,
      rostersOf(
        publicTriage,
        other,
        publicEng,
        place("ops2", "private", people("a"))
      )
    );
    expect(effects(result.routes)).toEqual(["draft", "post"]);
    expect(result.reads).toEqual([cid("triage"), cid("ops")]);
  });

  test("a duplicate declared read is listed once", () => {
    const result = approve(
      triggerOf(scheduleWhen("triage", "triage"), AVAZAL),
      null,
      rostersOf(publicTriage)
    );
    expect(result.reads).toEqual([cid("triage")]);
  });

  test("a Thread route on a schedule is dropped", () => {
    const result = approve(
      triggerOf(scheduleWhen(), AVAZAL, thread("post"), thread("draft")),
      null,
      rostersOf()
    );
    expect(effects(result.routes)).toEqual(["dropped", "dropped"]);
    expect(reasons(result.routes)).toEqual([
      { _tag: "NoThread" },
      { _tag: "NoThread" },
    ]);
    expect(result.preapproved).toEqual([]);
  });
});

describe("message rules", () => {
  const privateLeads = place("leads", "private", people("a", "b"));
  const publicGeneral = place("general", "channel", people("a", "b", "c"));
  const publicSupport = place("support", "channel", people("a"));
  const sharedSupport = place("support", "channel", people("a"), "external");

  test("RD-08 the source counts as a read, so a private source into a public channel drafts", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, channel("general", "post")),
      "leads",
      rostersOf(privateLeads, publicGeneral)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([hidden("leads")]);
    expect(result.preapproved).toEqual([]);
    expect(result.places).toEqual([]);
    expect(result.reads).toEqual([cid("leads")]);
  });

  test("RD-08 a public internal source into a public channel posts", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, channel("general", "post")),
      "support",
      rostersOf(publicSupport, publicGeneral)
    );
    expect(effects(result.routes)).toEqual(["post"]);
    expect(result.places).toEqual([cid("general")]);
    expect(result.reads).toEqual([cid("support")]);
    expect(result.preapproved).toEqual(["messages_create"]);
  });

  test("a private source into a private channel with a subset roster posts", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, channel("core", "post")),
      "leads",
      rostersOf(privateLeads, place("core", "private", people("a")))
    );
    expect(effects(result.routes)).toEqual(["post"]);
  });

  test("a draft channel route stays a draft with no reason", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, channel("general", "draft")),
      "leads",
      rostersOf(privateLeads, publicGeneral)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([null]);
  });

  test("a run with nothing pre-approved reads its source but has no place to send", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, thread("draft")),
      "support",
      rostersOf(publicSupport)
    );
    expect(result.preapproved).toEqual([]);
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(result.places).toEqual([]);
    expect(result.reads).toEqual([cid("support")]);
  });

  test("a trigger with no routes pre-approves nothing", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL),
      "support",
      rostersOf(publicSupport)
    );
    expect(result.preapproved).toEqual([]);
    expect(result.routes).toEqual([]);
  });

  test("a connected agent asks before posting in a shared destination", () => {
    const customers = place("customers", "private", people("a"), "external");
    const connected = approve(
      triggerOf(messageWhen(), CONNECTED, channel("customers", "post")),
      "support",
      rostersOf(publicSupport, customers)
    );
    expect(effects(connected.routes)).toEqual(["ask"]);
    expect(reasons(connected.routes)).toEqual([{ _tag: "SharedNeedsAvazal" }]);
    expect(connected.preapproved).toEqual([]);
    expect(connected.places).toEqual([]);
  });

  test("a trigger whose key was disconnected asks like a connected agent", () => {
    const customers = place("customers", "private", people("a"), "external");
    const result = approve(
      triggerOf(scheduleWhen(), null, channel("customers", "post")),
      null,
      rostersOf(customers)
    );
    expect(effects(result.routes)).toEqual(["ask"]);
  });

  test("the Avazal agent posts in a shared destination", () => {
    const customers = place("customers", "private", people("a"), "external");
    const result = approve(
      triggerOf(scheduleWhen(), AVAZAL, channel("customers", "post")),
      null,
      rostersOf(customers)
    );
    expect(effects(result.routes)).toEqual(["post"]);
    expect(result.preapproved).toEqual(["messages_create"]);
    expect(result.places).toEqual([cid("customers")]);
  });

  test("a connected agent still posts in an internal destination", () => {
    const result = approve(
      triggerOf(scheduleWhen(), CONNECTED, channel("general", "post")),
      null,
      rostersOf(publicGeneral)
    );
    expect(effects(result.routes)).toEqual(["post"]);
  });

  test("a connected agent with Thread post in a shared source asks and the Avazal agent posts", () => {
    const rosters = rostersOf(sharedSupport);
    const connected = approve(
      triggerOf(messageWhen(), CONNECTED, thread("post")),
      "support",
      rosters
    );
    expect(effects(connected.routes)).toEqual(["ask"]);
    expect(reasons(connected.routes)).toEqual([{ _tag: "SharedNeedsAvazal" }]);
    expect(connected.preapproved).toEqual([]);
    const avazal = approve(
      triggerOf(messageWhen(), AVAZAL, thread("post")),
      "support",
      rosters
    );
    expect(effects(avazal.routes)).toEqual(["post"]);
    expect(avazal.preapproved).toEqual(["messages_create"]);
    expect(avazal.places).toEqual([cid("support")]);
  });

  test("a connected agent with Thread post in an internal source posts", () => {
    const result = approve(
      triggerOf(messageWhen(), CONNECTED, thread("post")),
      "support",
      rostersOf(publicSupport)
    );
    expect(effects(result.routes)).toEqual(["post"]);
    expect(result.places).toEqual([cid("support")]);
  });

  test("Thread draft is the run card", () => {
    const result = approve(
      triggerOf(messageWhen(), CONNECTED, thread("draft")),
      "support",
      rostersOf(sharedSupport)
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(result.preapproved).toEqual([]);
  });

  test("a Thread route without a source is dropped", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, thread("post")),
      null,
      rostersOf()
    );
    expect(effects(result.routes)).toEqual(["dropped"]);
  });

  test("LK-01 a connected agent asked to post in a shared thread can't send there through a channel post", () => {
    const eng = place("eng", "private", people("a"));
    const result = approve(
      triggerOf(
        messageWhen(),
        CONNECTED,
        thread("post"),
        channel("eng", "post")
      ),
      "support",
      rostersOf(sharedSupport, eng)
    );
    expect(effects(result.routes)).toEqual(["ask", "post"]);
    expect(result.preapproved).toEqual(["messages_create"]);
    expect(result.places).toEqual([cid("eng")]);
    expect(result.reads).toEqual([cid("support")]);
  });

  test("LK-01 a channel post alone never opens the shared source to sends", () => {
    const customerGroup = place("support", "group", [
      member("a"),
      member("c", { orgExternalId: "T_cust" }),
    ]);
    const result = approve(
      triggerOf(messageWhen(), CONNECTED, channel("eng", "post")),
      "support",
      rostersOf(customerGroup, place("eng", "private", people("a")))
    );
    expect(result.preapproved).toEqual(["messages_create"]);
    expect(result.places).not.toContain(cid("support"));
  });

  test("a Thread post into a source with no roster fails closed to a draft", () => {
    const result = approve(
      triggerOf(messageWhen(), CONNECTED, thread("post")),
      "support",
      rostersOf()
    );
    expect(effects(result.routes)).toEqual(["draft"]);
    expect(reasons(result.routes)).toEqual([{ _tag: "UnknownPlace" }]);
    expect(result.places).toEqual([]);
    expect(result.preapproved).toEqual([]);
  });

  test("Thread draft beside a channel post never pre-approves a send to the source", () => {
    const result = approve(
      triggerOf(
        messageWhen(),
        AVAZAL,
        thread("draft"),
        channel("general", "post")
      ),
      "support",
      rostersOf(publicSupport, place("general", "channel", people("a")))
    );
    expect(effects(result.routes)).toEqual(["draft", "post"]);
    expect(result.places).toEqual([cid("general")]);
    expect(result.reads).toEqual([cid("support")]);
  });

  test("places are deduplicated when the thread and a channel post share a conversation", () => {
    const result = approve(
      triggerOf(
        messageWhen(),
        AVAZAL,
        thread("post"),
        channel("support", "post")
      ),
      "support",
      rostersOf(publicSupport)
    );
    expect(result.places).toEqual([cid("support")]);
  });

  test("a Message rule reads only its source", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, channel("general", "post")),
      "support",
      rostersOf(publicSupport, publicGeneral)
    );
    expect(result.reads).toEqual([cid("support")]);
  });
});

describe("list routes", () => {
  const sharedSupport = place("support", "channel", people("a"), "external");
  const privateLeads = place("leads", "private", people("a", "b"));
  const internalList = place("tasks", "private", people("a"));

  test("a shared source into an internal list adds the row", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, list("tasks")),
      "support",
      rostersOf(sharedSupport, place("tasks", "private", people("x")))
    );
    expect(effects(result.routes)).toEqual(["list"]);
    expect(result.preapproved).toEqual([]);
  });

  test("an internal private source into a list in a public channel is dropped", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, list("general")),
      "leads",
      rostersOf(privateLeads, place("general", "channel", people("a", "b")))
    );
    expect(effects(result.routes)).toEqual(["dropped"]);
    expect(reasons(result.routes)).toEqual([hidden("leads")]);
  });

  test("an internal private source into a private list holding only its members adds the row", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, list("tasks")),
      "leads",
      rostersOf(privateLeads, internalList)
    );
    expect(effects(result.routes)).toEqual(["list"]);
  });

  test("a list in a shared conversation is dropped", () => {
    const sharedList = place("tasks", "private", people("a"), "pending");
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, list("tasks")),
      "support",
      rostersOf(sharedSupport, sharedList)
    );
    expect(effects(result.routes)).toEqual(["dropped"]);
    expect(reasons(result.routes)).toEqual([{ _tag: "SharedList" }]);
  });

  test("a list whose roster has a guest is dropped", () => {
    const guestList = place("tasks", "private", [
      member("a", { isGuest: true }),
    ]);
    const result = approve(
      triggerOf(scheduleWhen(), AVAZAL, list("tasks")),
      null,
      rostersOf(guestList)
    );
    expect(reasons(result.routes)).toEqual([{ _tag: "SharedList" }]);
  });

  test("a schedule list is dropped when a declared read fails and kept when it passes", () => {
    const triage = place("triage", "private", people("a", "b"));
    const publicTriage = place("triage", "channel", people("a", "b"));
    const dropped = approve(
      triggerOf(scheduleWhen("triage"), AVAZAL, list("tasks")),
      null,
      rostersOf(triage, place("tasks", "channel", people("a")))
    );
    expect(effects(dropped.routes)).toEqual(["dropped"]);
    expect(reasons(dropped.routes)).toEqual([hidden("triage")]);
    const kept = approve(
      triggerOf(scheduleWhen("triage"), AVAZAL, list("tasks")),
      null,
      rostersOf(publicTriage, internalList)
    );
    expect(effects(kept.routes)).toEqual(["list"]);
    expect(kept.reads).toEqual([cid("triage")]);
  });

  test("declared reads are checked even when the source is shared", () => {
    const triage = place("triage", "channel", people("x", "y"), "external");
    const result = approve(
      triggerOf(scheduleWhen("triage"), AVAZAL, list("tasks")),
      "support",
      rostersOf(sharedSupport, triage, internalList)
    );
    expect(effects(result.routes)).toEqual(["dropped"]);
  });

  test("a private #leads rule posts to #general as a draft, adds to a private list, and drops a public list", () => {
    const rosters = rostersOf(
      privateLeads,
      place("general", "channel", people("a", "b", "c")),
      internalList
    );
    const result = approve(
      triggerOf(
        messageWhen(),
        AVAZAL,
        channel("general", "post"),
        list("tasks"),
        list("general")
      ),
      "leads",
      rosters
    );
    expect(effects(result.routes)).toEqual(["draft", "list", "dropped"]);
    expect(result.preapproved).toEqual([]);
  });

  describe("updating the matched item", () => {
    const LIST = `${cid("tasks")}/L_leads`;
    const TASK = `${LIST}/Rec0A`;
    const updating = (comment?: boolean): ListRoute => ({
      ...list("tasks"),
      action: "update",
      ...(comment === undefined ? {} : { comment }),
    });
    const fire = (...ids: readonly string[]) => ({
      source: cid("leads"),
      threadRootId: "1.0001",
      items: ids.map((id) => ({ id, list: LIST, move: "done" as const })),
    });

    test("UR-01 pins tasks_update to the matched task and nothing else", () => {
      const snapshot = runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, updating()),
        fire(TASK),
        rostersOf(privateLeads, internalList)
      );
      expect(snapshot.routes).toEqual([updating()]);
      expect(snapshot.preapproved).toEqual(["tasks_update"]);
      expect(snapshot.places).toEqual([
        { task: TASK, inputs: ["id", "status", "done"], move: "done" },
      ]);
    });

    test("UR-06 a message about two tasks pins both, each with its own move, and none from another list", () => {
      const OTHER = `${LIST}/Rec0B`;
      const snapshot = runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, updating()),
        {
          ...fire(),
          items: [
            { id: TASK, list: LIST, move: "done" },
            { id: OTHER, list: LIST, move: "blocked" },
            {
              id: `${cid("tasks")}/L_other/Rec0C`,
              list: `${cid("tasks")}/L_other`,
              move: "done",
            },
          ],
        },
        rostersOf(privateLeads, internalList)
      );
      expect(snapshot.places).toEqual([
        { task: TASK, inputs: ["id", "status", "done"], move: "done" },
        { task: OTHER, inputs: ["id", "status", "done"], move: "blocked" },
      ]);
    });

    test("UR-07 todos the owner is asked about are pinned ask first, comment too", () => {
      const OTHER = `${LIST}/Rec0B`;
      const snapshot = runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, updating(true)),
        {
          ...fire(),
          items: [
            { id: TASK, list: LIST, move: "done", ask: true },
            { id: OTHER, list: LIST, move: "done", ask: true },
          ],
        },
        rostersOf(privateLeads, internalList)
      );
      expect(
        snapshot.places.map(({ task, ask }) => `${task} ${String(ask)}`)
      ).toEqual([
        `${TASK} true`,
        `${TASK} true`,
        `${OTHER} true`,
        `${OTHER} true`,
      ]);
    });

    test("UR-02 the comment option also pins comments_create to the same task", () => {
      const snapshot = runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, updating(true)),
        fire(TASK),
        rostersOf(privateLeads, internalList)
      );
      expect(snapshot.preapproved).toEqual(["tasks_update", "comments_create"]);
      expect(snapshot.places.map(({ task }) => task)).toEqual([TASK, TASK]);
    });

    test("UR-03 with no matched item the route is dropped and nothing is pre-approved", () => {
      const snapshot = runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, updating(true)),
        fire(),
        rostersOf(privateLeads, internalList)
      );
      expect(snapshot.routes).toEqual([]);
      expect(
        reasons(
          approvalsFor(
            triggerOf(messageWhen(), AVAZAL, updating(true)),
            fire(),
            rostersOf(privateLeads, internalList)
          ).routes
        )
      ).toEqual([{ _tag: "NoItem" }]);
      expect(snapshot.preapproved).toEqual([]);
      expect(snapshot.places).toEqual([]);
    });

    test("UR-04 a private source can't update a list in a public channel", () => {
      const snapshot = runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, {
          ...updating(),
          conversationId: toConversationId(cid("general")),
        }),
        fire(TASK),
        rostersOf(privateLeads, place("general", "channel", people("a", "b")))
      );
      expect(snapshot.routes).toEqual([]);
      expect(snapshot.preapproved).toEqual([]);
    });

    test("UR-05 an update is recorded even when the run reports nothing", () => {
      const route = updating();
      expect(
        routesFor([{ effect: "update", reason: null, route }], "")
      ).toEqual([route]);
    });
  });

  test("a list route alone leaves nothing pre-approved", () => {
    const result = approve(
      triggerOf(messageWhen(), AVAZAL, list("tasks")),
      "leads",
      rostersOf(privateLeads, internalList)
    );
    expect(result.preapproved).toEqual([]);
    expect(result.places).toEqual([]);
    expect(result.reads).toEqual([cid("leads")]);
  });
});

describe("routesFor", () => {
  const drafted = (route: ReportRoute): EffectiveRoute => ({
    effect: "draft",
    reason: null,
    route,
  });
  const listed = (route: ReportRoute): EffectiveRoute => ({
    effect: "list",
    reason: null,
    route,
  });
  const channelDraft = channel("eng", "draft");
  const listRoute = list("tasks");

  test("LR-06 an empty or blank report yields no routes", () => {
    const all = [drafted(channelDraft), listed(listRoute)];
    expect(routesFor(all, "")).toEqual([]);
    expect(routesFor(all, " \n\t ")).toEqual([]);
  });

  test("thread drafts, channel drafts and list rows are acted on for a non-empty report", () => {
    expect(
      routesFor(
        [drafted(thread("draft")), drafted(channelDraft), listed(listRoute)],
        "Found it"
      )
    ).toEqual([thread("draft"), channelDraft, listRoute]);
  });

  test("posts, asks and dropped routes are skipped", () => {
    const skipped: EffectiveRoute[] = [
      { effect: "post", reason: null, route: channel("eng", "post") },
      { effect: "ask", reason: null, route: channel("eng", "post") },
      { effect: "dropped", reason: null, route: listRoute },
    ];
    expect(routesFor(skipped, "Found it")).toEqual([]);
  });

  test("a post downgraded to a draft is acted on", () => {
    const downgraded: EffectiveRoute = {
      effect: "draft",
      reason: hidden("triage"),
      route: channel("eng", "post"),
    };
    expect(routesFor([downgraded], "Found it")).toEqual([downgraded.route]);
  });
});

describe("settledEffects", () => {
  const snapshot = (
    source: string | null,
    reads: readonly string[] | null,
    ...routes: ReportRoute[]
  ): RouteSnapshot => ({
    source: source && cid(source),
    reads: reads === null ? null : reads.map(cid),
    routes,
  });
  const sharedSupport = place("support", "channel", people("a"), "external");
  const leads = place("leads", "private", people("a", "b"));
  const tasks = place("tasks", "private", people("a"));

  test("a run that started with no routes settles none, like a Try-it run", () => {
    expect(settledEffects(snapshot(null, null), rostersOf())).toEqual([]);
  });

  test("a snapshot Channel draft stays a draft whatever the rosters say now", () => {
    const settled = settledEffects(
      snapshot("support", null, channel("eng", "draft")),
      rostersOf()
    );
    expect(effects(settled)).toEqual(["draft"]);
    expect(routesFor(settled, "Found it")).toEqual([channel("eng", "draft")]);
  });

  test("LR-03 a list conversation that became shared after the run started is dropped", () => {
    const settled = settledEffects(
      snapshot("leads", ["leads"], list("tasks")),
      rostersOf(leads, place("tasks", "private", people("a"), "external"))
    );
    expect(reasons(settled)).toEqual([{ _tag: "SharedList" }]);
    expect(routesFor(settled, "Found it")).toEqual([]);
  });

  test("LR-04 a shared source adds its row to an internal list", () => {
    const settled = settledEffects(
      snapshot("support", ["support"], list("tasks")),
      rostersOf(sharedSupport, tasks)
    );
    expect(routesFor(settled, "Found it")).toEqual([list("tasks")]);
  });

  test("LR-05 an internal private source drops the row in a public list", () => {
    const settled = settledEffects(
      snapshot("leads", ["leads"], list("general")),
      rostersOf(leads, place("general", "channel", people("a", "b")))
    );
    expect(reasons(settled)).toEqual([hidden("leads")]);
  });

  test("a declared read someone at the list can't see now drops the row", () => {
    const settled = settledEffects(
      snapshot(null, ["triage"], list("tasks")),
      rostersOf(
        place("triage", "private", people("a")),
        place("tasks", "private", people("a", "z"))
      )
    );
    expect(reasons(settled)).toEqual([hidden("triage")]);
  });

  test("snapshotPlaces names the source, the reads and every routed conversation once", () => {
    expect(
      snapshotPlaces(
        snapshot(
          "support",
          ["support", "triage"],
          channel("eng", "draft"),
          list("tasks")
        )
      )
    ).toEqual([cid("support"), cid("triage"), cid("eng"), cid("tasks")]);
  });

  test("the start snapshot stores downgraded posts as drafts and leaves out posts and dropped rows", () => {
    const { routes } = runApprovalsOf(
      triggerOf(
        messageWhen(),
        AVAZAL,
        thread("draft"),
        channel("eng", "post"),
        channel("ops", "post"),
        list("general")
      ),
      { source: cid("leads"), threadRootId: "1700000000.000100" },
      rostersOf(
        leads,
        place("eng", "private", people("a", "b")),
        place("ops", "channel", people("a")),
        place("general", "channel", people("a"))
      )
    );
    expect(routes).toEqual([thread("draft"), channel("ops", "draft")]);
  });
});

describe("listRowTitle", () => {
  test("LR-01 takes the first non-empty line, trimmed", () => {
    expect(listRowTitle("\n  \n  Fix login  \nmore")).toBe("Fix login");
    expect(listRowTitle("Fix login\r\nmore")).toBe("Fix login");
  });

  test("LR-01 an empty report has an empty title", () => {
    expect(listRowTitle("  \n ")).toBe("");
  });

  test("LR-01 keeps exactly 200 code points and drops the rest", () => {
    expect(listRowTitle("x".repeat(250))).toBe("x".repeat(200));
    expect(listRowTitle("x".repeat(200))).toBe("x".repeat(200));
  });

  test("LR-01 counts code points, not UTF-16 units", () => {
    expect(listRowTitle("😀".repeat(201))).toBe("😀".repeat(200));
  });

  test("LR-01 never splits a grapheme", () => {
    const family = "👨‍👩‍👧‍👦";
    const cutting = `${"x".repeat(197)}${family}`;
    expect(listRowTitle(cutting)).toBe("x".repeat(197));
    const accent = `${"x".repeat(199)}e\u0301`;
    expect(listRowTitle(accent)).toBe("x".repeat(199));
  });
});

describe("runApprovalsOf", () => {
  const conv = (name: string) => toConversationId(cid(name));
  const sharedSupport = place("support", "channel", people("a"), "external");
  const eng = place("eng", "private", people("a"));
  const ROOT = "1700000000.000100";

  test("a Thread post pins its place to the source thread", () => {
    const internal = place("support", "private", people("a"));
    expect(
      runApprovalsOf(
        triggerOf(messageWhen(), CONNECTED, thread("post")),
        { source: cid("support"), threadRootId: ROOT },
        rostersOf(internal)
      )
    ).toEqual({
      preapproved: ["messages_create"],
      places: [{ conversationId: conv("support"), threadRootId: ROOT }],
      reads: [conv("support")],
      routes: [],
    });
  });

  test("LK-01 a shared source is a read, never a place, beside an internal channel post", () => {
    expect(
      runApprovalsOf(
        triggerOf(
          messageWhen(),
          CONNECTED,
          thread("post"),
          channel("eng", "post")
        ),
        { source: cid("support"), threadRootId: ROOT },
        rostersOf(sharedSupport, eng)
      )
    ).toEqual({
      preapproved: ["messages_create"],
      places: [{ conversationId: conv("eng") }],
      reads: [conv("support")],
      routes: [],
    });
  });

  test("a schedule with no reads and no routes reads nothing, never anywhere", () => {
    expect(
      runApprovalsOf(
        triggerOf(scheduleWhen(), CONNECTED),
        { source: null },
        rostersOf()
      ).reads
    ).toEqual([]);
  });

  test("a schedule with no reads reads the channels it reports to", () => {
    expect(
      runApprovalsOf(
        triggerOf(scheduleWhen(), CONNECTED, channel("eng", "draft")),
        { source: null },
        rostersOf(eng)
      )
    ).toMatchObject({
      reads: [conv("eng")],
      routes: [channel("eng", "draft")],
    });
  });

  test("a schedule with declared reads stays confined to them", () => {
    expect(
      runApprovalsOf(
        triggerOf(scheduleWhen("eng"), CONNECTED, channel("eng", "draft")),
        { source: null },
        rostersOf(eng)
      ).reads
    ).toEqual([conv("eng")]);
  });

  test("LK-04 drafts only leave the run unconfined with nothing pre-approved", () => {
    expect(
      runApprovalsOf(
        triggerOf(messageWhen(), CONNECTED, thread("draft")),
        { source: cid("support"), threadRootId: ROOT },
        rostersOf(sharedSupport)
      )
    ).toEqual({
      preapproved: [],
      places: [],
      reads: null,
      routes: [thread("draft")],
    });
  });

  test("TriggerTry with no routes and no source pre-approves nothing and reads anywhere", () => {
    expect(
      runApprovalsOf(
        triggerOf(messageWhen(), CONNECTED),
        { source: null },
        rostersOf()
      )
    ).toEqual({ preapproved: [], places: [], reads: null, routes: [] });
  });

  test("a Thread post without a thread root never becomes a place", () => {
    const internal = place("support", "private", people("a"));
    expect(
      runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, thread("post")),
        { source: cid("support") },
        rostersOf(internal)
      ).places
    ).toEqual([]);
  });

  test("a place missing from the roster snapshot is never minted, for a Thread or a Channel post", () => {
    expect(
      runApprovalsOf(
        triggerOf(
          messageWhen(),
          AVAZAL,
          thread("post"),
          channel("eng", "post")
        ),
        { source: cid("support"), threadRootId: ROOT },
        rostersOf()
      )
    ).toEqual({
      preapproved: [],
      places: [],
      reads: null,
      routes: [thread("draft"), channel("eng", "draft")],
    });
  });

  test("a List route confines reads even with nothing pre-approved", () => {
    const tasks = place("tasks", "private", people("a"));
    expect(
      runApprovalsOf(
        triggerOf(messageWhen(), AVAZAL, list("tasks")),
        { source: cid("support"), threadRootId: ROOT },
        rostersOf(sharedSupport, tasks)
      )
    ).toEqual({
      preapproved: [],
      places: [],
      reads: [conv("support")],
      routes: [list("tasks")],
    });
  });

  test("placesNamed lists the source, declared reads and every routed conversation once", () => {
    expect(
      placesNamed(
        triggerOf(
          scheduleWhen("triage", "eng"),
          AVAZAL,
          channel("eng", "post"),
          list("tasks")
        ),
        { source: null }
      )
    ).toEqual([cid("triage"), cid("eng"), cid("tasks")]);
  });
});

describe("draftedRoutes", () => {
  const routes: readonly ReportRoute[] = [
    { _tag: "Thread", mode: "post" },
    {
      _tag: "Channel",
      conversationId: toConversationId("chcv_eng"),
      mode: "post",
    },
    {
      _tag: "Channel",
      conversationId: toConversationId("chcv_ops"),
      mode: "draft",
    },
    {
      _tag: "List",
      conversationId: toConversationId("chcv_tasks"),
      listId: toExternalId("L1"),
    },
  ];

  test("turns every post into a draft and leaves drafts and lists alone", () => {
    expect(draftedRoutes(routes)).toEqual([
      { _tag: "Thread", mode: "draft" },
      {
        _tag: "Channel",
        conversationId: toConversationId("chcv_eng"),
        mode: "draft",
      },
      {
        _tag: "Channel",
        conversationId: toConversationId("chcv_ops"),
        mode: "draft",
      },
      routes[3],
    ]);
  });

  test("knows when there is anything to turn", () => {
    expect(hasPost(routes)).toBe(true);
    expect(hasPost(draftedRoutes(routes))).toBe(false);
  });
});
