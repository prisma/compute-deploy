import { appendFileSync } from "node:fs";
import path from "node:path";
import {
  AutoBuild,
  type BuildStrategy,
  BunBuild,
  ComputeClient,
  NextjsBuild,
  PreBuilt,
} from "@prisma/compute-sdk";
import { createManagementApiClient } from "@prisma/management-api-sdk";

const token = process.env.PRISMA_API_TOKEN;
if (!token) {
  console.error("::error::PRISMA_API_TOKEN is not set");
  process.exit(1);
}

const serviceId = process.env.INPUT_COMPUTE_SERVICE_ID;
if (!serviceId) {
  console.error("::error::compute-service-id is not set");
  process.exit(1);
}

const appPath = process.env.INPUT_APP_PATH || ".";
const entrypoint = process.env.INPUT_ENTRYPOINT || undefined;
const artifactPath = process.env.INPUT_ARTIFACT_PATH || undefined;
const timeout = Number.parseInt(process.env.INPUT_TIMEOUT || "120", 10);
if (!Number.isFinite(timeout)) {
  console.error(`::error::Invalid timeout value: ${process.env.INPUT_TIMEOUT}`);
  process.exit(1);
}
const apiBaseUrl = process.env.PRISMA_MANAGEMENT_API_URL || undefined;
const buildType = process.env.INPUT_BUILD_TYPE || "auto";
const skipPromote = process.env.INPUT_SKIP_PROMOTE === "true";
const destroyOldVersion = process.env.INPUT_DESTROY_OLD_VERSION === "true";

if (skipPromote && destroyOldVersion) {
  console.error(
    "::error::destroy-old-version cannot be combined with skip-promote",
  );
  process.exit(1);
}

const envVars: Record<string, string> = {};
const envLines = (process.env.INPUT_ENV_VARS || "")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line.length > 0);

for (const line of envLines) {
  const eqIndex = line.indexOf("=");
  if (eqIndex < 1) {
    console.error(
      `::error::Invalid env-var format (expected KEY=VALUE): ${line}`,
    );
    process.exit(1);
  }
  envVars[line.slice(0, eqIndex)] = line.slice(eqIndex + 1);
}

const managementClient = createManagementApiClient({
  baseUrl: apiBaseUrl ?? "https://api.prisma.io",
  token,
});
const sdk = new ComputeClient(managementClient);

const resolvedAppPath = path.resolve(process.cwd(), artifactPath ?? appPath);

let strategy: BuildStrategy;

if (artifactPath) {
  if (buildType !== "auto") {
    console.error("::error::build-type cannot be combined with artifact-path");
    process.exit(1);
  }
  if (!entrypoint) {
    console.error(
      "::error::entrypoint must be provided when using artifact-path",
    );
    process.exit(1);
  }
  strategy = new PreBuilt({
    appPath: resolvedAppPath,
    entrypoint: entrypoint,
  });
} else {
  switch (buildType) {
    case "auto":
      strategy = new AutoBuild({
        appPath: resolvedAppPath,
        entrypoint,
      });
      break;
    case "bun":
      strategy = new BunBuild({
        appPath: resolvedAppPath,
        entrypoint,
      });
      break;
    case "nextjs":
      if (entrypoint) {
        console.error(
          "::error::entrypoint cannot be combined with build-type=nextjs",
        );
        process.exit(1);
      }
      strategy = new NextjsBuild({ appPath: resolvedAppPath });
      break;
    default:
      console.error(`::error::Unknown build-type: ${buildType}`);
      process.exit(1);
  }
}

const result = await sdk.deploy({
  strategy,
  serviceId,
  envVars,
  timeoutSeconds: timeout,
  skipPromote,
  destroyOldVersion,
  progress: {
    onBuildStart() {
      console.log("Building application...");
    },
    onBuildComplete() {
      console.log("Build complete.");
    },
    onArchiveCreating() {
      console.log("Creating deployment artifact...");
    },
    onArchiveReady(sizeBytes) {
      console.log(`Artifact ready (${Math.round(sizeBytes / 1024)} KB).`);
    },
    onVersionCreated(versionId) {
      console.log(`Created version ${versionId}.`);
    },
    onUploadStart() {
      console.log("Uploading artifact...");
    },
    onUploadComplete() {
      console.log("Artifact uploaded.");
    },
    onStartRequested() {
      console.log("Starting version...");
    },
    onStatusChange(status) {
      console.log(`Status: ${status}`);
    },
    onRunning(deploymentUrl) {
      console.log(`Running at ${deploymentUrl}`);
    },
    onPromoteStart() {
      console.log("Promoting to service endpoint...");
    },
    onPromoted(serviceEndpointDomain) {
      console.log(`Service endpoint: ${serviceEndpointDomain}`);
    },
    onPromoteFailed(error) {
      const detail = error?.message ? `: ${error.message}` : ".";
      console.log(`::error::Failed to promote service endpoint${detail}`);
    },
    onOldVersionStopping(versionId) {
      console.log(`Stopping old version ${versionId}...`);
    },
    onOldVersionStopped(versionId) {
      console.log(`Old version ${versionId} stopped.`);
    },
    onOldVersionStopFailed(versionId) {
      console.log(
        `::warning::Failed to stop old version ${versionId} (best-effort).`,
      );
    },
    onOldVersionDeleting(versionId) {
      console.log(`Deleting old version ${versionId}...`);
    },
    onOldVersionDeleted(versionId) {
      console.log(`Old version ${versionId} deleted.`);
    },
    onOldVersionDeleteFailed(versionId) {
      console.log(
        `::warning::Failed to delete old version ${versionId} (best-effort).`,
      );
    },
    onCleanupDanglingVersion(versionId) {
      console.log(`Cleaning up dangling version ${versionId}...`);
    },
    onCleanupDanglingVersionComplete(versionId) {
      console.log(`Dangling version ${versionId} cleaned up.`);
    },
    onCleanupDanglingVersionFailed(versionId) {
      console.log(
        `::warning::Failed to clean up dangling version ${versionId}.`,
      );
    },
  },
});

if (result.isErr()) {
  console.error(`::error::Deploy failed: ${result.error.message}`);
  process.exit(1);
}

const { versionId, versionEndpointDomain, serviceEndpointDomain } =
  result.value;

if (!versionId || !versionEndpointDomain) {
  console.error(
    "::error::Deploy succeeded but returned incomplete result — missing versionId or versionEndpointDomain",
  );
  process.exit(1);
}

console.log(`Deployed version ${versionId}`);
if (serviceEndpointDomain) {
  console.log(`Service endpoint domain: ${serviceEndpointDomain}`);
}
console.log(`Version endpoint: ${versionEndpointDomain}`);

const outputFile = process.env.GITHUB_OUTPUT;
if (outputFile) {
  appendFileSync(outputFile, `version-id=${versionId}\n`);
  appendFileSync(
    outputFile,
    `version-endpoint-domain=${versionEndpointDomain}\n`,
  );
  if (serviceEndpointDomain) {
    appendFileSync(
      outputFile,
      `service-endpoint-domain=${serviceEndpointDomain}\n`,
    );
  }
}
