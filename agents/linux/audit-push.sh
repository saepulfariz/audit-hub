#!/usr/bin/env bash
set -euo pipefail

PROJECTS_FILE="${1:-/etc/auditpulse/projects.json}"
HUB_URL="${AUDIT_HUB_URL:-}"
TOKEN="${AUDIT_AGENT_TOKEN:-}"
HOST_NAME="${AUDIT_HOST_NAME:-$(hostname -s)}"

export COMPOSER_ALLOW_SUPERUSER="${COMPOSER_ALLOW_SUPERUSER:-1}"
export HOME="${HOME:-/root}"

if [[ -z "$HUB_URL" || -z "$TOKEN" ]]; then
  echo "AUDIT_HUB_URL and AUDIT_AGENT_TOKEN are required" >&2
  exit 1
fi

if [[ ! -f "$PROJECTS_FILE" ]]; then
  echo "Projects file not found: $PROJECTS_FILE" >&2
  exit 1
fi

for bin in jq curl; do
  if ! command -v "$bin" >/dev/null 2>&1; then
    echo "Missing required dependency: $bin" >&2
    exit 1
  fi
done

normalize_vulns() {
  local eco="$1"
  local raw_json="$2"

  if [[ -z "$raw_json" ]] || ! printf '%s' "$raw_json" | jq -e . >/dev/null 2>&1; then
    echo "[]"
    return
  fi

  case "$eco" in
    composer)
      printf '%s' "$raw_json" | jq -c '
        [
          (.advisories // {})
          | if type == "object" then to_entries[] else empty end
          | . as $pkg
          | (($pkg.value // []) | if type == "array" then .[] else empty end) as $adv
          | {
              package_name: $pkg.key,
              severity: (($adv.severity // "unknown") | tostring | ascii_downcase),
              advisory_id: ($adv.advisoryId // $adv.ghsa // null),
              cve: ($adv.cve // null),
              title: ($adv.title // "Composer advisory")
            }
        ]
      '
      ;;
    npm)
      printf '%s' "$raw_json" | jq -c '
        [
          (.vulnerabilities // {})
          | if type == "object" then to_entries[] else empty end
          | . as $entry
          | (($entry.value.via // []) | if type == "array" then . else [] end) as $via
          | (($via | map(select(type == "object")) | first) // {}) as $adv
          | {
              package_name: $entry.key,
              severity: (($entry.value.severity // "unknown") | tostring | ascii_downcase),
              advisory_id: (if ($adv.source? != null) then ($adv.source | tostring) else null end),
              cve: (
                if (($adv.cve? // []) | type == "array" and length > 0) then ($adv.cve | join(", "))
                elif (($adv.cve? // null) | type == "string" and length > 0) then $adv.cve
                else null
                end
              ),
              title: ($adv.title // "npm vulnerability")
            }
        ]
      '
      ;;
    pip)
      printf '%s' "$raw_json" | jq -c '
        [
          (if type == "object" then (.dependencies // []) else . end)
          | if type == "array" then .[] else empty end
          | . as $dep
          | (($dep.vulns // []) | if type == "array" then .[] else empty end) as $v
          | {
              package_name: ($dep.name // "unknown"),
              severity: "unknown",
              advisory_id: ($v.id // null),
              cve: ((($v.aliases // []) | if type == "array" then . else [] end) | map(select(type == "string" and startswith("CVE-"))) | first // null),
              title: ((($v.description // "pip-audit advisory") | tostring) | .[0:200])
            }
        ]
      '
      ;;
    *)
      echo "[]"
      ;;
  esac
}

RESP_FILE=$(mktemp)
ERR_FILE=$(mktemp)
trap 'rm -f "$RESP_FILE" "$ERR_FILE"' EXIT

count=$(jq 'length' "$PROJECTS_FILE")
i=0

while [[ "$i" -lt "$count" ]]; do
  name=$(jq -r ".[$i].name" "$PROJECTS_FILE")
  path=$(jq -r ".[$i].path" "$PROJECTS_FILE")
  eco=$(jq -r ".[$i].ecosystem | ascii_downcase" "$PROJECTS_FILE")
  scanned_at=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  raw_out=""
  exit_code=0
  status="clean"
  : > "$ERR_FILE"

  if [[ ! -d "$path" ]]; then
    status="failed"
    exit_code=1
    vulns_json="[]"
    echo "Directory not found: $path" > "$ERR_FILE"
  else
    set +e
    case "$eco" in
      composer) raw_out=$(cd "$path" && composer audit --format=json --no-interaction 2>"$ERR_FILE"); exit_code=$? ;;
      npm)      raw_out=$(cd "$path" && npm audit --json 2>"$ERR_FILE"); exit_code=$? ;;
      pip)      raw_out=$(cd "$path" && pip-audit -f json 2>"$ERR_FILE"); exit_code=$? ;;
      *)        raw_out=""; exit_code=1; echo "Unsupported ecosystem: $eco" > "$ERR_FILE" ;;
    esac
    set -e

    vulns_json=$(normalize_vulns "$eco" "$raw_out")
    findings_count=$(printf '%s' "$vulns_json" | jq 'length')

    if [[ "$findings_count" -gt 0 ]]; then
      status="vulnerable"
    elif printf '%s' "$raw_out" | jq -e . >/dev/null 2>&1; then
      status="clean"
    else
      status="failed"
    fi
  fi

  payload=$(jq -n \
    --arg host_name "$HOST_NAME" \
    --arg proj_name "$name" \
    --arg proj_path "$path" \
    --arg eco "$eco" \
    --arg status "$status" \
    --arg scanned_at "$scanned_at" \
    --argjson exit_code "$exit_code" \
    --argjson vulns "$vulns_json" \
    '{
      host: { name: $host_name, os: "linux" },
      project: { name: $proj_name, path: $proj_path, ecosystem: $eco },
      status: $status,
      scanned_at: $scanned_at,
      raw_exit_code: $exit_code,
      vulnerabilities: $vulns
    }')

  http_code=$(curl -sS -o "$RESP_FILE" -w "%{http_code}" \
    -X POST "$HUB_URL" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    --data-binary "$payload" || echo "000")

  ts() {
    date +"%Y-%m-%dT%H:%M:%S%z"
  }

  if [[ "$http_code" -ge 200 && "$http_code" -lt 300 ]]; then
    echo "[$(ts)] [$HOST_NAME/$name] HTTP $http_code status=$status findings=$findings_count"
    if [[ "$status" == "failed" && -s "$ERR_FILE" ]]; then
      echo "[$(ts)] [$HOST_NAME/$name] exit=$exit_code stderr=$(tr '\n' ' ' < "$ERR_FILE" | sed 's/[[:space:]]\+/ /g')" >&2
    fi
  else
    echo "[$(ts)] [$HOST_NAME/$name] HTTP $http_code body=$(cat "$RESP_FILE" 2>/dev/null || true)" >&2
  fi

  
  i=$((i + 1))
done