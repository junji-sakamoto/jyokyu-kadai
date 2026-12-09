# サーバー（#100。中級の infra/app.tf を写し、NestJS に合わせて直した）：IAM ロール、CloudWatch Logs、内側の ALB、ECS（Fargate）

locals {
  # RDS が管理するパスワードの置き場（ユーザー名とパスワードが JSON で入っている）
  db_secret_arn = aws_db_instance.main.master_user_secret[0].secret_arn
  # サーバーが待ち受ける番地（backend/src/main.ts。docs/技術スタック.md 5章）
  app_port = 3000
}

# ===== IAM ロール。コンテナにはアクセスキーを置かない =====

data "aws_iam_policy_document" "ecs_tasks_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

# タスクの実行ロール：ECS がタスクを起動するときに使う（イメージを取る、ログを書く、秘密を読む）
resource "aws_iam_role" "task_execution" {
  name               = "${var.project}-task-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

resource "aws_iam_role_policy_attachment" "task_execution" {
  role       = aws_iam_role.task_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "read_secrets" {
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [local.db_secret_arn, aws_secretsmanager_secret.jwt.arn]
  }
}

resource "aws_iam_role_policy" "task_execution_secrets" {
  name   = "read-secrets"
  role   = aws_iam_role.task_execution.id
  policy = data.aws_iam_policy_document.read_secrets.json
}

# タスクロール：アプリ（NestJS）が使う。写真のバケットの読み書きと削除だけ（docs/非機能要件.md 6章「AWS の権限」）
resource "aws_iam_role" "task" {
  name               = "${var.project}-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_assume.json
}

data "aws_iam_policy_document" "images" {
  statement {
    actions   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.images.arn}/*"]
  }
}

resource "aws_iam_role_policy" "task_images" {
  name   = "images-bucket"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.images.json
}

# ===== CloudWatch Logs：サーバーのログ（本番は JSON）。30日残す（docs/非機能要件.md 4章） =====

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${var.project}-api"
  retention_in_days = 30
}

# ===== 内側の ALB。CloudFront の VPC オリジンからだけ受ける =====

resource "aws_lb" "api" {
  name               = "${var.project}-api"
  internal           = true
  load_balancer_type = "application"
  subnets            = aws_subnet.private[*].id
  security_groups    = [aws_security_group.alb.id]
}

resource "aws_lb_target_group" "api" {
  name        = "${var.project}-api"
  port        = local.app_port
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = aws_vpc.main.id
  # 入れかえのとき、古いタスクへの頼みが終わるのを待つ時間（秒）
  deregistration_delay = 30

  # サーバーとデータベースが動いているか（backend/src/health。/api の外にある）
  health_check {
    path                = "/health"
    matcher             = "200"
    interval            = 30
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }
}

resource "aws_lb_listener" "api" {
  load_balancer_arn = aws_lb.api.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

# ===== ECS（Fargate、Arm） =====

resource "aws_ecs_cluster" "main" {
  name = var.project
}

resource "aws_ecs_task_definition" "api" {
  family                   = "${var.project}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.app_cpu
  memory                   = var.app_memory
  execution_role_arn       = aws_iam_role.task_execution.arn
  task_role_arn            = aws_iam_role.task.arn

  # イメージは GitHub Actions の Arm のランナーで作る（.github/workflows/deploy.yml）
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }

  container_definitions = jsonencode([{
    name      = "api"
    image     = "${aws_ecr_repository.api.repository_url}:${var.app_image_tag}"
    essential = true
    portMappings = [{
      containerPort = local.app_port
      protocol      = "tcp"
    }]
    # サーバーの設定（.env.example）。NODE_ENV=production と HOST=0.0.0.0 は、イメージの決まり（backend/Dockerfile）。
    # S3_ENDPOINT は渡さない（本物の S3 につなぐ。アクセスキーは使わず、タスクロールで読み書きする）
    environment = [
      { name = "DB_HOST", value = aws_db_instance.main.address },
      { name = "DB_PORT", value = tostring(aws_db_instance.main.port) },
      { name = "MYSQL_DATABASE", value = aws_db_instance.main.db_name },
      { name = "DB_SSL_CA", value = "/app/certs/rds-global-bundle.pem" },
      { name = "COOKIE_SECURE", value = "true" },
      { name = "ALLOWED_ORIGINS", value = "https://${aws_cloudfront_distribution.main.domain_name}" },
      { name = "S3_BUCKET", value = aws_s3_bucket.images.bucket },
      { name = "AWS_REGION", value = var.region },
    ]
    # 秘密は Secrets Manager から入れる（起動のときに読む）
    secrets = [
      { name = "MYSQL_USER", valueFrom = "${local.db_secret_arn}:username::" },
      { name = "MYSQL_PASSWORD", valueFrom = "${local.db_secret_arn}:password::" },
      { name = "JWT_SECRET", valueFrom = aws_secretsmanager_secret.jwt.arn },
    ]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.api.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "api"
      }
    }
  }])
}

resource "aws_ecs_service" "api" {
  name            = "${var.project}-api"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.api.arn
  # 数は terraform.tfvars の app_desired_count で決める（確かめるあいだだけ 1。止める台本は作らない）
  desired_count = var.app_desired_count
  launch_type   = "FARGATE"

  # 起動のときの移行（prisma migrate deploy）を待ってから、ALB の確かめを始める（秒）
  health_check_grace_period_seconds = 120

  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.app.id]
    assign_public_ip = true
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = local.app_port
  }

  # 新しいタスクが元気にならなければ、前の版に戻す
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  depends_on = [aws_lb_listener.api]
}
