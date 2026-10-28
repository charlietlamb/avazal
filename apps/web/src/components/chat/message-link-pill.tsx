import { Logo } from "@avazal/ui/components/logo";
import { Pill } from "@avazal/ui/components/pill";
import { pillClass } from "@avazal/ui/lib/pill";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { conversationTitle } from "@/chat/chat-directory";
import type { chatLinkTarget } from "@/chat/chat-link-target";
import { resolveSlackLink } from "@/chat/resolve-slack-link";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ProviderMark } from "@/components/chat/provider-mark";
import { desktop } from "@/lib/desktop";

type Target = NonNullable<ReturnType<typeof chatLinkTarget>>;

export function MessageLinkPill({
  target,
  url,
  text,
}: {
  readonly target: Target;
  readonly url: string;
  readonly text: string | null;
}) {
  const { conversations, members } = useChatDirectory();
  const client = useQueryClient();
  const navigate = useNavigate();
  const conversation =
    target.provider === "slack"
      ? conversations.get(target.link.channel ?? "")
      : [...conversations.values()].find(
          (entry) => entry.id === target.search.conversation
        );
  const name = conversation
    ? `${conversation.kind === "channel" || conversation.kind === "private" ? "#" : ""}${conversationTitle(conversation, members)}`
    : null;
  const message =
    target.provider === "slack" ? target.link.message : target.search.message;
  const label =
    text && text !== url
      ? text
      : `${message ? "Message" : "Conversation"}${name ? ` in ${name}` : ` in ${target.provider === "slack" ? "Slack" : "Avazal"}`}`;
  const className = pillClass(
    { variant: "inline" },
    "group/source max-w-[min(100%,20rem)]"
  );
  const children = (
    <>
      <Pill.Icon
        render={
          target.provider === "slack" ? (
            <ProviderMark provider="slack" />
          ) : (
            <Logo />
          )
        }
      />
      <Pill.Label>{label}</Pill.Label>
    </>
  );
  return target.provider === "avazal" ? (
    <Link className={className} search={target.search} title={label} to="/chat">
      {children}
    </Link>
  ) : (
    <a
      className={className}
      href={url}
      onClick={(event) => {
        if (
          desktop !== null ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        event.preventDefault();
        resolveSlackLink(client, url)
          .catch(() => null)
          .then((search) =>
            search
              ? navigate({ to: "/chat", search })
              : globalThis.location.assign(url)
          )
          .catch(() => undefined);
      }}
      title={label}
    >
      {children}
    </a>
  );
}
