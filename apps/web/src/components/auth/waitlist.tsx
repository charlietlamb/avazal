import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { LandingFrame } from "@/components/landing/landing-frame";
import { useTrackSignUp } from "@/lib/analytics/use-track-sign-up";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { signOut, useSessionUser } from "@/lib/auth/auth-session-actions";

export function Waitlist() {
  const router = useRouter();
  const user = useSessionUser();
  useTrackSignUp();
  useEffect(() => {
    const recheck = () => router.invalidate();
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, [router]);
  return (
    <LandingFrame
      body="We're letting teams in a few at a time. You'll get in as soon as your workspace is approved."
      title="You're on the list."
    >
      <div className="flex flex-col items-start gap-3">
        <button
          className={buttonVariants({ variant: "glass", size: "xl" })}
          onClick={() =>
            signOut().catch((error: unknown) =>
              console.error("Sign out failed", error)
            )
          }
          type="button"
        >
          Sign out
        </button>
        {user ? (
          <p className="text-label text-muted-foreground">
            Signed in as {user.email}
          </p>
        ) : null}
      </div>
      <WebsiteAnalytics replay={false} />
    </LandingFrame>
  );
}
