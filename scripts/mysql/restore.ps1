# 手元のデータベース（Docker の MySQL）を、バックアップから復元する（#112。docs/運用ガイド.md 6章）。
#
# 使い方（サーバー〔3000〕を止めてから）：
#   .\scripts\mysql\restore.ps1 -File backups\jyokyukadai-20261209-120000.sql
#
# すること：
#   1. ファイルが最後まで書けたバックアップか（最後の行に「Dump completed」）を確かめる
#   2. 本当に置きかえるかを聞く（-Confirm:$false で聞かない）
#   3. データベースを消して作り直し、バックアップを流し込む
#      （バックアップのあとに足した表も残さず、取ったときの状態にそろえる）
#
# 今のデータは、すべてバックアップのときのものに置きかわる。心配なら、先に backup.ps1 で今の分も取っておく。
# 写真（S3）は戻らない。
[CmdletBinding(SupportsShouldProcess, ConfirmImpact = 'High')]
param(
    # 流し込むバックアップ（backup.ps1 で作ったもの）
    [Parameter(Mandatory)]
    [string] $File
)
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Compose = Join-Path $Root 'compose.yaml'
$inside = '/tmp/jyokyukadai-restore.sql'

function Invoke-Native([string] $what, [scriptblock] $command) {
    & $command
    if ($LASTEXITCODE -ne 0) { throw "$what に失敗しました（終了コード $LASTEXITCODE）" }
}

$path = (Resolve-Path -LiteralPath $File).Path

Write-Host '== 1. バックアップを確かめる'
$last = Get-Content -LiteralPath $path -Tail 1
if ($last -notmatch 'Dump completed') { throw "最後まで書けたバックアップではありません（途中で切れているかもしれません）：$path" }

# サーバーが動いていると、流し込むあいだに書きこまれたり、古い接続が残ったりする
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
    throw 'サーバー（3000）が動いています。止めてから流してください'
}

if (-not $PSCmdlet.ShouldProcess('手元のデータベース（今の中身はすべて置きかわる）', "$path から復元する")) {
    Write-Host 'やめました'
    return
}

# 消して作り直す。アプリの利用者は、このデータベースのすべての権限を持つ（compose の MYSQL_USER）
$recreate = 'export MYSQL_PWD="$MYSQL_PASSWORD"; ' +
    'mysql -u "$MYSQL_USER" -e "DROP DATABASE \`$MYSQL_DATABASE\`; CREATE DATABASE \`$MYSQL_DATABASE\`"'
$load = 'export MYSQL_PWD="$MYSQL_PASSWORD"; ' +
    'mysql --default-character-set=utf8mb4 -u "$MYSQL_USER" "$MYSQL_DATABASE" < ' + $inside

Write-Host '== 2. コンテナへ写す'
Invoke-Native 'ファイルの写し' { docker compose -f $Compose cp $path "db:$inside" }

try {
    Write-Host '== 3. データベースを作り直し、流し込む'
    Invoke-Native 'データベースの作り直し' { docker compose -f $Compose exec -T db sh -c $recreate }
    Invoke-Native '流し込み' { docker compose -f $Compose exec -T db sh -c $load }
} finally {
    docker compose -f $Compose exec -T db rm -f $inside | Out-Null
}

Write-Host ''
Write-Host "復元しました：$path"
Write-Host 'サーバーを起動し直してください（backend で npm run start:dev）'
