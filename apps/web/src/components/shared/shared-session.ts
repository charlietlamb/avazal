import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import { currentPath } from "@/lib/auth/auth-client";
import { signInWithGoogle, signOut } from "@/lib/auth/auth-session-actions";
import { sameOriginReturnPath } from "@/lib/auth/same-origin-return-path";
import { desktop } from "@/lib/desktop/desktop";

const sharedReturnPath = () =>
  sameOriginReturnPath(currentPath(), window.location.origin);

export const continueWithGoogle = () => {
  signInWithGoogle(sharedReturnPath()).catch((error: unknown) =>
    toastAppError(toAppError(error), continueWithGoogle)
  );
};

export const switchSharedAccount = () => {
  signOut(desktop === null ? sharedReturnPath() : currentPath()).catch(
    (error: unknown) => toastAppError(toAppError(error), switchSharedAccount)
  );
};
