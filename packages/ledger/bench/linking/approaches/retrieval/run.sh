#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../../../.."
case "${1:-}" in
  shortlist|rerank|judge) arm="$1"; shift ;;
  *) printf 'Usage: bash run.sh {shortlist|rerank|judge} [--dry]\n' >&2; exit 2 ;;
esac

head="$(git rev-parse HEAD)"
RETRIEVAL_HEAD="$head" RETRIEVAL_ARM="$arm" bun -e '
import { arenaTier } from "./bench/linking/arena/tiers";
import { scoreArena } from "./bench/linking/arena/score";
import { runDev } from "./bench/linking/approaches/retrieval/run-dev";
import { runRerank } from "./bench/linking/approaches/retrieval/run-rerank";
import { runJudge } from "./bench/linking/approaches/retrieval/run-judge";
const arena = arenaTier("L1", "dev");
const result = await (process.env.RETRIEVAL_ARM === "shortlist"
  ? runDev(arena)
  : process.env.RETRIEVAL_ARM === "rerank"
    ? runRerank(arena)
    : runJudge(arena, scoreArena));
process.stdout.write(JSON.stringify(result, null, 2) + "\n");
' -- "$@"
