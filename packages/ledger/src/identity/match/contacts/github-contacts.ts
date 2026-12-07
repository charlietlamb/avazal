import {
  githubInstallationRepositories,
  githubInstallationToken,
} from "@avazal/config/github-app";
import { githubRequest } from "@avazal/config/github-http";
import { Effect, Option, Redacted, Schema, Stream } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { activeGithubInstall } from "../store/contact-sources";
import { type FoundContact, githubTeammate } from "./team-account";

export interface GithubApp {
  readonly apiOrigin: string;
  readonly id: string;
  readonly key: Redacted.Redacted<string>;
}

const RECENT_REPOS = 3;
const COMMITS = 10;
const MEMBERS_PER_PAGE = 100;
const MEMBER_PAGES = 10;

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

const Members = Schema.Array(Schema.Struct({ login: Schema.String }));

type Request = <A, I>(
  path: string,
  schema: Schema.Schema<A, I>
) => ReturnType<typeof githubRequest<A, I>>;

const present = (values: readonly (string | null | undefined)[]) => [
  ...new Set(values.filter((value): value is string => !!value)),
];

const orgMembers = (request: Request, org: string) =>
  Stream.paginateEffect(1, (page) =>
    Effect.map(
      request(
        `/orgs/${encodeURIComponent(org)}/members?per_page=${MEMBERS_PER_PAGE}&page=${page}`,
        Members
      ),
      (found) =>
        [
          found,
          found.length === MEMBERS_PER_PAGE
            ? Option.some(page + 1)
            : Option.none(),
        ] as const
    )
  ).pipe(
    Stream.take(MEMBER_PAGES),
    Stream.runCollect,
    Effect.map(
      (pages) =>
        new Set([...pages].flat().map(({ login }) => login.toLowerCase()))
    )
  );

export const githubContacts = (
  app: GithubApp,
  db: LedgerDb,
  orgId: string,
  logins: readonly string[]
) =>
  Effect.gen(function* () {
    const install = yield* activeGithubInstall(db, orgId);
    if (logins.length === 0 || Option.isNone(install)) {
      return new Map<string, Option.Option<FoundContact>>();
    }
    const { installationId, account, accountType } = install.value;
    const token = Redacted.value(
      yield* githubInstallationToken(app, installationId, app.apiOrigin)
    );
    const request: Request = (path, schema) =>
      githubRequest(path, token, schema, app.apiOrigin);
    const members =
      accountType === "Organization"
        ? yield* Effect.option(orgMembers(request, account))
        : Option.some(new Set<string>());
    const repos = (yield* githubInstallationRepositories(
      app,
      installationId,
      app.apiOrigin
    ))
      .toSorted((a, b) => (b.pushed_at ?? "").localeCompare(a.pushed_at ?? ""))
      .slice(0, RECENT_REPOS);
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
          ([user, commits]): FoundContact => ({
            names: present([user.name]),
            emails: present([
              user.email,
              ...commits.flat().map(({ commit }) => commit.author?.email),
            ]),
            ...Option.match(members, {
              onNone: () => ({}),
              onSome: (found) => ({
                team: githubTeammate(login, install.value, found),
              }),
            }),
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
        new Map(
          logins.map((login) => [login, Option.none<FoundContact>()] as const)
        )
    ),
    Effect.withSpan("GithubContacts.read")
  );
