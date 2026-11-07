import {
  type BoardConversation,
  type BoardMessage,
  by,
  chatFile,
  clockOf,
  conversation,
  id,
  plain,
  readThrough,
  say,
} from "@avazal/fixtures/chat-board-builders";
import type { ChatFile } from "@avazal/schema/chat/messages/message";

const VOICE_NOTE_HREF = "/dev/audio/voice-note.mp3";
const UNREACHABLE_AUDIO_HREF = "https://media.invalid/standup.mp3";

const audio = (
  fileId: string,
  name: string,
  extra: Partial<ChatFile> = {}
): ChatFile =>
  chatFile(fileId, name, {
    mimeType: "audio/mpeg",
    fileType: "mp3",
    size: 187_000,
    durationMs: 9000,
    ...extra,
  });

const AUDIO_FILES = {
  recording: audio("F0AUDREC", "ScreenRecording_11-06-2026 1-51-38 pm_1.mp3"),
  bare: audio("F0AUDBARE", "standup-notes.m4a", {
    mimeType: "audio/mp4",
    fileType: "m4a",
    size: null,
    durationMs: null,
  }),
  long: audio(
    "F0AUDLONG",
    "Customer interview with the whole onboarding team, part two, uncut and unedited.mp3",
    { durationMs: 4_523_000, size: 72_368_000 }
  ),
  error: audio("F0AUDERROR", "standup.mp3"),
  pairA: audio("F0AUDPAIRA", "take-1.mp3"),
  pairB: audio("F0AUDPAIRB", "take-2.mp3", { durationMs: 9000 }),
} as const;

const HREFS: ReadonlyMap<string, string> = new Map([
  [AUDIO_FILES.recording.id, VOICE_NOTE_HREF],
  [AUDIO_FILES.bare.id, VOICE_NOTE_HREF],
  [AUDIO_FILES.long.id, VOICE_NOTE_HREF],
  [AUDIO_FILES.error.id, UNREACHABLE_AUDIO_HREF],
  [AUDIO_FILES.pairA.id, VOICE_NOTE_HREF],
  [AUDIO_FILES.pairB.id, VOICE_NOTE_HREF],
]);

export const audioFixtureHref = (fileId: string): string | undefined =>
  HREFS.get(fileId);

export const audioConversation = (now: Date): BoardConversation => {
  const clock = clockOf(now);
  const at = (minutes: number) => clock.minutesAgo(minutes);
  const states: readonly (readonly [number, string, string, ChatFile[]])[] = [
    [60, "U0MAYA", "", [AUDIO_FILES.recording]],
    [58, "U0DANIEL", "No duration on this one", [AUDIO_FILES.bare]],
    [56, "U0MAYA", "Full interview", [AUDIO_FILES.long]],
    [54, "U0PRIYA", "Standup (Slack is slow today)", [AUDIO_FILES.error]],
    [52, "U0SARAH", "Two takes", [AUDIO_FILES.pairA, AUDIO_FILES.pairB]],
  ];
  const messages: readonly BoardMessage[] = states.map(
    ([minutes, member, text, files]) =>
      say(at(minutes), by(member), plain(text), { files })
  );
  return conversation(
    {
      externalId: id("C0AUDIO"),
      kind: "channel",
      name: "audio-player",
      purpose: "Every audio state the chat player draws",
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
