import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { inlineRefClass } from "@avazal/ui/lib/text/inline-ref";
import { Window } from "happy-dom";
import {
  relabelTokens,
  type TokenLabels,
  tokenElement,
} from "@/chat/composer/editor/composer-tokens";
import { readRichText } from "@/chat/composer/rich-text/rich-text-read";
import { writeRichText } from "@/chat/composer/rich-text/rich-text-write";

const LABELS: TokenLabels = {
  member: (id) => (id === "U1" ? "Maya Chen" : "Unknown"),
  channel: (id) => (id === "C1" ? "design" : "channel"),
  emoji: (name) =>
    name === "partyparrot"
      ? { text: null, url: "https://emoji.example/parrot.gif" }
      : { text: name === "eyes" ? "👀" : null, url: null },
  group: (id) => (id === "S1" ? "design-team" : "group"),
  mine: (token) => token._tag === "Broadcast",
};

const editor = (html: string) => {
  const document = new Window().document;
  const root = document.createElement("div");
  root.innerHTML = html;
  return root as unknown as Element;
};

const roundTrip = (content: RichText) => {
  const document = new Window().document;
  const root = document.createElement("div");
  root.append(
    writeRichText(document as unknown as Document, content, LABELS) as never
  );
  return { html: root.innerHTML, read: readRichText(root as never) };
};

const text = (value: string) => ({ _tag: "Text" as const, text: value });

describe("readRichText", () => {
  test("reads a list Chrome nests inside a new line's div as a list", () => {
    expect(
      readRichText(
        editor(
          "Intro<div><ul><li>one</li><ul><li>two</li></ul></ul></div><div>after</div>"
        )
      )
    ).toEqual({
      blocks: [
        { _tag: "Section", inlines: [text("Intro")] },
        { _tag: "List", style: "bullet", indent: 0, items: [[text("one")]] },
        { _tag: "List", style: "bullet", indent: 1, items: [[text("two")]] },
        { _tag: "Section", inlines: [text("after")] },
      ],
    });
  });

  test("reads Chrome's first line plus div lines as one section", () => {
    expect(
      readRichText(
        editor("Approving Harbor<div>at 15%</div><div><br></div><div>ok</div>")
      )
    ).toEqual({
      blocks: [
        { _tag: "Section", inlines: [text("Approving Harbor\nat 15%\n\nok")] },
      ],
    });
  });

  test("an empty editor or blank lines read as no blocks", () => {
    expect(readRichText(editor(""))).toEqual({ blocks: [] });
    expect(readRichText(editor("<div><br></div><div>&nbsp;</div>"))).toEqual({
      blocks: [],
    });
  });

  test("nested inline tags become one style, nbsp becomes a space", () => {
    expect(
      readRichText(
        editor(
          "<b>Bold <i>both</i></b>&nbsp;<strike>gone</strike> <code>x()</code><u>u</u>"
        )
      )
    ).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Bold ", style: { bold: true } },
            { _tag: "Text", text: "both", style: { bold: true, italic: true } },
            text(" "),
            { _tag: "Text", text: "gone", style: { strike: true } },
            text(" "),
            { _tag: "Text", text: "x()", style: { code: true } },
            { _tag: "Text", text: "u", style: { underline: true } },
          ],
        },
      ],
    });
  });

  test("tokens are atomic inlines and links keep their label", () => {
    expect(
      readRichText(
        editor(
          'Hi <span data-token="MemberMention" data-value="U1" contenteditable="false">@Maya Chen</span> see <a href="https://a.co">the doc</a> in <span data-token="ConversationMention" data-value="C1">#design</span> <span data-token="Broadcast" data-value="here">@here</span><span data-token="Emoji" data-value="eyes" data-skin="3">👀</span>'
        )
      )
    ).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            text("Hi "),
            { _tag: "MemberMention", memberId: ExternalId.make("U1") },
            text(" see "),
            { _tag: "Link", url: "https://a.co", text: "the doc" },
            text(" in "),
            {
              _tag: "ConversationMention",
              conversationExternalId: ExternalId.make("C1"),
            },
            text(" "),
            { _tag: "Broadcast", range: "here" },
            { _tag: "Emoji", name: "eyes", skinTone: 3 },
          ],
        },
      ],
    });
  });

  test("lists, quotes and code blocks split sections", () => {
    expect(
      readRichText(
        editor(
          'Steps<ul><li>one</li><li>two<ul><li>deeper</li></ul></li></ul><ol><li>first</li></ol><blockquote>quoted<br>twice</blockquote><pre data-language="typescript">const a = 1\n</pre>after'
        )
      )
    ).toEqual({
      blocks: [
        { _tag: "Section", inlines: [text("Steps")] },
        {
          _tag: "List",
          style: "bullet",
          indent: 0,
          items: [[text("one")], [text("two")]],
        },
        { _tag: "List", style: "bullet", indent: 1, items: [[text("deeper")]] },
        { _tag: "List", style: "ordered", indent: 0, items: [[text("first")]] },
        { _tag: "Quote", inlines: [text("quoted\ntwice")] },
        {
          _tag: "Code",
          inlines: [text("const a = 1")],
          language: "typescript",
        },
        { _tag: "Section", inlines: [text("after")] },
      ],
    });
  });

  test("a trailing br in a line is Chrome's placeholder, not a newline", () => {
    expect(readRichText(editor("<div>end<br></div>"))).toEqual({
      blocks: [{ _tag: "Section", inlines: [text("end")] }],
    });
  });
});

