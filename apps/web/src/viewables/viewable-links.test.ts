import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskPreview } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { viewableLinksOf } from "@/viewables/viewable-links";

const list = "F0TODO";
const item = "Rec0MCP";
const itemUrl = `https://autumn.slack.com/lists/T0AUTUMN/${list}?record_id=${item}`;
const canvasUrl = "https://autumn.slack.com/docs/T0AUTUMN/F0CANVAS";
const content = (...urls: string[]): RichText => ({
  blocks: [
    { _tag: "Section", inlines: urls.map((url) => ({ _tag: "Link", url })) },
  ],
});
const preview: TaskPreview = {
  _tag: "TaskPreview",
  url: itemUrl,
  sourceId: ExternalId.make(list),
  sourceTitle: "Todo",
  fields: [],
  task: {
    id: ExternalId.make(item),
    values: {},
    createdAt: null,
    createdBy: null,
    updatedAt: null,
    comments: null,
    position: null,
    viewPositions: {},
  },
};
const urls = (value: ReturnType<typeof viewableLinksOf>) =>
  value.map((link) => link.url);

describe("viewable links", () => {
  test("only the detailed item preview remains for the same list item", () => {
    expect(viewableLinksOf(content(itemUrl), [preview])).toEqual([]);
  });

  test("matches item identity across Slack and Avazal link forms", () => {
    const native = `/workspace/v/todo_${list}_${item}`;
    const alias = `slack://list?id=${list}&record_id=${item}`;
    expect(viewableLinksOf(content(native, alias), [preview])).toEqual([]);
  });

  test("keeps an item card when no detailed preview exists", () => {
    expect(urls(viewableLinksOf(content(itemUrl), []))).toEqual([itemUrl]);
  });

  test("keeps distinct items, lists and unrelated canvas cards", () => {
    const otherItem = itemUrl.replace(item, "Rec0OTHER");
    const otherList = itemUrl.replace(list, "F0OTHER");
    expect(
      urls(
        viewableLinksOf(content(itemUrl, otherItem, otherList, canvasUrl), [
          preview,
        ])
      )
    ).toEqual([otherItem, otherList, canvasUrl]);
  });

  test("standalone list shares retain their existing presentation", () => {
    const listUrl = `https://autumn.slack.com/lists/T0AUTUMN/${list}`;
    expect(viewableLinksOf(content(listUrl), [preview])).toEqual(
      viewableLinksOf(content(listUrl), [])
    );
  });

  test("repeated links still produce only one card", () => {
    expect(urls(viewableLinksOf(content(itemUrl, itemUrl), []))).toEqual([
      itemUrl,
    ]);
  });
});
