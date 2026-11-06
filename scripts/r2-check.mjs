// One-off check that the R2 keys work: lists buckets, then writes, reads and deletes a test object.
import { DeleteObjectCommand, GetBucketCorsCommand, GetObjectCommand, ListBucketsCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "" },
});
const bucket = process.argv[2] === "public" ? process.env.R2_BUCKET_PUBLIC ?? "" : process.env.R2_BUCKET_PRIVATE ?? "";
console.log("bucket:", bucket);

async function step(label, fn) {
  try {
    const out = await fn();
    console.log(label, "ok", out ?? "");
  } catch (error) {
    console.log(label, "ERROR", error?.name, error?.message);
  }
}

await step("cors", async () => JSON.stringify((await client.send(new GetBucketCorsCommand({ Bucket: bucket }))).CORSRules));
await step("write", () => client.send(new PutObjectCommand({ Bucket: bucket, Key: "healthcheck.txt", Body: "ok" })).then(() => ""));
await step("read", async () => (await client.send(new GetObjectCommand({ Bucket: bucket, Key: "healthcheck.txt" }))).Body.transformToString());
await step("delete", () => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: "healthcheck.txt" })).then(() => ""));
