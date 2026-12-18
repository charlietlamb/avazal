import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import {
  InvitationDetails,
  type InvitationSummary,
} from "@/components/invites/invitation-details";
import { InvitationProblemCard } from "@/components/invites/invitation-problem-card";
import { useInvitation } from "@/settings/members/use-invitation";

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
  const {
    invitation,
    loading,
    accept,
    acceptLabel,
    accepting,
    decline,
    declining,
    problem,
  } = useInvitation(invitationId);
  const blocking = problem && (problem.switchAccount || !invitation);
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4">
      <section className="panel-edge flex w-full max-w-100 flex-col gap-6 rounded-panel bg-panel p-6 shadow-panel">
        {blocking ? <InvitationProblemCard problem={problem} /> : null}
        {invitation && !blocking ? (
          <InvitationDetails
            accepting={accepting}
            acceptLabel={acceptLabel}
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
                acceptLabel="Accept and join"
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
