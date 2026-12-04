import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { GoogleMark } from "@/components/brand/google-mark";

export function GmailOption({ connected }: { readonly connected: boolean }) {
  return (
    <div className="flex w-full flex-col gap-2">
      <p className="text-ink-faint text-xs">Optional</p>
      <div className="flex items-center gap-3 rounded-lg py-2.5 pr-2.5 pl-3.5 ring-1 ring-border ring-inset">
        <GoogleMark className="size-4" tone="brand" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-ink text-label">Gmail and Calendar</p>
          <p className="text-ink-faint text-xs">
            {connected ? "Connected" : "Google shows a one-time warning"}
          </p>
        </div>
        {connected ? (
          <CheckIcon className="mr-1.5 size-4 text-ink-muted" />
        ) : (
          <Link
            className={buttonVariants({ variant: "line", size: "mail" })}
            search={{ step: "google" }}
            to={WORKSPACE_PATHS.welcome}
          >
            Add
          </Link>
        )}
      </div>
    </div>
  );
}
