import type { SharedCard } from "@avazal/schema/shared/api";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { LinkBreakIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { RequestAccessPanel } from "@/components/auth/request-access/request-access-panel";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { LandingMark } from "@/components/landing/landing-mark";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { SharedCardShell } from "@/components/shared/shared-card-shell";
import { cardCopy, messageLabel } from "@/components/shared/shared-copy";
import { SharedMarkTile } from "@/components/shared/shared-mark-tile";
import { SharedPullLine } from "@/components/shared/shared-pull-line";
import {
  continueWithSlack,
  switchSharedAccount,
} from "@/components/shared/shared-session";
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
      return (
        <SharedCardFrame
          actions={
            <button
              className={cn(
                buttonVariants({ variant: "default" }),
                "h-9 w-full justify-center"
              )}
              onClick={continueWithSlack}
              type="button"
            >
              <ProviderMark className="size-3.5" provider="slack" />
              Continue with Slack
            </button>
          }
          body={body}
          footer={pullLine}
          mark={<LandingMark className="size-7" />}
          note="Avazal only asks Slack who you are."
          title={title}
        />
      );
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
