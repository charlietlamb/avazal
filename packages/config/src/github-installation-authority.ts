import { Effect, Redacted, Schema } from "effect";
import { githubRequest } from "./github-http";

const Account = Schema.Struct({ id: Schema.Positive.pipe(Schema.int()) });
const Membership = Schema.Struct({
  organization: Account,
  role: Schema.String,
  state: Schema.String,
});

export const hasGithubInstallationAuthority = (
  installation: {
    readonly githubOwnerId: string;
    readonly githubOwnerLogin: string;
    readonly githubOwnerType: "User" | "Organization" | "Enterprise";
  },
  userToken: Redacted.Redacted<string>,
  origin: string
) =>
  Effect.gen(function* () {
    const token = Redacted.value(userToken);
    switch (installation.githubOwnerType) {
      case "User": {
        const user = yield* githubRequest("/user", token, Account, origin);
        return String(user.id) === installation.githubOwnerId;
      }
      case "Organization": {
        const membership = yield* githubRequest(
          `/user/memberships/orgs/${encodeURIComponent(installation.githubOwnerLogin)}`,
          token,
          Membership,
          origin
        );
        return (
          membership.state === "active" &&
          membership.role === "admin" &&
          String(membership.organization.id) === installation.githubOwnerId
        );
      }
      case "Enterprise":
        return false;
      default:
        return false;
    }
  }).pipe(
    Effect.catchTag("GithubAccessDenied", () => Effect.succeed(false)),
    Effect.withSpan("GitHubApp.verifyInstallationAuthority")
  );
