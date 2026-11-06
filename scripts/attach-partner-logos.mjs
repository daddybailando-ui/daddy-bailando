/**
 * Uploads partner logos from design/partner-logos to the public bucket and sets partners.logo_key.
 * Usage: node --env-file=.env.local scripts/attach-partner-logos.mjs
 * File names are matched to the partner by site address below.
 */
import { readFile } from "node:fs/promises";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import postgres from "postgres";
import sharp from "sharp";

const LOGOS = [
  { file: "design/partner-logos/radio-femern-fm.png", key: "partners/radio-femern-fm.webp", url: "https://www.femernfm.dk/" },
  { file: "design/partner-logos/radio-dexter.jpg", key: "partners/radio-dexter.webp", url: "https://www.radio-dexter.dk/" },
];

const client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "" },
});
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, connect_timeout: 30 });

for (const logo of LOGOS) {
  const body = await sharp(await readFile(logo.file))
    .resize({ width: 480, withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_PUBLIC,
      Key: logo.key,
      Body: body,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  const updated = await sql`update partners set logo_key = ${logo.key}, updated_at = now() where url = ${logo.url} returning name`;
  console.log("uploaded", logo.key, "->", updated.map((row) => row.name).join(", ") || "no matching partner");
}
await sql.end();
