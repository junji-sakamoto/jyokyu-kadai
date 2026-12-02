import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/** PrismaService を、どのモジュールからも使えるようにする。 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
