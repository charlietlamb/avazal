import type { IdentityPicture } from "@avazal/schema/agents/identity";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { Badge } from "@avazal/ui/components/badge/badge";
import { Button } from "@avazal/ui/components/buttons/button";
import { initials } from "@avazal/ui/lib/text/initials";
import { IdentityAvatar } from "@/components/settings/agents/identities/identity-avatar";
import type { PreviewMode } from "@/settings/agents/identity-view";

const MESSAGE = "Shipped the fix and opened #214 for review.";

export interface PreviewPerson {
  readonly image: string | null | undefined;
  readonly name: string;
}

export function SlackPreview({
  handle,
  installed,
  mode,
  name,
  onInstall,
  owner,
  photo,
  picture,
}: {
  readonly handle: string;
  readonly installed: boolean;
  readonly mode: PreviewMode;
  readonly name: string;
  readonly onInstall: () => void;
  readonly owner: PreviewPerson;
  readonly photo: string | undefined;
  readonly picture: IdentityPicture;
}) {
  const shown = name.trim() === "" ? "New identity" : name.trim();
  const tag = handle === "" ? "handle" : handle;
  const asOwner = mode === "owner";
  const action = installed ? "Reinstall" : "Install";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2.5 rounded-lg bg-fill-card p-3 ring-1 ring-border-subtle ring-inset">
        {asOwner ? (
          <Avatar className="rounded-tile" size={36}>
            {owner.image ? <Avatar.Image alt="" src={owner.image} /> : null}
            <Avatar.Fallback tone="teal">
              {initials(owner.name, owner.name, 1)}
            </Avatar.Fallback>
          </Avatar>
        ) : (
          <IdentityAvatar
            handle={tag}
            name={shown}
            picture={picture}
            size={36}
            src={photo}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold text-ink text-label">
              {asOwner ? owner.name : shown}
            </span>
            {asOwner ? null : <Badge variant="app">APP</Badge>}
            <span className="text-ink-faint text-xs">9:41 AM</span>
          </div>
          <p className="text-ink text-label">{MESSAGE}</p>
          {asOwner ? (
            <span className="text-ink-faint text-xs">via {shown}</span>
          ) : null}
        </div>
      </div>
      {mode === "persona" ? (
        <p className="text-ink-faint text-xs">
          Posted by the Avazal app. People reach it with @Avazal {tag}, {tag}:
          or a reply in its thread.
        </p>
      ) : null}
      {mode === "plain" ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-ink-muted text-xs">
            Until you {action.toLowerCase()} the Avazal bot, Slack shows these
            under the Avazal app with a {shown} byline.
          </p>
          <Button onClick={onInstall} size="mail-sm" variant="line">
            {action}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
