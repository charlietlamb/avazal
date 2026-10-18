import { Effect } from "effect";

export type Fetch = (request: Request) => Response | Promise<Response>;

export class CookieJar {
  private readonly cookies = new Map<string, string>();

  store(response: Response) {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";");
      const [name, ...value] = pair.split("=");
      if (name) {
        this.cookies.set(name.trim(), value.join("="));
      }
    }
    return response;
  }

  header() {
    return [...this.cookies]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }
}

export interface Session {
  readonly get: (path: string) => Promise<Response>;
  readonly jar: CookieJar;
  readonly post: (path: string, body: unknown) => Promise<Response>;
}

export const browserSession = (
  fetch: Fetch,
  apiOrigin: string,
  webOrigin: string
): Session => {
  const jar = new CookieJar();
  return {
    jar,
    get: async (path) =>
      jar.store(
        await fetch(
          new Request(`${apiOrigin}${path}`, {
            headers: { cookie: jar.header() },
            redirect: "manual",
          })
        )
      ),
    post: async (path, body) =>
      jar.store(
        await fetch(
          new Request(`${apiOrigin}${path}`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: webOrigin,
              cookie: jar.header(),
            },
            body: JSON.stringify(body),
          })
        )
      ),
  };
};

export const signUpWithOrganization = (session: Session, email: string) =>
  Effect.promise(async () => {
    await session.post("/api/auth/sign-up/email", {
      email,
      password: "correct-horse-battery",
      name: "Owner",
    });
    await session.post("/api/auth/organization/create", {
      name: "Acme",
      slug: email.split("@")[0],
    });
  });
