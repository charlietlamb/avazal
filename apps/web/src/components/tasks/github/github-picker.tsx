import type { GithubCandidate } from "@avazal/schema/tasks/work";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import {
  GitBranchIcon,
  GitPullRequestIcon,
  LinkIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { desktop } from "@/lib/desktop/desktop";
import {
  beginGithubConnection,
  githubCandidatesQuery,
  githubConnectionQuery,
} from "@/tasks/api/github-connection";
import {
  candidateLink,
  type GithubLink,
  pastedGithubLink,
} from "@/tasks/new-item/item-draft";

const SHOWN = 20;
const STATUS = "px-3 py-2 text-ink-muted text-xs";

const GROUPS = [
  { kind: "pull", heading: "Open pull requests", Icon: GitPullRequestIcon },
  { kind: "branch", heading: "Branches", Icon: GitBranchIcon },
] as const;

const matches = (candidate: GithubCandidate, term: string) =>
  `${candidate.repository} ${candidate.title} ${candidate.number ?? ""}`
    .toLowerCase()
    .includes(term.toLowerCase());

function ConnectGithub() {
  const connect = useMutation({
    mutationFn: beginGithubConnection,
    meta: INLINE_ERRORS,
  });
  return (
    <div className="grid justify-items-start gap-2 p-3">
      <p className="font-medium text-ink-muted text-xs">No GitHub connection</p>
      <p className="text-ink-body text-label">
        {connect.isError
          ? "Couldn’t connect GitHub. Try again."
          : "Connect GitHub to link a branch or PR."}
      </p>
      <Button
        disabled={connect.isPending}
        onClick={() => connect.mutate()}
        size="mail"
        variant="line"
      >
        Connect GitHub
      </Button>
    </div>
  );
}

export function GithubPicker({
  children,
  onClear,
  onPick,
}: {
  readonly children: ReactElement;
  readonly onClear?: () => void;
  readonly onPick: (link: GithubLink) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const connection = useQuery({
    ...githubConnectionQuery,
    enabled: open && desktop === null,
  });
  const needsConnection =
    connection.data?.configured === true && connection.data.installations === 0;
  const candidates = useQuery({
    ...githubCandidatesQuery,
    enabled: open && !needsConnection,
  });
  const term = search.trim();
  const pasted = pastedGithubLink(term);
  const shown = (candidates.data ?? [])
    .filter((candidate) => matches(candidate, term))
    .slice(0, SHOWN);
  const choose = (run: () => void) => {
    run();
    setSearch("");
    setOpen(false);
  };
  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setSearch("");
        }
      }}
      open={open}
    >
      <PopoverTrigger render={children} />
      <PopoverContent
        align="start"
        aria-label="Branch or PR"
        className="w-80 p-0"
        data-design="github-picker"
        sideOffset={4}
      >
        {needsConnection ? (
          <ConnectGithub />
        ) : (
          <Command shouldFilter={false}>
            <CommandInput
              aria-label="Search or paste a GitHub link"
              onValueChange={setSearch}
              placeholder="Search or paste a GitHub link"
              value={search}
            />
            <CommandList>
              {pasted === null ? null : (
                <CommandItem
                  onSelect={() => choose(() => onPick(pasted))}
                  value={pasted.url}
                >
                  <LinkIcon />
                  <span className="min-w-0 flex-1 truncate">
                    Link {pasted.label}
                  </span>
                </CommandItem>
              )}
              {GROUPS.map(({ heading, Icon, kind }) => {
                const group = shown.filter((entry) => entry.kind === kind);
                return group.length === 0 ? null : (
                  <CommandGroup heading={heading} key={kind}>
                    {group.map((candidate) => (
                      <CommandItem
                        key={candidate.url}
                        onSelect={() =>
                          choose(() => onPick(candidateLink(candidate)))
                        }
                        value={candidate.url}
                      >
                        <Icon />
                        <span className="min-w-0 flex-1 truncate">
                          {candidate.title}
                        </span>
                        <span className="max-w-32 shrink-0 truncate text-ink-muted text-xs">
                          {candidate.number === null
                            ? candidate.repository
                            : `#${candidate.number}`}
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                );
              })}
              {pasted === null && shown.length === 0 ? (
                <p className={STATUS} role="status">
                  {candidates.isPending && "Loading GitHub…"}
                  {candidates.isError && "Couldn’t load GitHub. Paste a link."}
                  {candidates.isSuccess && "No matches. Paste a link."}
                </p>
              ) : null}
              {onClear === undefined ? null : (
                <CommandItem onSelect={() => choose(onClear)} value="clear">
                  Remove link
                </CommandItem>
              )}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
