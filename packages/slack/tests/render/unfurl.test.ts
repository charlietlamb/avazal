import { describe, expect, test } from "bun:test";
import type { Block } from "@avazal/schema/slack/blocks";
import {
  type UnfurlSubject,
  Unfurls,
  UnfurlView,
} from "@avazal/schema/slack/links";
import { escapeMrkdwn } from "@avazal/search/text/slack";
import { linkUrl } from "@avazal/slack/render/text";
import { unfurlBlocks } from "@avazal/slack/render/unfurl";
import { assertProperty } from "@avazal/testing/property/runs";
import {
  FORGED_LINK_URL,
  hasSlackControl,
  hostileText,
  hostileUrl,
} from "@avazal/testing/property/strings";
import { FastCheck, Schema } from "effect";

const URL = "https://avazal.com/o/lst_F07QK2M9X1";

const LIST: UnfurlSubject = {
  url: URL,
  sharerName: "Charlie Lamb",
  workspaceName: "Autumn",
  content: {
    _tag: "List",
    title: "Mintlify onboarding",
    conversationName: "support",
    open: 5,
    done: 9,
    top: [
      {
        title: "Send Mintlify the idempotency key docs",
        owner: "Charlie Lamb",
        due: "2026-12-01",
      },
      {
        title: "CSV export drops rows over 10k",
        owner: "Priya Raman",
        due: "2026-12-02",
      },
      {
        title: "Prorate seats added mid-cycle",
        owner: "Daniel Ortiz",
        due: "2026-12-03",
      },
    ],
  },
};

const ITEM: UnfurlSubject = {
  url: "https://avazal.com/o/tsk_F09B4T7R2C",
  sharerName: "Priya Raman",
  workspaceName: "Autumn",
  content: {
    _tag: "Item",
    title: "CSV export drops rows over 10k",
    listTitle: "Mintlify onboarding",
    owner: "Priya Raman",
    status: "Open",
    due: "2026-12-02",
  },
};

const encodeUnfurls = Schema.encodeSync(Schema.parseJson(Unfurls));
const isMessageBlocks = Schema.is(
  Schema.Struct({ blocks: Unfurls.value.fields.blocks })
);

const textsOf = (blocks: readonly Block[]) =>
  blocks.flatMap((block) => {
    switch (block.type) {
      case "section":
        return [block.text, ...(block.fields ?? [])].flatMap((text) =>
          text === undefined ? [] : [text.text]
        );
      case "context":
        return block.elements.flatMap((element) =>
          "text" in element ? [element.text] : []
        );
      case "actions":
        return block.elements.flatMap((element) =>
          element.type === "button" ? [element.text.text] : []
        );
      default:
        return [];
    }
  });

const hostileSubject = FastCheck.record({
  sharer: hostileText(),
  workspace: hostileText(),
  title: hostileText(),
  conversation: hostileText(),
  owner: hostileText(),
  list: hostileText(),
  url: hostileUrl(),
}).map((words): readonly UnfurlSubject[] => [
  {
    ...LIST,
    url: words.url,
    sharerName: words.sharer,
    workspaceName: words.workspace,
    content: {
      _tag: "List",
      title: words.title,
      conversationName: words.conversation,
      open: 3,
      done: 1,
      top: [{ title: words.title, owner: words.owner }],
    },
  },
  {
    ...ITEM,
    url: words.url,
    sharerName: words.sharer,
    workspaceName: words.workspace,
    content: {
      _tag: "Item",
      title: words.title,
      listTitle: words.list,
      owner: words.owner,
      status: words.list,
    },
  },
]);

const COLOURED = /"(color|attachments)"/;

const withoutOwnLink = (text: string, url: string) => {
  const href = linkUrl(url);
  return href === undefined
    ? text
    : text.replace(`<${escapeMrkdwn(href)}|`, "");
};

