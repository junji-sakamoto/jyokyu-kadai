# 外から変えられる値（terraform.tfvars に書く。terraform.tfvars.example を写して作る。GitHub に上げない）

variable "project" {
  description = "作るものの名前の頭に付ける"
  type        = string
  default     = "jyokyu-kadai"
}

variable "region" {
  description = "AWS のリージョン（東京）"
  type        = string
  default     = "ap-northeast-1"
}

variable "vpc_cidr" {
  description = "VPC の番地の範囲"
  type        = string
  default     = "10.0.0.0/16"
}

# ===== サーバー（ECS Fargate） =====

variable "app_desired_count" {
  description = "動かすタスク（サーバーのコンテナ）の数。イメージを ECR に上げる前は 0。上げたら 1 にして apply する"
  type        = number
  default     = 0
}

variable "app_image_tag" {
  description = "動かすイメージの印（ECR のタグ）"
  type        = string
  default     = "latest"
}

variable "app_cpu" {
  description = "タスクの CPU（1024 = 1 vCPU）"
  type        = number
  default     = 512
}

variable "app_memory" {
  description = "タスクのメモリ（MB）。写真を sharp で読み直すので、余裕をみて 1GB"
  type        = number
  default     = 1024
}

# ===== データベース（RDS for MySQL） =====

variable "db_instance_class" {
  description = "RDS の大きさ（いちばん小さいもの。docs/技術スタック.md 4.1）"
  type        = string
  default     = "db.t4g.micro"
}

variable "db_engine_version" {
  description = "MySQL の版。手元（compose.yaml）と同じにする（docs/技術スタック.md 7章）"
  type        = string
  default     = "8.4.13"
}

variable "db_backup_retention_days" {
  description = "RDS の自動バックアップを残す日数。確かめるあいだだけ作るので 1日"
  type        = number
  default     = 1
}

variable "db_skip_final_snapshot" {
  description = "terraform destroy で RDS を消すとき、最後の写し（スナップショット）を取らないか。学習用なので取らない（データも消える）"
  type        = bool
  default     = true
}

# ===== 費用の見張り（AWS Budgets） =====

variable "budget_amount_usd" {
  description = "月の予算（ドル）。超えそうなときにメールで知らせる"
  type        = number
  default     = 10
}

variable "budget_email" {
  description = "予算を超えそうなときの知らせを受けるメールアドレス。空なら Budgets を作らない"
  type        = string
  default     = ""
}
