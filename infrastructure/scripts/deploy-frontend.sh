#!/usr/bin/env bash
set -euo pipefail

STACK_NAME_ENV=${STACK_NAME:-}
STACK_NAME_ARG=${1:-}
STACK_NAME=${STACK_NAME_ENV:-$STACK_NAME_ARG}

AWS_REGION=${AWS_REGION:-${2:-us-east-1}}
AWS_PROFILE=${AWS_PROFILE:-default}

if [[ -z "${STACK_NAME}" ]]; then
  echo "Usage: STACK_NAME=<stack> ./infrastructure/scripts/deploy-frontend.sh [stack-name] [region]" >&2
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "jq is required to parse CloudFormation outputs" >&2
  exit 1
fi

pushd "$(dirname "${BASH_SOURCE[0]}")/../../frontend" >/dev/null
npm ci
npm run build
popd >/dev/null

STACK_JSON=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$AWS_REGION" \
  --profile "$AWS_PROFILE")

FRONTEND_BUCKET=$(echo "$STACK_JSON" | jq -r '.Stacks[0].Outputs[] | select(.OutputKey=="FrontendBucketName") | .OutputValue')
CLOUDFRONT_DOMAIN=$(echo "$STACK_JSON" | jq -r '.Stacks[0].Outputs[] | select(.OutputKey=="CloudFrontDomainName") | .OutputValue')
CLOUDFRONT_ID=$(echo "$STACK_JSON" | jq -r '.Stacks[0].Outputs[] | select(.OutputKey=="CloudFrontDistributionId") | .OutputValue')

if [[ -z "$FRONTEND_BUCKET" || "$FRONTEND_BUCKET" == "null" ]]; then
  echo "Unable to resolve FrontendBucketName from stack outputs" >&2
  exit 1
fi

pushd frontend >/dev/null
aws s3 sync dist "s3://$FRONTEND_BUCKET" --delete --profile "$AWS_PROFILE" --region "$AWS_REGION"
popd >/dev/null

echo "Frontend assets uploaded to s3://$FRONTEND_BUCKET"

if [[ -n "$CLOUDFRONT_DOMAIN" && "$CLOUDFRONT_DOMAIN" != "null" ]]; then
  echo "CloudFront domain: $CLOUDFRONT_DOMAIN"
fi

if [[ -n "$CLOUDFRONT_ID" && "$CLOUDFRONT_ID" != "null" ]]; then
  echo "To force cache invalidation run:"
  echo "  aws cloudfront create-invalidation --distribution-id $CLOUDFRONT_ID --paths '/*' --region $AWS_REGION --profile $AWS_PROFILE"
fi
