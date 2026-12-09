# GitHub Actions からのデプロイ（#100。中級の infra/github.tf を写した。.github/workflows/deploy.yml）。
# アクセスキーを GitHub に置かずに、OIDC（GitHub が発行する一時的な身分証）で、このロールを借りる。
# 借りられるのは、このリポジトリの main ブランチから動かしたときだけ

variable "github_repository" {
  description = "デプロイを許す GitHub のリポジトリ（持ち主/名前）"
  type        = string
  default     = "junji-sakamoto/jyokyu-kadai"
}

# GitHub の身分証の「誰のものか」（sub）の頭の部分。
# このリポジトリは、持ち主とリポジトリの番号が入る新しい形（immutable subject）を使う。
# 名前が同じ別のリポジトリが作られても、取り違えないため。
# 確かめ方：gh api repos/junji-sakamoto/jyokyu-kadai/actions/oidc/customization/sub の sub_claim_prefix
variable "github_oidc_sub_prefix" {
  description = "GitHub の身分証の sub の頭（repo:持ち主@番号/名前@番号）"
  type        = string
  default     = "repo:junji-sakamoto@337934471/jyokyu-kadai@1480365003"
}

# GitHub の身分証を、AWS が受け付けるための受け口。
# アカウントに1つしか作れない。中級（../cyukyu-timeline）を同時に作るときは、どちらかで data に変える
resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_assume" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    # このリポジトリの main からだけ（新しい形。前の形も、念のため受け付ける）
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "${var.github_oidc_sub_prefix}:ref:refs/heads/main",
        "repo:${var.github_repository}:ref:refs/heads/main",
      ]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  name                 = "${var.project}-github-deploy"
  assume_role_policy   = data.aws_iam_policy_document.github_assume.json
  max_session_duration = 3600
}

# デプロイに要ることだけを許す
data "aws_iam_policy_document" "github_deploy" {
  # ECR にログインする（どのリポジトリにも共通の操作なので、対象を絞れない）
  statement {
    sid       = "EcrLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  # サーバーのイメージを上げる
  statement {
    sid = "EcrPush"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:CompleteLayerUpload",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
    ]
    resources = [aws_ecr_repository.api.arn]
  }

  # タスクを入れかえ、元気になるのを待つ
  statement {
    sid       = "EcsDeploy"
    actions   = ["ecs:UpdateService", "ecs:DescribeServices"]
    resources = [aws_ecs_service.api.id]
  }

  # 画面のファイルを上げる
  statement {
    sid       = "WebBucketList"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.web.arn]
  }

  statement {
    sid       = "WebBucketObjects"
    actions   = ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"]
    resources = ["${aws_s3_bucket.web.arn}/*"]
  }

  # CloudFront のキャッシュを消す
  statement {
    sid       = "CloudFrontInvalidate"
    actions   = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"]
    resources = [aws_cloudfront_distribution.main.arn]
  }
}

resource "aws_iam_role_policy" "github_deploy" {
  name   = "deploy"
  role   = aws_iam_role.github_deploy.id
  policy = data.aws_iam_policy_document.github_deploy.json
}
