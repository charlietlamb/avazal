import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { signInToast } from "@/errors/connect-copy";
import { presentToast, startGoogleSignIn } from "@/errors/show-error-toast";

const readError = (search: Record<string, unknown>) =>
  typeof search.error === "string" && search.error.trim() !== ""
    ? search.error.trim()
    : undefined;

export function useSignInResult() {
  const search: Record<string, unknown> = useSearch({ strict: false });
  const error = readError(search);
  const navigate = useNavigate();
  useEffect(() => {
    if (error === undefined) {
      return;
    }
    presentToast(signInToast(error), startGoogleSignIn);
    navigate({ to: ".", search: {}, replace: true });
  }, [error, navigate]);
}
