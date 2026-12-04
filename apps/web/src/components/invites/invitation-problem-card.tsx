import { Button } from "@avazal/ui/components/buttons/button";
import { Link } from "@tanstack/react-router";
import { InvitationHeading } from "@/components/invites/invitation-heading";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import type { InvitationProblem } from "@/settings/members/invitation-problem";

export function InvitationProblemCard({
  problem,
}: {
  readonly problem: InvitationProblem;
}) {
  return (
    <>
      <InvitationHeading title={problem.title}>
        {problem.description}
      </InvitationHeading>
      <div className="flex justify-end gap-2">
        <Button
          nativeButton={false}
          render={<Link to="/w" />}
          size="mail"
          variant={problem.switchAccount ? "quiet" : "line"}
        >
          Go to your inbox
        </Button>
        {problem.switchAccount ? (
          <Button onClick={startGoogleSignIn} size="mail" variant="brand">
            Sign in with Google
          </Button>
        ) : null}
      </div>
    </>
  );
}
