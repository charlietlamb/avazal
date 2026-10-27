import { Notice } from "@avazal/ui/components/notice";
import type { LinkTarget } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EyeIcon } from "@/components/chat/chat-icons";
import { LinkOutLabel } from "@/components/chat/link-out-label";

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
    <Notice variant="strip">
      <Notice.Icon render={<EyeIcon />} />
      <Notice.Text>
        {service === null
          ? "Read only."
          : `Read only. ${noun} are edited in ${service}.`}
      </Notice.Text>
      <Notice.Action render={<LinkOutLabel to={to} />} />
    </Notice>
  );
}
