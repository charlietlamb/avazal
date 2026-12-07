import {
  DEPLOYMENT_WORDS,
  ISSUE_WORDS,
  PULL_REQUEST_WORDS,
} from "@avazal/triggers/schema/event-words";
import type { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import {
  ANY,
  picked,
  type Selection,
  toggle,
} from "@avazal/triggers/schema/selection";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { FamilyMenu } from "@/components/triggers/when/family-menu";
import { PickItem } from "@/components/triggers/when/pick-item";
import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { RemoveSource } from "@/components/triggers/when/remove-source";
import { SourceMark } from "@/components/triggers/when/source-mark";
import { useWhen } from "@/components/triggers/when/when-context";
import {
  BotGlyph,
  BranchGlyph,
  DeployGlyph,
  IssueGlyph,
  LabelGlyph,
  PullRequestGlyph,
  RepositoryGlyph,
} from "@/components/triggers/when/when-icons";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { listHint, repositoriesOf } from "@/triggers/when-labels";
import { findSource } from "@/triggers/when-values";

const UNWATCHED: LedgerGithubWhen = {
  _tag: "Github",
  repositories: ANY,
  branches: ANY,
};

const withBots = ({ bots: _, ...when }: LedgerGithubWhen, bots: boolean) =>
  bots ? { ...when, bots } : when;

const withLabels = (
  { chain: _, ...when }: LedgerGithubWhen,
  linearLabels: Selection<string>
): LedgerGithubWhen =>
  linearLabels._tag === "Any" ? when : { ...when, chain: { linearLabels } };

const named = (names: readonly string[]) =>
  names.map((name) => ({ id: name, label: name }));

export function GithubMenu() {
  const { actions, meta, state } = useWhen();
  const { githubEvents: events } = useTriggersBackend();
  const { names, repositories } = meta.options;
  const github = findSource(state.when, "Github");
  const current: LedgerGithubWhen = github ?? UNWATCHED;
  const put = (next: LedgerGithubWhen) => actions.put(next);
  const repos = repositoriesOf(current.repositories, names);
  const branches = picked(current.branches);
  const labels = current.chain?.linearLabels ?? ANY;
  const labelNames = picked(labels);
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
          events={events.deployments}
          icon={<DeployGlyph />}
          label="Deploys"
          onChange={(deployments) => put({ ...current, deployments })}
          selection={current.deployments}
          words={DEPLOYMENT_WORDS}
        />
      ) : null}
      <DropdownMenuSeparator />
      {events.conditions.has("repositories") ? (
        <PickSub
          className="w-62"
          hint={github === undefined ? "" : listHint(repos, "All")}
          icon={<RepositoryGlyph />}
          label="Repositories"
        >
          <PickList
            any={{
              checked:
                github !== undefined && current.repositories._tag === "Any",
              label: "All repositories",
            }}
            iconOf={() => <RepositoryGlyph />}
            onAny={() => put({ ...current, repositories: ANY })}
            onToggle={(id) =>
              put({
                ...current,
                repositories: toggle(current.repositories, id),
              })
            }
            options={repositories}
            picked={picked(current.repositories)}
            search="Search repositories"
          />
        </PickSub>
      ) : null}
      {events.conditions.has("branches") ? (
        <PickSub
          className="w-62"
          hint={github === undefined ? "" : listHint(branches, "Any")}
          icon={<BranchGlyph />}
          label="Branches"
        >
          <PickList
            any={{
              checked: github !== undefined && current.branches._tag === "Any",
              label: "Any branch",
            }}
            creates={(name) => ({ id: name, label: name })}
            iconOf={() => <BranchGlyph />}
            onAny={() => put({ ...current, branches: ANY })}
            onToggle={(name) =>
              put({ ...current, branches: toggle(current.branches, name) })
            }
            options={named(branches)}
            picked={branches}
            search="Branch name"
          />
        </PickSub>
      ) : null}
      {events.conditions.has("chain") ? (
        <PickSub
          className="w-62"
          hint={github === undefined ? "" : listHint(labelNames, "Any")}
          icon={<LabelGlyph />}
          label="Linear labels"
        >
          <PickList
            any={{
              checked: github !== undefined && labels._tag === "Any",
              label: "Any label",
            }}
            creates={(name) => ({ id: name, label: name })}
            iconOf={() => <LabelGlyph />}
            onAny={() => put(withLabels(current, ANY))}
            onToggle={(name) => put(withLabels(current, toggle(labels, name)))}
            options={named(labelNames)}
            picked={labelNames}
            search="Linear label"
          />
        </PickSub>
      ) : null}
      {events.conditions.has("bots") ? (
        <PickItem
          checked={current.bots === true}
          icon={<BotGlyph />}
          label="Include bots"
          onToggle={() => put(withBots(current, current.bots !== true))}
        />
      ) : null}
      <RemoveSource label="Remove GitHub trigger" tag="Github" />
    </PickSub>
  );
}
