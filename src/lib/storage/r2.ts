import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { SongRow } from "@/lib/db/schema";

export type Bucket = "private" | "public";

/** True when Cloudflare R2 credentials are configured. */
export function storageConfigured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_PRIVATE,
  );
}

let client: S3Client | null = null;

function s3(): S3Client {
  if (!storageConfigured()) throw new Error("Cloudflare R2 is not configured");
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    },
    // Browser uploads cannot send the default checksum. Requiring it makes every signed upload fail.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

export function bucketName(bucket: Bucket): string {
  const name = bucket === "private" ? process.env.R2_BUCKET_PRIVATE : process.env.R2_BUCKET_PUBLIC;
  if (!name) throw new Error(`R2 ${bucket} bucket is not configured`);
  return name;
}

/** Signed address the browser uploads to directly (FR-ADM-02), valid for 10 minutes. */
export async function signedUploadUrl(
  bucket: Bucket,
  key: string,
  contentType: string,
  expiresInSeconds = 600,
): Promise<string> {
  return getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: bucketName(bucket), Key: key, ContentType: contentType }),
    { expiresIn: expiresInSeconds },
  );
}

/**
 * Signed, expiring address for a private file. Streaming addresses use 10 minutes (FR-PLAY-09);
 * download links stream the original through a signed address (FR-SHOP-09).
 */
export async function signedDownloadUrl(
  key: string,
  options: { expiresInSeconds?: number; downloadName?: string; bucket?: Bucket } = {},
): Promise<string> {
  const { expiresInSeconds = 600, downloadName, bucket = "private" } = options;
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: bucketName(bucket),
      Key: key,
      ResponseContentDisposition: downloadName
        ? `attachment; filename="${downloadName.replace(/"/g, "")}"`
        : undefined,
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function putObject(
  bucket: Bucket,
  key: string,
  body: Uint8Array | Buffer | string,
  contentType: string,
): Promise<void> {
  await s3().send(
    new PutObjectCommand({ Bucket: bucketName(bucket), Key: key, Body: body, ContentType: contentType }),
  );
}

export async function getObjectBytes(bucket: Bucket, key: string): Promise<Uint8Array> {
  const result = await s3().send(new GetObjectCommand({ Bucket: bucketName(bucket), Key: key }));
  if (!result.Body) throw new Error(`Empty object: ${key}`);
  return result.Body.transformToByteArray();
}

export async function deleteObject(bucket: Bucket, key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucketName(bucket), Key: key }));
}

async function listObjects(bucket: Bucket, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let continuationToken: string | undefined;
  do {
    const result = await s3().send(
      new ListObjectsV2Command({
        Bucket: bucketName(bucket),
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );
    keys.push(...(result.Contents ?? []).flatMap((object) => (object.Key ? [object.Key] : [])));
    continuationToken = result.NextContinuationToken;
  } while (continuationToken);
  return keys;
}

/** Deletes only objects in this song's storage namespaces; callers must preflight database links first. */
export async function deleteSongObjects(song: SongRow): Promise<void> {
  const privatePrefixes = [
    `songs/${song.id}/`,
    `masters/${song.id}/`,
    `covers-private/${song.id}.`,
    `covers-source/${song.id}.`,
    `rights/${song.id}.`,
  ];
  const publicPrefixes = [`covers/${song.id}-`];
  if (song.coverKey && /^covers\/[A-Za-z0-9._-]+$/.test(song.coverKey)) {
    publicPrefixes.push(`${song.coverKey}-`);
  }

  const [privateKeys, publicKeys] = await Promise.all([
    Promise.all(privatePrefixes.map((prefix) => listObjects("private", prefix))),
    Promise.all(publicPrefixes.map((prefix) => listObjects("public", prefix))),
  ]);
  const allowedPrivate = new Set(privatePrefixes);
  const allowedPublic = new Set(publicPrefixes);
  const keysToDelete = [
    ...new Set(
      privateKeys
        .flat()
        .filter((key) => [...allowedPrivate].some((prefix) => key.startsWith(prefix))),
    ).values(),
  ].map((key) => ({ bucket: "private" as const, key }));
  const publicToDelete = [
    ...new Set(
      publicKeys
        .flat()
        .filter((key) => [...allowedPublic].some((prefix) => key.startsWith(prefix))),
    ).values(),
  ].map((key) => ({ bucket: "public" as const, key }));

  for (const object of [...keysToDelete, ...publicToDelete]) {
    await deleteObject(object.bucket, object.key);
  }
}

/** Storage layout. Originals, streaming copies, previews and peaks are private. */
export const keys = {
  original: (songId: string, ext: string) => `songs/${songId}/original.${ext}`,
  stream: (songId: string) => `songs/${songId}/stream.m4a`,
  preview: (songId: string) => `songs/${songId}/preview.m4a`,
  peaks: (songId: string) => `songs/${songId}/peaks.json`,
  cover: (songId: string) => `covers/${songId}`,
  coverSource: (songId: string, ext: string) => `covers-source/${songId}.${ext}`,
  rightsDocument: (songId: string, ext: string) => `rights/${songId}.${ext}`,
  pressKit: (version: string) => `press/press-kit-${version}.zip`,
};
