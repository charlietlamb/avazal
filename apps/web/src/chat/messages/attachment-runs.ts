import type { Attachment, Unfurl } from "@avazal/schema/chat/messages/message";

export type CardAttachment = Exclude<Attachment, typeof Unfurl.Type>;

export interface KeyedUnfurl {
  readonly key: string;
  readonly unfurl: typeof Unfurl.Type;
}

type AttachmentRun =
  | {
      readonly _tag: "Unfurls";
      readonly key: string;
      readonly unfurls: KeyedUnfurl[];
    }
  | {
      readonly _tag: "Card";
      readonly key: string;
      readonly attachment: CardAttachment;
    };

const attachmentIdentity = (attachment: Attachment): string | null => {
  switch (attachment._tag) {
    case "Unfurl":
      return attachment.url;
    case "TaskPreview":
      return `${attachment.sourceId}:${attachment.task.id}`;
    case "MessageShare":
      return `${attachment.conversationExternalId}:${attachment.messageId}`;
    case "WorkObject":
      return attachment.url;
    case "Card":
      return (
        attachment.titleUrl ??
        attachment.imageUrl ??
        attachment.thumbUrl ??
        attachment.title
      );
    default:
      return attachment.provider;
  }
};

const keyedAttachments = (attachments: readonly Attachment[]) => {
  const occurrences = new Map<string, number>();
  return attachments.map((attachment) => {
    const identity = JSON.stringify([
      attachment._tag,
      attachmentIdentity(attachment),
    ]);
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { attachment, key: `${identity}:${occurrence}` };
  });
};

export const attachmentRuns = (attachments: readonly Attachment[]) =>
  keyedAttachments(attachments).reduce<AttachmentRun[]>(
    (runs, { attachment, key }) => {
      const last = runs.at(-1);
      if (attachment._tag !== "Unfurl") {
        runs.push({ _tag: "Card", attachment, key });
      } else if (last?._tag === "Unfurls") {
        last.unfurls.push({ key, unfurl: attachment });
      } else {
        runs.push({
          _tag: "Unfurls",
          key: `Unfurls:${runs.filter((run) => run._tag === "Unfurls").length}`,
          unfurls: [{ key, unfurl: attachment }],
        });
      }
      return runs;
    },
    []
  );
