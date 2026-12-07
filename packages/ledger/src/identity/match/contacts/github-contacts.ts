import {
  githubInstallationRepositories,
  githubInstallationToken,
} from "@avazal/config/github-app";
import { githubRequest } from "@avazal/config/github-http";
import { Effect, Option, Redacted, Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { activeGithubInstall } from "../store/contact-sources";
import type { Contact } from "../store/sealed-contact";

export interface GithubApp {
  readonly apiOrigin: string;
  readonly id: string;
  readonly key: Redacted.Redacted<string>;
}

const RECENT_REPOS = 3;
const COMMITS = 10;

const User = Schema.Struct({
  name: Schema.NullOr(Schema.String),
  email: Schema.NullOr(Schema.String),
});

const Commits = Schema.Array(
  Schema.Struct({
    commit: Schema.Struct({
      author: Schema.NullOr(Schema.Struct({ email: Schema.String })),
    }),
  })
);

const present = (values: readonly (string | null | undefined)[]) => [
  ...new Set(values.filter((value): value is string => !!value)),
];

export const githubContacts = (
  app: GithubApp,
  db: LedgerDb,
  orgId: string,
  logins: readonly string[]
) =>
  Effect.gen(function* () {
    const install = yield* activeGithubInstall(db, orgId);
    if (logins.length === 0 || Option.isNone(install)) {
      return new Map<string, Option.Option<Contact>>();
    }
    const { installationId, account } = install.value;
    const token = Redacted.value(
      yield* githubInstallationToken(app, installationId, app.apiOrigin)
    );
    const repos = (yield* githubInstallationRepositories(
      app,
      installationId,
      app.apiOrigin
    ))
      .toSorted((a, b) => (b.pushed_at ?? "").localeCompare(a.pushed_at ?? ""))
      .slice(0, RECENT_REPOS);
    const request = <A, I>(path: string, schema: Schema.Schema<A, I>) =>
      githubRequest(path, token, schema, app.apiOrigin);
    const contactOf = (login: string) =>
      Effect.all([
        request(`/users/${encodeURIComponent(login)}`, User),
        Effect.forEach(repos, (repo) =>
          request(
            `/repos/${encodeURIComponent(account)}/${encodeURIComponent(repo.name)}/commits?author=${encodeURIComponent(login)}&per_page=${COMMITS}`,
            Commits
          ).pipe(Effect.orElseSucceed(() => []))
        ),
      ]).pipe(
        Effect.map(
          ([user, commits]): Contact => ({
            names: present([user.name]),
            emails: present([
              user.email,
              ...commits.flat().map(({ commit }) => commit.author?.email),
            ]),
          })
        ),
        Effect.option,
        Effect.map((contact) => [login, contact] as const)
      );
    return new Map(
      yield* Effect.forEach(logins, contactOf, { concurrency: 4 })
    );
  }).pipe(
    Effect.orElseSucceed(
      () =>
        new Map(logins.map((login) => [login, Option.none<Contact>()] as const))
    ),
    Effect.withSpan("GithubContacts.read")
  );
