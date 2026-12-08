import type { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import {
  ANY,
  picked,
  type Selection,
  toggle,
} from "@avazal/triggers/schema/selection";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { PickItem } from "@/components/triggers/when/pick-item";
import { PickList } from "@/components/triggers/when/pick-list";
import { PickSub } from "@/components/triggers/when/pick-sub";
import { useWhen } from "@/components/triggers/when/when-context";
import {
  BotGlyph,
  BranchGlyph,
  LabelGlyph,
  RepositoryGlyph,
} from "@/components/triggers/when/when-icons";
import type { GithubEvents } from "@/triggers/github-events";
import { listHint, repositoriesOf } from "@/triggers/when-labels";

const withBots = ({ bots: _, ...when }: LedgerGithubWhen, bots: boolean) =>
  bots ? { ...when, bots } : when;

const withLabels = (
  { chain: _, ...when }: LedgerGithubWhen,
  linearLabels: Selection<string>
): LedgerGithubWhen =>
  linearLabels._tag === "Any" ? when : { ...when, chain: { linearLabels } };

const named = (names: readonly string[]) =>
  names.map((name) => ({ id: name, label: name }));

export function GithubFilters({
  active,
  current,
  events,
  onChange,
}: {
  readonly active: boolean;
  readonly current: LedgerGithubWhen;
  readonly events: GithubEvents;
  readonly onChange: (source: LedgerGithubWhen) => void;
}) {
  const {
    meta: {
      options: { names, repositories },
    },
  } = useWhen();
  const repos = repositoriesOf(current.repositories, names);
  const branches = picked(current.branches);
  const labels = current.chain?.linearLabels ?? ANY;
  const labelNames = picked(labels);
  return (
    <>
      {events.conditions.size > 0 ? <DropdownMenuSeparator /> : null}
      {events.conditions.has("repositories") ? (
        <PickSub
          className="w-62"
          hint={active ? listHint(repos, "All") : ""}
          icon={<RepositoryGlyph />}
          label="Repositories"
        >
          <PickList
            any={{
              checked: active && current.repositories._tag === "Any",
              label: "All repositories",
            }}
            iconOf={() => <RepositoryGlyph />}
            onAny={() => onChange({ ...current, repositories: ANY })}
            onToggle={(id) =>
              onChange({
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
          hint={active ? listHint(branches, "Any") : ""}
          icon={<BranchGlyph />}
          label="Branches"
        >
          <PickList
            any={{
              checked: active && current.branches._tag === "Any",
              label: "Any branch",
            }}
            creates={(name) => ({ id: name, label: name })}
            iconOf={() => <BranchGlyph />}
            onAny={() => onChange({ ...current, branches: ANY })}
            onToggle={(name) =>
              onChange({ ...current, branches: toggle(current.branches, name) })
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
          hint={active ? listHint(labelNames, "Any") : ""}
          icon={<LabelGlyph />}
          label="Linear labels"
        >
          <PickList
            any={{
              checked: active && labels._tag === "Any",
              label: "Any label",
            }}
            creates={(name) => ({ id: name, label: name })}
            iconOf={() => <LabelGlyph />}
            onAny={() => onChange(withLabels(current, ANY))}
            onToggle={(name) =>
              onChange(withLabels(current, toggle(labels, name)))
            }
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
          onToggle={() => onChange(withBots(current, current.bots !== true))}
        />
      ) : null}
    </>
  );
}