describe("writeRichText", () => {
  const content: RichText = {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          text("Ship it "),
          { _tag: "MemberMention", memberId: ExternalId.make("U1") },
          { _tag: "Text", text: " today", style: { bold: true } },
          text("\n"),
          { _tag: "Link", url: "https://a.co", style: { italic: true } },
          text(" "),
          { _tag: "Emoji", name: "partyparrot" },
        ],
      },
      {
        _tag: "List",
        style: "ordered",
        indent: 1,
        items: [[text("a")], [text("b")]],
      },
      { _tag: "Quote", inlines: [text("q1\nq2")] },
      { _tag: "Code", inlines: [text("x()")], language: "go" },
    ],
  };

  test("renders lines, chips and blocks the editor can show", () => {
    expect(roundTrip(content).html).toBe(
      `<div>Ship it <span data-token="MemberMention" data-value="U1" contenteditable="false" class="${inlineRefClass("mention")}">@Maya Chen</span><b> today</b></div><div><i><a href="https://a.co">https://a.co</a></i> <span data-token="Emoji" data-value="partyparrot" contenteditable="false"><img src="https://emoji.example/parrot.gif" alt=":partyparrot:" width="16" height="16"></span></div><ol><ol><li>a</li><li>b</li></ol></ol><blockquote>q1<br>q2</blockquote><pre data-language="go">x()</pre>`
    );
  });

  test("mentions that include you are gold, others blue", () => {
    const mentions: RichText = {
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Broadcast", range: "here" },
            { _tag: "GroupMention", groupId: ExternalId.make("S1") },
          ],
        },
      ],
    };
    expect(roundTrip(mentions).html).toBe(
      `<div><span data-token="Broadcast" data-value="here" contenteditable="false" class="${inlineRefClass("attention")}">@here</span><span data-token="GroupMention" data-value="S1" contenteditable="false" class="${inlineRefClass("mention")}">@design-team</span></div>`
    );
  });

  test("relabelling fills in a group that loaded after the draft", () => {
    const document = new Window().document;
    const root = document.createElement("div");
    const group: RichText = {
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "GroupMention", groupId: ExternalId.make("S1") }],
        },
      ],
    };
    root.append(
      writeRichText(document as unknown as Document, group, {
        ...LABELS,
        group: () => "group",
      }) as never
    );
    relabelTokens(root as never, { ...LABELS, mine: () => true });
    expect(root.innerHTML).toBe(
      `<div><span data-token="GroupMention" data-value="S1" contenteditable="false" class="${inlineRefClass("attention")}">@design-team</span></div>`
    );
  });

  test("reading what it wrote gives the same content back", () => {
    expect(roundTrip(content).read).toEqual(content);
  });

  test("lines after a list item open below the list like Slack's editor", () => {
    const list: RichText = {
      blocks: [
        {
          _tag: "List",
          style: "ordered",
          indent: 0,
          items: [[text("one")], [text("two\n\nLow")], [text("three")]],
        },
      ],
    };
    const result = roundTrip(list);
    expect(result.html).toBe(
      '<ol><li>one</li><li>two</li></ol><div><br></div><div>Low</div><ol start="3"><li>three</li></ol>'
    );
    expect(result.read).toEqual({
      blocks: [
        {
          _tag: "List",
          style: "ordered",
          indent: 0,
          items: [[text("one")], [text("two")]],
        },
        { _tag: "Section", inlines: [text("Low")] },
        {
          _tag: "List",
          style: "ordered",
          indent: 0,
          offset: 2,
          items: [[text("three")]],
        },
      ],
    });
  });

  test("Slack's consecutive lists nest as one outline down to indent 8", () => {
    const deep = Array.from({ length: 9 }, (_, indent) => ({
      _tag: "List" as const,
      style: indent % 2 === 0 ? ("bullet" as const) : ("ordered" as const),
      indent,
      items: [[text(`level ${indent}`)]],
    }));
    const outline: RichText = {
      blocks: [
        ...deep,
        {
          _tag: "List",
          style: "ordered",
          indent: 1,
          offset: 1,
          items: [[text("back up")]],
        },
        { _tag: "List", style: "bullet", indent: 0, items: [[text("top")]] },
      ],
    };
    const result = roundTrip(outline);
    expect(result.html).toStartWith(
      "<ul><li>level 0</li><ol><li>level 1</li><ul><li>level 2</li>"
    );
    expect(result.html).toEndWith(
      "</ul><li>back up</li></ol><li>top</li></ul>"
    );
    expect(result.read).toEqual(outline);
  });
});

