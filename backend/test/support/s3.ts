import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, NotFound, S3Client } from '@aws-sdk/client-s3';

/**
 * 窓口のテストから、使い捨ての LocalStack（global-setup.ts）のバケットの中を見る。
 * 接続先とバケットは、global-setup.ts が入れた環境変数から読む
 */
export function createTestS3() {
  const bucket = process.env.S3_BUCKET ?? '';
  const client = new S3Client({
    region: process.env.AWS_REGION,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
  });
  return {
    bucket,
    /** バケットの中のキーの一覧 */
    async keys(): Promise<string[]> {
      const res = await client.send(new ListObjectsV2Command({ Bucket: bucket }));
      return (res.Contents ?? []).map((item) => item.Key ?? '');
    },
    /** テストどうしが影響し合わないように、バケットを空にする */
    async clear(): Promise<void> {
      const keys = await this.keys();
      if (keys.length === 0) return;
      await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.map((Key) => ({ Key })) } }));
    },
    async exists(key: string): Promise<boolean> {
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch (error) {
        if (error instanceof NotFound) return false;
        throw error;
      }
    },
    /** 保存された中身と Content-Type */
    async get(key: string): Promise<{ body: Buffer; contentType: string | undefined }> {
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      return { body: Buffer.from((await res.Body?.transformToByteArray()) ?? []), contentType: res.ContentType };
    },
    destroy: () => client.destroy(),
  };
}

/** 署名付き URL（path-style：/バケット/キー?署名）から、S3 のキーを取り出す */
export function keyOf(photoUrl: string, bucket: string): string {
  const path = decodeURIComponent(new URL(photoUrl).pathname);
  return path.slice(`/${bucket}/`.length);
}
