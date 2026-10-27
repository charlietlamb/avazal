import type { LinkTarget } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EyeIcon } from "@/components/chat/chat-icons";
import { NoticeLinkOut } from "@/components/chat/notice-link-out";
import { NoticeStrip } from "@/components/chat/notice-strip";

export function ReadOnlyNotice({
  noun,
  to,
}: {
  readonly noun: string;
  readonly to: LinkTarget;
}) {
  const { capabilities } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? null;
  return (
    <NoticeStrip action={<NoticeLinkOut to={to} />} icon={<EyeIcon />}>
      {service === null
        ? "Read only."
        : `Read only. ${noun} are edited in ${service}.`}
    </NoticeStrip>
  );
}
