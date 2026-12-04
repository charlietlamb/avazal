import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { authSessionOptions, signOutMutation } from "@/queries/auth-queries";

export function AuthSignedIn() {
  const { data } = useSuspenseQuery(authSessionOptions());
  const navigate = useNavigate();
  const signOut = useMutation({
    ...signOutMutation(),
    onSuccess: () => navigate({ to: "/sign-in" }),
  });

  return (
    <div className="flex items-center gap-1 text-xs/4">
      <span className="text-ink-faint">{`Signed in as ${data.user.email} ·`}</span>
      <button
        className="cursor-default text-ink-muted outline-none hover:text-ink focus-visible:text-ink"
        onClick={() => signOut.mutate()}
        type="button"
      >
        Sign out
      </button>
    </div>
  );
}
