import { describe, expect, test } from "bun:test";
import { DateTime, Effect } from "effect";
import { SourceId } from "../../../src/schema/ids";
import { gmailAdapter } from "../../../src/sources/gmail/gmail-adapter";
import type { GmailDelivery } from "../../../src/sources/gmail/gmail-message";
import { deliveryOf } from "../../../src/sources/gmail/gmail-relevance";

const message: GmailDelivery = {
  id: "m1",
  threadId: "t1",
  rootId: "m1",
  owner: "charlie@avazal.dev",
  from: { email: "jo@globex.com", name: "Jo Park" },
  to: [{ email: "charlie@avazal.dev" }],
  cc: [],
  subject: "Checkout is broken",
  labels: ["INBOX"],
  sentAt: "2026-12-05T10:00:00.000Z",
  text: "Checkout hangs since yesterday.",
};

const mapped = (body: GmailDelivery) =>
  Effect.runSync(
    gmailAdapter.map(
      {
        body,
        deliveryId: "dlv_1",
        headers: {},
        receivedAt: DateTime.unsafeMake(Date.UTC(2026, 11, 5)),
        sourceId: SourceId.make("src_gmail"),
      },
      { mapping: undefined }
    )
  ).map(({ event }) => event);

describe("gmail adapter", () => {
  test("the bound feed's receipt does not enter the ordinary delivery", () => {
    const { owner, text, ...core } = message;
    const delivery = deliveryOf(owner, ["INBOX"], {
      ...core,
      body: text,
      gmailAddition: {
        historyId: "101",
        grantGeneration: "9eb86cb2-1250-41f9-96f4-788cc1912d34",
      },
      headers: {},
    });
    expect(delivery).toMatchObject({ _tag: "Some", value: message });
    if (delivery._tag === "Some") {
      expect(delivery.value).not.toHaveProperty("gmailAddition");
    }
  });

  test("mail from a customer is received, addressed to the owner", () => {
    const [event] = mapped(message);
    expect(String(event?.type)).toBe("gmail.message.received");
    expect(String(event?.actor)).toBe("email:user:jo@globex.com");
    expect(event?.data).toMatchObject({
      addressee: "email:user:charlie@avazal.dev",
    });
  });

  test("mail sent from a send-as alias is the owner's own reply, not an ask", () => {
    const [event] = mapped({
      ...message,
      from: { email: "support@avazal.dev" },
      to: [{ email: "jo@globex.com" }, { email: "charlie@avazal.dev" }],
      labels: ["SENT"],
    });
    expect(String(event?.type)).toBe("gmail.message.sent");
    expect(event?.data).not.toHaveProperty("addressee");
  });

  test("a very long email is clipped instead of rejected", () => {
    const [event] = mapped({ ...message, text: "a".repeat(100_000) });
    expect(event?.text?.length).toBe(65_536);
  });

  test("a message with no sender address still maps, with no actor", () => {
    const [event] = mapped({ ...message, from: { email: "" } });
    expect(event?.actor).toBeUndefined();
  });
});
