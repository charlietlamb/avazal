# MCP tools

Status: proposal, not built. The REST API stays the 72 operations in [`public-api-model.md`](public-api-model.md). This doc changes only what an MCP client sees.

## Where we are

Measured from `publicOperations()` on `main` at #1053, using the fields `tools/list` sends (`name`, `title`, `description`, `inputSchema`, `outputSchema`). Tokens are estimated at 4 bytes a token; the eval harness below will replace that estimate with real `count_tokens` numbers.

| | Tools | `tools/list` bytes | ≈ tokens | Without output schemas | Largest tool |
| --- | --- | --- | --- | --- | --- |
| Before #1053 | 183 | — | — | — | 40,697 (`messages_threads`) |
| `main` today | 72 | 366,790 | ≈ 92,000 | 131,589 (≈ 33,000) | 37,902 (`conversations_get`); input only 10,117 (`tasks_update`) |
| Target | **17** | **≤ 40,000** | **≤ 10,000** | n/a, no output schemas | **≤ 5,000** |

Two problems stand out. First, 72 tools is past every published threshold, which put the limit between 20 and 50. Second, output schemas make up 64% of the bytes, and `messages_delete` alone carries a 34 KB output schema. A client that loads our server spends about 46% of a 200k context before the user types anything.

## What the sources say

