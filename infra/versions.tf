# Terraform と、使う部品（プロバイダー）の版（#100。中級の infra/versions.tf を写した）。
# 版を変えたときは、terraform init -upgrade で .terraform.lock.hcl を作り直し、一緒にコミットする
terraform {
  # S3 のロックファイル（use_lockfile）は 1.10 から使える
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.71.0"
    }
    # JWT の鍵を、その場で作るため
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
  }

  # 状態（Terraform が作ったものの記録）は、S3 に置く。
  # バケットの名前は backend.hcl に書く（AWS のアカウントの番号が入るので、GitHub に上げない。backend.hcl.example を写して作る）。
  # 状態のファイルには秘密（JWT の鍵など）も入るので、置き場のバケットは非公開・暗号化・バージョン管理にする（scripts/infra/bootstrap-state.ps1）
  backend "s3" {
    key          = "jyokyu-kadai/terraform.tfstate"
    region       = "ap-northeast-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region

  # 作るものすべてに付ける印。費用の内訳や、どのアプリのものかを見分ける。
  # 片付けたあと、この印で何も残っていないことを確かめる（docs/受け入れ条件.md 6章 5）
  default_tags {
    tags = {
      Project   = var.project
      ManagedBy = "terraform"
    }
  }
}

# 今つながっている AWS のアカウント（バケットの名前を、世界で1つにするために使う）
data "aws_caller_identity" "current" {}
