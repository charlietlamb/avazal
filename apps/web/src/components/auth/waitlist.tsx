import { Button } from "@avazal/ui/components/buttons/button";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { signOut, useSessionUser } from "@/lib/auth/auth-session-actions";

export function Waitlist() {
  const router = useRouter();
  const user = useSessionUser();
  useEffect(() => {
    const recheck = () => router.invalidate();
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, [router]);
  return (
    <AuthFrame
      body="We're letting teams in a few at a time. You'll get in as soon as your workspace is approved."
      title="You're on the list"
    >
      <div className="flex flex-col items-center gap-2.5">
        <Button
          onClick={() =>
            signOut().catch((error: unknown) =>
              console.error("Sign out failed", error)
            )
          }
          size="lg"
          variant="outline"
        >
          Sign out
        </Button>
        {user ? (
          <p className="text-ink-faint text-xs">Signed in as {user.email}</p>
        ) : null}
      </div>
    </AuthFrame>
  );
}
