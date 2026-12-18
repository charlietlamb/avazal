import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { legacyAttachments } from "../../../src/mapping/messages/attachments";
import { SlackAttachment } from "../../../src/schemas/messages/attachments";
import capture from "../../fixtures/work-object-pull-request.json";

const decode = Schema.decodeUnknownSync(Schema.Array(SlackAttachment));
const [webClient] = capture.web_client.attachments;
const url = "https://example.com/demo/catalog/pull/42";
const updated = new Date(1_762_440_840_000);
const section = (inlines: readonly Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});

describe("Slack work object attachments", () => {
  test("maps the expanded layout Slack returns to web clients", () => {
    expect(legacyAttachments(decode(capture.web_client.attachments))).toEqual([
      {
        _tag: "WorkObject",
        appId: ExternalId.make("A0CAPYAPP"),
        url,
        source: "Capy",
        title: "#42 · Add sample import validation",
        subtitle: "Pull request in Capy",
        fields: [
          {
            label: "Status",
            value: { _tag: "Tags", tags: [{ label: "Ready", color: "grass" }] },
          },
          {
            label: "Created by",
            value: {
              _tag: "Members",
              memberIds: [ExternalId.make("U0000000153")],
            },
          },
          {
            label: "Updated",
            value: { _tag: "Timestamp", at: updated },
          },
          {
            label: "Checks",
            value: {
              _tag: "Tags",
              tags: [{ label: "Passed", color: "grass" }],
            },
          },
          {
            label: "Changes",
            value: {
              _tag: "Text",
              text: section([{ _tag: "Text", text: "+11 −6" }]),
            },
          },
        ],
        actions: [
          {
            label: "Open in Capy",
            url: "https://example.com/reviews",
            tone: "default",
          },
          { label: "Merge", url: null, tone: "primary" },
        ],
        updatedAt: updated,
      },
    ]);
  });

  test("user fields keep every member without rich text", () => {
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
        value: {
          _tag: "Members",
          memberIds: [ExternalId.make("U0MAYA"), ExternalId.make("U0PRIYA")],
        },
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
