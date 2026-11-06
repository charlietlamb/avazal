import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { Inline, RichText } from "@avazal/schema/chat-rich-text";
import { Schema } from "effect";
import { legacyAttachments } from "../src/mapping/attachments";
import { SlackAttachment } from "../src/schemas/attachments";
import capture from "./fixtures/work-object-pull-request.json";

const decode = Schema.decodeUnknownSync(Schema.Array(SlackAttachment));
const [webClient] = capture.web_client.attachments;
const url = "https://github.com/useautumn/autumn/pull/5864";
const section = (inlines: readonly Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});

describe("Slack work object attachments", () => {
  test("maps the expanded layout Slack returns to web clients", () => {
    expect(legacyAttachments(decode(capture.web_client.attachments))).toEqual([
      {
        _tag: "WorkObject",
        url,
        source: "Capy",
        title: "#5864 · chore(deps): bump decode-uri-component to 0.5.1",
        subtitle: "Pull request in Capy",
        fields: [
          {
            label: "Status",
            value: null,
            tags: [{ label: "Ready", color: "grass" }],
          },
          {
            label: "Created by",
            value: section([
              { _tag: "MemberMention", memberId: ExternalId.make("U0CHARLIE") },
            ]),
            tags: [],
          },
          {
            label: "Updated",
            value: section([
              {
                _tag: "Date",
                at: new Date(1_762_440_840_000),
                format: "{ago}",
                fallback: "2025-11-06T14:54:00.000Z",
              },
            ]),
            tags: [],
          },
          {
            label: "Checks",
            value: null,
            tags: [{ label: "Passed", color: "grass" }],
          },
          {
            label: "Changes",
            value: section([{ _tag: "Text", text: "+11 −6" }]),
            tags: [],
          },
        ],
        actions: [
          { label: "Open in Capy", url: "https://capy.ai", tone: "default" },
          { label: "Merge", url: null, tone: "primary" },
        ],
      },
    ]);
  });

  test("falls back to field users and timestamps without rich text", () => {
    const entity = webClient?.work_object_entity;
    const [field] = legacyAttachments(
      decode([
        {
          ...webClient,
          work_object_entity: {
            ...entity,
            layouts: {
              expanded: {
                title: { text: "PR" },
                fields: {
                  elements: [
                    {
                      label: "Reviewers",
                      field_type: "user",
                      user: [{ user_id: "U0MAYA" }, { user_id: "U0PRIYA" }],
                    },
                  ],
                },
              },
            },
          },
        },
      ])
    );
    expect(field?._tag === "WorkObject" ? field.fields : null).toEqual([
      {
        label: "Reviewers",
        value: section([
          { _tag: "MemberMention", memberId: ExternalId.make("U0MAYA") },
          { _tag: "MemberMention", memberId: ExternalId.make("U0PRIYA") },
        ]),
        tags: [],
      },
    ]);
  });

  test("an OAuth-token history row without the entity stays a link unfurl", () => {
    expect(legacyAttachments(decode(capture.oauth_api.attachments))).toEqual([
      {
        _tag: "Unfurl",
        url,
        title: null,
        text: null,
        imageUrl: null,
        thumbUrl: null,
        video: false,
        imageSize: null,
        service: null,
        serviceIconUrl: null,
      },
    ]);
  });
});
