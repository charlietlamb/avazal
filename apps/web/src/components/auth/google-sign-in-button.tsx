import { cn } from "@avazal/ui/lib/utils";
import { GoogleMark } from "@/components/brand/google-mark";
import { startGoogleSignIn } from "@/errors/show-error-toast";

export function GoogleSignInButton({
  className,
  label = "Sign in with Google",
  onClick = startGoogleSignIn,
}: {
  readonly className?: string;
  readonly label?: string;
  readonly onClick?: () => void;
}) {
  return (
    <button
      className={cn("inline-flex items-center gap-2", className)}
      onClick={onClick}
      type="button"
    >
      <GoogleMark />
      {label}
    </button>
  );
}
