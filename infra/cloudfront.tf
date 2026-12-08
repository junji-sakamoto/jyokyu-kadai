# CloudFront（#100。中級の infra/cloudfront.tf を写した）：ただ1つの HTTPS の入口。
# /api/* と /health は内側の ALB（VPC オリジン）へ、ほかは S3 の画面のファイルへ。
# CloudFront の既定のアドレス（xxxx.cloudfront.net）と証明書を使う（独自ドメインは使わない）

# AWS が用意している決まり（キャッシュ、渡すもの、安全のためのヘッダー）
data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer_except_host" {
  name = "Managed-AllViewerExceptHostHeader"
}

data "aws_cloudfront_response_headers_policy" "security" {
  name = "Managed-SecurityHeadersPolicy"
}

# S3 を非公開のまま、CloudFront からだけ読む仕組み（OAC）
resource "aws_cloudfront_origin_access_control" "web" {
  name                              = "${var.project}-web"
  description                       = "OAC for the web bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# CloudFront から VPC の中の内側の ALB へつなぐ道（VPC オリジン）。CloudFront から ALB までは HTTP
resource "aws_cloudfront_vpc_origin" "api" {
  vpc_origin_endpoint_config {
    name                   = "${var.project}-api"
    arn                    = aws_lb.api.arn
    http_port              = 80
    https_port             = 443
    origin_protocol_policy = "http-only"

    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }
}

# 画面の中の道（/reviews/1、/users/taro など）を直接開いたら、index.html を返す（ファイルでない道だけ）。
# CloudFront の「エラーのページ」は使わない（/api の 403・404 まで画面の HTML に置きかわるため）
resource "aws_cloudfront_function" "spa" {
  name    = "${var.project}-spa"
  runtime = "cloudfront-js-2.0"
  comment = "Rewrite SPA routes to /index.html"
  publish = true
  code    = file("${path.module}/functions/spa-rewrite.js")
}

locals {
  web_origin_id = "web-s3"
  api_origin_id = "api-alb"
}

resource "aws_cloudfront_distribution" "main" {
  enabled             = true
  comment             = var.project
  default_root_object = "index.html"
  http_version        = "http2and3"
  # 日本を含む地域だけで配る（全世界より安い）
  price_class = "PriceClass_200"

  origin {
    origin_id                = local.web_origin_id
    domain_name              = aws_s3_bucket.web.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.web.id
  }

  origin {
    origin_id   = local.api_origin_id
    domain_name = aws_lb.api.dns_name

    vpc_origin_config {
      vpc_origin_id = aws_cloudfront_vpc_origin.api.id
    }
  }

  # 既定：画面のファイル（S3）。キャッシュする。HTTP で開くと HTTPS に移す（docs/受け入れ条件.md 6章 2）
  default_cache_behavior {
    target_origin_id           = local.web_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa.arn
    }
  }

  # /api/*：サーバー（内側の ALB）。キャッシュせず、Cookie・ヘッダー（Origin など）・クエリをすべて渡す
  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = local.api_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id
  }

  # /health：外から、サーバーとデータベースが動いているかを確かめる（/api の外にある。#100）。キャッシュしない
  ordered_cache_behavior {
    path_pattern               = "/health"
    target_origin_id           = local.api_origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer_except_host.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # CloudFront の既定の証明書（*.cloudfront.net）
  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
