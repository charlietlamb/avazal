import { SIGN_IN_ERROR_PARAM } from "@avazal/schema/public/workspace-path";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { signInToast } from "@/errors/connect-copy";
import { presentToast, startGoogleSignIn } from "@/errors/show-error-toast";

const readError = (search: Record<string, unknown>) => {
  const error = search[SIGN_IN_ERROR_PARAM];
  return typeof error === "string" && error.trim() !== ""
    ? error.trim()
    : undefined;
};

const withoutError = (search: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(search).filter(([key]) => key !== SIGN_IN_ERROR_PARAM)
  );

export function useSignInResult() {
  const search: Record<string, unknown> = useSearch({ strict: false });
  const error = readError(search);
  const navigate = useNavigate();
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    presentToast(signInToast(error), startGoogleSignIn);
    navigate({ to: ".", search: withoutError, hash: true, replace: true });
  }, [error, navigate]);
}
