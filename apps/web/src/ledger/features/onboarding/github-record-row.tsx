import type { GitHubRepo } from "@/ledger/api/contract/github";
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
  installationId,
  repos,
  waiting = false,
}: {
  readonly installationId?: string;
  readonly repos?: readonly GitHubRepo[];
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
      {installationId === undefined ? null : (
        <ManageOnGitHub installationId={installationId} />
      )}
    </RecordRow>
  );
}
