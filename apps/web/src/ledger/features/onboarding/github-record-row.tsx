import type { Target } from "@/ledger/api/contract/source";
import { ManageOnGitHub } from "@/ledger/features/onboarding/manage-on-github";
import {
  MoreCount,
  RecordChip,
} from "@/ledger/features/onboarding/record-chip";
import { RecordRow } from "@/ledger/features/onboarding/record-row";
import {
  APPROVAL_WAIT,
  WaitingPill,
} from "@/ledger/features/onboarding/waiting-pill";

const SHOWN = 3;

export function GitHubRecordRow({
  sourceId,
  repos,
  waiting = false,
}: {
  readonly repos?: readonly Target[];
  readonly sourceId?: string;
  readonly waiting?: boolean;
}) {
  if (waiting) {
    return (
      <RecordRow kind="github">
        <WaitingPill>{APPROVAL_WAIT}</WaitingPill>
      </RecordRow>
    );
  }
  if (repos === undefined) {
    return <RecordRow kind="github" loading />;
  }
  return (
    <RecordRow kind="github" meta={String(repos.length)}>
      {repos.slice(0, SHOWN).map((repo) => (
        <RecordChip key={repo.id}>
          <span className="font-mono">{repo.name}</span>
        </RecordChip>
      ))}
      <MoreCount count={repos.length - SHOWN} />
      {sourceId === undefined ? null : <ManageOnGitHub sourceId={sourceId} />}
    </RecordRow>
  );
}
