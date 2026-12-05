import {
  githubInstallationToken as installationToken,
  verifyGithubInstallation as verifyInstallation,
} from "@avazal/config/github-app";
import { githubRequest as request } from "@avazal/config/github-http";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

const mapProviderError = Effect.mapError((error: { readonly _tag: string }) =>
  error._tag === "GithubAccessDenied"
    ? new HttpApiError.Forbidden()
    : new HttpApiError.ServiceUnavailable()
);

export const githubRequest = <A, I>(
  ...args: Parameters<typeof request<A, I>>
) => request(...args).pipe(mapProviderError);

export const verifyGithubInstallation = (
  ...args: Parameters<typeof verifyInstallation>
) => verifyInstallation(...args).pipe(mapProviderError);

export const githubInstallationToken = (
  ...args: Parameters<typeof installationToken>
) => installationToken(...args).pipe(mapProviderError);
