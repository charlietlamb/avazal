import { Button } from "@avazal/ui/components/button";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Link } from "@tanstack/react-router";
import {
  InvitationDetails,
  type InvitationSummary,
} from "@/components/invites/invitation-details";
import { invitationProblem, useInvitation } from "@/settings/use-invitation";

const NOOP = () => undefined;

const PLACEHOLDER: InvitationSummary = {
  email: "you@example.com",
  inviterEmail: "teammate@example.com",
  organizationName: "your workspace",
  role: "member",
};

export function AcceptInvite({
  invitationId,
}: {
  readonly invitationId: string;
}) {
  const { query, accept, accepting, decline, declining, problem } =
    useInvitation(invitationId);
  const pending = accepting || declining;
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4">
      <section className="panel-edge flex w-full max-w-[400px] flex-col gap-6 rounded-panel bg-panel p-6 shadow-panel">
        {query.data ? (
          <InvitationDetails
            invitation={query.data}
            onAccept={accept}
            onDecline={decline}
            pending={pending}
            problem={problem}
          />
        ) : null}
        {query.error ? (
          <>
            <div className="flex flex-col gap-2">
              <span className="font-medium text-ink-faint text-xs leading-4">
                Invitation
              </span>
              <h1 className="font-semibold text-[23px] text-ink leading-7 tracking-[-0.02em]">
                Invitation unavailable
              </h1>
              <p className="text-[13px] text-ink-muted leading-5">
                {invitationProblem(query.error)} It may have expired, been
                revoked, or been sent to a different email.
              </p>
            </div>
            <div className="flex justify-end">
              <Button
                nativeButton={false}
                render={<Link to="/inbox" />}
                size="mail"
                variant="line"
              >
                Go to your inbox
              </Button>
            </div>
          </>
        ) : null}
        {query.isPending ? (
          <>
            <span className="sr-only" role="status">
              Loading invitation
            </span>
            <SkeletonScope>
              <InvitationDetails
                invitation={PLACEHOLDER}
                onAccept={NOOP}
                onDecline={NOOP}
                pending={false}
                problem={null}
              />
            </SkeletonScope>
          </>
        ) : null}
      </section>
    </main>
  );
}
