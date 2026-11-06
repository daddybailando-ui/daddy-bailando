/**
 * Builds the logo and favicon files from the supplied logo: node scripts/make-icons.mjs
 * Source: design/logo-source.webp (round badge on black).
 * Output: src/assets/logo.png (round, transparent), src/app/icon.png, src/app/apple-icon.png, src/app/favicon.ico
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const source = "design/logo-source.webp";
const { width } = await sharp(source).metadata();
const radius = Math.round(width / 2);
const mask = Buffer.from(
  `<svg width="${width}" height="${width}"><circle cx="${radius}" cy="${radius}" r="${radius}" fill="#fff"/></svg>`,
);

async function round(size) {
  return sharp(source)
    .resize(size, size)
    .composite([{ input: await sharp(mask).resize(size, size).png().toBuffer(), blend: "dest-in" }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

await mkdir("src/assets", { recursive: true });
await writeFile("src/assets/logo.png", await round(160));
await writeFile("src/app/icon.png", await round(192));
await writeFile(
  "src/app/apple-icon.png",
  await sharp(source).resize(180, 180).flatten({ background: "#0e0e12" }).png().toBuffer(),
);

// favicon.ico with 16, 32 and 48 px PNG images
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map((size) => round(size)));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = images.map((image, index) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(sizes[index], 0);
  entry.writeUInt8(sizes[index], 1);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(image.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += image.length;
  return entry;
});
await writeFile("src/app/favicon.ico", Buffer.concat([header, ...entries, ...images]));
console.log("icons written");
