import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  DRAFT_SETTINGS_STATES,
  type DraftSettingsFixture,
} from "@/components/dev/dev-states";
import {
  fixtureDraftSettingsActions,
  initialDraftSettings,
} from "@/components/dev/draft-settings-fixtures";
import { fixtureQuery } from "@/components/dev/fixture-query";
import { SettingsPreviewFrame } from "@/components/dev/settings-preview-frame";
import { DraftSettings } from "@/components/drafts/draft-settings";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function DraftSettingsPreview({
  state,
}: {
  readonly state: DraftSettingsFixture;
}) {
  const [settings, setSettings] = useState(() => initialDraftSettings(state));
  return (
    <>
      <SettingsPreviewFrame>
        <DraftSettings
          actions={fixtureDraftSettingsActions(state, settings, setSettings)}
          state={fixtureQuery(state, settings)}
        />
      </SettingsPreviewFrame>
      <nav
        aria-label="Preview states"
        className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-1 overflow-x-auto rounded-lg bg-raised p-1 shadow-menu"
      >
        {DRAFT_SETTINGS_STATES.map((option) => (
          <Link
            aria-current={option === state ? "page" : undefined}
            className="shrink-0 rounded-md px-2 py-1 text-ink-muted text-xs hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink"
            key={option}
            search={{ state: option }}
            to="/dev/drafts"
          >
            {option}
          </Link>
        ))}
        <ThemeToggle />
      </nav>
    </>
  );
}
