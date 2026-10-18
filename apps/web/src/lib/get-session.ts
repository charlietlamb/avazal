import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { serverUrl } from "@/lib/server/server-url";

const hasUser = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "user" in value &&
  Boolean(value.user);

export const getSession = createServerFn({ method: "GET" }).handler(
  async () => {
    const baseUrl = serverUrl();
    if (!baseUrl) {
      return { authenticated: false };
    }
    const response = await fetch(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie: getRequest().headers.get("cookie") ?? "" },
    });
    if (!response.ok) {
      return { authenticated: false };
    }
    return { authenticated: hasUser(await response.json()) };
  }
);
