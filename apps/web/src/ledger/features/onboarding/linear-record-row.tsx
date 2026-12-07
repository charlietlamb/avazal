import type { LinearTeam } from "@/ledger/api/contract/linear";
import { RecordChip } from "@/ledger/features/onboarding/record-chip";
import { RecordRow } from "@/ledger/features/onboarding/record-row";

export function LinearRecordRow({
  teams,
}: {
  readonly teams?: readonly LinearTeam[];
}) {
  if (teams === undefined) {
    return <RecordRow kind="linear" loading />;
  }
  return (
    <RecordRow kind="linear" meta={`All ${teams.length}`}>
      {teams.map((team) => (
        <RecordChip key={team.id}>
          <span className="font-mono text-ink-faint">{team.key}</span>
          {team.name}
        </RecordChip>
      ))}
    </RecordRow>
  );
}
