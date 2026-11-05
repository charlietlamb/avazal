import {
  type BoardConversation,
  type BoardMessage,
  by,
  clockOf,
  conversation,
  id,
  plain,
  readThrough,
  say,
  withReplies,
} from "@avazal/chat-fixtures/chat-board-builders";
import type { ChatFile } from "@avazal/schema/chat-message";
import type { FileEntry } from "@avazal/schema/chat-surfaces";

import { BROKEN_IMAGE_HREF } from "@/components/dev/broken-image";
import { conversationIdOf } from "@/components/dev/chat-fixture-board";

const VIDEO_CHANNEL = "C0VIDEO";

const MEDIA = "/dev/video/";
const UNREACHABLE_VIDEO_HREF = "https://media.invalid/standup.mp4";

interface FixtureMedia {
  readonly full: string;
  readonly thumb: string | null;
}

const LANDSCAPE: FixtureMedia = {
  full: `${MEDIA}landscape.mp4`,
  thumb: `${MEDIA}landscape-thumb.jpg`,
};
const PORTRAIT: FixtureMedia = {
  full: `${MEDIA}portrait.mp4`,
  thumb: `${MEDIA}portrait-thumb.jpg`,
};

const video = (
  fileId: string,
  name: string,
  extra: Partial<ChatFile> = {}
): ChatFile => ({
  id: id(fileId),
  name,
  title: name,
  mimeType: "video/mp4",
  fileType: "mp4",
  mode: "hosted",
  size: 373_397,
  imageSize: { width: 960, height: 540 },
  durationMs: 20_000,
  access: "ok",
  deletedAt: null,
  ...extra,
});

const image = (fileId: string, name: string): ChatFile => ({
  ...video(fileId, name),
  mimeType: "image/jpeg",
  fileType: "jpg",
  durationMs: null,
});

const PORTRAIT_SIZE = { width: 540, height: 960 };

const VIDEO_FILES = {
  landscape: video("F0VIDLAND", "onboarding-walkthrough.mp4"),
  portrait: video("F0VIDPORT", "Screen Recording 2026-11-03.mp4", {
    imageSize: PORTRAIT_SIZE,
    durationMs: 12_000,
  }),
  unsized: video("F0VIDBARE", "export-final.mp4", {
    imageSize: null,
    durationMs: null,
  }),
  tiny: video("F0VIDTINY", "favicon-loop.mp4", {
    imageSize: { width: 64, height: 36 },
  }),
  long: video(
    "F0VIDLONG",
    "Q4 planning offsite recording with the whole design and engineering team, day two afternoon session, uncut.mp4",
    { durationMs: 4_523_000 }
  ),
  error: video("F0VIDERROR", "standup.mp4"),
  format: video("F0VIDAVI", "legacy-capture.avi", {
    mimeType: "video/x-msvideo",
    fileType: "avi",
  }),
  expired: video("F0VIDGONE", "demo-day.mp4"),
  noAccess: video("F0VIDCHECK", "customer-call.mp4", { access: "check" }),
  deleted: video("F0VIDDEL", "old-draft.mp4", { deletedAt: new Date(0) }),
  deletedBare: video("F0VIDDEL2", "scratch.mp4", {
    deletedAt: new Date(0),
    imageSize: null,
  }),
  thread: video("F0VIDTHREAD", "bug-repro.mp4"),
  gridA: video("F0VIDGRIDA", "take-1.mp4"),
  gridB: video("F0VIDGRIDB", "take-2.mp4", {
    imageSize: PORTRAIT_SIZE,
    durationMs: 12_000,
  }),
  gridImage: image("F0VIDGRIDIMG", "storyboard.jpg"),
  gridC: video("F0VIDGRIDC", "take-3.mp4"),
  gridD: video("F0VIDGRIDD", "take-4.mp4"),
  gridE: video("F0VIDGRIDE", "take-5.mp4"),
} as const;

