import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const FFPROBE = [
  process.env.FFPROBE,
  "ffprobe",
  "C:\\Users\\USER\\tools\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffprobe.exe",
].filter((value): value is string => Boolean(value));

/** The raw genre tag from an audio file. Null when the file has no genre tag. */
export async function readAudioGenreTag(file: string): Promise<string | null> {
  let last = "ffprobe was not found";
  for (const bin of FFPROBE) {
    try {
      const { stdout } = await execFileAsync(
        bin,
        ["-v", "quiet", "-print_format", "json", "-show_entries", "format_tags", "-i", file],
        { windowsHide: true, maxBuffer: 2_000_000 },
      );
      const parsed = JSON.parse(stdout) as { format?: { tags?: Record<string, string> } };
      const tags = parsed.format?.tags ?? {};
      const key = Object.keys(tags).find((name) => name.toLowerCase() === "genre");
      return key ? (tags[key] ?? null) : null;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(`Could not read tags from ${file}: ${last}`);
}
