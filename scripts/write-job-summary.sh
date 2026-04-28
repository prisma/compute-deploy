#!/usr/bin/env bash
set -euo pipefail

if [ "${DEPLOY_OUTCOME}" = "success" ]; then
  STATUS_ICON="✅"
  STATUS_TEXT="Deployed successfully"
else
  STATUS_ICON="❌"
  STATUS_TEXT="Deployment failed"
fi

{
  echo "### ${STATUS_ICON} Prisma Compute Deployment"
  echo ""
  echo "| | |"
  echo "|---|---|"
  if [ -n "${VERSION_ID:-}" ]; then
    echo "| **Version** | \`${VERSION_ID}\` |"
  fi
  if [ -n "${SERVICE_ENDPOINT_DOMAIN:-}" ]; then
    echo "| **Service endpoint** | ${SERVICE_ENDPOINT_DOMAIN} |"
  fi
  if [ -n "${VERSION_ENDPOINT_DOMAIN:-}" ]; then
    echo "| **Version endpoint** | ${VERSION_ENDPOINT_DOMAIN} |"
  fi
  if [ -n "${ENVIRONMENT:-}" ]; then
    echo "| **Environment** | ${ENVIRONMENT} |"
  fi
  echo "| **Status** | ${STATUS_TEXT} |"
} >> "$GITHUB_STEP_SUMMARY"
