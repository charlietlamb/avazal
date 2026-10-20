import { Button } from "@avazal/ui/components/button";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Link } from "@tanstack/react-router";
import {
  InvitationDetails,
  type InvitationSummary,
} from "@/components/invites/invitation-details";
import { startSwitchAccount } from "@/errors/show-error-toast";
import type { InvitationProblem } from "@/settings/invitation-problem";
import { useInvitation } from "@/settings/use-invitation";

const NOOP = () => undefined;

const PLACEHOLDER: InvitationSummary = {
  email: "you@example.com",
  inviterEmail: "teammate@example.com",
  organizationName: "your workspace",
  role: "member",
};

function ProblemCard({ problem }: { readonly problem: InvitationProblem }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-medium text-ink-faint text-xs leading-4">
          Invitation
        </span>
        <h1 className="font-semibold text-[23px] text-ink leading-7 tracking-[-0.02em]">
          {problem.title}
        </h1>
        <p className="text-[13px] text-ink-muted leading-5">
          {problem.description}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          nativeButton={false}
          render={<Link to="/inbox" />}
          size="mail"
          variant={problem.switchAccount ? "quiet" : "line"}
        >
          Go to your inbox
        </Button>
        {problem.switchAccount ? (
          <Button onClick={startSwitchAccount} size="mail" variant="brand">
            Sign in with Google
          </Button>
        ) : null}
      </div>
    </>
  );
}

export function AcceptInvite({
  invitationId,
}: {
  readonly invitationId: string;
}) {
  const {
    invitation,
    loading,
    accept,
    accepting,
    decline,
    declining,
    problem,
  } = useInvitation(invitationId);
  const blocking = problem && (problem.switchAccount || !invitation);
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4">
      <section className="panel-edge flex w-full max-w-[400px] flex-col gap-6 rounded-panel bg-panel p-6 shadow-panel">
        {blocking ? <ProblemCard problem={problem} /> : null}
        {invitation && !blocking ? (
          <InvitationDetails
            accepting={accepting}
            declining={declining}
            invitation={invitation}
            onAccept={accept}
            onDecline={decline}
            problem={problem}
          />
        ) : null}
        {loading ? (
          <>
            <span className="sr-only" role="status">
              Loading invitation
            </span>
            <SkeletonScope>
              <InvitationDetails
                accepting={false}
                declining={false}
                invitation={PLACEHOLDER}
                onAccept={NOOP}
                onDecline={NOOP}
                problem={null}
              />
            </SkeletonScope>
          </>
        ) : null}
      </section>
    </main>
  );
}
