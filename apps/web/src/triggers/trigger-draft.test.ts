import { describe, expect, test } from "bun:test";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import {
  type MessageWhen,
  type ScheduleWhen,
  type Trigger,
  type TriggerCondition,
  type TriggerWhen,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { toConversationId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import {
  AVAZAL,
  draftOf,
  newValues,
  runnableAgent,
  type TriggerValues,
  valuesOf,
  withScope,
} from "@/triggers/trigger-draft";
import { findSource, NEW_SOURCE } from "@/triggers/when-values";

const BUG: TriggerCondition = {
  fieldId: "type",
  op: { _tag: "Is", values: ["bug"] },
};

const PICK = {
  _tag: "Connected" as const,
  connectionId: Schema.decodeSync(AgentConnectionId)("acred_test"),
  targetId: null,
};

const SHARED = Schema.decodeSync(AgentConnectionId)("acred_team");

const IN_DMS_OR_SUPPORT: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "Is", values: ["@dms", "chcv_support", "@email"] },
};

const IN_DMS: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "Is", values: ["@dms"] },
};

const messages = (conditions: readonly TriggerCondition[]): MessageWhen => ({
  ...NEW_SOURCE.Message,
  conditions,
});

const FRIDAYS: ScheduleWhen = {
  _tag: "Schedule",
  at: "16:00",
  days: ["friday"],
  reads: [],
};

const stored = (when: TriggerWhen): Trigger => ({
  agent: PICK,
  enabled: true,
  id: Schema.decodeSync(TriggerId)("trg_weekly"),
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
  name: "Weekly bugs",
  ownerId: "user_owner",
  paused: null,
  prompt: "Summarise the bugs.",
  routes: [],
  scope: "personal",
  when,
});

const ENG = toConversationId("chcv_eng");

const filled = (
  values: Partial<TriggerValues>,
  sources: TriggerWhen["sources"] | readonly [] = [messages([BUG])]
): TriggerValues => ({
  ...newValues("personal"),
  agent: PICK,
  name: "Weekly bugs",
  prompt: { text: "Summarise the bugs.", refs: [] },
  when: { sources, fitsPrompt: false },
  ...values,
});

describe("draftOf", () => {
  test("a message rule saves its complete conditions", () => {
    expect(draftOf(filled({}))?.when).toEqual(whenOf(messages([BUG])));
  });

  test("a schedule saves days, time and reads", () => {
    expect(draftOf(filled({}, [FRIDAYS]))?.when).toEqual(whenOf(FRIDAYS));
  });

  test("Slack and a schedule save together", () => {
    expect(draftOf(filled({}, [messages([BUG]), FRIDAYS]))?.when).toEqual({
      sources: [messages([BUG]), FRIDAYS],
      fitsPrompt: false,
    });
  });

  test("the fit check saves with the sources", () => {
    const values = filled({});
    expect(
      draftOf({ ...values, when: { ...values.when, fitsPrompt: true } })?.when
        .fitsPrompt
    ).toBe(true);
  });

  test("no source isn't ready to save", () => {
    expect(draftOf(filled({}, []))).toBeNull();
  });

  test("a team trigger watching DMs or email isn't ready to save", () => {
    expect(
      draftOf(filled({ scope: "team" }, [messages([IN_DMS_OR_SUPPORT])]))
    ).toBeNull();
  });

  test("a new message trigger reports as a draft in the thread", () => {
    expect(draftOf(filled({}))?.routes).toEqual([
      { _tag: "Thread", mode: "draft" },
    ]);
  });

  test("SC-27 a schedule alone saves no Thread route", () => {
    const draft = draftOf(
      filled(
        {
          routes: [
            { _tag: "Thread", mode: "draft" },
            { _tag: "Channel", conversationId: ENG, mode: "post" },
          ],
        },
        [FRIDAYS]
      )
    );
    expect(draft?.routes).toEqual([
      { _tag: "Channel", conversationId: ENG, mode: "post" },
    ]);
  });

  test("a new trigger starts with nothing picked", () => {
    expect(newValues("personal").when).toEqual({
      sources: [],
      fitsPrompt: false,
    });
  });
});

