import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ModalView } from "@avazal/schema/slack/views";
import { assertProperty } from "@avazal/testing/property/runs";
import { hasSlackControl, hostileText } from "@avazal/testing/property/strings";
import { Either, FastCheck, Schema } from "effect";
import fixture from "../../fixtures/blocks/modal-edit-draft.json";
import { editDraftModal } from "../../src/render/modals";

const decodeModal = Schema.decodeUnknownEither(ModalView);
const SLACK_DATE = /<!date\^[^>]+>/;

const LENA = {
  ask: {
    source: "chat" as const,
    conversationId: ConversationId.make("chcv_support"),
    id: ExternalId.make("1764147060.000700"),
  },
  author: "Lena Fischer",
  workspace: "Mintlify",
  channel: "C0CBZASTGE8",
  draftId: "chdr_csv_export",
  fixedBy: "PR #1284",
  quote:
    "Our CSV export of last month's usage stops at 10,000 rows, and finance closes the books tomorrow. Can someone look today?",
  reply:
    "Hi Lena, this is fixed and rolling out now. CSV exports include every row again, however large the month. Thanks for flagging it.",
};

describe("editDraftModal", () => {
  test("reproduces the Edit reply fixture", () => {
    expect(editDraftModal(LENA)).toEqual(fixture as never);
  });

  test("leaves out the workspace for someone in your own workspace", () => {
    const [meta] = editDraftModal({ ...LENA, workspace: undefined }).blocks;
    expect(meta).toMatchObject({
      elements: [
        {
          text: "Lena Fischer in <#C0CBZASTGE8> · <!date^1764147060^{date_short_pretty}|Nov 26>",
        },
      ],
    });
  });

  test("hostile names, quotes and replies stay a valid modal and fire no mention or link", () => {
    assertProperty(
      FastCheck.property(
        hostileText(),
        hostileText(),
        hostileText(),
        FastCheck.string({ maxLength: 4000 }),
        (author, workspace, quote, reply) => {
          const modal = editDraftModal({
            ...LENA,
            author,
            workspace,
            quote,
            reply,
          });
          expect(Either.isRight(decodeModal(modal))).toBe(true);
          const [meta, quoted] = modal.blocks;
          const metaText = JSON.stringify(meta).replace("<#C0CBZASTGE8>", "");
          expect(hasSlackControl(metaText.replace(SLACK_DATE, ""))).toBe(false);
          expect(hasSlackControl(JSON.stringify(quoted))).toBe(false);
        }
      )
    );
  });
});