const HREFS: ReadonlyMap<string, FixtureMedia> = new Map([
  [VIDEO_FILES.landscape.id, LANDSCAPE],
  [VIDEO_FILES.portrait.id, PORTRAIT],
  [VIDEO_FILES.unsized.id, { full: LANDSCAPE.full, thumb: null }],
  [VIDEO_FILES.tiny.id, LANDSCAPE],
  [VIDEO_FILES.long.id, LANDSCAPE],
  [
    VIDEO_FILES.error.id,
    { full: UNREACHABLE_VIDEO_HREF, thumb: LANDSCAPE.thumb },
  ],
  [VIDEO_FILES.format.id, { full: `${MEDIA}unsupported.avi`, thumb: null }],
  [
    VIDEO_FILES.expired.id,
    { full: `${MEDIA}expired.mp4`, thumb: LANDSCAPE.thumb },
  ],
  [VIDEO_FILES.thread.id, LANDSCAPE],
  [VIDEO_FILES.gridA.id, LANDSCAPE],
  [VIDEO_FILES.gridB.id, PORTRAIT],
  [
    VIDEO_FILES.gridImage.id,
    { full: LANDSCAPE.thumb ?? "", thumb: LANDSCAPE.thumb },
  ],
  [VIDEO_FILES.gridC.id, LANDSCAPE],
  [VIDEO_FILES.gridD.id, PORTRAIT],
  [VIDEO_FILES.gridE.id, LANDSCAPE],
]);

export const videoFixtureHref = (
  fileId: string,
  variant: "full" | "thumb"
): string | undefined => {
  const media = HREFS.get(fileId);
  if (media === undefined) {
    return;
  }
  return variant === "thumb" ? (media.thumb ?? BROKEN_IMAGE_HREF) : media.full;
};

const states = (
  at: (minutes: number) => Date
): readonly (readonly [Date, string, string, readonly ChatFile[]])[] => [
  [
    at(60),
    "U0MAYA",
    "Walkthrough of the new onboarding:",
    [VIDEO_FILES.landscape],
  ],
  [at(58), "U0DANIEL", "Repro on my phone", [VIDEO_FILES.portrait]],
  [at(56), "U0PRIYA", "No poster or size on this one", [VIDEO_FILES.unsized]],
  [at(54), "U0SARAH", "Tiny clip", [VIDEO_FILES.tiny]],
  [at(52), "U0MAYA", "Full offsite recording", [VIDEO_FILES.long]],
  [
    at(50),
    "U0DANIEL",
    "Standup recording (Slack is slow today)",
    [VIDEO_FILES.error],
  ],
  [at(48), "U0PRIYA", "Old capture card export", [VIDEO_FILES.format]],
  [at(46), "U0SARAH", "From last year's demo day", [VIDEO_FILES.expired]],
  [at(44), "U0MAYA", "Customer call (restricted)", [VIDEO_FILES.noAccess]],
  [
    at(42),
    "U0DANIEL",
    "Removed drafts",
    [VIDEO_FILES.deleted, VIDEO_FILES.deletedBare],
  ],
  [
    at(38),
    "U0PRIYA",
    "Three takes and the storyboard",
    [VIDEO_FILES.gridA, VIDEO_FILES.gridB, VIDEO_FILES.gridImage],
  ],
  [
    at(36),
    "U0SARAH",
    "All five takes",
    [
      VIDEO_FILES.gridA,
      VIDEO_FILES.gridB,
      VIDEO_FILES.gridC,
      VIDEO_FILES.gridD,
      VIDEO_FILES.gridE,
    ],
  ],
];

export const videoConversation = (now: Date): BoardConversation => {
  const clock = clockOf(now);
  const at = (minutes: number) => clock.minutesAgo(minutes);
  const thread = withReplies(
    say(
      at(34),
      by("U0CHARLIE"),
      plain("Found the scroll bug, details in thread")
    ),
    [
      say(at(33), by("U0DANIEL"), plain("Here's the repro:"), {
        files: [VIDEO_FILES.thread],
        rootAt: at(34),
      }),
    ]
  );
  const messages: readonly BoardMessage[] = [
    ...states(at).map(([sentAt, member, text, files]) =>
      say(sentAt, by(member), plain(text), { files })
    ),
    ...thread,
  ];
  return conversation(
    {
      externalId: id(VIDEO_CHANNEL),
      kind: "channel",
      name: "video-player",
      purpose: "Every video state the chat player draws",
    },
    {
      memberIds: ["U0CHARLIE", "U0MAYA", "U0DANIEL", "U0PRIYA", "U0SARAH"].map(
        id
      ),
      lastReadId: readThrough(messages),
      messages,
    }
  );
};

export const videoFileEntries = (now: Date): readonly FileEntry[] => {
  const sharedAt = clockOf(now).minutesAgo(60);
  return [
    {
      file: VIDEO_FILES.landscape,
      kind: "other",
      conversationId: conversationIdOf(VIDEO_CHANNEL),
      messageId: id(`${sharedAt.getTime() / 1000}`),
      sharedBy: id("U0MAYA"),
      sharedAt,
    },
  ];
};
