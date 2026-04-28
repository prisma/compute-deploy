#!/usr/bin/env bash
set -euo pipefail

if [ -n "${INPUT_ENVIRONMENT}" ]; then
  ENVIRONMENT="${INPUT_ENVIRONMENT}"
elif [ "${INPUT_REF}" = "main" ] || [ "${INPUT_REF}" = "master" ]; then
  ENVIRONMENT="production"
else
  ENVIRONMENT="preview"
fi

http_code=$(
  curl --silent --write-out "%{http_code}" --output "${RUNNER_TEMP}/gh-deploy-response.json" \
    --request POST \
    --header "Authorization: Bearer ${GITHUB_TOKEN}" \
    --header "Accept: application/vnd.github+json" \
    --header "X-GitHub-Api-Version: 2022-11-28" \
    --data "$(jq --null-input --compact-output \
      --arg ref "${INPUT_REF}" \
      --arg env "${ENVIRONMENT}" \
      '{"ref":$ref,"environment":$env,"auto_merge":false,"required_contexts":[]}')" \
    "https://api.github.com/repos/${GITHUB_REPOSITORY}/deployments"
)

echo "environment=${ENVIRONMENT}" >> "$GITHUB_OUTPUT"

if [ "${http_code}" = "201" ]; then
  DEPLOYMENT_ID=$(jq --raw-output '.id' "$RUNNER_TEMP/gh-deploy-response.json")
  echo "deployment-id=${DEPLOYMENT_ID}" >> "$GITHUB_OUTPUT"

  http_code=$(
    curl --silent --write-out "%{http_code}" --output "${RUNNER_TEMP}/gh-deploy-in-progress-status.json" \
      --request POST \
      --header "Authorization: Bearer ${GITHUB_TOKEN}" \
      --header "Accept: application/vnd.github+json" \
      --header "X-GitHub-Api-Version: 2022-11-28" \
      --data '{"state":"in_progress"}' \
      "https://api.github.com/repos/${GITHUB_REPOSITORY}/deployments/${DEPLOYMENT_ID}/statuses"
  )

  if [ "${http_code}" -ge 200 ] && [ "${http_code}" -lt 300 ]; then
    echo "✓ GitHub Deployment created (environment: ${ENVIRONMENT})"
  else
    echo "::error::Failed to set GitHub deployment ${DEPLOYMENT_ID} to in_progress (HTTP ${http_code}, environment: ${ENVIRONMENT})"
    cat "${RUNNER_TEMP}/gh-deploy-in-progress-status.json" >&2
    exit 1
  fi
else
  if [ "${INPUT_GITHUB_DEPLOYMENT}" = "true" ]; then
    echo "::error::Failed to create GitHub Deployment (HTTP ${http_code})"
    cat "${RUNNER_TEMP}/gh-deploy-response.json" >&2
    exit 1
  else
    echo "::notice::GitHub Deployment tracking skipped (HTTP ${http_code}). Add 'permissions: deployments: write' to your workflow to enable it."
  fi
fi
