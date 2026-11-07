import { plain } from "@avazal/fixtures/chat-board-builders";
import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { ComposerAttachment } from "@/chat/composer/editor/composer-state";
import {
  type OutboxEntry,
  type OutboxStatus,
  pendingId,
} from "@/chat/composer/outbox/outbox";
import type { ComposerSeed } from "@/chat/composer/sending/chat-write";
import { FIXTURE_WORKSPACE_ID } from "@/components/dev/chat/fixtures/chat-fixture-board";

export const COMPOSER_SCENES = [
  "idle",
  "focused",
  "typing",
  "mention",
  "channel",
  "emoji",
  "plus",
  "attachments",
  "attachments-failed",
  "attachments-overflow",
  "thread-attachments",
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

const TYPED = plain("Approving Harbor at 15% for 12 months");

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

const LANDSCAPE = "/dev/video/landscape-thumb.jpg";
const PORTRAIT = "/dev/video/portrait-thumb.jpg";

const attachment = (
  name: string,
  size: number,
  mimeType: string,
  extra: Partial<ComposerAttachment> = {}
): ComposerAttachment => ({
  id: name,
  mimeType,
  name,
  preview: { _tag: "None" },
  size,
  source: new Blob(["x"], { type: mimeType }),
  state: {
    _tag: "Uploaded",
    file: { fileId: ExternalId.make(`F_${name}`), name, mimeType, size },
  },
  ...extra,
});

const uploaded = (name: string, size: number) =>
  attachment(name, size, "application/octet-stream");

const image = (
  name: string,
  url: string,
  extra: Partial<ComposerAttachment> = {}
) =>
  attachment(name, 1_240_000, "image/jpeg", {
    preview: { _tag: "Image", url, width: 640, height: 360 },
    ...extra,
  });

const video = (name: string, extra: Partial<ComposerAttachment> = {}) =>
  attachment(name, 8_400_000, "video/mp4", {
    preview: { _tag: "Video", url: LANDSCAPE, durationMs: 14_547 },
    ...extra,
  });

const uploadingAt = (progress: number): Partial<ComposerAttachment> => ({
  state: { _tag: "Uploading", progress },
});

const FAILED: Partial<ComposerAttachment> = {
  state: { _tag: "Failed", reason: "Upload failed" },
};

const ATTACHMENTS: readonly ComposerAttachment[] = [
  image("board.jpg", LANDSCAPE),
  video("standup.mp4"),
  uploaded("launch-plan.pdf", 4990),
  image("whiteboard.jpg", PORTRAIT, uploadingAt(0.62)),
  video("demo.mp4", uploadingAt(0.3)),
  attachment(
    "pricing.xlsx",
    96_000,
    "application/vnd.ms-excel",
    uploadingAt(0.4)
  ),
];

const FAILED_ATTACHMENTS: readonly ComposerAttachment[] = [
  image("board.jpg", LANDSCAPE, FAILED),
  video("standup.mp4"),
  attachment("pricing.xlsx", 96_000, "application/vnd.ms-excel", FAILED),
  uploaded("launch-plan.pdf", 4990),
];

const OVERFLOW: readonly ComposerAttachment[] = [
  ...ATTACHMENTS.slice(0, 3),
  image("site-walk.jpg", PORTRAIT),
  uploaded("contract-v4-final-signed.pdf", 1_480_000),
  image("floorplan.jpg", LANDSCAPE),
  uploaded("notes.txt", 2100),
  video("walkthrough.mp4"),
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
  mention: seed(plain("Can @ma")),
  channel: seed(plain("Moving this to #des")),
  emoji: seed(plain("Nice :ey")),
  plus: seed(null, { menu: "plus" }),
  attachments: seed(plain("Q4 launch files attached"), {
    attachments: ATTACHMENTS,
  }),
  "attachments-failed": seed(null, { attachments: FAILED_ATTACHMENTS }),
  "attachments-overflow": seed(plain("Everything from the site visit"), {
    attachments: OVERFLOW,
  }),
  "thread-attachments": seed(
    plain("Photos from the walkthrough"),
    { attachments: ATTACHMENTS },
    { target: "thread" }
  ),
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
    plain("Refund is through, closing this out."),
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
          content: plain("Reminder: pricing review at 10."),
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
        content: plain(text),
        files: [],
        createdAt: now,
        status,
      }))
    : [];

export const EDITING_CONTENT = plain(
  "Approved the refund, Priya. Northwind should see it by Friday."
);
