import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { authClient, signOut } from "@/lib/auth-client";

export function Waitlist() {
  const router = useRouter();
  const { data } = authClient.useSession();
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
        <button
          className={buttonVariants({ variant: "outline", size: "lg" })}
          onClick={() => signOut()}
          type="button"
        >
          Sign out
        </button>
        {data ? (
          <p className="text-ink-faint text-xs">
            Signed in as {data.user.email}
          </p>
        ) : null}
      </div>
    </AuthFrame>
  );
}
