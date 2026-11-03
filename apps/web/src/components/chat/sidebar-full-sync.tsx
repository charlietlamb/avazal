import { Button } from "@avazal/ui/components/button";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { percentOf, type SyncCount } from "@/chat/workspace-state";
import { SmallCheckIcon } from "@/components/chat/chat-icons";
import { RingSpinner } from "@/components/chat/ring-spinner";
import { SyncBar } from "@/components/chat/sync-bar";

const CARD =
  "mx-2 mt-0.5 mb-2 flex shrink-0 flex-col rounded-md bg-fill-fold p-3 ring-1 ring-border ring-inset";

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

export function FullSyncCard({
  reason,
  signIn,
}: {
  readonly reason: keyof typeof COPY;
  readonly signIn: () => Promise<void>;
}) {
  const run = useMutation({
    mutationFn: () => signIn().catch(() => undefined),
    retry: false,
  });
  const copy = COPY[reason];
  return (
    <section className={cn(CARD, "gap-3")} data-design="sidebar-full-sync">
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

export function FullSyncProgress({
  count,
  fullSync,
}: {
  readonly count: SyncCount;
  readonly fullSync: boolean;
}) {
  return (
    <output
      aria-live="polite"
      className={cn(CARD, "gap-2")}
      data-design="sidebar-full-sync-progress"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-medium text-ink text-xs leading-4">
          {fullSync ? "Full sync is on" : "Importing history"}
        </span>
        <span className="text-ink-faint text-xs tabular-nums leading-4">
          {count.done} of {count.total} channels
        </span>
      </span>
      <span className="flex">
        <SyncBar percent={percentOf(count)} />
      </span>
      <span className="text-ink-faint text-xs leading-4">
        Bringing in older messages. Keep working, they fill in as they arrive.
      </span>
    </output>
  );
}
