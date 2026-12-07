import type { ConnectedApp } from "@/ledger/api/contract/access";
import { AppIcon } from "@/ledger/components/app-icon/app-icon";
import { describeScopes } from "@/ledger/features/settings/api-keys/describe-scopes";
import { formatAgo } from "@/ledger/features/settings/format-ago";
import { Settings } from "@/ledger/features/settings/layout/settings";

export function AppRow({ app }: { readonly app: ConnectedApp }) {
  return (
    <Settings.Item>
      <div className="flex w-5 shrink-0 items-center justify-center">
        <AppIcon name={app.name} />
      </div>
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {app.name}
      </span>
      <span className="w-30 shrink-0 text-ink-secondary text-label/4.5">
        {describeScopes(app.scopes)}
      </span>
      <span className="w-22 shrink-0 text-right text-ink-muted text-label/4.5">
        {formatAgo(app.connectedAt)}
      </span>
      <span className="size-7 shrink-0" />
    </Settings.Item>
  );
}
