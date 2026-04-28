#!/usr/bin/env bash
set -euo pipefail

if [ "${DEPLOY_OUTCOME}" = "success" ]; then
  STATE="success"
else
  STATE="failure"
  DEPLOY_URL=""
fi

DATA=$(jq --null-input --compact-output \
  --arg state "$STATE" \
  --arg url "${DEPLOY_URL:-}" \
  '{state:$state,auto_inactive:true} + (if $url != "" then {environment_url:$url} else {} end)')

http_code=$(
  curl --silent --write-out "%{http_code}" --output "${RUNNER_TEMP}/gh-deploy-update-status.json" \
    --request POST \
    --header "Authorization: Bearer ${GITHUB_TOKEN}" \
    --header "Accept: application/vnd.github+json" \
    --header "X-GitHub-Api-Version: 2022-11-28" \
    --data "$DATA" \
    "https://api.github.com/repos/${GITHUB_REPOSITORY}/deployments/${DEPLOYMENT_ID}/statuses"
)

if [ "${http_code}" -ge 200 ] && [ "${http_code}" -lt 300 ]; then
  echo "✓ GitHub Deployment marked as ${STATE}"
else
  echo "::error::Failed to mark GitHub deployment ${DEPLOYMENT_ID} as ${STATE} (HTTP ${http_code})"
  cat "${RUNNER_TEMP}/gh-deploy-update-status.json" >&2
  exit 1
fi
