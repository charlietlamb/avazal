import { describe, expect, test } from "bun:test";
import { AgentIdentityId } from "@avazal/schema/agents/identity";
import type { PostingPlan } from "@avazal/schema/agents/identity-posting";
import { ExternalId } from "@avazal/schema/chat/ids";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import { identityParams, messageParams } from "./post-params";

const persona = {
  identityId: AgentIdentityId.make("agid_claude"),
  name: "Claude",
  handle: "claude",
  avatarUrl: "https://cdn.test/c.png",
  instructions: "",
};
const metadata = JSON.stringify({
  event_type: "avazal_identity",
  event_payload: { identity_id: "agid_claude" },
});
const ownerId = ExternalId.make("U0ALICE");
const blocksOf = (plan: PostingPlan) =>
  JSON.parse(messageParams(textSection("hi"), plan).blocks ?? "[]");

describe("identityParams", () => {
  test("a member post carries no persona", () => {
    expect(identityParams(undefined)).toEqual({});
    expect(
      JSON.parse(messageParams(textSection("hi")).blocks ?? "[]")
    ).toHaveLength(1);
  });

  test("a persona sets the Slack username, icon and identity metadata", () => {
    expect(identityParams({ _tag: "Persona", persona })).toEqual({
      username: "Claude",
      icon_url: "https://cdn.test/c.png",
      metadata,
    });
  });

  test("a plain bot post keeps the metadata and leads with a byline", () => {
    const plan: PostingPlan = { _tag: "Plain", persona, ownerId };
    expect(identityParams(plan)).toEqual({ metadata });
    expect(blocksOf(plan)[0]).toEqual({
      type: "context",
      elements: [
        { type: "image", image_url: persona.avatarUrl, alt_text: "Claude" },
        { type: "mrkdwn", text: "*Claude* · <@U0ALICE>'s agent" },
      ],
    });
  });

  test("posting as the owner ends with a via line", () => {
    const plan: PostingPlan = { _tag: "AsOwner", persona };
    expect(identityParams(plan)).toEqual({ metadata });
    expect(blocksOf(plan).at(-1)).toEqual({
      type: "context",
      elements: [{ type: "mrkdwn", text: "via Claude" }],
    });
  });
});
