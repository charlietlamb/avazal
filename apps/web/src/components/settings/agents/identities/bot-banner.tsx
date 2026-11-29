import { Notice } from "@avazal/ui/components/notice/notice";
import { PlusSquareIcon, WarningIcon } from "@phosphor-icons/react";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { useBot } from "@/settings/agents/use-bot";

const WRAP = "whitespace-normal";

export function BotBanner() {
  const { install, installed, loaded, needsReinstall } = useBot();
  const workspace = useWorkspaces().active?.name ?? "your workspace";
  if (needsReinstall !== undefined) {
    const missing = needsReinstall.missingScopes.length;
    return (
      <Notice className="bg-attention-surface ring-0" variant="card">
        <Notice.Icon className="text-attention" render={<WarningIcon />} />
        <Notice.Body>
          <Notice.Title className="text-ink">
            Reinstall to hear mentions and DMs
          </Notice.Title>
          <Notice.Text className={WRAP}>
            The Avazal bot in {workspace}’s Slack is missing {missing} new{" "}
            {missing === 1 ? "permission" : "permissions"}.
          </Notice.Text>
        </Notice.Body>
        <Notice.Action onClick={install}>Reinstall</Notice.Action>
      </Notice>
    );
  }
  if (!loaded || installed) {
    return null;
  }
  return (
    <Notice variant="card">
      <Notice.Icon render={<PlusSquareIcon />} />
      <Notice.Body>
        <Notice.Title className="text-ink">Install the Avazal bot</Notice.Title>
        <Notice.Text className={WRAP}>
          Identities post to Slack through it. A Slack admin may need to
          approve.
        </Notice.Text>
      </Notice.Body>
      <Notice.Action onClick={install}>Install</Notice.Action>
    </Notice>
  );
}
