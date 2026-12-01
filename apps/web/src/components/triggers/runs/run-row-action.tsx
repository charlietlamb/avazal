import { Link } from "@tanstack/react-router";
import { ROW_LINK } from "@/components/triggers/trigger-card";
import { type RunEntry, STATUS_LABEL } from "@/triggers/trigger-runs";

export function RunRowAction({
  entry,
  name,
  onToggle,
  open,
}: {
  readonly entry: RunEntry;
  readonly name: string;
  readonly onToggle: () => void;
  readonly open: boolean;
}) {
  if (entry.fix !== null) {
    return (
      <button
        aria-expanded={open}
        aria-label={`${name}: ${STATUS_LABEL[entry.status]}`}
        className={ROW_LINK}
        onClick={onToggle}
        type="button"
      />
    );
  }
  if (entry.run === null) {
    return null;
  }
  return (
    <Link
      aria-label={`Open run of ${name}`}
      className={ROW_LINK}
      search={{ run: entry.run.id }}
      to="/agents"
    />
  );
}
