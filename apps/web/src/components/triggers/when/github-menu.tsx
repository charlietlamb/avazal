import {
  ISSUE_WORDS,
  PULL_REQUEST_WORDS,
} from "@avazal/schema/ambient/triggers/event-words";
import {
  type GithubWhen,
  IssueEvent,
  PullRequestEvent,
} from "@avazal/triggers/schema/github-when";
import { ANY, picked, toggle } from "@avazal/triggers/schema/selection";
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
  IssueGlyph,
  PullRequestGlyph,
  RepositoryGlyph,
} from "@/components/triggers/when/when-icons";
import { listHint, repositoriesOf } from "@/triggers/when-labels";
import { findSource } from "@/triggers/when-values";

const UNWATCHED: GithubWhen = {
  _tag: "Github",
  repositories: ANY,
  branches: ANY,
};

const withBots = ({ bots: _, ...when }: GithubWhen, bots: boolean) =>
  bots ? { ...when, bots } : when;

export function GithubMenu() {
  const { actions, meta, state } = useWhen();
  const { names, repositories } = meta.options;
  const github = findSource(state.when, "Github");
  const current = github ?? UNWATCHED;
  const repos = repositoriesOf(current.repositories, names);
  const branches = picked(current.branches);
  return (
    <PickSub
      className="w-64"
      hint={listHint(repos, "")}
      icon={<SourceMark size={14} tag="Github" />}
      label="GitHub"
    >
      <FamilyMenu
        all="Any pull request activity"
        events={PullRequestEvent.literals}
        icon={<PullRequestGlyph />}
        label="Pull requests"
        onChange={(pullRequests) => actions.put({ ...current, pullRequests })}
        selection={current.pullRequests}
        words={PULL_REQUEST_WORDS}
      />
      <FamilyMenu
        all="Any issue activity"
        events={IssueEvent.literals}
        icon={<IssueGlyph />}
        label="Issues"
        onChange={(issues) => actions.put({ ...current, issues })}
        selection={current.issues}
        words={ISSUE_WORDS}
      />
      <DropdownMenuSeparator />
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
          onAny={() => actions.put({ ...current, repositories: ANY })}
          onToggle={(id) =>
            actions.put({
              ...current,
              repositories: toggle(current.repositories, id),
            })
          }
          options={repositories}
          picked={picked(current.repositories)}
          search="Search repositories"
        />
      </PickSub>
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
          onAny={() => actions.put({ ...current, branches: ANY })}
          onToggle={(name) =>
            actions.put({
              ...current,
              branches: toggle(current.branches, name),
            })
          }
          options={branches.map((name) => ({ id: name, label: name }))}
          picked={branches}
          search="Branch name"
        />
      </PickSub>
      <PickItem
        checked={current.bots === true}
        icon={<BotGlyph />}
        label="Include bots"
        onToggle={() => actions.put(withBots(current, current.bots !== true))}
      />
      <RemoveSource label="Remove GitHub trigger" tag="Github" />
    </PickSub>
  );
}
