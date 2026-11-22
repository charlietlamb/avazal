import type { GithubCandidate } from "@avazal/schema/tasks/work";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { MENU_HINT, MENU_NOTE } from "@avazal/ui/lib/popup";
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

const GROUPS = [
  { kind: "pull", heading: "Open pull requests", Icon: GitPullRequestIcon },
  { kind: "branch", heading: "Branches", Icon: GitBranchIcon },
] as const;

const matches = (candidate: GithubCandidate, term: string) =>
  `${candidate.repository} ${candidate.title} ${candidate.number ?? ""}`
    .toLowerCase()
    .includes(term.toLowerCase());

const statusOf = (pending: boolean, failed: boolean) => {
  if (pending) {
    return "Loading GitHub…";
  }
  return failed
    ? "Couldn’t load GitHub. Paste a link."
    : "No matches. Paste a link.";
};

function ConnectGithub() {
  const connect = useMutation({
    mutationFn: beginGithubConnection,
    meta: INLINE_ERRORS,
  });
  return (
    <div className="grid justify-items-start gap-2 p-2">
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
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setSearch("");
        }
      }}
      open={open}
    >
      <DropdownMenuTrigger render={children} />
      <DropdownMenuContent
        aria-label="Branch or PR"
        className="w-80"
        data-design="github-picker"
      >
        {needsConnection ? (
          <ConnectGithub />
        ) : (
          <>
            <PickerSearch
              label="Search or paste a GitHub link"
              onChange={setSearch}
              value={search}
            />
            {pasted === null ? null : (
              <DropdownMenuItem onClick={() => onPick(pasted)}>
                <LinkIcon />
                <span className="min-w-0 flex-1 truncate">
                  Link {pasted.label}
                </span>
              </DropdownMenuItem>
            )}
            {GROUPS.map(({ heading, Icon, kind }) => {
              const group = shown.filter((entry) => entry.kind === kind);
              return group.length === 0 ? null : (
                <DropdownMenuGroup key={kind}>
                  <DropdownMenuLabel>{heading}</DropdownMenuLabel>
                  {group.map((candidate) => (
                    <DropdownMenuItem
                      key={candidate.url}
                      onClick={() => onPick(candidateLink(candidate))}
                    >
                      <Icon />
                      <span className="min-w-0 flex-1 truncate">
                        {candidate.title}
                      </span>
                      <span className={`${MENU_HINT} max-w-32`}>
                        {candidate.number === null
                          ? candidate.repository
                          : `#${candidate.number}`}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              );
            })}
            {pasted === null && shown.length === 0 ? (
              <p className={MENU_NOTE} role="status">
                {statusOf(candidates.isPending, candidates.isError)}
              </p>
            ) : null}
            {onClear === undefined ? null : (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onClear}>
                  Remove link
                </DropdownMenuItem>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
