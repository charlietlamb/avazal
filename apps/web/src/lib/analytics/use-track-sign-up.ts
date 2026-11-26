import { track } from "@databuddy/sdk";
import { useEffect } from "react";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { desktop } from "@/lib/desktop/desktop";

const NEW_ACCOUNT_MS = 15 * 60_000;

export const isNewAccount = (createdAt: Date | string, now: number) =>
  now - new Date(createdAt).getTime() <= NEW_ACCOUNT_MS;

const firstTime = (userId: string) => {
  const key = `avazal:signed-up:${userId}`;
  try {
    if (window.localStorage.getItem(key) !== null) {
      return false;
    }
    window.localStorage.setItem(key, "1");
  } catch {
    return true;
  }
  return true;
};

export const useTrackSignUp = () => {
  const user = useSessionUser();
  useEffect(() => {
    if (
      desktop === null &&
      user !== null &&
      isNewAccount(user.createdAt, Date.now()) &&
      firstTime(user.id)
    ) {
      track("signed_up", { method: "google" });
    }
  }, [user]);
};
