import { Switch } from "@avazal/ui/components/inputs/switch";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { useSyncExternalStore } from "react";
import { useShare } from "@/access/share-context";
import { sharedAs } from "@/access/share-levels";
import { granteeLabel } from "@/access/share-recipients";
import { postsCard } from "@/access/use-share-dialog";
import type { SharePreview } from "@/components/access/share/share-preview";

const TIME = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

const subscribeClock = (notify: () => void) => {
  const timer = setInterval(notify, 1000);
  return () => clearInterval(timer);
};

const clockSnapshot = () => TIME.format(Date.now());
const serverClockSnapshot = () => "";

const DISCLOSURE = {
  MailThread:
    "The subject and first lines are posted to Slack, outside Avazal's encryption. The thread itself opens in Avazal after sign-in.",
  Contact:
    "The name is posted to Slack, outside Avazal's encryption. The contact itself opens in Avazal after sign-in.",
  CalendarEvent:
    "The title and time are posted to Slack, outside Avazal's encryption. The event itself opens in Avazal after sign-in.",
} as const;

export function ShareCardSection({
  preview,
}: {
  readonly preview: SharePreview;
}) {
  const { meta, state } = useShare();
  const card = useStore(meta.form.store, (form) => form.values.card);
  const time = useSyncExternalStore(
    subscribeClock,
    clockSnapshot,
    serverClockSnapshot
  );
  const { recipient } = state;
  if (recipient === null || !postsCard(recipient)) {
    return null;
  }
  const directory = state.directory;
  const me =
    directory.people.find((person) => person.userId === directory.me)?.name ??
    "You";
  const label = `Post a card in ${granteeLabel(recipient.to, recipient.name)}`;
  return (
    <section className="flex flex-col gap-2.5 border-border-subtle border-t pt-4">
      <div className="flex items-center gap-2.5">
        <span className="flex-1 font-medium text-ink text-label leading-4.5">
          {label}
        </span>
        <Switch
          aria-label={label}
          checked={card}
          disabled={meta.share.isPending}
          onCheckedChange={(next) => meta.form.setFieldValue("card", next)}
          size="sm"
        />
      </div>
      {card ? (
        <>
          <div className="flex gap-2.5 rounded-control bg-alpha-4 p-3 ring-1 ring-border-subtle ring-inset">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-item bg-brand font-bold text-label text-primary-foreground">
              A
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-label leading-4.5">
              <p className="text-ink">
                <span className="font-bold">Avazal</span>{" "}
                <span className="font-semibold text-2xs text-ink-faint">
                  APP
                </span>{" "}
                <span className="text-ink-faint text-xs">{time}</span>
              </p>
              <p className="text-ink-body">{`${me} shared ${sharedAs(meta.shareRef)}`}</p>
              <div className="mt-1 flex flex-col gap-0.5 border-line-strong border-l-3 pl-2.5">
                <p className="truncate font-semibold text-ink">
                  {preview.title}
                </p>
                {preview.snippet === "" ? null : (
                  <p className="line-clamp-2 text-ink-muted">
                    {preview.snippet}
                  </p>
                )}
              </div>
            </div>
          </div>
          <p className="flex items-start gap-2 text-ink-faint text-xs leading-4">
            <LockSimpleIcon
              aria-hidden
              className="mt-0.5 size-3.5 shrink-0 text-icon"
            />
            {DISCLOSURE[meta.shareRef._tag]}
          </p>
        </>
      ) : null}
    </section>
  );
}
