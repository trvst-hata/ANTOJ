#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IMAGE_TAG="${SANDBOX_IMAGE:-antoj-judge-sandbox:latest}"

docker build -f "${SCRIPT_DIR}/Dockerfile.sandbox" -t "${IMAGE_TAG}" "${SCRIPT_DIR}"
echo "Built sandbox image: ${IMAGE_TAG}"