describe("withScope", () => {
  test("switching to Team drops a personal key, and it can't save until a team agent is picked", () => {
    const team = withScope(filled({}), "team", [SHARED]);
    expect(team.agent).toEqual(AVAZAL);
    expect(draftOf(team)).toBeNull();
  });

  test("an agent that can't run triggers falls back to the first connected agent", () => {
    const option = {
      access: { _tag: "Key" as const, hint: "••••team" },
      badge: "Key",
      harness: "claude" as const,
      id: SHARED,
      name: "Claude Code",
      shared: true,
      targets: [],
    };
    expect(runnableAgent(AVAZAL, [option])).toEqual({
      _tag: "Connected",
      connectionId: SHARED,
      targetId: null,
    });
    expect(runnableAgent(AVAZAL, [])).toEqual(AVAZAL);
  });

  test("switching to Team keeps a team key", () => {
    const pick = {
      _tag: "Connected" as const,
      connectionId: SHARED,
      targetId: null,
    };
    const team = withScope(filled({ agent: pick }), "team", [SHARED]);
    expect(team.agent).toEqual(pick);
    expect(draftOf(team)?.scope).toBe("team");
  });

  test("switching to Team drops DMs and email but keeps channels and other conditions", () => {
    const team = withScope(
      filled({}, [messages([BUG, IN_DMS_OR_SUPPORT, IN_DMS])]),
      "team",
      [PICK.connectionId]
    );
    expect(findSource(team.when, "Message")?.conditions).toEqual([
      BUG,
      { fieldId: "where", op: { _tag: "Is", values: ["chcv_support"] } },
    ]);
    expect(draftOf(team)?.scope).toBe("team");
  });

  test("switching to Just you keeps the agent and every condition", () => {
    const values = filled({ scope: "team" }, [messages([BUG, IN_DMS])]);
    expect(withScope(values, "personal", [])).toEqual({
      ...values,
      scope: "personal",
    });
  });
});

describe("valuesOf", () => {
  test("a stored message rule round-trips", () => {
    const when = whenOf(messages([BUG]));
    expect(draftOf(valuesOf(stored(when)))?.when).toEqual(when);
  });

  test("a stored schedule with reads round-trips", () => {
    const when = whenOf({
      ...FRIDAYS,
      reads: [toConversationId("chcv_triage")],
    });
    expect(draftOf(valuesOf(stored(when)))?.when).toEqual(when);
  });
});

describe("the owner's words", () => {
  const SHIPPED = {
    kind: "channel",
    id: "chcv_shipped",
    label: "shipped",
    start: 42,
    end: 50,
  } as const;
  const TEXT = "Message me a summary of everything new in #shipped";

  test("a prompt with references round-trips verbatim", () => {
    const values = valuesOf({
      ...stored(whenOf(messages([BUG]))),
      prompt: TEXT,
      refs: [SHIPPED],
    });
    expect(values.prompt).toEqual({ text: TEXT, refs: [SHIPPED] });
    const draft = draftOf(values);
    expect(draft?.prompt).toBe(TEXT);
    expect(draft?.refs).toEqual([SHIPPED]);
  });

  test("a rule that updates me in my own DM is ready to save", () => {
    const text =
      "whenever something comes into #shipped can u update me in @Charlie Lamb dm";
    const refs = [
      { ...SHIPPED, start: 30, end: 38 },
      {
        kind: "person",
        id: "member:UCHARLIE",
        label: "Charlie Lamb",
        start: 58,
        end: 71,
      },
    ] as const;
    const draft = draftOf(
      valuesOf({
        ...stored(
          whenOf(
            messages([
              {
                fieldId: "where",
                op: { _tag: "Is", values: ["chcv_shipped"] },
              },
            ])
          )
        ),
        prompt: text,
        refs,
        routes: [{ _tag: "Me" }],
      })
    );
    expect(draft?.routes).toEqual([{ _tag: "Me" }]);
    expect(draft?.refs).toEqual(refs);
  });

  test("a plain prompt saves no references", () => {
    expect(draftOf(filled({}))).not.toHaveProperty("refs");
  });

  test("a reference that no longer points at its words isn't saved", () => {
    expect(
      draftOf(
        filled({
          prompt: { text: "Message me about #ship", refs: [SHIPPED] },
        })
      )
    ).toBeNull();
  });
});
