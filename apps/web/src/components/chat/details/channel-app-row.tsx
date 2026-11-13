import type {
  ChannelApp,
  ChannelAppKind,
} from "@avazal/schema/desktop/slack/slack-channel-requests";
import { RobotIcon } from "@phosphor-icons/react";
import { DetailsRow } from "@/components/chat/details/details-row";

const KIND_LABEL: Record<ChannelAppKind, string> = {
  agent: "Agent",
  ai: "AI app",
  workflow: "Workflow app",
  app: "App",
};

const APP_ICON_PX = 28;

function AppIcon({ app }: { readonly app: ChannelApp | null }) {
  if (app?.iconUrl == null) {
    return <RobotIcon aria-hidden="true" />;
  }
  return (
    <img
      alt=""
      className="size-full object-cover"
      height={APP_ICON_PX}
      src={app.iconUrl}
      width={APP_ICON_PX}
    />
  );
}

export function ChannelAppRow({ app }: { readonly app: ChannelApp | null }) {
  return (
    <DetailsRow
      description={app === null ? null : app.description || "No description"}
      leading={<AppIcon app={app} />}
      meta={app === null ? undefined : KIND_LABEL[app.kind]}
      title={app?.name ?? null}
    />
  );
}
