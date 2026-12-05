import { Button } from "@/ledger/components/controls/button";
import { githubGlyph } from "@/ledger/components/icon/glyphs/source-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { useGitHubSetupContext } from "@/ledger/features/sources/github-setup-context";

export function ConnectGitHubButton() {
  const { state, actions } = useGitHubSetupContext();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {state.failed ? (
        <p className="text-ink-muted text-xs/4" role="alert">
          Couldn’t start GitHub setup. Try again.
        </p>
      ) : null}
      <Button
        aria-busy={state.pending}
        disabled={state.pending}
        onClick={actions.start}
        variant="primary"
      >
        <Icon className="[&_path]:fill-current" glyph={githubGlyph} size={14} />
        Connect GitHub
      </Button>
    </div>
  );
}
