import {
  DEPLOYMENT_WORDS,
  ISSUE_WORDS,
  PULL_REQUEST_WORDS,
} from "@avazal/triggers/schema/event-words";
import type { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import { ANY } from "@avazal/triggers/schema/selection";
import { FamilyMenu } from "@/components/triggers/when/family-menu";
import { githubCatalog } from "@/components/triggers/when/github-catalog";
import { GithubFilters } from "@/components/triggers/when/github-filters";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import {
  DeployGlyph,
  IssueGlyph,
  PullRequestGlyph,
} from "@/components/triggers/when/when-icons";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { listHint, repositoriesOf } from "@/triggers/when-labels";
import { findSource } from "@/triggers/when-values";

const UNWATCHED: LedgerGithubWhen = {
  _tag: "Github",
  repositories: ANY,
  branches: ANY,
};

export function GithubMenu() {
  const { actions, meta, state } = useWhen();
  const { githubEvents, ledgerCatalog } = useTriggersBackend();
  const { names } = meta.options;
  const github = findSource(state.when, "Github");
  const current: LedgerGithubWhen = github ?? UNWATCHED;
  const catalog =
    ledgerCatalog?.source === "catalog"
      ? githubCatalog(ledgerCatalog.github, current)
      : undefined;
  const events = catalog?.events ?? githubEvents;
  const put = (next: LedgerGithubWhen) => actions.put(next);
  const repos = repositoriesOf(current.repositories, names);
  if (
    catalog !== undefined &&
    events.deployments.length === 0 &&
    events.pullRequests.length === 0 &&
    github === undefined
  ) {
    return null;
  }
  const catalogProps =
    catalog === undefined ? {} : { catalogLabels: catalog.labels };
  return (
    <PickSub
      className="w-64"
      hint={listHint(repos, "")}
      icon={<SourceMark size={14} tag="Github" />}
      label="GitHub"
    >
      {events.pullRequests.length > 0 ? (
        <FamilyMenu
          all="Any pull request activity"
          {...catalogProps}
          events={events.pullRequests}
          icon={<PullRequestGlyph />}
          label="Pull requests"
          onChange={(pullRequests) => put({ ...current, pullRequests })}
          selection={current.pullRequests}
          words={PULL_REQUEST_WORDS}
        />
      ) : null}
      {events.issues.length > 0 ? (
        <FamilyMenu
          all="Any issue activity"
          events={events.issues}
          icon={<IssueGlyph />}
          label="Issues"
          onChange={(issues) => put({ ...current, issues })}
          selection={current.issues}
          words={ISSUE_WORDS}
        />
      ) : null}
      {events.deployments.length > 0 ? (
        <FamilyMenu
          all="Any deploy"
          {...catalogProps}
          events={events.deployments}
          icon={<DeployGlyph />}
          label="Deploys"
          onChange={(deployments) => put({ ...current, deployments })}
          selection={current.deployments}
          words={DEPLOYMENT_WORDS}
        />
      ) : null}
      <GithubFilters
        active={github !== undefined}
        current={current}
        events={events}
        onChange={put}
      />
      <RemoveSource label="Remove GitHub trigger" tag="Github" />
    </PickSub>
  );
}
