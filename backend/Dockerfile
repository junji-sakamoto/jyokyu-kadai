# サーバー（NestJS）のコンテナ（#98。段階6）。
# AWS の ECS（Fargate、Arm）で動かす。中級の backend/Dockerfile を手本にした。
#
# 作り方（backend フォルダで）：
#   docker build -t jyokyu-kadai-api .
# AWS 用の Arm のイメージは、GitHub Actions の Arm のランナーで作る（.github/workflows/deploy.yml）。
# sharp と Prisma の部品は、作るパソコンの CPU に合わせて入るので、まね（エミュレーション）で作ると遅い。
#
# 起動すると、先にデータベースの移行（prisma migrate deploy）を流してから、サーバーを動かす。
# 秘密（データベースのパスワード、JWT の鍵）は、イメージに入れない。
# 起動するときに環境変数で渡す（AWS では、ECS のタスク定義と Secrets Manager から）。

# ===== 1. 組み立て：部品を入れ、TypeScript を JavaScript にする =====
FROM node:26.13.0-slim AS build

# Prisma の道具（移行）が使う OpenSSL
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 部品を先に入れる（package.json が変わらなければ、次から使い回して速くなる）。
# npm ci のあとに Prisma がコードを作るとき、prisma7.config.ts が接続情報を読むので、組み立て用の値を渡す
# （データベースにはつながない。値はこの RUN の中だけで、イメージには残らない）
COPY package.json package-lock.json prisma7.config.ts ./
COPY prisma ./prisma
RUN MYSQL_USER=build MYSQL_PASSWORD=build MYSQL_DATABASE=build npm ci --no-audit --no-fund

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN MYSQL_USER=build MYSQL_PASSWORD=build MYSQL_DATABASE=build npm run build \
    && npm prune --omit=dev --no-audit --no-fund

# ===== 2. 動かす：組み立てたものと、本番の部品だけを入れる =====
FROM node:26.13.0-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# コンテナの中の決まり（起動するときに、環境変数で上書きできる）
# - 本番の設定（ログを JSON で出す、API 仕様書の画面を出さない）
# - 外から受ける（手元では 127.0.0.1 だけを受ける。コンテナでは ALB や docker run -p から受けるため）
ENV NODE_ENV=production \
    HOST=0.0.0.0

# AWS の RDS の CA の証明書（すべてのリージョンの分）。タスク定義で DB_SSL_CA にこの道を渡すと、TLS でつなぐ
# （src/prisma/connection-options.ts、prisma7.config.ts）。
# ADD の --chmod は、ADD が作る置き場（/app/certs）にも同じ権限を付け、node の利用者が中を読めなくなる（#102）。
# 置き場は先に作り、誰でも中を読めるようにしておく
RUN mkdir -m 755 /app/certs
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /app/certs/rds-global-bundle.pem

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json prisma7.config.ts ./
COPY prisma ./prisma

# 管理者（root）でない利用者（node のイメージにある node）で動かす
USER node

EXPOSE 3000

# 移行が失敗したら、サーバーは起動しない（ECS が止まったタスクを数え、前の版に戻す）。
# exec で、サーバーを1番のプロセスにする（ECS の停止の合図を、サーバーが直接受け取って接続を閉じるため）
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main"]
