import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiKey } from "@/api/contract/access";
import { IconButton } from "@/components/controls/icon-button";
import { moreGlyph } from "@/components/icon/glyphs/common-glyphs";
import { apiKeyGlyph } from "@/components/icon/glyphs/settings-glyphs";
import { Icon } from "@/components/icon/icon";
import { Menu } from "@/components/menu/menu";
import { describeAccess } from "@/features/settings/describe-access";
import { formatAgo } from "@/features/settings/format-ago";
import { Settings } from "@/features/settings/layout/settings";
import { keysOptions, revokeKeyMutation } from "@/queries/settings-queries";

export function KeyRow({ apiKey }: { readonly apiKey: ApiKey }) {
  const queryClient = useQueryClient();
  const revoke = useMutation({
    ...revokeKeyMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keysOptions().queryKey }),
  });

  return (
    <Settings.Item>
      <div className="flex size-5 shrink-0 items-center justify-center rounded-sm text-icon shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
        <Icon glyph={apiKeyGlyph} size={12} />
      </div>
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {apiKey.name}
      </span>
      <span className="w-30 shrink-0 text-ink-secondary text-label/4.5">
        {describeAccess(apiKey.access)}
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
