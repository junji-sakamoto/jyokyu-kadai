# 作ったあとに使う値（デプロイと確かめで使う。terraform output で見る）

output "app_url" {
  description = "アプリの入口（CloudFront の既定のアドレス）"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "cloudfront_distribution_id" {
  description = "画面のファイルを入れかえたあと、キャッシュを消すときに使う"
  value       = aws_cloudfront_distribution.main.id
}

output "web_bucket" {
  description = "画面のファイル（dist/）を上げるバケット"
  value       = aws_s3_bucket.web.bucket
}

output "images_bucket" {
  description = "写真のバケット"
  value       = aws_s3_bucket.images.bucket
}

output "ecr_repository_url" {
  description = "サーバーのイメージを上げる先"
  value       = aws_ecr_repository.api.repository_url
}

output "ecs_cluster" {
  description = "ECS のクラスターの名前"
  value       = aws_ecs_cluster.main.name
}

output "ecs_service" {
  description = "ECS のサービスの名前"
  value       = aws_ecs_service.api.name
}

output "log_group" {
  description = "サーバーのログの置き場（CloudWatch Logs）"
  value       = aws_cloudwatch_log_group.api.name
}

output "db_endpoint" {
  description = "データベース（RDS）の番地。インターネットからつながらないことを確かめるときに使う（docs/受け入れ条件.md 6章 3）"
  value       = aws_db_instance.main.address
}

output "alb_dns_name" {
  description = "内側の ALB の番地。インターネットからつながらないことを確かめるときに使う（docs/受け入れ条件.md 6章 3）"
  value       = aws_lb.api.dns_name
}

output "github_deploy_role_arn" {
  description = "GitHub Actions が借りるロール（GitHub の Secrets の AWS_DEPLOY_ROLE_ARN に置く）"
  value       = aws_iam_role.github_deploy.arn
}

output "deploy_settings" {
  description = "GitHub Actions のデプロイで使う名前（GitHub の Secrets に置く。バケットの名前にアカウントの番号が入るので、ログに出ないよう Secrets にする）"
  value = {
    ECR_REPOSITORY             = aws_ecr_repository.api.name
    ECS_CLUSTER                = aws_ecs_cluster.main.name
    ECS_SERVICE                = aws_ecs_service.api.name
    WEB_BUCKET                 = aws_s3_bucket.web.bucket
    CLOUDFRONT_DISTRIBUTION_ID = aws_cloudfront_distribution.main.id
  }
}
