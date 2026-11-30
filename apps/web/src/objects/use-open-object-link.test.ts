import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { Window } from "happy-dom";
import type { ChatSearchInput } from "@/chat/view/chat-view";
import {
  chatSearchOf,
  itemTargetOf,
  openObjectOnClick,
} from "@/objects/use-open-object-link";

const link = (href: string) => {
  const document = new Window().document;
  const anchor = document.createElement("a");
  anchor.setAttribute("href", href);
  const label = document.createElement("span");
  anchor.append(label);
  return label as unknown as Element;
};

const click = (
  target: Element,
  keys: Partial<Record<"metaKey" | "shiftKey", boolean>> = {}
) => {
  let prevented = false;
  return {
    event: {
      altKey: false,
      button: 0,
      ctrlKey: false,
      metaKey: keys.metaKey ?? false,
      shiftKey: keys.shiftKey ?? false,
      target,
      preventDefault: () => {
        prevented = true;
      },
    },
    prevented: () => prevented,
  };
};

describe("openObjectOnClick", () => {
  const opened: string[] = [];
  const handle = openObjectOnClick((url) => {
    opened.push(url);
    return url.includes("calendar");
  });

  test("a plain click on an object link opens it in the app", () => {
    const { event, prevented } = click(
      link("https://www.google.com/calendar/event?eid=abc")
    );
    expect(handle(event)).toBe(true);
    expect(prevented()).toBe(true);
  });

  test("other links and modified clicks keep the browser's behaviour", () => {
    const other = click(link("https://example.com/"));
    expect(handle(other.event)).toBe(false);
    expect(other.prevented()).toBe(false);
    const withCommand = click(
      link("https://www.google.com/calendar/event?eid=abc"),
      { metaKey: true }
    );
    expect(handle(withCommand.event)).toBe(false);
    expect(withCommand.prevented()).toBe(false);
  });
});

describe("chatSearchOf", () => {
  const workspace = ChatWorkspaceId.make("chws_one");
  const conversation = ConversationId.make("chcv_launch");
  const fileId = ExternalId.make("F0ROADMAP");
  const searchFor = (summary: ObjectSummary, prev: ChatSearchInput = {}) =>
    chatSearchOf(summary)?.(prev) ?? null;

  test("a Slack list item opens the list panel on that item", () => {
    expect(
      searchFor({
        _tag: "List",
        url: "https://app.slack.com/lists/T1/F0ROADMAP",
        title: "Roadmap",
        workspaceId: workspace,
        conversationId: conversation,
        fileId,
        item: ExternalId.make("Rec0ONE"),
      })
    ).toEqual({
      workspace,
      conversation,
      panel: "list:F0ROADMAP",
      item: "F0ROADMAP:Rec0ONE",
    });
  });

  test("canvases open their panel and plain files jump to the sharing message", () => {
    const file = {
      _tag: "File",
      url: "https://app.slack.com/docs/T1/F0SPEC",
      title: "Spec",
      workspaceId: workspace,
      conversationId: conversation,
      fileId: ExternalId.make("F0SPEC"),
      messageId: ExternalId.make("1720000000.000100"),
    } as const;
    expect(searchFor({ ...file, kind: "canvas" })).toEqual({
      workspace,
      conversation,
      panel: "canvas:F0SPEC",
    });
    expect(searchFor({ ...file, kind: "file" })).toEqual({
      workspace,
      conversation,
      message: ExternalId.make("1720000000.000100"),
    });
  });

  test("surfaces outside any visible conversation stay external", () => {
    expect(
      chatSearchOf({
        _tag: "List",
        url: "https://app.slack.com/lists/T1/F0ROADMAP",
        title: "Roadmap",
        workspaceId: workspace,
        conversationId: null,
        fileId,
        item: null,
      })
    ).toBeNull();
  });

  test("a list item in a conversation targets the item pane; lists and unshared items do not", () => {
    const list = {
      _tag: "List",
      url: "https://app.slack.com/lists/T1/F0ROADMAP",
      title: "Roadmap",
      workspaceId: workspace,
      conversationId: conversation,
      fileId,
      item: ExternalId.make("Rec0ONE"),
    } as const;
    expect(itemTargetOf(list)).toEqual({
      conversationId: conversation,
      fileId,
      itemId: ExternalId.make("Rec0ONE"),
      workspace,
    });
    expect(itemTargetOf({ ...list, item: null })).toBeNull();
    expect(itemTargetOf({ ...list, conversationId: null })).toBeNull();
  });

  test("a profile opens over the current conversation in the same workspace", () => {
    const person = {
      _tag: "Person",
      url: "slack://user?team=T1&id=U0ALICE",
      title: "Alice",
      workspaceId: workspace,
      memberId: ExternalId.make("U0ALICE"),
    } as const;
    expect(searchFor(person, { workspace, conversation })).toEqual({
      workspace,
      conversation,
      profile: ExternalId.make("U0ALICE"),
    });
    expect(
      searchFor(person, {
        workspace: ChatWorkspaceId.make("chws_other"),
        conversation,
      })
    ).toEqual({ workspace, profile: ExternalId.make("U0ALICE") });
  });
});