test("emoji skin tones survive rendering and draft round trips", () => {
  const root = editor("");
  const content: RichText = {
    blocks: [
      {
        _tag: "Section",
        inlines: [{ _tag: "Emoji", name: "wave", skinTone: 4 }],
      },
    ],
  };
  root.append(
    writeRichText(root.ownerDocument, content, {
      ...LABELS,
      emoji: () => ({ text: "👋", url: null }),
    })
  );
  expect(root.textContent).toBe("👋🏽");
  expect(readRichText(root)).toEqual(content);
});

test("custom emoji tokens update when the workspace catalog arrives or changes", () => {
  const root = editor("");
  const content: RichText = {
    blocks: [
      { _tag: "Section", inlines: [{ _tag: "Emoji", name: "partyparrot" }] },
    ],
  };
  root.append(
    writeRichText(root.ownerDocument, content, {
      ...LABELS,
      emoji: () => ({ text: ":partyparrot:", url: null }),
    })
  );
  expect(root.textContent).toBe(":partyparrot:");
  relabelTokens(root, LABELS);
  expect(root.querySelector("img")?.getAttribute("src")).toBe(
    "https://emoji.example/parrot.gif"
  );
  relabelTokens(root, {
    ...LABELS,
    emoji: () => ({ text: null, url: "https://emoji.example/new.gif" }),
  });
  expect(root.querySelector("img")?.getAttribute("src")).toBe(
    "https://emoji.example/new.gif"
  );
  expect(readRichText(root)).toEqual(content);
});

test("reads bare urls as links outside code", () => {
  expect(
    readRichText(editor("<div>see www.a.co <code>https://b.co</code></div>"))
  ).toEqual({
    blocks: [
      {
        _tag: "Section",
        inlines: [
          text("see "),
          { _tag: "Link", url: "https://www.a.co", text: "www.a.co" },
          text(" "),
          { _tag: "Text", text: "https://b.co", style: { code: true } },
        ],
      },
    ],
  });
});

test("a picked object is one atomic token that sends as a titled link", () => {
  const document = new Window().document as unknown as Document;
  const root = document.createElement("div");
  root.append(
    "See ",
    tokenElement(
      document,
      {
        _tag: "Link",
        url: "https://www.google.com/calendar/event?eid=abc",
        text: "Pricing review",
      },
      LABELS
    )
  );
  expect(root.textContent).toBe("See Pricing review");
  expect(readRichText(root)).toEqual({
    blocks: [
      {
        _tag: "Section",
        inlines: [
          text("See "),
          {
            _tag: "Link",
            url: "https://www.google.com/calendar/event?eid=abc",
            text: "Pricing review",
          },
        ],
      },
    ],
  });
});
