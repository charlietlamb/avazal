import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { fingerprintGlyph } from "@/components/icon/glyphs/auth-glyphs";
import { AuthButton } from "@/features/auth/auth-button";
import { authButtonClass } from "@/features/auth/auth-button-class";
import { AuthScreen } from "@/features/auth/layout/auth-screen";
import { addPasskeyMutation } from "@/queries/auth-queries";

export function AddPasskeyPage() {
  const navigate = useNavigate();
  const add = useMutation({
    ...addPasskeyMutation(),
    onSuccess: () => navigate({ to: "/workspaces" }),
  });

  return (
    <AuthScreen footer={<AuthScreen.SignedIn />}>
      <AuthScreen.Badge glyph={fingerprintGlyph} size={22} />
      <AuthScreen.Heading title="Add a passkey">
        Sign in with Touch ID next time.
      </AuthScreen.Heading>
      <AuthScreen.Actions>
        <AuthButton
          disabled={add.isPending}
          onClick={() => add.mutate()}
          variant="primary"
        >
          Add passkey
        </AuthButton>
        <Link
          className={authButtonClass("ghost", "font-normal")}
          to="/workspaces"
        >
          Not now
        </Link>
      </AuthScreen.Actions>
    </AuthScreen>
  );
}
