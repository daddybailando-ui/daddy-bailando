// One-off: prints the pixel size of every cover image in a folder tree.
import { readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "../worker/node_modules/sharp/lib/index.js";

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith("._")) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else if (/\.(png|jpe?g|webp)$/i.test(e.name)) out.push(full);
  }
  return out;
}
const sizes = new Map();
for (const file of await walk(process.argv[2])) {
  const m = await sharp(file).metadata();
  const key = `${m.width}x${m.height}`;
  sizes.set(key, [...(sizes.get(key) ?? []), path.basename(file)]);
}
for (const [size, files] of sizes) console.log(size, files.length, files.length <= 3 ? files.join("; ") : "");
