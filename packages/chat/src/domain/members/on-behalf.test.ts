import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { IncomingMessage } from "../changes";
import { onBehalfOfPerson } from "./on-behalf";

const person = ExternalId.make("U0CBNGCUAKY");
const bot = ExternalId.make("U0CBQCDCYVC");

const appPost = (memberId: ExternalId | null): IncomingMessage => ({
  id: ExternalId.make("1792901160.843769"),
  sentAt: new Date("2026-10-25T04:06:00Z"),
  author: {
    _tag: "App",
    appId: ExternalId.make("A0CBL4DE4FM"),
    name: "Avazal Dev",
    iconUrl: null,
    iconEmoji: null,
    memberId,
  },
  kind: "app",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  fileIds: [],
});

describe("onBehalfOfPerson", () => {
  test("an app post made with a person's token is that person's message", () => {
    const message = onBehalfOfPerson(appPost(person), new Set([person]));
    expect(message.author).toEqual({ _tag: "Member", memberId: person });
    expect(message.kind).toBe("message");
  });

  test("a post by the app's own bot user stays the app's", () => {
    const original = appPost(bot);
    expect(onBehalfOfPerson(original, new Set([person]))).toBe(original);
  });

  test("an app post without a member stays the app's", () => {
    const original = appPost(null);
    expect(onBehalfOfPerson(original, new Set([person]))).toBe(original);
  });
});
