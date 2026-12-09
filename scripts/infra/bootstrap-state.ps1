# Terraform の状態（作ったものの記録）を置く S3 バケットを用意する（#100。中級の scripts/infra/bootstrap-state.ps1 を写した）。最初の1回だけ流す。
#
# 使い方（リポジトリの一番上で）：
#   .\scripts\infra\bootstrap-state.ps1
#
# すること：
#   1. 今つながっている AWS のアカウントの番号を調べ、バケットの名前を決める（jyokyu-kadai-tfstate-<番号>）
#   2. バケットがなければ作る（東京リージョン）。すでにあれば作らない（何度流してもよい）
#   3. 誰でも見られる形にしない・バージョン管理（前の状態に戻せる）・暗号化を設定する
#   4. infra/backend.hcl にバケットの名前を書く（GitHub に上げない。.gitignore）
#
# 状態のファイルには秘密（JWT の鍵など）も入るので、このバケットは消さずに大事にする。
# 費用：状態のファイルは小さいので、ほぼ 0 円
$ErrorActionPreference = 'Stop'

$Region = 'ap-northeast-1'
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$BackendFile = Join-Path $Root 'infra\backend.hcl'

function Invoke-Aws([string[]] $awsArgs) {
    $output = & aws @awsArgs 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "AWS の操作に失敗しました（aws $($awsArgs -join ' ')）：$output"
    }
    return $output
}

Write-Host '== 1. AWS のアカウントを調べる'
$account = (Invoke-Aws @('sts', 'get-caller-identity', '--query', 'Account', '--output', 'text')).Trim()
$bucket = "jyokyu-kadai-tfstate-$account"
Write-Host "状態を置くバケット：$bucket"

Write-Host ''
Write-Host '== 2. バケットを用意する'
& aws s3api head-bucket --bucket $bucket 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host 'すでにあるので、作りません'
} else {
    Invoke-Aws @('s3api', 'create-bucket', '--bucket', $bucket, '--region', $Region,
        '--create-bucket-configuration', "LocationConstraint=$Region") | Out-Null
    Write-Host '作りました'
}

Write-Host ''
Write-Host '== 3. 公開しない・バージョン管理・暗号化を設定する'
Invoke-Aws @('s3api', 'put-public-access-block', '--bucket', $bucket, '--public-access-block-configuration',
    'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true') | Out-Null
Invoke-Aws @('s3api', 'put-bucket-versioning', '--bucket', $bucket, '--versioning-configuration', 'Status=Enabled') | Out-Null
Invoke-Aws @('s3api', 'put-bucket-encryption', '--bucket', $bucket, '--server-side-encryption-configuration',
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}') | Out-Null
Invoke-Aws @('s3api', 'put-bucket-tagging', '--bucket', $bucket, '--tagging',
    'TagSet=[{Key=Project,Value=jyokyu-kadai},{Key=ManagedBy,Value=bootstrap-state}]') | Out-Null
Write-Host '設定しました'

Write-Host ''
Write-Host '== 4. infra/backend.hcl を書く'
Set-Content -Path $BackendFile -Encoding utf8 -Value @(
    '# 状態を置くバケット（scripts/infra/bootstrap-state.ps1 が作った。GitHub に上げない）',
    "bucket = `"$bucket`""
)
Write-Host "書きました：$BackendFile"

Write-Host ''
Write-Host '次に、infra フォルダで：'
Write-Host '  terraform init -backend-config=backend.hcl'
Write-Host '  terraform plan'
