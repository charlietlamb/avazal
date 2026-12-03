import {
  GithubCandidate,
  GithubConnectStart,
  GithubConnectStatus,
  GithubRepositoryChoice,
} from "@avazal/schema/tasks/work";
import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { linkGithubAccount } from "@/lib/auth/auth-linking";
import { requestJson } from "@/lib/network/api";

const path = "/v1/work/connections/github";

export const githubConnectionQuery = queryOptions({
  queryKey: ["settings", "github-installations"],
  queryFn: ({ signal }) => requestJson(GithubConnectStatus, path, { signal }),
  retry: false,
  meta: INLINE_ERRORS,
});

export const githubCandidatesQuery = queryOptions({
  queryKey: ["settings", "github-installations", "candidates"],
  queryFn: ({ signal }) =>
    requestJson(Schema.Array(GithubCandidate), `${path}/candidates`, {
      signal,
    }),
  staleTime: 30_000,
  retry: false,
  meta: INLINE_ERRORS,
});

export const githubRepositoriesQuery = queryOptions({
  queryKey: ["settings", "github-installations", "repositories"],
  queryFn: ({ signal }) =>
    requestJson(
      Schema.Array(GithubRepositoryChoice),
      `${path}/repositories`,
      { signal }
    ),
  staleTime: 60_000,
  retry: false,
  meta: INLINE_ERRORS,
});

export const beginGithubConnection = async () => {
  const { next, linkAccount } = await requestJson(GithubConnectStart, path, {
    method: "POST",
  });
  if (linkAccount) {
    await linkGithubAccount(next);
  } else {
    window.location.assign(next);
  }
};
