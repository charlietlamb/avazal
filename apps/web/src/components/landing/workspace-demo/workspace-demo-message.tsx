import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MessageHeader } from "@/components/chat/message/layout/message-header";
import { RichTextView } from "@/components/chat/rich-text";
import {
  type DemoPerson,
  dan,
  YOU,
} from "@/components/landing/demo/demo-people";

const speaker = ({ id, name, image }: DemoPerson) => ({
  id,
  name,
  imageUrl: image,
  emoji: null,
  isApp: false,
});

export function WorkspaceDemoMessage({
  className,
  person,
  mention,
  text,
  time,
  replies,
  photo,
}: {
  readonly className?: string;
  readonly person: DemoPerson;
  readonly mention?: DemoPerson;
  readonly text: string;
  readonly time: string;
  readonly replies?: number;
  readonly photo?: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 gap-2 px-3 py-2", className)}>
      <ChatAvatar className="mt-px" size="message" speaker={speaker(person)} />
      <div className="min-w-0 flex-1">
        <MessageHeader>
          <span className="truncate font-semibold text-ink text-message">
            {person.name}
          </span>
          <span className="shrink-0 text-ink-faint text-xs">{time}</span>
        </MessageHeader>
        {mention ? (
          <p className="text-ink-body text-message">
            <InlineRef tone={mention.id === YOU.id ? "attention" : "mention"}>
              @{mention.name}
            </InlineRef>{" "}
            {text}
          </p>
        ) : (
          <RichTextView content={plainRichText(text)} />
        )}
        {photo ? (
          <img
            alt="Mountain ridge at dusk"
            className="mt-2 h-24 w-48 rounded-lg object-cover"
            height={96}
            src="/landing/shared/landscape.jpg"
            width={192}
          />
        ) : null}
        {replies ? (
          <div className="mt-1 flex items-center gap-2 text-ink-muted text-xs">
            <Avatar.Stack>
              <ChatAvatar size="sm" speaker={speaker(dan)} />
              {replies > 1 ? (
                <ChatAvatar size="sm" speaker={speaker(YOU)} />
              ) : null}
            </Avatar.Stack>
            <span className="font-semibold text-ink-menu text-label">
              {replies === 1 ? "1 reply" : "2 replies"}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
