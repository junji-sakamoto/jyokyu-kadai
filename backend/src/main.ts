import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 止めるとき（Ctrl+C、ECS の停止）に、データベースの接続をきちんと閉じる
  app.enableShutdownHooks();
  // 番地は 3000 に決めている（CLAUDE.md の「サーバーを起動するときのルール」）
  await app.listen(3000);
}
await bootstrap();
