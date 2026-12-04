import { Module } from '@nestjs/common';
import { PhotoStorage } from './photo-storage.js';
import { PhotosService } from './photos.service.js';

/** レビューの写真（docs/機能定義書/05_写真.md）。写真を保存する処理はここ1か所にまとめる（docs/非機能要件.md） */
@Module({
  providers: [PhotosService, PhotoStorage],
  exports: [PhotosService],
})
export class PhotosModule {}
