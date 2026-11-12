# shellcheck shell=bash
# Spans for shell scripts, written as Chrome trace events (open in ui.perfetto.dev).

trace_now() {
  if [[ -n "${EPOCHREALTIME:-}" ]]; then
    printf '%s' "${EPOCHREALTIME/[.,]/}"
  else
    perl -MTime::HiRes=time -e 'printf "%d", time * 1e6'
  fi
}

span() {
  local name=$1 start status=0
  shift
  start=$(trace_now)
  "$@" || status=$?
  if [[ -n "${AVAZAL_TRACE_EVENTS:-}" ]]; then
    printf '{"name":"%s","ph":"X","pid":1,"tid":%s,"ts":%s,"dur":%s,"args":{"exit":%s}}\n' \
      "${name//\"/\\\"}" "${AVAZAL_TRACE_LANE:-1}" "$start" "$(($(trace_now) - start))" "$status" >>"$AVAZAL_TRACE_EVENTS"
  fi
  return "$status"
}

trace_begin() {
  if [[ -n "${AVAZAL_TRACE_EVENTS:-}" ]]; then
    return
  fi
  mkdir -p "$1"
  AVAZAL_TRACE="${AVAZAL_TRACE:-$1/$(date +%Y%m%d-%H%M%S).json}"
  AVAZAL_TRACE_EVENTS="$AVAZAL_TRACE.events"
  : >"$AVAZAL_TRACE_EVENTS"
  export AVAZAL_TRACE AVAZAL_TRACE_EVENTS
  trace_origin=$(trace_now)
}

trace_end() {
  if [[ -z "${trace_origin:-}" ]]; then
    return
  fi
  local total=$(($(trace_now) - trace_origin))
  {
    printf '{"traceEvents":['
    paste -sd, "$AVAZAL_TRACE_EVENTS"
    printf '],"displayTimeUnit":"ms"}\n'
  } >"$AVAZAL_TRACE"
  awk -v origin="$trace_origin" -v total="$total" '
    match($0, /"name":"[^"]*"/) { name = substr($0, RSTART + 8, RLENGTH - 9) }
    match($0, /"ts":[0-9]+/) { ts = substr($0, RSTART + 5, RLENGTH - 5) }
    match($0, /"dur":[0-9]+/) { dur = substr($0, RSTART + 6, RLENGTH - 6) }
    name != "total" { printf "  %6.1fs  +%5.1fs  %s\n", dur / 1e6, (ts - origin) / 1e6, name }
    END { printf "  %6.1fs          total\n", total / 1e6 }
  ' "$AVAZAL_TRACE_EVENTS" >&2
  rm -f "$AVAZAL_TRACE_EVENTS"
  echo "Trace: $AVAZAL_TRACE" >&2
}
