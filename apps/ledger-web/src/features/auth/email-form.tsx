import type { ButtonVariant } from "@/components/controls/button-styles";
import { envelopeGlyph } from "@/components/icon/glyphs/auth-glyphs";
import { Icon } from "@/components/icon/icon";
import { AuthButton } from "@/features/auth/auth-button";
import { AUTH_FIELD } from "@/features/auth/auth-field-class";
import { useSendMagicLink } from "@/features/auth/use-send-magic-link";
import { useLedgerForm } from "@/hooks/form/use-ledger-form";

export function EmailForm({
  label,
  variant,
  defaultEmail = "",
}: {
  readonly defaultEmail?: string;
  readonly label: string;
  readonly variant: ButtonVariant;
}) {
  const send = useSendMagicLink();
  const form = useLedgerForm({
    defaultValues: { email: defaultEmail },
    onSubmit: ({ value }) => send(value.email),
  });

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="email">
        {(field) => (
          <field.TextField
            aria-label="Email"
            autoComplete="email webauthn"
            className={AUTH_FIELD}
            placeholder="you@company.com"
            required
            type="email"
          />
        )}
      </form.AppField>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <AuthButton disabled={isSubmitting} type="submit" variant={variant}>
            <Icon
              className={variant === "outline" ? "text-icon" : undefined}
              glyph={envelopeGlyph}
            />
            {label}
          </AuthButton>
        )}
      </form.Subscribe>
    </form>
  );
}
