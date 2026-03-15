import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

const endpoint = process.env.MINIO_ENDPOINT || "http://localhost:9000";
const accessKey = process.env.MINIO_ACCESS_KEY || "";
const secretKey = process.env.MINIO_SECRET_KEY || "";
const bucket = process.env.MINIO_BUCKET || "content-studio";

let _client: S3Client | null = null;

function getClient(): S3Client {
  if (!_client) {
    _client = new S3Client({
      endpoint,
      region: "us-east-1",
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
      forcePathStyle: true, // required for MinIO
    });
  }
  return _client;
}

export async function uploadFile(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<string> {
  const client = getClient();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  );
  // Return the public URL (MinIO serves files at /bucket/key)
  return `${endpoint}/${bucket}/${key}`;
}

export async function getFile(key: string): Promise<Buffer> {
  const client = getClient();
  const res = await client.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  const stream = res.Body;
  if (!stream) throw new Error("Empty response from S3");
  // Read stream to buffer
  const chunks: Uint8Array[] = [];
  // @ts-expect-error - stream is AsyncIterable in Node
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function deleteFile(key: string): Promise<void> {
  const client = getClient();
  await client.send(
    new DeleteObjectCommand({ Bucket: bucket, Key: key }),
  );
}

export function getPublicUrl(key: string): string {
  return `${endpoint}/${bucket}/${key}`;
}

export { bucket, endpoint };
