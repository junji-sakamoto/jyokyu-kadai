import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureApp } from './common/configure-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const config = app.get(ConfigService);

  // API 仕様書の画面（Swagger UI。/api/docs）。手元と CI だけで出し、本番（AWS）では出さない（機能定義書 01 4.5）
  if (config.get<string>('NODE_ENV') !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('読書記録 SNS の窓口').setVersion('0.1').build(),
    );
    SwaggerModule.setup('api/docs', app, document, { jsonDocumentUrl: 'api/docs-json' });
  }

  // 止めるとき（Ctrl+C、ECS の停止）に、データベースの接続をきちんと閉じる
  app.enableShutdownHooks();
  // 待ち受ける範囲：手元では自分のパソコン（127.0.0.1）からだけつながるようにする（同じ Wi-Fi のほかの端末から届かないように。#22）。
  // コンテナ（AWS の ECS）では、ALB から受けるため HOST=0.0.0.0 にする（段階6の Dockerfile で渡す）
  const host = config.get<string>('HOST', '127.0.0.1');
  // 番地は 3000 に決めている（CLAUDE.md の「サーバーを起動するときのルール」）
  await app.listen(3000, host);
}
await bootstrap();
