# 手元のデータベース（Docker の MySQL）のバックアップを取る（#112。docs/運用ガイド.md 6章）。
#
# 使い方（どこからでもよい。Docker の MySQL が動いていること）：
#   .\scripts\mysql\backup.ps1                     # backups\jyokyukadai-<日時>.sql に書く
#   .\scripts\mysql\backup.ps1 -OutDir D:\控え     # 書く場所を変える
#
# すること：
#   1. コンテナの中で mysqldump を流し、コンテナの中のファイルに書く
#      （パスワードはコンテナの中の環境変数を使い、このパソコンのコマンドには出さない。
#        PowerShell の > で受けると文字コードが変わるので、ファイルに書いてから写す）
#   2. そのファイルをこのパソコンへ写し、コンテナの中のファイルを消す
#
# バックアップには、メールアドレスやパスワードのハッシュが入る。GitHub に上げない（backups\ は .gitignore）。
# 写真（S3）は入らない。
[CmdletBinding()]
param(
    # 書く場所。決めなければ、リポジトリの一番上の backups
    [string] $OutDir
)
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Compose = Join-Path $Root 'compose.yaml'
if (-not $OutDir) { $OutDir = Join-Path $Root 'backups' }

function Invoke-Native([string] $what, [scriptblock] $command) {
    & $command
    if ($LASTEXITCODE -ne 0) { throw "$what に失敗しました（終了コード $LASTEXITCODE）" }
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$inside = "/tmp/jyokyukadai-$stamp.sql"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$file = Join-Path $OutDir "jyokyukadai-$stamp.sql"

# --single-transaction：表をロックせず、1つの時点の中身をそろえて取る（InnoDB）
# --no-tablespaces：アプリの利用者には PROCESS の権限がないので、表領域の情報は取らない
$dump = 'export MYSQL_PWD="$MYSQL_PASSWORD"; ' +
    'mysqldump --single-transaction --no-tablespaces --default-character-set=utf8mb4 ' +
    '-u "$MYSQL_USER" "$MYSQL_DATABASE" --result-file=' + $inside

Write-Host '== 1. コンテナの中でバックアップを取る'
Invoke-Native 'バックアップ（mysqldump）' { docker compose -f $Compose exec -T db sh -c $dump }

Write-Host '== 2. このパソコンへ写す'
Invoke-Native 'ファイルの写し' { docker compose -f $Compose cp "db:$inside" $file }
Invoke-Native 'コンテナの中のファイルの片付け' { docker compose -f $Compose exec -T db rm -f $inside }

# 最後の行に「Dump completed」があれば、途中で切れていない
$last = Get-Content -LiteralPath $file -Tail 1
if ($last -notmatch 'Dump completed') { throw "バックアップが途中で切れています：$file" }

$size = [math]::Round((Get-Item -LiteralPath $file).Length / 1KB, 1)
Write-Host ''
Write-Host "できました：$file（$size KB）"
Write-Host "復元するとき：.\scripts\mysql\restore.ps1 -File `"$file`""
