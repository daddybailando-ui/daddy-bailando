// One-off: lists imported files and shows which audio files have a cover next to them.
import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "" },
});
const names = [];
let token;
do {
  const out = await client.send(new ListObjectsV2Command({ Bucket: process.env.R2_BUCKET_PRIVATE, Prefix: "imports/catalogue-1/", ContinuationToken: token }));
  for (const o of out.Contents ?? []) names.push(o.Key.split("/").pop());
  token = out.NextContinuationToken;
} while (token);
const audio = names.filter((n) => /\.m4a$/.test(n));
const covers = new Set(names.filter((n) => /\.(png|jpe?g)$/.test(n)).map((n) => n.replace(/\.[^.]+$/, "")));
console.log("audio", audio.length, "covers", covers.size);
console.log("audio without cover:", audio.filter((n) => !covers.has(n.replace(/\.m4a$/, ""))).join("\n  "));
