#!/usr/bin/env bash
set -euo pipefail

AWS_ACCOUNT_ID=${AWS_ACCOUNT_ID:-}
AWS_REGION=${AWS_REGION:-${2:-us-east-1}}
REPO_NAME=${REPO_NAME:-bookeat-backend}
IMAGE_TAG=${IMAGE_TAG:-$(git rev-parse --short HEAD)}

if [[ -z "${AWS_ACCOUNT_ID}" ]]; then
  echo "Set AWS_ACCOUNT_ID (or pass as first argument)" >&2
  AWS_ACCOUNT_ID=${1:-}
fi

if [[ -z "${AWS_ACCOUNT_ID}" ]]; then
  echo "Usage: AWS_ACCOUNT_ID=<account> AWS_REGION=<region> ./infrastructure/scripts/push-backend-image.sh [account-id] [region]" >&2
  exit 1
fi

ECR_URI="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${REPO_NAME}:${IMAGE_TAG}"

aws ecr describe-repositories --repository-names "$REPO_NAME" --region "$AWS_REGION" >/dev/null 2>&1 || \
  aws ecr create-repository --repository-name "$REPO_NAME" --region "$AWS_REGION" >/dev/null

auth_token=$(aws ecr get-login-password --region "$AWS_REGION")
echo "$auth_token" | docker login --username AWS --password-stdin "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

# Build and push an amd64 image so it runs on Fargate/EC2 regardless of local architecture
if command -v docker buildx >/dev/null 2>&1; then
  docker buildx build \
    --platform linux/amd64 \
    -f backend/Dockerfile \
    -t "$ECR_URI" \
    --push \
    backend
else
  docker build \
    --platform linux/amd64 \
    -f backend/Dockerfile \
    -t "$ECR_URI" \
    backend
  docker push "$ECR_URI"
fi

echo "Pushed image: $ECR_URI"
