import { describe, expect, test } from "bun:test";
import { extract } from "../../src/links/extract/engine";
import { extractThread } from "../../src/links/extract/extract-thread";
import { seedModel } from "../../src/links/model/seed-model";
import { eventId, linkEvent, seenAt } from "../support/link-events";

const ASKER = "U0ASKER";
const ADDRESSEE = "U0ADDRESSEE";
const OTHER = "U0OTHER";
const SHARED = "slack:C2:1796635260.123456";
const SHARED_URL =
  "https://acme.slack.com/archives/C2/p1796635260123456?thread_ts=1796635000.000100&cid=C2";

const post = (
  n: number,
  author: string,
  text: string,
  extra: Record<string, unknown> = {}
) =>
  linkEvent(n, {
    subject: `slack:C1:${n}.0`,
    type: "slack.message.posted",
    title: "Message in #team",
    text,
    data: { channel: "C1", ts: `${n}.0`, author, ...extra },
  });

const ask = (n: number, mentions = [ADDRESSEE]) =>
  post(n, ASKER, `<@${ADDRESSEE}> can you check on this one?`, { mentions });

const triples = (rows: readonly { from: string; rel: string; to: string }[]) =>
  rows.map((row) => [row.from, row.rel, row.to]);

const none = seenAt({});

describe("an addressed request and its quick reply", () => {
  test("the addressee's top-level reply in the same channel minutes later replies to the request", () => {
    const request = ask(10);
    const reply = post(11, ADDRESSEE, "sure");
    const result = extract(seedModel, reply, none, [request]);
    expect(triples(result.links)).toEqual([
      [eventId(11), "replies_to", request.subject],
    ]);
    expect(result.links[0]?.rule.method).toBe("addressed");
  });

  test("the request arriving after the reply joins it too", () => {
    const request = ask(10);
    const reply = post(11, ADDRESSEE, "sure");
    expect(triples(extract(seedModel, request, none, [reply]).links)).toEqual([
      [eventId(11), "replies_to", request.subject],
    ]);
  });

  test("someone who was not mentioned does not reply to it", () => {
    expect(
      extract(seedModel, post(11, OTHER, "sure"), none, [ask(10)]).links
    ).toEqual([]);
  });

  test("a reply in another channel, outside the window or before the request does not join", () => {
    const elsewhere = linkEvent(11, {
      subject: "slack:C9:11.0",
      text: "sure",
      data: { channel: "C9", ts: "11.0", author: ADDRESSEE },
    });
    expect(extract(seedModel, elsewhere, none, [ask(10)]).links).toEqual([]);
    expect(
      extract(seedModel, post(20, ADDRESSEE, "sure"), none, [ask(10)]).links
    ).toEqual([]);
    expect(
      extract(seedModel, post(9, ADDRESSEE, "morning"), none, [ask(10)]).links
    ).toEqual([]);
  });

  test("the addressee answering inside some other thread does not join the request", () => {
    const threaded = post(11, ADDRESSEE, "sure", {
      threadTs: "3.0",
      parent: "slack:C1:3.0",
    });
    expect(extract(seedModel, threaded, none, [ask(10)]).links).toEqual([]);
  });

  test("two recent requests to the same person leave the reply unlinked", () => {
    expect(
      extract(seedModel, post(12, ADDRESSEE, "sure"), none, [ask(10), ask(11)])
        .links
    ).toEqual([]);
  });

  test("only the addressee's first message after the request replies to it", () => {
    const request = ask(10);
    const first = post(11, ADDRESSEE, "sure");
    const later = post(12, ADDRESSEE, "unrelated");
    expect(extract(seedModel, later, none, [request, first]).links).toEqual([]);
    expect(
      triples(extractThread(seedModel, [request, first, later], none).links)
    ).toEqual([[eventId(11), "replies_to", request.subject]]);
  });

  test("a nearby request outside the thread is context, not a thread member", () => {
    const request = ask(10);
    const reply = post(11, ADDRESSEE, "sure");
    const found = extractThread(seedModel, [reply], none, [request]);
    expect(triples(found.links)).toEqual([
      [eventId(11), "replies_to", request.subject],
    ]);
  });
});

describe("the asker's next message after an addressed reply", () => {
  const linksOf = (event: ReturnType<typeof post>, context: (typeof event)[]) =>
    triples(extract(seedModel, event, none, context).links);

  test("joins the request's conversation, even after the addressee says more", () => {
    const request = ask(10);
    const reply = post(11, ADDRESSEE, "sure");
    const more = post(12, ADDRESSEE, "on it");
    expect(linksOf(post(16, ASKER, "will do"), [request, reply])).toEqual([
      [eventId(16), "replies_to", request.subject],
    ]);
    expect(linksOf(post(13, ASKER, "will do"), [request, reply, more])).toEqual(
      [[eventId(13), "replies_to", request.subject]]
    );
  });

  test("stays apart after a third person, past the window, in another channel or without an addressed reply", () => {
    const request = ask(10);
    const reply = post(11, ADDRESSEE, "sure");
    const elsewhere = linkEvent(12, {
      subject: "slack:C9:12.0",
      text: "will do",
      data: { channel: "C9", ts: "12.0", author: ASKER },
    });
    expect(
      linksOf(post(13, ASKER, "will do"), [
        request,
        reply,
        post(12, OTHER, "hi"),
      ])
    ).toEqual([]);
    expect(linksOf(post(17, ASKER, "will do"), [request, reply])).toEqual([]);
    expect(linksOf(elsewhere, [request, reply])).toEqual([]);
    expect(linksOf(post(12, ASKER, "will do"), [request])).toEqual([]);
  });

  test("only the asker's first message joins, and nobody else's", () => {
    const request = ask(10);
    const reply = post(11, ADDRESSEE, "sure");
    expect(linksOf(post(12, OTHER, "will do"), [request, reply])).toEqual([]);
    const thread = [
      request,
      reply,
      post(12, ASKER, "will do"),
      post(13, ASKER, "also"),
    ];
    expect(triples(extractThread(seedModel, thread, none).links)).toEqual([
      [eventId(11), "replies_to", request.subject],
      [eventId(12), "replies_to", request.subject],
    ]);
  });
});

describe("a shared Slack message", () => {
  const sharing = (n: number) =>
    post(n, ASKER, `<@${ADDRESSEE}> can you check on this one?`, {
      mentions: [ADDRESSEE],
      attachments: [
        {
          from: SHARED_URL,
          author: "Sam",
          channel: "eng-browser",
          ts: "1796635260.123456",
          shared: true,
          text: "Ran clean for a day; every read came back forwarded.",
        },
      ],
    });

  test("links to the shared message when it is recorded", () => {
    const result = extract(seedModel, sharing(10), seenAt({ [SHARED]: 1 }), []);
    expect(triples(result.links)).toEqual([[eventId(10), "mentions", SHARED]]);
  });

  test("keeps no link to a shared message that was never recorded", () => {
    expect(extract(seedModel, sharing(10), none, []).links).toEqual([]);
  });
});
