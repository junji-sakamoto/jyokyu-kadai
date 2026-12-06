import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** 写真を見せる URL の期限（秒。docs/機能定義書/05_写真.md 4.4） */
export const PHOTO_URL_EXPIRES_IN = 60 * 60;

/**
 * S3 とのやり取り（保存、削除、期限付きの URL）。S3 を使う処理はここだけにする（docs/非機能要件.md 7章「写真の保存の差し替え」）。
 * - S3_ENDPOINT があれば、そこ（手元とテストでは LocalStack）につなぐ。AWS では空にして、本物の S3 を使う
 * - LocalStack ではバケット名をホスト名に入れられないので、パスに入れる形（path-style）にする
 * - LocalStack はアクセスキーを確かめないので、決まった見本の値を渡す。AWS ではタスクロールの権限を使う（キーを置かない）
 */
@Injectable()
export class PhotoStorage implements OnModuleDestroy {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: ConfigService) {
    this.bucket = config.getOrThrow<string>('S3_BUCKET');
    const endpoint = config.get<string>('S3_ENDPOINT') || undefined;
    this.client = new S3Client({
      region: config.get<string>('AWS_REGION') ?? 'ap-northeast-1',
      ...(endpoint && { endpoint, forcePathStyle: true, credentials: { accessKeyId: 'test', secretAccessKey: 'test' } }),
    });
  }

  async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /** 期限付きの URL（署名付き URL）。S3 にはつながず、手元で署名だけを作る */
  signedUrl(key: string): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: PHOTO_URL_EXPIRES_IN });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }
}
