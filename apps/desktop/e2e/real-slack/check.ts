import { checkSlackState, readSlackState } from "./slack-state";

const names = process.argv.slice(2);
let failed = false;
for (const name of names.length > 0 ? names : ["SLACK_PARITY_STATE"]) {
  const state = readSlackState(name);
  const result = await checkSlackState(state);
  if (result.ok) {
    process.stdout.write(
      `${name}: valid as ${result.user} on ${result.team} (captured ${state.capturedAt})\n`
    );
  } else {
    failed = true;
    process.stdout.write(
      `${name}: expired (${result.reason}); recapture with bun apps/desktop/e2e/real-slack/capture.ts\n`
    );
  }
}
process.exit(failed ? 1 : 0);
