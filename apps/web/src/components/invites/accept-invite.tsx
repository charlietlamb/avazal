import { parseOrganizationRole } from "@avazal/schema/organization";
import { Button } from "@avazal/ui/components/button";
import { Link } from "@tanstack/react-router";
import { ROLE_LABELS } from "@/settings/member-access";
import { invitationProblem, useInvitation } from "@/settings/use-invitation";

export function AcceptInvite({
  invitationId,
}: {
  readonly invitationId: string;
}) {
  const { query, accept, decline, pending, problem } =
    useInvitation(invitationId);
  const invitation = query.data;
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4">
      <section className="panel-edge flex w-full max-w-[400px] flex-col gap-6 rounded-xl bg-panel p-6 shadow-panel">
        {invitation ? (
          <>
            <div className="flex flex-col gap-2">
              <span className="font-medium text-ink-faint text-xs leading-4">
                Invitation
              </span>
              <h1 className="font-semibold text-[23px] text-ink leading-7 tracking-[-0.02em]">
                Join {invitation.organizationName}
              </h1>
              <p className="text-[13px] text-ink-muted leading-5">
                {invitation.inviterEmail} invited {invitation.email} to join as{" "}
                {ROLE_LABELS[
                  parseOrganizationRole(invitation.role ?? "member")
                ].toLowerCase()}
                .
              </p>
            </div>
            {problem ? (
              <p className="text-destructive text-xs" role="alert">
                {problem}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                disabled={pending}
                onClick={decline}
                size="mail"
                variant="quiet"
              >
                Decline
              </Button>
              <Button
                disabled={pending}
                onClick={accept}
                size="mail"
                variant="brand"
              >
                {pending ? "Joining…" : "Accept and join"}
              </Button>
            </div>
          </>
        ) : null}
        {query.error ? (
          <div className="flex flex-col gap-3">
            <h1 className="font-semibold text-[19px] text-ink leading-6">
              Invitation unavailable
            </h1>
            <p className="text-[13px] text-ink-muted leading-5">
              {invitationProblem(query.error)} It may have expired, been
              revoked, or been sent to a different email.
            </p>
            <Link
              className="self-start text-[13px] text-ink-secondary underline-offset-2 hover:underline"
              to="/inbox"
            >
              Go to your inbox
            </Link>
          </div>
        ) : null}
        {query.isPending ? (
          <p
            aria-busy="true"
            className="text-[13px] text-ink-faint"
            role="status"
          >
            Loading invitation…
          </p>
        ) : null}
      </section>
    </main>
  );
}
