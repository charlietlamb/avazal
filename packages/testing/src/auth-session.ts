import { Effect, Schema } from "effect";

export type Fetch = (request: Request) => Response | Promise<Response>;

export class CookieJar {
  private readonly cookies = new Map<string, string>();

  store(response: Response) {
    for (const header of response.headers.getSetCookie()) {
      const [pair = ""] = header.split(";");
      const [name, ...parts] = pair.split("=");
      const value = parts.join("=");
      if (!name) {
        continue;
      }
      if (value === "") {
        this.cookies.delete(name.trim());
      } else {
        this.cookies.set(name.trim(), value);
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

export const devSignIn = (session: Session) =>
  Effect.promise(() => session.post("/api/dev/sign-in", {}));

export const signUp = (session: Session, email: string) =>
  Effect.promise(() =>
    session.post("/api/auth/sign-up/email", {
      email,
      password: "correct-horse-battery",
      name: "Owner",
    })
  );

const LinkStarted = Schema.Struct({ url: Schema.String });

export const startLink = (
  session: Session,
  body: { readonly callbackURL: string; readonly providerId: string } & Record<
    string,
    unknown
  >
) =>
  Effect.promise(async () =>
    (
      await session.post("/api/auth/link-social", {
        ...body,
        provider: body.providerId,
      })
    ).json()
  ).pipe(
    Effect.flatMap(Schema.decodeUnknown(LinkStarted)),
    Effect.map(({ url }) => new URL(url)),
    Effect.orDie
  );

export const linkGmail = (
  session: Session,
  callbackURL: string,
  code: string
) =>
  Effect.flatMap(
    startLink(session, { providerId: "gmail", callbackURL }),
    (authorize) =>
      Effect.promise(() =>
        session.get(
          `/api/auth/callback/gmail?code=${code}&state=${authorize.searchParams.get("state") ?? ""}`
        )
      )
  );
