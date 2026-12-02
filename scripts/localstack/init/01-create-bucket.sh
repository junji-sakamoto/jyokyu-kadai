#!/bin/bash
# LocalStack の起動が終わったときに動く。写真用のバケットを作る（すでにあれば何もしない）。
set -euo pipefail

if ! awslocal s3api head-bucket --bucket "${S3_BUCKET}" 2>/dev/null; then
  awslocal s3api create-bucket \
    --bucket "${S3_BUCKET}" \
    --create-bucket-configuration LocationConstraint="${AWS_DEFAULT_REGION}"
fi
