import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { AccessCard } from "@/components/auth/request-access/access-card";
import { useRequestAccessForm } from "@/components/auth/request-access/use-request-access-form";
import { LandingMark } from "@/components/landing/landing-mark";
import { inviteEmailValidator } from "@/settings/members/invite-form";

const OPENING = "Avazal is opening to teams a few at a time.";

export function RequestAccessForm({
  description = OPENING,
  email,
  onSent,
  source,
}: {
  readonly description?: string;
  readonly email: string;
  readonly onSent: () => void;
  readonly source?: string;
}) {
  const { failed, form } = useRequestAccessForm({ email, onSent, source });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const fromSignIn = useStore(
    form.store,
    (state) => email !== "" && state.values.email === email
  );
  return (
    <AccessCard>
      <LandingMark className="size-7" />
      <h1 className="pt-5 font-semibold text-ink text-subject tracking-[-0.01em]">
        Request access
      </h1>
      <p className="pt-1.5 text-ink-muted text-message">{description}</p>
      <form
        className="flex flex-col gap-5 pt-7"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(() => undefined);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <form.AppField
            name="email"
            validators={{ onSubmit: inviteEmailValidator }}
          >
            {(field) => (
              <field.TextField
                autoComplete="email"
                label="Work email"
                placeholder="name@company.com"
                type="email"
              />
            )}
          </form.AppField>
          <p
            aria-hidden={!fromSignIn}
            className={cn(
              "text-ink-faint text-xs leading-4",
              !fromSignIn && "invisible"
            )}
          >
            From your sign-in.
          </p>
        </div>
        {failed ? (
          <p className="text-destructive text-label" role="alert">
            Couldn't send your request. Try again in a moment.
          </p>
        ) : null}
        <button
          className={cn(buttonVariants({ variant: "brand" }), "h-9 w-full")}
          disabled={submitting}
          type="submit"
        >
          {submitting ? "Sending…" : "Request access"}
        </button>
      </form>
    </AccessCard>
  );
}
