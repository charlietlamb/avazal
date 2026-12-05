import { useQuery } from "@tanstack/react-query";
import { type LinkProps, useNavigate } from "@tanstack/react-router";
import { use } from "react";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { avazalGlyph } from "@/ledger/components/icon/glyphs/auth-glyphs";
import {
  chainsGlyph,
  profileGlyph,
  settingsGlyph,
  signOutGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { AccountContext } from "@/ledger/components/shell/account-context";
import {
  BOARDS,
  WORKSPACE_SETTINGS,
} from "@/ledger/components/shell/dashboard-pages";
import { boardAvailable } from "@/ledger/lib/pending-boards";
import { chainsOptions } from "@/ledger/queries/chain-queries";

export interface DashboardCommand {
  readonly glyph: Glyph;
  readonly hint?: string;
  readonly key: string;
  readonly label: string;
  readonly run: () => unknown;
}

interface DashboardCommandGroup {
  readonly heading: string;
  readonly items: readonly DashboardCommand[];
}

interface DashboardPage {
  readonly glyph: Glyph;
  readonly label: string;
  readonly to: NonNullable<LinkProps["to"]>;
}

const available = (pages: readonly DashboardPage[]) =>
  pages.filter((page) => boardAvailable(page.to));

export function useDashboardCommands(searching: boolean) {
  const navigate = useNavigate();
  const signOut = use(AccountContext)?.signOut ?? null;
  const { data: chains } = useQuery({
    ...chainsOptions(),
    enabled: searching,
  });
  const page = (target: DashboardPage, hint?: string): DashboardCommand => ({
    glyph: target.glyph,
    hint,
    key: `page:${target.to}`,
    label: target.label,
    run: () => navigate({ to: target.to }),
  });
  const groups: DashboardCommandGroup[] = [
    {
      heading: "Go to",
      items: [
        ...available(BOARDS).map((board) => page(board)),
        page({ glyph: avazalGlyph, label: "Workspace", to: "/w" }),
        page({ glyph: settingsGlyph, label: "Settings", to: "/settings" }),
      ],
    },
    {
      heading: "Actions",
      items: [
        page({
          glyph: profileGlyph,
          label: "Profile",
          to: "/settings/profile",
        }),
        ...(signOut === null
          ? []
          : [
              {
                glyph: signOutGlyph,
                key: "sign-out",
                label: "Sign out",
                run: signOut,
              },
            ]),
      ],
    },
  ];
  if (!searching) {
    return groups;
  }
  return [
    ...groups,
    {
      heading: "Settings",
      items: available(WORKSPACE_SETTINGS).map((setting) =>
        page(setting, "Settings")
      ),
    },
    {
      heading: "Chains",
      items: (chains?.items ?? []).map((chain) => ({
        glyph: chainsGlyph,
        hint: chain.key,
        key: `chain:${chain.id}`,
        label: chain.title,
        run: () =>
          navigate({ to: "/chains/$chainId", params: { chainId: chain.id } }),
      })),
    },
  ];
}
