export type MentionTone = "mention" | "attention";

const TONE: Readonly<Record<MentionTone, string>> = {
  mention: "bg-mention-surface text-mention",
  attention: "bg-attention-surface text-attention",
};

export const mentionClass = (tone: MentionTone) =>
  `rounded-tile px-0.75 ${TONE[tone]}`;
