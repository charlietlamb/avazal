import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { type ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { ComposerSeed } from "@/chat/composer/chat-write";
import type { ComposerAttachment } from "@/chat/composer/composer-state";
import {
  type OutboxEntry,
  type OutboxStatus,
  pendingId,
} from "@/chat/composer/outbox";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat-fixture-board";

export const COMPOSER_SCENES = [
  "idle",
  "focused",
  "typing",
  "mention",
  "channel",
  "emoji",
  "plus",
  "attachments",
  "files-ready",
  "schedule",
  "time",
  "banner",
  "snippet",
  "thread",
  "failed",
  "editing",
  "archived",
  "restricted",
] as const;
export type ComposerScene = (typeof COMPOSER_SCENES)[number];

export const isComposerScene = (value: unknown): value is ComposerScene =>
  COMPOSER_SCENES.some((scene) => scene === value);

const section = (...text: readonly string[]): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: text.map((value) => ({ _tag: "Text", text: value })),
    },
  ],
});

const TYPED = section("Approving Harbor at 15% for 12 months");

const WITH_MENTIONS: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "Text", text: "Thanks " },
        { _tag: "MemberMention", memberId: ExternalId.make("U0MAYA") },
        { _tag: "Text", text: " and " },
        { _tag: "GroupMention", groupId: ExternalId.make("S0DESIGN") },
        { _tag: "Text", text: ", the pilot review moves to " },
        {
          _tag: "ConversationMention",
          conversationExternalId: ExternalId.make("C0DESIGN"),
        },
        { _tag: "Text", text: " on Thursday. Notes are in " },
        { _tag: "Link", url: "https://example.com/brief", text: "the brief" },
        { _tag: "Text", text: ", run " },
        { _tag: "Text", text: "bun run export", style: { code: true } },
        { _tag: "Text", text: " first." },
      ],
    },
  ],
};

const uploaded = (name: string, size: number): ComposerAttachment => ({
  id: name,
  file: new Blob(["x"]),
  name,
  size,
  state: {
    _tag: "Uploaded",
    file: { fileId: ExternalId.make(`F_${name}`), name, mimeType: "", size },
  },
});

const ATTACHMENTS: readonly ComposerAttachment[] = [
  uploaded("launch-plan.pdf", 482_000),
  {
    id: "board.png",
    file: new Blob(["x"]),
    name: "board.png",
    size: 1_240_000,
    state: { _tag: "Uploading", progress: 0.62 },
  },
  {
    id: "pricing.xlsx",
    file: new Blob(["x"]),
    name: "pricing.xlsx",
    size: 96_000,
    state: { _tag: "Failed", reason: "Upload failed" },
  },
];

const seed = (
  content: RichText | null,
  state: ComposerSeed["state"] = {},
  extra: Partial<ComposerSeed> = {}
): ComposerSeed => ({
  content,
  picking: false,
  state: { focused: true, ...state },
  target: "stream",
  ...extra,
});

const SEEDS: Readonly<Record<ComposerScene, ComposerSeed | null>> = {
  idle: null,
  focused: seed(TYPED),
  typing: seed(WITH_MENTIONS),
  mention: seed(section("Can @ma")),
  channel: seed(section("Moving this to #des")),
  emoji: seed(section("Nice :ey")),
  plus: seed(null, { menu: "plus" }),
  attachments: seed(section("Q4 launch files attached"), {
    attachments: ATTACHMENTS,
  }),
  "files-ready": seed(null, {
    attachments: [
      uploaded("pilot-brief.pdf", 412 * 1024),
      uploaded("flow-v3.png", 1.1 * 1024 * 1024),
      uploaded("pilot-metrics.xlsx", 88 * 1024),
    ],
  }),
  schedule: seed(TYPED, { menu: "schedule" }),
  time: seed(TYPED, {}, { picking: true }),
  banner: null,
  snippet: seed(null, { dialog: "snippet" }),
  thread: seed(
    section("Refund is through, closing this out."),
    {},
    {
      target: "thread",
    }
  ),
  failed: null,
  editing: null,
  archived: null,
  restricted: null,
};

const BLOCKED: Partial<
  Record<
    ComposerScene,
    { readonly archived?: true; readonly postingRestricted?: true }
  >
> = {
  archived: { archived: true },
  restricted: { postingRestricted: true },
};

export const sceneConversationPatch = (scene: ComposerScene | null) =>
  scene === null ? {} : (BLOCKED[scene] ?? {});

export const composerSeed = (scene: ComposerScene | null) =>
  scene === null ? null : SEEDS[scene];

const HOUR_MS = 3_600_000;

export const sceneScheduled = (
  scene: ComposerScene | null,
  conversationId: ConversationId | null,
  now: Date
): readonly ScheduledMessage[] =>
  scene === "banner" && conversationId !== null
    ? [
        {
          id: ExternalId.make("Q_banner"),
          conversationId,
          threadRootId: null,
          sendAt: new Date(now.getTime() + 22 * HOUR_MS),
          content: section("Reminder: pricing review at 10."),
        },
      ]
    : [];

const OUTBOX_SCENE: readonly (readonly [string, string, OutboxStatus])[] = [
  [
    "failed",
    "Thanks all, I'll update Northwind.",
    { _tag: "Failed", reason: "Slack didn't respond" },
  ],
  [
    "reconnect",
    "Can someone confirm the Q4 numbers?",
    { _tag: "Reconnect", reason: "Reconnect Slack to keep going" },
  ],
  [
    "unconfirmed",
    "Pushed the pricing deck to the shared drive.",
    { _tag: "Unconfirmed" },
  ],
  ["unsynced", "Looping in Priya on the renewal.", { _tag: "Unsynced" }],
  ["sending", "Sending this one now.", { _tag: "Sending" }],
];

export const sceneOutbox = (
  scene: ComposerScene | null,
  conversationId: ConversationId | null,
  now: Date
): readonly OutboxEntry[] =>
  scene === "failed" && conversationId !== null
    ? OUTBOX_SCENE.map(([id, text, status]) => ({
        id: pendingId(id),
        conversationId,
        workspaceId: FIXTURE_WORKSPACE_ID,
        threadRootId: null,
        broadcast: false,
        content: section(text),
        files: [],
        createdAt: now,
        status,
      }))
    : [];

export const EDITING_CONTENT = section(
  "Approved the refund, Priya. Northwind should see it by Friday."
);
