import { SIGN_IN_RESULT_PATH } from "@avazal/schema/errors";
import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/slack/auth/scopes";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import { authClient, currentPath } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { signOut } from "@/lib/auth/auth-session-actions";
import { sameOriginReturnPath } from "@/lib/auth/same-origin-return-path";
import { desktop } from "@/lib/desktop/desktop";

const sharedReturnPath = () =>
  sameOriginReturnPath(currentPath(), window.location.origin);

export const continueWithSlack = () => {
  unwrap(
    authClient.signIn.oauth2({
      providerId: SLACK_SIGNIN_PROVIDER_ID,
      callbackURL: sharedReturnPath(),
      errorCallbackURL: SIGN_IN_RESULT_PATH,
    })
  ).catch((error: unknown) =>
    toastAppError(toAppError(error), continueWithSlack)
  );
};

export const switchSharedAccount = () => {
  signOut(desktop === null ? sharedReturnPath() : currentPath()).catch(
    (error: unknown) => toastAppError(toAppError(error), switchSharedAccount)
  );
};
