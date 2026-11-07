import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { Option, Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { ApiError, apiErrorBody, hasStatus, request } from "@/lib/network/api";

const DEV_SIGN_IN_PATH = "/api/dev/sign-in";
const MAIL_HOME = "/";
const UNAVAILABLE = "The test org is unavailable. Check the server logs.";
const SANDBOX_OFF = "The test org needs DEV_SANDBOX=true on the server.";

const decodeSignedIn = Schema.decodeUnknownOption(
  Schema.Struct({ redirectTo: Schema.String.pipe(Schema.startsWith("/")) })
);
const serverMessage = apiErrorBody(Schema.Struct({ error: Schema.String }));

const signInAsTestOrg = async () => {
  const response = await request(DEV_SIGN_IN_PATH, { method: "POST" });
  const body: unknown = await response.json().catch(() => null);
  return Option.match(decodeSignedIn(body), {
    onNone: () => MAIL_HOME,
    onSome: ({ redirectTo }) => redirectTo,
  });
};

const failureMessage = (error: Error) => {
  if (hasStatus(error, 404)) {
    return SANDBOX_OFF;
  }
  if (error instanceof ApiError) {
    return serverMessage(error)?.error ?? UNAVAILABLE;
  }
  return error.message;
};

export function UseTestOrgButton({
  className,
}: {
  readonly className?: string;
}) {
  const signIn = useMutation({
    mutationFn: signInAsTestOrg,
    meta: INLINE_ERRORS,
    onSuccess: (redirectTo) => window.location.assign(redirectTo),
  });

  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <Button
        className="-ml-2.5"
        disabled={signIn.isPending}
        onClick={() => signIn.mutate()}
        size="mail"
        variant="quiet"
      >
        {signIn.isPending ? "Opening test org…" : "Use test org"}
      </Button>
      {signIn.error ? (
        <p className="text-destructive text-xs">
          {failureMessage(signIn.error)}
        </p>
      ) : null}
    </div>
  );
}
