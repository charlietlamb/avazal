import { describe, expect, test } from "bun:test";
import type { AssistantIntent } from "@avazal/schema/assistant/intent";
import type { InteractionView } from "@avazal/schema/slack/interactions";
import {
  type Submission,
  submissionOf,
} from "../../src/mapping/interactions/submissions";

const ref = {
  source: "chat" as const,
  conversationId: "chcv_support",
  id: "1764325140.001100",
};
const ask = { conversationId: "chcv_support", messageId: "1764325140.001100" };
const LINEAR = {
  _tag: "LinearIssue",
  workspace: "autumn",
  identifier: "ENG-412",
};
const ISSUE = { _tag: "Issue", objectRef: LINEAR };
const PULL = {
  _tag: "PullRequest",
  url: "https://github.com/acme/api/pull/412",
};

type OpenModal = Extract<AssistantIntent, { readonly _tag: "OpenModal" }>;

const modal = (
  kind: OpenModal["kind"],
  extra: Partial<OpenModal> = {}
): OpenModal => ({
  _tag: "OpenModal",
  kind,
  ref,
  ...extra,
});

type Values = NonNullable<InteractionView["state"]>["values"];

const picked = (
  blockId: string,
  actionId: string,
  value: string | null
): Values => ({
  [blockId]: {
    [actionId]: {
      type: "radio_buttons",
      selected_option: value === null ? null : { value },
    },
  },
});

const typed = (blockId: string, value: string | null): Values => ({
  [blockId]: { [blockId]: { type: "plain_text_input", value } },
});

const state = (...values: readonly Values[]): InteractionView["state"] => ({
  values: Object.fromEntries(values.flatMap(Object.entries)),
});

const choose = (choice: string) => picked("action", "OpenModal:action", choice);

describe("submissionOf", () => {
  test("shortcut Claim calls asks_update (claimed) on the message", () => {
    expect(submissionOf(modal("shortcut"), state(choose("claim")))).toEqual({
      _tag: "Call",
      actions: [{ tool: "asks_update", input: { ...ask, claimed: true } }],
    });
  });

  test("shortcut Watch claims without the claimed reaction, then links the pick", () => {
    const claim = { tool: "asks_update", input: { ...ask, claimed: true, signal: false } };
    expect(submissionOf(modal("shortcut"), state(choose("watch")))).toEqual({
      _tag: "Call",
      actions: [claim],
    });
    expect(
      submissionOf(
        modal("shortcut"),
        state(choose("watch"), picked("ship", "ship", JSON.stringify(ISSUE)))
      )
    ).toEqual({
      _tag: "Call",
      actions: [
        claim,
        { tool: "asks_update", input: { ...ask, link: ISSUE } },
      ],
    });
    expect(
      submissionOf(
        modal("shortcut"),
        state(choose("watch"), picked("ship", "ship", JSON.stringify(PULL)))
      )
    ).toEqual({
      _tag: "Call",
      actions: [
        claim,
        { tool: "asks_update", input: { ...ask, link: PULL } },
      ],
    });
  });

  test("shortcut Link calls asks_update with link with the picked issue, and a missing or forged pick is a field error", () => {
    expect(
      submissionOf(
        modal("shortcut"),
        state(choose("link"), picked("issue", "issue", JSON.stringify(ISSUE)))
      )
    ).toEqual({
      _tag: "Call",
      actions: [{ tool: "asks_update", input: { ...ask, link: ISSUE } }],
    });
    const invalid: Submission = {
      _tag: "Invalid",
      errors: { action: "Pick an issue to link." },
    };
    expect(submissionOf(modal("shortcut"), state(choose("link")))).toEqual(
      invalid
    );
    expect(
      submissionOf(
        modal("shortcut"),
        state(choose("link"), picked("issue", "issue", '{"_tag":"Nope"}'))
      )
    ).toEqual(invalid);
    expect(
      submissionOf(
        modal("shortcut"),
        state(choose("link"), picked("issue", "issue", JSON.stringify(PULL)))
      )
    ).toEqual(invalid);
    expect(
      submissionOf(
        modal("shortcut"),
        state(
          choose("link"),
          picked(
            "issue",
            "issue",
            JSON.stringify({
              _tag: "Issue",
              objectRef: { _tag: "ChatMember", member: "U0EVE" },
            })
          )
        )
      )
    ).toEqual(invalid);
  });

  test("shortcut Start an agent and the picker both call runs_create with the pick", () => {
    const agent = picked(
      "agent",
      "agent",
      '{"connectionId":"acred_claude","targetId":null}'
    );
    const expected: Submission = {
      _tag: "Call",
      actions: [
        {
          tool: "runs_create",
          input: {
            ...ask,
            agent: { connectionId: "acred_claude", targetId: null },
          },
        },
      ],
    };
    expect(
      submissionOf(modal("shortcut"), state(choose("start_agent"), agent))
    ).toEqual(expected);
    expect(submissionOf(modal("pick_agent"), state(agent))).toEqual(expected);
    expect(
      submissionOf(
        modal("pick_agent"),
        state(picked("agent", "agent", '"avazal"'))
      )
    ).toMatchObject({ actions: [{ input: { agent: "avazal" } }] });
  });

  test("RX-13: a missing or forged agent pick returns field errors", () => {
    expect(
      submissionOf(modal("pick_agent"), state(picked("agent", "agent", null)))
    ).toEqual({
      _tag: "Invalid",
      errors: { agent: "Pick an agent to start." },
    });
    expect(
      submissionOf(
        modal("pick_agent"),
        state(picked("agent", "agent", '{"connectionId":1}'))
      )
    ).toMatchObject({ _tag: "Invalid" });
    expect(
      submissionOf(modal("shortcut"), state(choose("delete_everything")))
    ).toEqual({
      _tag: "Invalid",
      errors: { action: "Pick an action." },
    });
  });

  test("Edit reply sends the edited body, and an empty reply is a field error", () => {
    const draft = modal("edit_draft", { draftId: "chdr_csv_export" });
    expect(submissionOf(draft, state(typed("reply", "  Fixed now  ")))).toEqual(
      {
        _tag: "Call",
        actions: [
          {
            tool: "asks_reply",
            input: { ...ask, draft: "chdr_csv_export", body: "Fixed now" },
          },
        ],
      }
    );
    expect(submissionOf(draft, state(typed("reply", "   ")))).toEqual({
      _tag: "Invalid",
      errors: { reply: "Write a reply to send." },
    });
  });

  test("a modal without a chat message and a draft without an id are skipped", () => {
    expect(
      submissionOf(
        modal("shortcut", { ref: undefined }),
        state(choose("claim"))
      )._tag
    ).toBe("Skip");
    expect(
      submissionOf(
        modal("shortcut", { ref: { ...ref, source: "mail" } }),
        state(choose("claim"))
      )._tag
    ).toBe("Skip");
    expect(
      submissionOf(modal("edit_draft"), state(typed("reply", "Hi")))._tag
    ).toBe("Skip");
  });
});
