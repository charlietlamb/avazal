import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";

const DEV_SIGN_IN_PATH = "/api/dev/sign-in";
const UNAVAILABLE = "The test org is unavailable. Check the server logs.";

const signInAsTestOrg = async () => {
  const response = await fetch(DEV_SIGN_IN_PATH, { method: "POST" });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      readonly error?: string;
    } | null;
    throw new Error(body?.error ?? UNAVAILABLE);
  }
};

export function UseTestOrgButton({
  className,
}: {
  readonly className?: string;
}) {
  const signIn = useMutation({
    mutationFn: signInAsTestOrg,
    meta: INLINE_ERRORS,
    onSuccess: () => window.location.assign("/inbox"),
  });

  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <button
        className="text-[13px] text-muted-foreground underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline disabled:opacity-60"
        disabled={signIn.isPending}
        onClick={() => signIn.mutate()}
        type="button"
      >
        {signIn.isPending ? "Opening test org…" : "Use test org"}
      </button>
      {signIn.error ? (
        <p className="text-[12px] text-destructive">{signIn.error.message}</p>
      ) : null}
    </div>
  );
}
