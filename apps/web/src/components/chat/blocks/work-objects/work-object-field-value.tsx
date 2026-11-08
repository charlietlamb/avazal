import type { WorkObjectValue } from "@avazal/schema/chat/messages/message";
import { slackDate } from "@/chat/slack-date";
import { WorkObjectMember } from "@/components/chat/blocks/work-objects/work-object-member";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ChoiceChip } from "@/components/tasks/cells/choice-chip";

export function WorkObjectFieldValue({
  value,
}: {
  readonly value: WorkObjectValue;
}) {
  const { now } = useChatDirectory();
  switch (value._tag) {
    case "Tags":
      return (
        <span className="flex flex-wrap gap-1">
          {value.tags.map((tag) => (
            <ChoiceChip
              key={tag.label}
              option={{
                id: tag.label,
                label: tag.label,
                color: tag.color,
                group: null,
              }}
            />
          ))}
        </span>
      );
    case "Members":
      return (
        <span className="flex flex-wrap gap-1">
          {value.memberIds.map((memberId) => (
            <WorkObjectMember key={memberId} memberId={memberId} />
          ))}
        </span>
      );
    case "Timestamp":
      return (
        <time
          className="inline-flex h-5.5 items-center rounded-sm bg-chip px-1.75 font-medium text-ink-body text-xs"
          dateTime={value.at.toISOString()}
        >
          {slackDate("{ago}", value.at, now, value.at.toISOString())}
        </time>
      );
    default:
      return <RichTextView className="text-ink text-sm" content={value.text} />;
  }
}
