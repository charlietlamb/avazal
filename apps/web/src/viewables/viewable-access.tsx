import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AccessCard } from "@/components/auth/request-access/access-card";
import { useSendAccessRequest } from "@/components/auth/request-access/access-request-queries";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { LandingMark } from "@/components/landing/landing-mark";
import { SharedCardFrame } from "@/components/shared/shared-card-frame";
import { SharedMarkTile } from "@/components/shared/shared-mark-tile";
import {
  continueWithSlack,
  switchSharedAccount,
} from "@/components/shared/shared-session";
import { useSessionUser } from "@/lib/auth/auth-session-actions";

const FULL = "h-9 w-full justify-center";

/* Paper A1: a workspace link opened signed out names nothing, and Slack brings you back to it. */
export function ViewableSignIn() {
  return (
    <SharedCardFrame
      actions={
        <button
          className={cn(buttonVariants({ variant: "default" }), FULL)}
          data-viewable-sign-in=""
          onClick={continueWithSlack}
          type="button"
        >
          <ProviderMark className="size-3.5" provider="slack" />
          Continue with Slack
        </button>
      }
      body="Only people it’s shared with can open it. You’ll land back here after signing in."
      mark={<LandingMark className="size-7" />}
      note="Avazal only asks Slack who you are."
      title="Sign in to view this"
    />
  );
}

function AccessState({
  action,
  body,
  footer,
  mark,
  state,
  title,
}: {
  readonly action: ReactNode;
  readonly body: string;
  readonly footer?: ReactNode;
  readonly mark: ReactNode;
  readonly state: string;
  readonly title: string;
}) {
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center bg-panel px-5"
      data-viewable="unavailable"
      data-viewable-access-state={state}
    >
      <AccessCard className="items-center text-center shadow-none">
        <SharedMarkTile>{mark}</SharedMarkTile>
        <h1 className="pt-5 font-semibold text-ink text-subject tracking-[-0.01em]">
          {title}
        </h1>
        <p className="max-w-80 pt-1.5 text-ink-muted text-message">{body}</p>
        <div className="flex w-full max-w-72 pt-6">{action}</div>
        {footer}
      </AccessCard>
    </div>
  );
}

/* Paper A1: signed in without access. One ask, then a quiet confirmation; never the title. */
export function ViewableNoAccess({ id }: { readonly id: string }) {
  const user = useSessionUser();
  const send = useSendAccessRequest();
  const email = user?.email ?? "";
  if (send.isSuccess) {
    return (
      <AccessState
        action={
          <Link
            className={cn(buttonVariants({ variant: "line" }), FULL)}
            to="/"
          >
            Go to Avazal
          </Link>
        }
        body={`We’ll email ${email} when you’re let in. This link will open it.`}
        mark={<CheckIcon weight="bold" />}
        state="sent"
        title="Request sent"
      />
    );
  }
  return (
    <AccessState
      action={
        <button
          className={cn(buttonVariants({ variant: "default" }), FULL)}
          data-request-access=""
          disabled={send.isPending || email === ""}
          onClick={() => send.mutate({ email, sourceObjectId: id })}
          type="button"
        >
          Request access
        </button>
      }
      body="This is shared with specific people, or it no longer exists. Ask for access and its owner will get your request."
      footer={
        <p className="flex max-w-full items-center gap-1.5 pt-4 text-ink-faint text-xs leading-4">
          <span className="min-w-0 truncate">{email}</span>
          <span aria-hidden>·</span>
          <button
            className="shrink-0 whitespace-nowrap text-ink-muted hover:text-ink"
            onClick={switchSharedAccount}
            type="button"
          >
            Switch account
          </button>
        </p>
      }
      mark={<LockSimpleIcon weight="bold" />}
      state="request"
      title="You need access"
    />
  );
}
