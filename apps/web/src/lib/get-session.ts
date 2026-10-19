import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { serverUrl } from "@/lib/server/server-url";

export type SessionState = "signedIn" | "signedOut" | "unreachable";

const hasUser = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "user" in value &&
  Boolean(value.user);

const state = (session: SessionState) => ({ session });

export const getSession = createServerFn({ method: "GET" }).handler(
  async () => {
    const baseUrl = serverUrl();
    if (!baseUrl) {
      return state("signedOut");
    }
    const response = await fetch(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie: getRequest().headers.get("cookie") ?? "" },
    }).catch(() => null);
    if (response === null) {
      return state("unreachable");
    }
    if (!response.ok) {
      return state("signedOut");
    }
    return state(hasUser(await response.json()) ? "signedIn" : "signedOut");
  }
);
