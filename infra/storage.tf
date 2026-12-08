# 置き場（#100。中級の infra/storage.tf を写し、データベースを RDS for MySQL に直した）：
# S3（画面のファイル・写真）、ECR（コンテナのイメージ）、RDS、Secrets Manager

locals {
  account_id = data.aws_caller_identity.current.account_id
}

# ===== S3：画面のファイル（npm run build の dist/）。CloudFront からだけ読める =====

resource "aws_s3_bucket" "web" {
  bucket = "${var.project}-web-${local.account_id}"
  # 画面のファイルは、いつでも作り直せる。terraform destroy で中身ごと消せるようにする
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "web" {
  bucket                  = aws_s3_bucket.web.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "web" {
  bucket = aws_s3_bucket.web.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "web" {
  bucket = aws_s3_bucket.web.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# CloudFront（このディストリビューションだけ）に、読むことだけを許す（OAC）
data "aws_iam_policy_document" "web" {
  statement {
    sid       = "AllowCloudFrontRead"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.web.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.main.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "web" {
  bucket = aws_s3_bucket.web.id
  policy = data.aws_iam_policy_document.web.json

  depends_on = [aws_s3_bucket_public_access_block.web]
}

# ===== S3：写真。サーバーが置き、ブラウザは期限付きの署名付き URL で読む（機能定義書 05 4.4） =====
# 誰でも見られる形にしない。署名のない直の URL は 403 になる（docs/受け入れ条件.md 4章 6）

resource "aws_s3_bucket" "images" {
  bucket = "${var.project}-images-${local.account_id}"
  # AWS には確かめるあいだだけ置き、終わったら terraform destroy で片付ける（docs/受け入れ条件.md 6章 5）。
  # 確かめ用の写真しか入らないので、中身ごと消せるようにする（中級は false にしたので、バケットが消え残った）
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "images" {
  bucket                  = aws_s3_bucket.images.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "images" {
  bucket = aws_s3_bucket.images.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "images" {
  bucket = aws_s3_bucket.images.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# ===== ECR：サーバーのコンテナのイメージ（backend/Dockerfile） =====

resource "aws_ecr_repository" "api" {
  name                 = "${var.project}-api"
  image_tag_mutability = "MUTABLE"
  # イメージが残っていても、terraform destroy で消せるようにする（イメージは作り直せる）
  force_delete = true

  image_scanning_configuration {
    # 上げたときに、知られた弱点がないかを調べる
    scan_on_push = true
  }
}

# 古いイメージは、新しい 10個だけを残して消す
resource "aws_ecr_lifecycle_policy" "api" {
  repository = aws_ecr_repository.api.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the latest 10 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = { type = "expire" }
    }]
  })
}

# ===== RDS（MySQL 8.4）。プライベートサブネットに置く =====

resource "aws_db_subnet_group" "main" {
  name       = var.project
  subnet_ids = aws_subnet.private[*].id
}

# MySQL の設定。手元（compose.yaml の command）とそろえる
resource "aws_db_parameter_group" "main" {
  name   = var.project
  family = "mysql8.4"

  # 絵文字も入る文字コードと、大文字と小文字を区別しない照合順序（docs/データ設計.md 2.1）
  parameter {
    name  = "character_set_server"
    value = "utf8mb4"
  }
  parameter {
    name  = "collation_server"
    value = "utf8mb4_0900_ai_ci"
  }
  # 日時は世界標準時（UTC）で扱う（docs/非機能要件.md 3章）
  parameter {
    name  = "time_zone"
    value = "UTC"
  }
  # 暗号化しない接続を断る。サーバーは RDS の CA で相手を確かめる TLS でつなぐ（backend/src/prisma/connection-options.ts）
  parameter {
    name  = "require_secure_transport"
    value = "1"
  }
}

resource "aws_db_instance" "main" {
  identifier     = var.project
  engine         = "mysql"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = "jyokyukadai"
  username = "jyokyukadai"
  # パスワードは RDS が作って Secrets Manager に置く（ソースにも tfvars にも書かない）
  manage_master_user_password = true

  parameter_group_name   = aws_db_parameter_group.main.name
  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = var.db_backup_retention_days
  # 学習用なので、terraform destroy で消せるようにする
  deletion_protection = false
  skip_final_snapshot = var.db_skip_final_snapshot
  apply_immediately   = true
}

# ===== Secrets Manager：JWT の鍵（Base64 で 48 バイト。サーバーは 32 バイト以上を求める） =====

resource "random_bytes" "jwt_secret" {
  length = 48
}

resource "aws_secretsmanager_secret" "jwt" {
  name        = "${var.project}/jwt-secret"
  description = "JWT signing key (Base64) for jyokyu-kadai API"
  # 消したあと、すぐに同じ名前で作り直せるようにする（学習用）
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "jwt" {
  secret_id     = aws_secretsmanager_secret.jwt.id
  secret_string = random_bytes.jwt_secret.base64
}
