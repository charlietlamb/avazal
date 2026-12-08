import { Data } from "effect";
import { net } from "electron";
import { absorbCookies, apiHeaders } from "./api-session";
import type { CookieJar } from "./cookie-jar";

class TestOrgSignInRejected extends Data.TaggedError("TestOrgSignInRejected")<{
  readonly status: number;
  readonly message: string;
}> {}

const TEST_ORG_SIGN_IN_PATH = "/api/dev/sign-in";

export const signInAsTestOrg = async (apiUrl: string, jar: CookieJar) => {
  const response = await net.fetch(
    new URL(TEST_ORG_SIGN_IN_PATH, apiUrl).href,
    { method: "POST", headers: apiHeaders(jar) }
  );
  absorbCookies(jar, response);
  if (!response.ok) {
    throw new TestOrgSignInRejected({
      status: response.status,
      message: `Test org sign-in failed (${response.status}). Is the demo stack up?`,
    });
  }
};
