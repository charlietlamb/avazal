import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { LinkIcon } from "@/components/chat/chat-icons";
import { copyWithNotice } from "@/components/chat/feedback/chat-toasts";

export function CopyLinkMenuItem({ url }: { readonly url: string }) {
  return (
    <ChannelMenuItem
      hotkey="l"
      icon={<LinkIcon />}
      label="Copy link"
      onClick={() => copyWithNotice(`link:${url}`, "Link copied", url)}
      shortcut="L"
    />
  );
}
