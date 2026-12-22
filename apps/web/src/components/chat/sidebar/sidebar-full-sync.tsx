import type { SlackSignInOutcome } from "@avazal/schema/desktop/desktop";
import { Button } from "@avazal/ui/components/buttons/button";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { SmallCheckIcon } from "@/components/chat/chat-icons";
import { SYNC_CARD } from "@/components/chat/connect/sync-card-class";

const PROMISES = [
  "You sign in on Slack's own page",
  "Unlocks a deeper Slack integration",
  "Turn it off any time in Settings",
] as const;

const COPY = {
  signed_out: {
    title: "See all of Slack in Avazal",
    body: "Adds your past messages, followed threads and saved items to Avazal.",
    action: "Turn on Full sync",
  },
  account_mismatch: {
    title: "Different Slack account",
    body: "Slack is signed in as someone else. Sign in as the account you connected to keep Full sync running.",
    action: "Switch Slack account",
  },
} as const;

const UNFINISHED: Record<SlackSignInOutcome, string | null> = {
  signed_in: null,
  cancelled: null,
  timed_out: "Slack sign-in timed out. Try again.",
  failed: "Slack sign-in didn't finish. Try again.",
};

export function SidebarFullSync({
  reason,
  signIn,
}: {
  readonly reason: keyof typeof COPY;
  readonly signIn: () => Promise<SlackSignInOutcome | null>;
}) {
  const run = useMutation({
    mutationFn: () => signIn().catch((): SlackSignInOutcome => "failed"),
    retry: false,
  });
  const copy = COPY[reason];
  const unfinished =
    run.isPending || run.data == null ? null : UNFINISHED[run.data];
  return (
    <section className={cn(SYNC_CARD, "gap-3")} data-design="sidebar-full-sync">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium text-ink text-label leading-5">
          {copy.title}
        </h2>
        <p className="text-ink-muted text-xs leading-4.5">{copy.body}</p>
      </div>
      {reason === "signed_out" ? (
        <ul className="flex flex-col gap-1.5 border-border border-t pt-2.5">
          {PROMISES.map((promise) => (
            <li
              className="flex items-center gap-2 text-ink-faint text-xs leading-4"
              key={promise}
            >
              <SmallCheckIcon className="size-3 shrink-0 text-ink-muted" />
              {promise}
            </li>
          ))}
        </ul>
      ) : null}
      {unfinished === null ? null : (
        <p className="text-ink-muted text-xs leading-4.5" role="status">
          {unfinished}
        </p>
      )}
      <Button
        aria-busy={run.isPending}
        className="w-full text-xs"
        disabled={run.isPending}
        onClick={() => run.mutate()}
        size="mail"
        variant="brand"
      >
        {run.isPending ? (
          <>
            <RingSpinner size={12} strokeWidth={2} />
            Waiting for Slack…
          </>
        ) : (
          copy.action
        )}
      </Button>
    </section>
  );
}
