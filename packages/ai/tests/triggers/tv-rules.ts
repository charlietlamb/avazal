import { nameFrom } from "@avazal/schema/ambient/triggers/trigger";

export const is = (fieldId: string, ...values: string[]) => ({
  fieldId,
  op: { _tag: "Is", values },
});

const CAPY = {
  _tag: "Connected",
  connectionId: "acred_capy",
  targetId: null,
};
const CLAUDE = {
  _tag: "Connected",
  connectionId: "acred_claude",
  targetId: null,
};
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];

export const message = (...conditions: object[]) => ({
  sources: [{ _tag: "Message", events: { _tag: "Any" }, conditions }],
  fitsPrompt: false,
});

export const fitting = (...conditions: object[]) => ({
  ...message(...conditions),
  fitsPrompt: true,
});

const schedule = (fields: object) => ({
  sources: [{ _tag: "Schedule", ...fields }],
  fitsPrompt: false,
});

const drafted = (
  agent: object,
  when: object,
  routes: object[],
  notes: string[] = []
) => ({
  _tag: "Drafted",
  notes,
  unsupported: [],
  draft: { scope: "personal", agent, when, routes },
});

export const verbatim = (
  text: string,
  reply: ReturnType<typeof drafted>,
  refs: readonly object[] = []
) => ({
  ...reply,
  draft: {
    ...reply.draft,
    name: nameFrom(text),
    prompt: text,
    ...(refs.length === 0 ? {} : { refs }),
  },
});

export const TV_RULES = [
  ["tv-1", drafted(CAPY, fitting(), [{ _tag: "Thread", mode: "draft" }])],
  [
    "tv-2",
    drafted(
      CAPY,
      fitting(is("where", "chcv_support"), is("from", "external")),
      [{ _tag: "Thread", mode: "post" }],
      ["Capy will ask first before it posts in a shared channel."]
    ),
  ],
  ["tv-3", drafted(CAPY, fitting(is("from", "org:acme")), [])],
  ["tv-4", drafted(CAPY, fitting(), [{ _tag: "Thread", mode: "draft" }])],
  [
    "tv-5",
    drafted(CAPY, fitting(is("where", "@slack-connect")), [
      { _tag: "List", conversationId: "chcv_product", listId: "F0FEATURES" },
    ]),
  ],
  [
    "tv-6",
    drafted(CAPY, schedule({ days: WEEKDAYS, at: "09:00", reads: [] }), []),
  ],
  [
    "tv-7",
    drafted(
      CAPY,
      schedule({
        days: ["friday"],
        at: "16:00",
        reads: ["chcv_triage"],
      }),
      [{ _tag: "Channel", conversationId: "chcv_eng", mode: "post" }]
    ),
  ],
  [
    "tv-8",
    drafted(CLAUDE, schedule({ days: ["monday"], at: "08:00", reads: [] }), []),
  ],
] as const;
