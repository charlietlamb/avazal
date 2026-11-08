import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { previewText } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { PREVIEW } from "@/components/new-tab/recent-card";
import { ContactAvatar } from "@/contacts/contact-avatar";

const SHOWN = 3;

interface Line {
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
  readonly text: string;
}

const lineOf = (page: MessagePage, message: ChatMessage): Line | null => {
  const text = previewText(message.content);
  if (
    text === null ||
    message.kind === "system" ||
    message.deletedAt !== null
  ) {
    return null;
  }
  const author = message.author;
  const member =
    author._tag === "Member"
      ? page.members.find((entry) => entry.externalId === author.memberId)
      : undefined;
  return {
    id: message.id,
    image: member?.avatarUrl ?? null,
    name:
      member?.displayName ||
      member?.name ||
      (author._tag === "App" ? author.name : "Someone"),
    text,
  };
};

export const latestLines = (page: MessagePage): readonly Line[] =>
  page.messages.flatMap((message) => lineOf(page, message) ?? []).slice(-SHOWN);

export function ChatPreview({
  page,
}: {
  readonly page: MessagePage | undefined;
}) {
  return (
    <span className={cn(PREVIEW, "gap-2 px-3.5 py-3")}>
      {page === undefined
        ? null
        : latestLines(page).map((line) => (
            <span className="flex min-w-0 gap-2" key={line.id}>
              <ContactAvatar
                className="shrink-0 rounded-sm"
                email={line.name}
                image={line.image}
                name={line.name}
                size={16}
              />
              <span className="min-w-0 truncate text-ink-muted text-xs leading-4">
                <span className="font-semibold text-ink-body">{line.name}</span>{" "}
                {line.text}
              </span>
            </span>
          ))}
    </span>
  );
}
