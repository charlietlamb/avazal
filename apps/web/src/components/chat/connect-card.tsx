import { Button } from "@avazal/ui/components/button";
import { Switch } from "@avazal/ui/components/switch";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType, SVGProps } from "react";
import { connectChat } from "@/chat/connect-chat";
import { CONNECTABLE, PROVIDER_LABEL } from "@/chat/provider-display";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ActIcon, EyeIcon, FileIcon } from "@/components/chat/chat-icons";
import { StateCard } from "@/components/chat/state-card";
import { SearchIcon } from "@/components/mail/nav-icons";

interface Grant {
  readonly detail: string;
  readonly icon: ComponentType<SVGProps<SVGSVGElement>>;
  readonly optional: boolean;
  readonly title: string;
}

const GRANTS: readonly Grant[] = [
  {
    icon: EyeIcon,
    title: "Read your conversations",
    detail: "Channels, DMs, threads and people you can already see",
    optional: false,
  },
  {
    icon: ActIcon,
    title: "Act as you",
    detail: "Send, edit, react, join channels and set your status",
    optional: false,
  },
  {
    icon: SearchIcon,
    title: "Search older messages",
    detail: "Optional · search:read",
    optional: true,
  },
  {
    icon: FileIcon,
    title: "Open files and images",
    detail: "Optional · files:read",
    optional: true,
  },
];

export function ConnectCard() {
  const mod = useMetaKeyLabel();
  const { connectable } = useChatDirectory();
  const label = PROVIDER_LABEL[CONNECTABLE];
  if (!connectable.includes(CONNECTABLE)) {
    return (
      <StateCard
        description={`Connecting a ${label} workspace isn't switched on yet. Email and Calendar work as usual.`}
        title={`${label} isn't available yet`}
      />
    );
  }
  return (
    <StateCard
      description={`Everything you send goes to ${label} first, so ${label} stays the source of truth.`}
      title={`Connect your ${label} workspace`}
    >
      <ul className="flex flex-col rounded-md ring-1 ring-border ring-inset">
        {GRANTS.map(({ detail, icon: Icon, optional, title }) => (
          <li
            className="flex items-center gap-2.5 border-border border-b px-3 py-2.5 last:border-b-0"
            key={title}
          >
            <Icon
              className={cn(
                "size-3.5 shrink-0 text-icon",
                !optional && "mt-0.75 self-start"
              )}
            />
            <span className="flex flex-1 flex-col">
              <span className="text-ink text-label">{title}</span>
              <span className="text-ink-faint text-xs">{detail}</span>
            </span>
            {optional ? <Switch aria-label={title} defaultChecked /> : null}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2.5">
        <Button
          className="h-8 w-full gap-2"
          onClick={() => connectChat(CONNECTABLE).catch(() => undefined)}
          size="mail"
          variant="brand"
        >
          Connect {label}
          <span className="font-medium text-2xs text-brand-key-foreground">
            {mod}↵
          </span>
        </Button>
        <p className="text-center text-ink-faint text-xs">
          Your messages are encrypted with a key only Avazal's servers can use.
          Disconnecting deletes the key.
        </p>
      </div>
    </StateCard>
  );
}
