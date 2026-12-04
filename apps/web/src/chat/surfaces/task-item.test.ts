import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { taskItemAt } from "./task-item";

describe("taskItemAt", () => {
  const item = {
    fileId: ExternalId.make("F0LAUNCHLIST"),
    itemId: ExternalId.make("Rec0CREDIT"),
  };
  const parse = (href: string) =>
    taskItemAt(new URL(href, "https://avazal.test"));

  test("reads legacy item panes", () => {
    expect(parse("/w/chat?item=F0LAUNCHLIST%3ARec0CREDIT")).toEqual(item);
  });

  test("reads pinned Todo viewables without a search parameter", () => {
    expect(parse("/workspace/v/todo_F0LAUNCHLIST_Rec0CREDIT")).toEqual(item);
  });

  test("uses the pinned item instead of an unrelated search parameter", () => {
    expect(
      parse("/workspace/v/todo_F0LAUNCHLIST_Rec0CREDIT?item=F0OTHER:Rec0OTHER")
    ).toEqual(item);
  });

  test("does not identify other viewables or malformed references as Todo panes", () => {
    for (const href of [
      "/workspace/v/canvas_F0LAUNCHLIST?item=F0LAUNCHLIST:Rec0CREDIT",
      "/workspace/v/todo_F0LAUNCHLIST_Rec0CREDIT_extra",
      "/workspace/v/todo_F0LAUNCHLIST_invalid",
      "/w/chat?item=F0LAUNCHLIST:Rec0CREDIT:extra",
      "/w/chat",
    ]) {
      expect(parse(href)).toBeNull();
    }
  });
});
