import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId, ExternalId } from "../chat/ids";
import { refKey } from "./object-ref";
import { parseRef } from "./parse-ref";
import { slackFileUrl, slackListUrl } from "./parsers/slack";
import { viewableIdOf, viewablePath, viewableRef } from "./viewable";

const keyOf = (url: string) => {
  const ref = parseRef(url);
  return ref === null ? null : refKey(ref);
};

const base = {
  url: "https://app.slack.com/docs/T1/F0SPEC",
  title: "Spec",
  workspaceId: ChatWorkspaceId.make("chws_one"),
  conversationId: null,
} as const;

describe("viewable ids", () => {
  test("a canvas and a list item get stable ids that map back to their refs", () => {
    const canvas = viewableIdOf({
      ...base,
      _tag: "File",
      fileId: ExternalId.make("F0SPEC"),
      kind: "canvas",
      messageId: null,
    });
    const todo = viewableIdOf({
      ...base,
      _tag: "List",
      fileId: ExternalId.make("F0LIST"),
      item: ExternalId.make("Rec0ONE"),
    });
    expect(canvas).toBe("canvas_F0SPEC");
    expect(todo).toBe("todo_F0LIST_Rec0ONE");
    expect(viewableRef("aart_abc")).toEqual({
      _tag: "Avazal",
      id: "aart_abc",
      message: null,
      thread: null,
    });
    expect(viewableRef("canvas_F0SPEC")).toEqual({
      _tag: "RemoteFile",
      provider: "slack",
      fileId: "F0SPEC",
    });
    expect(viewableRef("todo_F0LIST_Rec0ONE")).toEqual({
      _tag: "ChatList",
      fileId: "F0LIST",
      item: "Rec0ONE",
    });
  });

  test("a whole list gets its own id and maps back to the list", () => {
    expect(
      viewableIdOf({
        ...base,
        _tag: "List",
        fileId: ExternalId.make("F0LIST"),
        item: null,
      })
    ).toBe("list_F0LIST");
    expect(viewableRef("list_F0LIST")).toEqual({
      _tag: "ChatList",
      fileId: "F0LIST",
      item: null,
    });
  });

  test("plain files and malformed ids are not viewable", () => {
    expect(
      viewableIdOf({
        ...base,
        _tag: "File",
        fileId: ExternalId.make("F0PDF"),
        kind: "file",
        messageId: null,
      })
    ).toBeNull();
    for (const id of [
      "canvas_",
      "canvas_f0spec",
      "canvas_F0SPEC_Rec0ONE",
      "list_",
      "list_F0LIST_Rec0ONE",
      "todo_F0LIST",
      "todo_F0LIST_Rec0ONE_x",
      "page_F0SPEC",
      "aart_",
      "aart",
    ]) {
      expect(viewableRef(id)).toBeNull();
    }
  });

  test("a web link resolves to the same ref as the Slack link it stands for", () => {
    expect(
      keyOf(`https://www.avazal.com${viewablePath("acme", "canvas_F0SPEC")}`)
    ).toBe(keyOf(slackFileUrl("T1", "F0SPEC")));
    expect(keyOf(viewablePath("acme", "todo_F0LIST_Rec0ONE"))).toBe(
      keyOf(slackListUrl("T1", "F0LIST", "Rec0ONE"))
    );
    expect(keyOf("https://example.com/acme/v/canvas_F0SPEC")).toBeNull();
  });
});