describe("unfurlBlocks", () => {
  test("a list card follows the 1TC-1 board", () => {
    expect(textsOf(unfurlBlocks(LIST, "full"))).toEqual([
      "Avazal · Todo list in #support",
      `*<${URL}|Mintlify onboarding>*`,
      "5 open · 9 done",
      "• Send Mintlify the idempotency key docs · Charlie Lamb · Dec 1\n• CSV export drops rows over 10k · Priya Raman · Dec 2\n• Prorate seats added mid-cycle · Daniel Ortiz · Dec 3",
      "Open list",
    ]);
  });

  test("an item card follows the 1TC-1 board", () => {
    expect(textsOf(unfurlBlocks(ITEM, "full"))).toEqual([
      "Avazal · Mintlify onboarding",
      "*<https://avazal.com/o/tsk_F09B4T7R2C|CSV export drops rows over 10k>*",
      "*Owner*\nPriya Raman",
      "*Status*\nOpen",
      "*Due*\nDec 2",
      "Open item",
    ]);
  });

  test("the generic card has no title", () => {
    expect(textsOf(unfurlBlocks(LIST, "generic"))).toEqual([
      "Avazal",
      `*<${URL}|Shared from Avazal>*`,
    ]);
  });

  test("a url that would break out of its link leaves the title and button unlinked", () => {
    expect(
      textsOf(unfurlBlocks({ ...ITEM, url: FORGED_LINK_URL }, "full"))
    ).toEqual([
      "Avazal · Mintlify onboarding",
      "*CSV export drops rows over 10k*",
      "*Owner*\nPriya Raman",
      "*Status*\nOpen",
      "*Due*\nDec 2",
    ]);
    expect(
      textsOf(unfurlBlocks({ ...LIST, url: "javascript:alert(1)" }, "generic"))
    ).toEqual(["Avazal", "*Shared from Avazal*"]);
  });

  test("an ampersand in the url is escapeMrkdwn in the title link and kept raw on the button", () => {
    const url = "https://avazal.com/o/lst_F07QK2M9X1?view=open&sort=due";
    const blocks = unfurlBlocks({ ...LIST, url }, "full");
    expect(textsOf(blocks)[1]).toBe(
      "*<https://avazal.com/o/lst_F07QK2M9X1?view=open&amp;sort=due|Mintlify onboarding>*"
    );
    expect(
      blocks.flatMap((block) =>
        block.type === "actions"
          ? block.elements.flatMap((element) =>
              element.type === "button" && element.url !== undefined
                ? [element.url]
                : []
            )
          : []
      )
    ).toEqual([url]);
  });

  test("the private-source card names the sharer and workspace only", () => {
    expect(textsOf(unfurlBlocks(LIST, "private_source"))).toEqual([
      "Avazal",
      "Charlie Lamb shared a todo list from a private channel at Autumn",
    ]);
  });

  test("UF-01 no unfurl payload carries an attachment colour", () =>
    assertProperty(
      FastCheck.property(
        hostileSubject,
        FastCheck.constantFrom(...UnfurlView.literals),
        (subjects, view) =>
          subjects.every((subject) => {
            const payload = encodeUnfurls({
              [subject.url]: { blocks: unfurlBlocks(subject, view) },
            });
            return !COLOURED.test(payload);
          })
      )
    ));

  test("UF-06 the private-source card shows nothing of the object but its kind", () =>
    assertProperty(
      FastCheck.property(hostileSubject, hostileSubject, (subjects, others) =>
        subjects.every((subject, index) => {
          const other = others[index] ?? subject;
          const swapped = {
            ...subject,
            url: other.url,
            content: other.content,
          };
          return (
            JSON.stringify(unfurlBlocks(subject, "private_source")) ===
            JSON.stringify(unfurlBlocks(swapped, "private_source"))
          );
        })
      )
    ));

  test("UF-09 names and titles never fire a mention or link, and every card is valid", () =>
    assertProperty(
      FastCheck.property(
        hostileSubject,
        FastCheck.constantFrom(...UnfurlView.literals),
        (subjects, view) =>
          subjects.every((subject) => {
            const blocks = unfurlBlocks(subject, view);
            return (
              isMessageBlocks({ blocks }) &&
              textsOf(blocks).every(
                (text) => !hasSlackControl(withoutOwnLink(text, subject.url))
              )
            );
          })
      )
    ));
});
