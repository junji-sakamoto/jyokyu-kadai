#!/bin/bash
# MySQL をはじめて起動したときだけ動く（データの置き場が空のとき）。
# Prisma Migrate（npx prisma migrate dev）は、変更を確かめるために一時のデータベース（シャドウ）を作って消す。
# アプリ用のユーザーに、その名前のデータベースだけを作って消せる権限を付ける。
# 開発用のパソコンだけで使う。AWS の RDS では使わない。
set -euo pipefail

mysql -u root -p"${MYSQL_ROOT_PASSWORD}" <<SQL
GRANT ALL PRIVILEGES ON \`prisma\\_migrate\\_shadow\\_db\\_%\`.* TO '${MYSQL_USER}'@'%';
FLUSH PRIVILEGES;
SQL
