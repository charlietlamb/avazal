import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useRouter } from "@tanstack/react-router";
import { AccessCard } from "@/components/auth/request-access/access-card";
import type { RequestStage } from "@/components/auth/request-access/request-stage";
import { desktop } from "@/lib/desktop/desktop";

type StatusStage = Exclude<RequestStage, "form">;

const COPY: Readonly<
  Record<StatusStage, { title: string; body: (email: string) => string }>
> = {
  sent: {
    title: "Request sent",
    body: (email) => `We'll email ${email} when your team is in.`,
  },
  notYet: {
    title: "Not quite yet",
    body: () =>
      "We haven't reached your team in the queue. Your request is saved and we'll email you the day it opens.",
  },
  approved: {
    title: "You're in",
    body: () =>
      "Your team has Avazal now. Add it to your Slack to see the asks your team still owes.",
  },
};

export function RequestAccessStatus({
  email,
  onEdit,
  stage,
}: {
  readonly email: string;
  readonly onEdit: () => void;
  readonly stage: StatusStage;
}) {
  const router = useRouter();
  const { body, title } = COPY[stage];
  return (
    <AccessCard>
      <h1 className="font-semibold text-heading text-ink tracking-heading">
        {title}
      </h1>
      <p className="pt-2 text-ink-muted text-message">{body(email)}</p>
      <div className="flex pt-4">
        {stage === "approved" ? (
          <button
            className={buttonVariants({ variant: "brand" })}
            onClick={() => {
              if (desktop === null) {
                window.location.reload();
              } else {
                router.invalidate().catch(() => undefined);
              }
            }}
            type="button"
          >
            Open Avazal
          </button>
        ) : (
          <button
            className="font-medium text-ink-secondary text-label transition-colors hover:text-ink"
            onClick={onEdit}
            type="button"
          >
            Use a different email
          </button>
        )}
      </div>
    </AccessCard>
  );
}
