import { describe, expect, test } from "bun:test";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import { Either } from "effect";
import {
  chosenRecipients,
  type RecipientMessage,
  type ReplyRecipients,
  recipientLines,
  replyRecipients,
} from "../../src/domain/replies/reply-recipients";

const OWNER = "olive@acme.test";

const recipient = (email: string, name?: string) => ({
  email: EmailAddress.make(email),
  ...(name === undefined ? {} : { name }),
});

const message = (overrides: Partial<RecipientMessage>): RecipientMessage => ({
  fromAddress: "Maya Chen <maya@fund.example>",
  toAddress: `Olive <${OWNER}>`,
  ccAddress: "",
  fromOwner: false,
  headers: {},
  ...overrides,
});

describe("replyRecipients", () => {
  test("replies to all: sender plus other To in To, other Cc in Cc, never the owner, no duplicates", () => {
    expect(
      replyRecipients(
        [OWNER],
        [
          message({
            toAddress:
              "Olive <OLIVE@acme.test>, Sam <sam@acme.test>, maya@fund.example",
            ccAddress: `"Lee, Jo" <jo@fund.example>, sam@acme.test, ${OWNER}`,
          }),
        ]
      )
    ).toEqual({
      to: [
        recipient("maya@fund.example", "Maya Chen"),
        recipient("sam@acme.test", "Sam"),
      ],
      cc: [recipient("jo@fund.example", "Lee, Jo")],
    });
  });

  test("uses Reply-To for the sender slot", () => {
    expect(
      replyRecipients(
        [OWNER],
        [message({ headers: { "reply-to": "Desk <desk@fund.example>" } })]
      )
    ).toEqual({ to: [recipient("desk@fund.example", "Desk")], cc: [] });
  });

  test("answers the latest inbound message even when the owner wrote after it", () => {
    expect(
      replyRecipients(
        [OWNER],
        [
          message({ fromAddress: "bo@x.example" }),
          message({
            fromOwner: true,
            fromAddress: OWNER,
            toAddress: "bo@x.example",
          }),
        ]
      )
    ).toEqual({ to: [recipient("bo@x.example")], cc: [] });
  });

  test("an owner-only thread goes back to the owner's own recipients", () => {
    expect(
      replyRecipients(
        [OWNER],
        [
          message({
            fromOwner: true,
            fromAddress: OWNER,
            toAddress: "bo@x.example",
            ccAddress: "lin@x.example",
          }),
        ]
      )
    ).toEqual({
      to: [recipient("bo@x.example")],
      cc: [recipient("lin@x.example")],
    });
  });

  test("reply-all excludes every alias of the owner, not just the primary", () => {
    expect(
      replyRecipients(
        [OWNER, "sales@acme.test", "olive@acme.example"],
        [
          message({
            toAddress: "Sales <SALES@acme.test>, sam@acme.test",
            ccAddress: `olive@acme.example, ${OWNER}, jo@fund.example`,
          }),
        ]
      )
    ).toEqual({
      to: [
        recipient("maya@fund.example", "Maya Chen"),
        recipient("sam@acme.test"),
      ],
      cc: [recipient("jo@fund.example")],
    });
  });

  test("drops addresses that are not sendable", () => {
    expect(
      replyRecipients(
        [OWNER],
        [message({ toAddress: `${OWNER}, undisclosed-recipients:;` })]
      )
    ).toEqual({ to: [recipient("maya@fund.example", "Maya Chen")], cc: [] });
  });
});

describe("replyRecipients on a mailing list", () => {
  const listPost = (overrides: Partial<RecipientMessage>) =>
    message({
      fromAddress: "Maya Chen <maya@fund.example>",
      toAddress: "Founders <founders@lists.example>",
      ccAddress: "sam@acme.test",
      headers: {
        "list-id": "Founders <founders.lists.example>",
        "reply-to": "founders@lists.example",
      },
      ...overrides,
    });

  test("answers only the original sender and leaves the list and Cc out", () => {
    expect(replyRecipients([OWNER], [listPost({})])).toEqual({
      to: [recipient("maya@fund.example", "Maya Chen")],
      cc: [],
    });
  });

  test("never puts the owner back in To when the owner posted to the list", () => {
    expect(
      replyRecipients(
        [OWNER],
        [listPost({ fromAddress: `Olive <${OWNER}>`, fromOwner: false })]
      )
    ).toEqual({ to: [], cc: [] });
  });

  test("a blank List-Id is not a list", () => {
    expect(
      replyRecipients(
        [OWNER],
        [listPost({ headers: { "list-id": "  " }, ccAddress: "" })]
      ).to.map(({ email }): string => email)
    ).toEqual(["maya@fund.example", "founders@lists.example"]);
  });
});

describe("chosenRecipients", () => {
  test("sends exactly the lines the user kept, deduplicated across To and Cc", () => {
    expect(
      chosenRecipients({
        to: ["Maya Chen <MAYA@fund.example>", "sam@acme.test"],
        cc: ["maya@fund.example", '"Lee, Jo" <jo@fund.example>'],
      })
    ).toEqual(
      Either.right({
        to: [
          recipient("maya@fund.example", "Maya Chen"),
          recipient("sam@acme.test"),
        ],
        cc: [recipient("jo@fund.example", "Lee, Jo")],
      })
    );
  });

  test("never adds a default the user removed", () => {
    const defaults = recipientLines(
      replyRecipients(
        [OWNER],
        [message({ toAddress: "sam@acme.test", ccAddress: "jo@fund.example" })]
      )
    );
    const kept = { to: defaults.to.slice(0, 1), cc: [] };
    expect(
      Either.map(chosenRecipients(kept), ({ to, cc }) =>
        [...to, ...cc].map(({ email }): string => email)
      )
    ).toEqual(Either.right(["maya@fund.example"]));
  });

  test("rejects unsendable lines and an empty To", () => {
    expect([
      chosenRecipients({ to: ["maya@fund.example"], cc: ["not an address"] }),
      chosenRecipients({ to: ["undisclosed-recipients:;"], cc: [] }),
      chosenRecipients({ to: [], cc: ["sam@acme.test"] }),
    ]).toEqual([
      Either.left(["not an address"]),
      Either.left(["undisclosed-recipients:;"]),
      Either.left([]),
    ]);
  });

  test("round-trips the lines the server suggests", () => {
    const suggested = replyRecipients(
      [OWNER],
      [
        message({
          toAddress: 'sam@acme.test, "Doe, J" <j@doe.example>',
          ccAddress: "jo@fund.example",
        }),
      ]
    );
    expect(
      Either.map(
        chosenRecipients(recipientLines(suggested)),
        ({ to, cc }): ReplyRecipients => ({ to, cc })
      )
    ).toEqual(Either.right(suggested));
  });
});
