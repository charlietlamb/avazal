import { describe, expect, test } from "bun:test";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { CanvasEntry } from "@avazal/schema/chat/surfaces";
import { NEW_SOURCE } from "@/triggers/when-values";
import {
  channelMode,
  routeLabel,
  routeNames,
  routesAllowed,
  withoutRoute,
  withRoute,
} from "@/triggers/trigger-routes";

const ENG = toConversationId("chcv_eng");
const BUGS = toExternalId("F_bugs");

const THREAD: ReportRoute = { _tag: "Thread", mode: "draft" };
const DRAFT_ENG: ReportRoute = {
  _tag: "Channel",
  conversationId: ENG,
  mode: "draft",
};
const POST_ENG: ReportRoute = { ...DRAFT_ENG, mode: "post" };
const LIST: ReportRoute = { _tag: "List", conversationId: ENG, listId: BUGS };
const ME: ReportRoute = { _tag: "Me" };

const SCHEDULED = { sources: [NEW_SOURCE.Schedule] };

const MESSAGES = { sources: [NEW_SOURCE.Message] };

const list: CanvasEntry = {
  conversationId: ENG,
  documentId: null,
  fileId: BUGS,
  kind: "list",
  title: "Bugs",
};

const names = routeNames([{ id: ENG, name: "eng" }], [list], "personal");

describe("routeLabel", () => {
  test("says what each route does", () => {
    expect(routeLabel(THREAD, names)).toBe("Drafts in the thread");
    expect(routeLabel(POST_ENG, names)).toBe("Posts in #eng");
    expect(routeLabel(DRAFT_ENG, names)).toBe("Drafts in #eng");
    expect(routeLabel(LIST, names)).toBe("Adds to Bugs");
    expect(routeLabel(ME, names)).toBe("Messages you");
  });

  test("on a team trigger, Message me reaches only the owner", () => {
    const team = routeNames([], [], "team");
    expect(routeLabel(ME, team)).toBe("Messages the owner");
    expect(team.owner.pick).toBe("Message the owner");
  });

  test("Message me is allowed on message and schedule triggers, once", () => {
    expect(routesAllowed(SCHEDULED, [THREAD, ME])).toEqual([ME]);
    expect(routesAllowed(MESSAGES, withRoute([ME], ME))).toEqual([ME]);
  });

  test("a list it can't find still reads as a sentence", () => {
    expect(routeLabel({ ...LIST, listId: toExternalId("F_gone") }, names)).toBe(
      "Adds to a list"
    );
  });
});

describe("route edits", () => {
  test("picking a channel twice changes its mode instead of adding a second pill", () => {
    const routes = withRoute(withRoute([THREAD], DRAFT_ENG), POST_ENG);
    expect(routes).toEqual([THREAD, POST_ENG]);
    expect(channelMode(routes, ENG)).toBe("post");
  });

  test("removing a route keeps the others", () => {
    expect(withoutRoute([THREAD, POST_ENG, LIST], POST_ENG)).toEqual([
      THREAD,
      LIST,
    ]);
    expect(channelMode([THREAD], ENG)).toBeNull();
  });
});

describe("routesAllowed", () => {
  test("SC-27 a schedule has no thread, so its routes drop Drafts in the thread", () => {
    expect(routesAllowed(SCHEDULED, [THREAD, POST_ENG, LIST])).toEqual([
      POST_ENG,
      LIST,
    ]);
    expect(routesAllowed(MESSAGES, [THREAD, POST_ENG, LIST])).toEqual([
      THREAD,
      POST_ENG,
      LIST,
    ]);
  });
});
