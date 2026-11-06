import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export type Bucket = "private" | "public";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

let client: S3Client | undefined;

function s3(): S3Client {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${required("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: required("R2_ACCESS_KEY_ID"), secretAccessKey: required("R2_SECRET_ACCESS_KEY") },
  });
  return client;
}

function bucketName(bucket: Bucket): string {
  return required(bucket === "private" ? "R2_BUCKET_PRIVATE" : "R2_BUCKET_PUBLIC");
}

export async function downloadTo(bucket: Bucket, key: string, file: string): Promise<void> {
  const result = await s3().send(new GetObjectCommand({ Bucket: bucketName(bucket), Key: key }));
  if (!(result.Body instanceof Readable)) throw new Error(`Could not read ${key}`);
  await pipeline(result.Body, createWriteStream(file));
}

export async function uploadFile(bucket: Bucket, key: string, file: string, contentType: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: bucketName(bucket), Key: key, Body: await readFile(file), ContentType: contentType }));
}

export async function uploadBytes(bucket: Bucket, key: string, body: Uint8Array | string, contentType: string, cacheControl?: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: bucketName(bucket), Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl }));
}
