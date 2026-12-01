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
  draft: {
    name: "A rule",
    scope: "personal",
    prompt: "Do the thing",
    agent,
    when,
    routes,
  },
});

export const TV_RULES = [
  [
    "tv-1",
    drafted(CAPY, message(is("type", "bug")), [
      { _tag: "Thread", mode: "draft" },
    ]),
  ],
  [
    "tv-2",
    drafted(
      CLAUDE,
      message(
        is("type", "bug"),
        is("where", "chcv_support"),
        is("from", "external")
      ),
      [{ _tag: "Thread", mode: "post" }],
      ["Claude will ask first before it posts in a shared channel."]
    ),
  ],
  [
    "tv-3",
    drafted(
      CLAUDE,
      message(is("priority", "urgent"), is("from", "org:acme")),
      []
    ),
  ],
  [
    "tv-4",
    drafted(
      CLAUDE,
      message(is("type", "question"), {
        fieldId: "about",
        op: { _tag: "Contains", text: "billing" },
      }),
      [{ _tag: "Thread", mode: "draft" }]
    ),
  ],
  [
    "tv-5",
    drafted(
      CLAUDE,
      message(is("type", "feature_request"), is("where", "@slack-connect")),
      [{ _tag: "List", conversationId: "chcv_product", listId: "F0FEATURES" }]
    ),
  ],
  [
    "tv-6",
    drafted(
      CLAUDE,
      { _tag: "Schedule", days: WEEKDAYS, at: "09:00", reads: [] },
      []
    ),
  ],
  [
    "tv-7",
    drafted(
      CLAUDE,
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
