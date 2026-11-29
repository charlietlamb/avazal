# Agents on your own subscription

Status: superseded on 2026-11-29 by [cloud-sessions.md](cloud-sessions.md). Nothing from this plan was built.

Where each part now lives:

| This plan | Now |
| --- | --- |
| What the vendors allow | cloud-sessions, "What each vendor allows" |
| Device credential (`kind`, nullable `secret`, `device_id`) | cloud-sessions, `Access.Device` and "Storage" |
| `DeviceClient`, `DevicesApi`, `agent_devices`, `agent_device_commands` (D1) | cloud-sessions, "This Mac" and phase C5 |
| `laneOf` | cloud-sessions, `ROUTES` and `routeOf` |
| Local runner spawning `claude -p` and `codex app-server` in a worktree (D2, D3) | Dropped for coding runs. The Mac starts the vendor's cloud session with `claude --cloud` and `codex cloud exec` instead, so it keeps running while the Mac sleeps. Ambient's local runs keep their own `SPAWN` table (ambient-backend PR 6) on the same device |
| Connect dialog, This Mac settings, picker badges (D4) | cloud-sessions, "Designs" and phase C6 |
| Owner-only triggers on a device (D5) | cloud-sessions, `PERSONAL_ONLY` in `Connections.resolve` |
