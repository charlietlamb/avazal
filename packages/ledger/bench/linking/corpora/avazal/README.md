# avazal corpus

Labelled work-item corpus built from the GitHub history of `charlietlamb/avazal` (our own repo, no customer data). PR cross-references, "Stacked on #N" and "Follow-up to #N" phrases are the labels; the linker never authored them.

## Refresh

`pull-requests.graphql` and `issues.graphql` hold the queries. Run the pull request page query once per 50 PRs, passing the previous page's `endCursor` as `cursor` (omit it for the first page), and save each response as `p<n>.json`. Save the issue response as `issues.json`, all in one directory (`/tmp/avz-raw` below).

```sh
gh api graphql -f query="$(cat pull-requests.graphql)" -f cursor="$CURSOR" > /tmp/avz-raw/p1.json
gh api graphql -f query="$(cat issues.graphql)" > /tmp/avz-raw/issues.json
bun build-snapshot.ts /tmp/avz-raw snapshot.json.gz
```

`build-snapshot.ts` trims bodies to 2,500 characters and commit messages to 300, redacts secrets and non-noreply emails, and prints the redaction count. Pages above 50 PRs return HTTP 502.

## Build and test

```sh
bun test bench/linking/corpora/avazal
```

`avazalCorpus()` returns the corpus. `avazalCorpus({ threadReplies: true })` appends each source's commit messages as thread replies.

## How labels work

A source is a PR that explicitly references an earlier PR (`#N`, `.../pull/N`, a GitHub cross-reference event). The source becomes a Slack message with every reference to its targets stripped, and its own PR and commit events are removed. Each source plus its targets and their commits is one work item; every other PR or issue is a singleton. Dev is the earlier half of sources by time, test the later half.
