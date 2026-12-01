import { nameFrom } from "@avazal/schema/ambient/triggers/trigger";

export const is = (fieldId: string, ...values: string[]) => ({
  fieldId,
  op: { _tag: "Is", values },
});

export const FITS = { fieldId: "prompt", op: { _tag: "NotEmpty" } };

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
  _tag: "Message",
  conditions,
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
  ["tv-1", drafted(CAPY, message(FITS), [{ _tag: "Thread", mode: "draft" }])],
  [
    "tv-2",
    drafted(
      CAPY,
      message(is("where", "chcv_support"), is("from", "external"), FITS),
      [{ _tag: "Thread", mode: "post" }],
      ["Capy will ask first before it posts in a shared channel."]
    ),
  ],
  ["tv-3", drafted(CAPY, message(is("from", "org:acme"), FITS), [])],
  ["tv-4", drafted(CAPY, message(FITS), [{ _tag: "Thread", mode: "draft" }])],
  [
    "tv-5",
    drafted(CAPY, message(is("where", "@slack-connect"), FITS), [
      { _tag: "List", conversationId: "chcv_product", listId: "F0FEATURES" },
    ]),
  ],
  [
    "tv-6",
    drafted(
      CAPY,
      { _tag: "Schedule", days: WEEKDAYS, at: "09:00", reads: [] },
      []
    ),
  ],
  [
    "tv-7",
    drafted(
      CAPY,
      {
        _tag: "Schedule",
        days: ["friday"],
        at: "16:00",
        reads: ["chcv_triage"],
      },
      [{ _tag: "Channel", conversationId: "chcv_eng", mode: "post" }]
    ),
  ],
  [
    "tv-8",
    drafted(
      CLAUDE,
      { _tag: "Schedule", days: ["monday"], at: "08:00", reads: [] },
      []
    ),
  ],
] as const;
