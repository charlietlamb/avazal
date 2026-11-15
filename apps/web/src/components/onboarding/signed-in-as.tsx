import { cn } from "@avazal/ui/lib/utils";
import { startSignOut } from "@/errors/show-error-toast";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { FADE_LINK } from "@/lib/links/link-classes";

export function SignedInAs() {
  const user = useSessionUser();
  if (user === null) {
    return null;
  }
  return (
    <p className="text-ink-faint text-xs">
      Signed in as {user.email} ·{" "}
      <button
        className={cn(FADE_LINK, "text-ink-muted")}
        onClick={startSignOut}
        type="button"
      >
        Sign out
      </button>
    </p>
  );
}
