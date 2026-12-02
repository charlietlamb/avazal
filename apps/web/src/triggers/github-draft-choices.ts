import type { GithubDraftReply } from "@avazal/schema/ambient/triggers/github-draft";

export function githubDraftChoices(reply: GithubDraftReply | null) {
  const { options, draft } = reply ?? {};
  const repo = options?.repositories.find(
    ({ id, installationId }) =>
      draft?.repositoryIds?.[0] === id &&
      draft.installationId === installationId
  );
  const branch = repo?.baseRefs.find((ref) => draft?.baseRefs?.[0] === ref);
  const project = options?.projects.find(
    ({ id }) => draft?.projectScope === id
  );
  return { branch, project, repo };
}
