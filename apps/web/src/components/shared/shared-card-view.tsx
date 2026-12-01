import type { SharedCard } from "@avazal/schema/shared/api";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { LinkBreakIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { RequestAccessPanel } from "@/components/auth/request-access/request-access-panel";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { SharedCardShell } from "@/components/shared/shared-card-shell";
import { cardCopy, messageLabel } from "@/components/shared/shared-copy";
import { SharedMarkTile } from "@/components/shared/shared-mark-tile";
import { SharedPullLine } from "@/components/shared/shared-pull-line";
import { switchSharedAccount } from "@/components/shared/shared-session";
import { SlackSignInCard } from "@/components/shared/slack-sign-in-card";
import { useSessionUser } from "@/lib/auth/auth-session-actions";

export function SharedCardView({
  card,
  id,
}: {
  readonly card: SharedCard;
  readonly id: string;
}) {
  const user = useSessionUser();
  const { body, title } = cardCopy(card);
  const pullLine =
    user === null ? (
      <SharedPullLine className="-mx-6 sm:-mx-10" id={id} />
    ) : undefined;
  switch (card.state) {
    case "sign_in":
      return <SlackSignInCard body={body} footer={pullLine} title={title} />;
    case "denied":
      return (
        <SharedCardFrame
          actions={
            <>
              {card.sharerSlackUrl === undefined ? null : (
                <a
                  className={buttonVariants({ variant: "default" })}
                  href={card.sharerSlackUrl}
                  rel="noopener"
                  target="_blank"
                >
                  {messageLabel(card)}
                </a>
              )}
              <button
                className={buttonVariants({ variant: "line" })}
                onClick={switchSharedAccount}
                type="button"
              >
                Switch account
              </button>
            </>
          }
          body={body}
          mark={
            <SharedMarkTile>
              <LockSimpleIcon />
            </SharedMarkTile>
          }
          note={user === null ? undefined : `Signed in as ${user.email}`}
          title={title}
        />
      );
    case "request":
      return (
        <SharedCardShell>
          <RequestAccessPanel
            description={body}
            email={user?.email ?? ""}
            source={id}
          />
        </SharedCardShell>
      );
    case "pending":
      return (
        <SharedCardFrame
          body={body}
          footer={pullLine}
          mark={
            <SharedMarkTile>
              <RingSpinner size={14} strokeWidth={2} />
            </SharedMarkTile>
          }
          title={title}
        />
      );
    default:
      return (
        <SharedCardFrame
          body={body}
          footer={pullLine}
          mark={
            <SharedMarkTile>
              <LinkBreakIcon />
            </SharedMarkTile>
          }
          title={title}
        />
      );
  }
}