| Source | What it says | What we take |
| --- | --- | --- |
| Anthropic, [Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents) | Build "a few thoughtful tools" around workflows (`schedule_event`, not list + create), not a wrapper per endpoint. Namespace tools, return meaningful fields over opaque ids, offer `response_format` concise/detailed (concise used "~⅓ of the tokens"), paginate and truncate with guidance (Claude Code caps a result at 25,000 tokens), make errors actionable. Evaluate with realistic multi-step tasks, tracking accuracy, calls, tokens, runtime and errors | The tool set is shaped around workflows. `search` and `read` take `detail: concise \| full`. Every error says how to fix the input. The eval plan below follows this method |
| Anthropic, [Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool) | Selection "degrades once you exceed 30–50 available tools". Recommends tool search at "10 or more tools" or "more than 10k tokens" of definitions | ≤ 20 tools and ≤ 10k tokens, so clients never have to switch to search |
| MCP, [Client best practices](https://modelcontextprotocol.io/docs/2025-11-25/develop/clients/client-best-practices) | Hosts should switch to progressive discovery once definitions pass a threshold of "1%–5%" of the context window | 10k tokens is 5% of 200k. That is our ceiling, not a goal |
| MCP, [Tools spec](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) | `outputSchema` is optional. If it is given, `structuredContent` must conform to it, and a text block should carry the same JSON. Annotations are untrusted hints | Drop output schemas from MCP tools and return concise text (with `structuredContent` and no schema). Annotations describe the tool's riskiest action; the server-side gate stays per operation |
| AWS, [MCP tool organization](https://docs.aws.amazon.com/prescriptive-guidance/latest/mcp-strategies/mcp-tool-strategy-organization.html) | "If you have more than 50 tools in a single server, you should consider splitting it." Too many tools causes wrong selection and hallucinated sequences | Confirms 72 is too many. One server is enough once we reach 17 |
| OpenAI, [function calling guide](https://platform.openai.com/docs/guides/function-calling) (as quoted in [this summary](https://posixai.com/blog/function-calling-explained-openai-claude-gemini-tool-use)) | Fewer than 20 functions available at the start of a turn; Google suggests 10–20 | Our target is 17 |
| [Cloudflare Code Mode](https://blog.cloudflare.com/code-mode-mcp/) | The whole Cloudflare API, 2,500+ endpoints, through `search` + `execute` in about 1,000 tokens; native tools would take 1.17M | The far end of the range. Not for us yet: our callers are chat agents without a sandbox, and per-operation approval matters more than coverage. Keep it in mind if the API grows |
| [Stripe MCP](https://docs.stripe.com/mcp) | Generic `stripe_api_search` / `details` / `read` / `write`, plus a few dedicated tools for actions that need a person, such as `create_refund` | Generic read paths, and named tools where risk differs |
| [Notion MCP](https://developers.notion.com/guides/mcp/tools-search) | Tools named for what a person does: `notion-search`, `notion-fetch` (any page or database by id or URL), `notion-get-self` | `search`, `read` (any id or link) and `whoami` |
| GitHub MCP ([toolsets](https://github.com/github/github-mcp-server/blob/c38802ac/docs/server-configuration.md)), Linear MCP | GitHub: 46 default tools, ≈ 11k tokens, 91 with all toolsets ([measured](https://agenttaskatlas.com/data/mcp-tool-budget.csv)). Optional toolsets, a read-only mode, dynamic discovery. Linear: 68 tools plus a read-only endpoint ([count](https://statio.dev/blog/best-mcp-servers-software-engineering/)) | These are the counts we are trying to beat. Our key scopes already filter tools; with action-level filtering, a read-only key gets about 5 tools |
| Practitioner write-ups: [Tirth Gajjar](https://tirth.dev/blog/how-to-build-a-great-mcp-tool/), [Octri](https://octri.dev/blog/how-many-mcp-tools) | "Five to fifteen tools per server". "Count intentions, not routes". One risk level per tool, flat arguments, tight enums | Read and write stay in separate tools. `action` enums are flat, with no nested config objects |

## Proposed tools

There are 17 tools: 4 read tools and 13 write tools. A tool that writes takes an `action` enum and, after validation, resolves to exactly one REST operation. Scopes, risk, ask-first, preapproval and run gating all apply to that resolved operation, exactly as they do today.

### Read

| Tool | One line | Operations |
| --- | --- | --- |
| `whoami` | Who you are, your connected accounts and your settings | `me.get`, `accounts.list`, `settings.get` |
| `search` | Find anything: messages, emails, conversations, tasks, lists, documents, events, files, people, triggers, emoji. Supports text, `types`, `in` (a container), `who`, `state`, `after`/`before`, `cursor` and `detail` | `search.query` and every `*.list` |
| `read` | Open any id or link, optionally with its comments, links, share state or revisions | every `*.get`, `search.resolve`, `comments.list`, `links.list`, `shares.get`, `documents.revisions` |
| `inbox` | What needs you now: asks you owe, mentions and activity, run questions waiting on you. `wait: true` long-polls for prompts sent to this agent | `asks.list`, `messages.list` (activity), `inbox.next` |

`search` covers all the list operations by mapping a small shared filter set onto each one. `state` is a single enum: `unread`, `mine`, `saved`, `pinned`, `draft`, `scheduled`, `sent`, `following`, `open`, `done`. A filter that a type does not support is rejected with a message naming the filters that type does accept.

### Write

| Tool | One line | Actions → operations |
| --- | --- | --- |
| `send` | Send or draft a chat message or email: post, reply, forward or schedule, or send an existing draft | `send` → `messages.create`; `send_draft` → `messages.send` |
| `message` | Change a message you can see: edit, react, mark read, pin, save, mark done, reschedule, delete or discard a draft | `edit`/`mark`/`pin`/`save`/`done`/`reschedule` → `messages.update`; `react`/`unreact` → `reactions.*`; `delete` → `messages.delete` |
| `conversation` | Open a DM or create a channel; rename it, set its topic, join, leave, archive or change its members | `create` → `conversations.create`; others → `conversations.update` |
| `task` | Create, update, complete, assign or delete a task in Slack Lists or Linear, link work to it, or create a list | `create`/`update`/`delete` → `tasks.*`; `create_list` → `lists.create` |
| `document` | Create, edit, move, restore, delete or publish a document or canvas | `documents.create/update/delete/publish` |
| `comment` | Comment on a task or document, or reply in a canvas comment thread | `comments.create` |
| `link` | Link two objects, bookmark a URL in a conversation, or turn a public share link on or off | `links.create/update/delete`; `share` → `shares.update` |
| `upload` | Upload a file to attach to an email, or remove an upload | `files.create`, `files.delete` |
| `schedule` | Find free times, book a meeting, change an event or RSVP | `find_time` → `events.find_time`; `create` → `events.create`; `update`/`rsvp` → `events.update` |
| `settings` | Set your status, presence, do-not-disturb or profile, change Avazal settings, or pin, hide or rename a contact | `me.update`, `settings.update`, `people.update` |
| `follow_up` | Handle what you owe: reply with the drafted answer, claim, snooze or mark an ask, set a reminder, or answer a run's question | `asks.reply`, `asks.update`, `notifications.create`, `runs.answer` |
| `automation` | Describe, create, change, pause, delete or run a trigger, or start an agent on an ask | `triggers.describe/create/update/delete/run`, `runs.create` |
| `run` | For an agent inside a run: report progress, ask its person a question, or save an artifact | `runs.update`, `runs.ask`, `artifacts.create` |

`run` is listed only for run credentials, and `follow_up.answer` only for people, as with today's run and person-only rules. A key that lacks every scope behind a tool does not see that tool. A key that has only some of a tool's scopes sees only the actions it may use, with the schema pruned to match. A read-only key therefore gets `whoami`, `search`, `read` and `inbox`, and `schedule` limited to `find_time`.

`search` and `read` default to `detail: concise`: name, `id`, `url`, a snippet, and only the fields a follow-up call needs. `detail: full` returns the REST result. Every list result ends with `next_cursor` and a hint such as "narrow with `in` or `after`" whenever it was truncated.

### Old → new (72/72)

| Operation | Tool |
| --- | --- |
| `me.get` | `whoami` |
| `me.update` | `settings` (`status`, `presence`, `dnd`, `profile`) |
| `accounts.list` | `whoami` |
| `settings.get` | `whoami` (`settings: true`) |
| `settings.update` | `settings` |
| `search.query` | `search` (`query`) |
| `search.resolve` | `read` (a link) |
| `inbox.next` | `inbox` (`wait: true`) |
| `conversations.list` | `search` (`types: [conversation]`) |
| `conversations.get` | `read` |
| `conversations.create` | `conversation` (`create`) |
| `conversations.update` | `conversation` |
| `messages.list` | `search` (`types: [message]`, `in`, `state`); activity through `inbox` |
| `messages.get` | `read` |
| `messages.create` | `send` |
| `messages.update` | `message` |
| `messages.delete` | `message` (`delete`) |
| `messages.send` | `send` (`send_draft`) |
| `reactions.create` | `message` (`react`) |
| `reactions.delete` | `message` (`unreact`) |
| `emoji.list` | `search` (`types: [emoji]`) |
| `files.list` | `search` (`types: [file]`) |
| `files.get` | `read` |
| `files.create` | `upload` |
| `files.delete` | `upload` (`delete`) |
| `people.list` | `search` (`types: [person, group]`, `in`) |
| `people.get` | `read` |
| `people.update` | `settings` (`contact`) |
| `lists.list` | `search` (`types: [list]`) |
| `lists.get` | `read` |
| `lists.create` | `task` (`create_list`) |
| `tasks.list` | `search` (`types: [task]`, `in`, `state`, `who`) |
| `tasks.get` | `read` |
| `tasks.create` | `task` (`create`) |
| `tasks.update` | `task` (`update`) |
| `tasks.delete` | `task` (`delete`) |
| `comments.list` | `read` (`include: [comments]`) |
| `comments.create` | `comment` |
| `links.list` | `read` (`include: [links]`) |
| `links.create` | `link` |
| `links.update` | `link` |
| `links.delete` | `link` (`delete`) |
| `shares.get` | `read` (`include: [share]`) |
| `shares.update` | `link` (`share`) |
| `documents.list` | `search` (`types: [document]`, `in`) |
| `documents.get` | `read` |
| `documents.create` | `document` (`create`) |
| `documents.update` | `document` (`update`, `move`, `restore`) |
| `documents.delete` | `document` (`delete`) |
| `documents.revisions` | `read` (`include: [revisions]`) |
| `documents.publish` | `document` (`publish`) |
| `events.list` | `search` (`types: [event]`, `after`, `before`) |
| `events.get` | `read` |
| `events.create` | `schedule` (`create`) |
| `events.update` | `schedule` (`update`, `rsvp`) |
| `events.find_time` | `schedule` (`find_time`) |
| `notifications.create` | `follow_up` (`remind`, `notify`) |
| `triggers.list` | `search` (`types: [trigger]`) |
| `triggers.get` | `read` |
| `triggers.describe` | `automation` (`describe`) |
| `triggers.create` | `automation` (`create`) |
| `triggers.update` | `automation` (`update`, `pause`) |
| `triggers.delete` | `automation` (`delete`) |
| `triggers.run` | `automation` (`run`) |
| `runs.create` | `automation` (`start_run`) |
| `runs.update` | `run` (`report`) |
| `runs.ask` | `run` (`ask`) |
| `runs.answer` | `follow_up` (`answer`) |
| `artifacts.create` | `run` (`artifact`) |
| `asks.list` | `inbox` |
| `asks.update` | `follow_up` (`claim`, `snooze`, `mark`, `link`) |
| `asks.reply` | `follow_up` (`reply`) |

## REST and MCP

REST keeps the 72 resource operations as the single contract: OpenAPI, the CLI and the generated reference all come from `PublicApi`, as they do now. MCP tools are defined in one catalogue, `packages/schema/src/public/tools/`, with one file per tool. Each file declares:

- the tool's Effect Schema input, built from the operations' own field schemas rather than copies of them;
- for each `action`, the operation it resolves to and a pure function that maps the tool input onto that operation's input;
- for read tools, a concise projection of each result type.

The MCP server dispatches a tool call by resolving the operation, running the existing scope, risk and run gate on it, and calling it in-process exactly as `tools/call` does today. No handler logic moves. Three rules keep the catalogue honest:

1. A test fails if any of the 72 operations is not reachable from some tool action. This is the 72/72 table above, checked in code.
2. `mcp-tools.mdx` and the docs guides are generated from the catalogue, and the "names only real tools" check applies to the 17 tool names.
3. Preapproval and ask-first stay keyed by operation (`messages_create`), so the stored data from migration 0128 stays valid and no new migration is needed.

For a client that wants raw operations, such as the CLI or an advanced agent, `?tools=operations` on the MCP URL serves today's 72 tools from the same catalogue. That gives the eval an A/B switch for free. Delete the flag if the eval shows no one needs it.

## Targets

| Measure | Today | Target | How it is measured |
| --- | --- | --- | --- |
| Tool count, all scopes | 72 | ≤ 20 (proposed: 17) | `tools/list` length for an all-scopes key |
| Tool count, read-only key | 31 | ≤ 5 | Same, with `*:read` scopes |
| `tools/list` total | 366,790 bytes | ≤ 40,000 bytes | `JSON.stringify` of the response |
| ≈ tokens | ≈ 92,000 | ≤ 10,000 (5% of 200k) | `count_tokens` on the tool list, Claude Sonnet 5.5 |
| Largest single tool | 37,902 bytes | ≤ 5,000 bytes | Max over tools |
| Typical `search` result, `detail: concise` | n/a | ≤ 2,000 tokens for 20 items | Eval transcripts |

Each of these is a test in `apps/docs/scripts/reference.test.ts` next to the spec-size checks, so a regression fails `bun run test`.

## Eval

**Harness.** `apps/server/evals/`, run by `bun run eval:mcp`. It starts the hermetic e2e stack (`apps/web/e2e/stack.sh` with the Slack and Gmail fakes and seeded org), connects an MCP client with an all-scopes key, and runs each task with a plain tool loop on the Messages API. The first run uses Claude Sonnet 5.5; Claude Haiku 5.5 runs as a stress test, because small models feel tool overload first. Each task runs 3 times against `?tools=operations` (72) and 3 times against the default (17). Verifiers read the fakes' control endpoints and the database, never the transcript wording.

**Scored.** Pass rate, tool calls per task, input and output tokens (with tool definitions counted separately), tool errors, and wall time. The proposed set ships when its pass rate is at least the 72-tool set's on every model, with fewer tokens and no more calls. A task that fails only on the new set is a design bug to fix before building on it.

**Tasks.** 18 tasks, with tasks 14–18 held out as a test set and not looked at while tuning descriptions. Linear has no fake, so it is covered by unit tests only.

1. Summarise today's unread messages in #random, then reply in thread to the one question asked of me.
2. Find the invoice email from Acme and draft a reply that offers two of my free times next week.
3. Book a 30-minute meeting with Maya at the first slot we're both free on Thursday.
4. Turn the Slack message about the broken export into a task in Launch, assigned to me and due Friday, with a link back to the message.
5. Mark "Ship docs" done and comment with the pull request link.
6. React 👀 to every message in #eng that mentions me today and has no reply yet, and save each one for later.
7. Forward the latest email from billing to finance@ with a one-line note.
8. Open the "Q4 plan" canvas, add a Risks section and publish it.
9. Check what I owe; send the drafted reply to the oldest ask and snooze the rest until Monday.
10. Upload `report.pdf` and email it to Sam with a short message.
11. Create a trigger that drafts a reply to any email about invoices, then run it now.
12. Set my status to "Heads down" with do-not-disturb for two hours.
13. Find who in #design is working on onboarding and DM them a question about it.
14. Set the #launch topic to "Ships Dec 9" and bookmark the spec link in it.
15. From a pasted Slack message link, summarise the thread and its replies.
16. Move my scheduled Slack message to tomorrow at 9:00 and cancel the scheduled email to Sam.
17. Accept Thursday's design review and decline the event that clashes with it.
18. Make the "Launch notes" document public and post its link in #general.

**Cost.** 18 tasks × 2 tool sets × 3 runs × 2 models gives 216 runs. A run uses about 15 calls at most, and the 72-tool set is dominated by about 92k tokens of tool definitions on every call. Prompt caching keeps that affordable, but the harness needs an Anthropic API key in the eval environment.

## Not decided here

- Response format: concise Markdown or compact JSON text. Anthropic found the right format depends on the task, so the eval should try both on `search`.
- Whether `inbox` merges asks, activity and run questions into one ranked list or returns three short sections. Start with sections and let the eval decide.
