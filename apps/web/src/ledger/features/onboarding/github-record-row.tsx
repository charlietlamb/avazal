import type { GitHubRepo } from "@/ledger/api/contract/github";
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
const TITLE = "GitHub repositories";

export function GitHubRecordRow({
  repos,
  waiting = false,
}: {
  readonly repos?: readonly GitHubRepo[];
  readonly waiting?: boolean;
}) {
  if (waiting) {
    return (
      <RecordRow kind="github" title={TITLE}>
        <WaitingPill>{APPROVAL_WAIT}</WaitingPill>
      </RecordRow>
    );
  }
  if (repos === undefined) {
    return <RecordRow kind="github" loading title={TITLE} />;
  }
  return (
    <RecordRow kind="github" meta={String(repos.length)} title={TITLE}>
      {repos.slice(0, SHOWN).map((repo) => (
        <RecordChip key={repo.id}>
          <span className="font-mono">{repo.name}</span>
        </RecordChip>
      ))}
      <MoreCount count={repos.length - SHOWN} />
    </RecordRow>
  );
}
