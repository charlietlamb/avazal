export interface DashboardPage {
  readonly content?: string;
  readonly path: string;
  readonly title: string;
}

export const SETTINGS_GENERAL = {
  path: "/settings/general",
  title: "General",
  content: 'input[aria-label="Workspace name"]',
} as const;

export const DASHBOARD_PAGES: readonly DashboardPage[] = [
  { path: "/", title: "Log" },
  { path: "/inbox", title: "Inbox" },
  { path: "/chains", title: "Chains" },
  { path: "/people", title: "People" },
  { path: "/triggers", title: "Triggers" },
  { path: "/sources", title: "Sources" },
  SETTINGS_GENERAL,
  {
    path: "/settings/profile",
    title: "Profile",
    content: 'input[aria-label="Name"]',
  },
  { path: "/settings/sessions", title: "Sessions" },
  {
    path: "/settings/members",
    title: "Members",
    content: 'input[placeholder="Search members"]',
  },
  { path: "/settings/people", title: "People" },
  { path: "/settings/api-keys", title: "API keys" },
  { path: "/settings/data", title: "Data" },
];
