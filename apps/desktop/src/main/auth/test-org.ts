import { net } from "electron";
import { absorbCookies, apiHeaders } from "./api-session";
import type { CookieJar } from "./cookie-jar";

const TEST_ORG_SIGN_IN_PATH = "/api/dev/sign-in";

export const signInAsTestOrg = async (apiUrl: string, jar: CookieJar) => {
  const response = await net.fetch(
    new URL(TEST_ORG_SIGN_IN_PATH, apiUrl).href,
    { method: "POST", headers: apiHeaders(jar) }
  );
  absorbCookies(jar, response);
  if (!response.ok) {
    throw new Error(
      `Test org sign-in failed (${response.status}). Is the demo stack up?`
    );
  }
};
