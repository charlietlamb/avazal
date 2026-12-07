import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiKey } from "@/ledger/api/contract/access";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { apiKeyGlyph } from "@/ledger/components/icon/glyphs/settings-glyphs";
import { IconTile } from "@/ledger/components/icon-tile/icon-tile";
import { Menu } from "@/ledger/components/menu/menu";
import { describeScopes } from "@/ledger/features/settings/api-keys/describe-scopes";
import { formatAgo } from "@/ledger/features/settings/format-ago";
import { Settings } from "@/ledger/features/settings/layout/settings";
import {
  keysOptions,
  revokeKeyMutation,
} from "@/ledger/queries/settings-queries";

export function KeyRow({ apiKey }: { readonly apiKey: ApiKey }) {
  const queryClient = useQueryClient();
  const revoke = useMutation({
    ...revokeKeyMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keysOptions().queryKey }),
    onError: () =>
      toast.error({ id: "key-revoke", title: "Couldn’t revoke that key" }),
  });

  return (
    <Settings.Item>
      <IconTile glyph={apiKeyGlyph} />
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {apiKey.name}
      </span>
      <span className="w-30 shrink-0 text-ink-secondary text-label/4.5">
        {describeScopes(apiKey.scopes)}
      </span>
      <span className="w-22 shrink-0 text-right text-ink-muted text-label/4.5">
        {formatAgo(apiKey.lastUsedAt)}
      </span>
      <Menu>
        <Menu.Trigger
          render={
            <IconButton
              aria-label={`${apiKey.name} actions`}
              glyph={moreGlyph}
            />
          }
        />
        <Menu.Popup>
          <Menu.Item onClick={() => revoke.mutate(apiKey.id)}>
            Revoke key
          </Menu.Item>
        </Menu.Popup>
      </Menu>
    </Settings.Item>
  );
}
