#!/usr/bin/env bash

wait_for() {
  local description="$1" check="$2" limit="${3:-120}"
  for _ in $(seq 1 $((limit * 4))); do
    if eval "$check"; then return 0; fi
    sleep 0.25
  done
  echo "timed out waiting for $description" >&2
  exit 1
}

ports_free() {
  local port
  for port in "$@"; do
    if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
      echo "port $port is already in use" >&2
      exit 1
    fi
  done
}

stop_pids() {
  local pid
  for pid in "$@"; do
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill -TERM "$pid" 2>/dev/null || true
  done
  local alive
  for _ in $(seq 1 20); do
    alive=0
    for pid in "$@"; do
      if kill -0 "$pid" 2>/dev/null; then alive=1; fi
    done
    if [ "$alive" -eq 0 ]; then return 0; fi
    sleep 0.1
  done
  for pid in "$@"; do
    pkill -KILL -P "$pid" 2>/dev/null || true
    kill -KILL "$pid" 2>/dev/null || true
  done
}

tail_logs() {
  local dir="$1" lines="$2" log
  shift 2
  for log in "$@"; do
    echo "--- $log.log" >&2
    tail -"$lines" "$dir/$log.log" >&2 2>/dev/null || true
  done
}
