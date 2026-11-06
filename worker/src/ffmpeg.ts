import { spawn } from "node:child_process";
import { PeakAccumulator } from "./peaks.js";

function run(command: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${command} exited with ${code}: ${stderr.slice(-600)}`));
    });
  });
}

export async function probeDuration(file: string): Promise<number> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const seconds = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("Could not read the audio length");
  return seconds;
}

export type Loudness = {
  inputI: number;
  inputTP: number;
  inputLRA: number;
  inputThresh: number;
  targetOffset: number;
};

const TARGET = "I=-14:TP=-1.5:LRA=11";

/** First loudnorm pass: measures integrated loudness (LUFS) of the original. */
export async function measureLoudness(file: string): Promise<Loudness> {
  const { stderr } = await run("ffmpeg", [
    "-hide_banner", "-nostats", "-i", file, "-vn", "-af", `loudnorm=${TARGET}:print_format=json`, "-f", "null", "-",
  ]);
  const match = /\{[\s\S]*?\}/.exec(stderr.slice(stderr.lastIndexOf("[Parsed_loudnorm")));
  if (!match) throw new Error("Could not measure loudness");
  const json = JSON.parse(match[0]) as Record<string, string>;
  return {
    inputI: Number(json.input_i),
    inputTP: Number(json.input_tp),
    inputLRA: Number(json.input_lra),
    inputThresh: Number(json.input_thresh),
    targetOffset: Number(json.target_offset),
  };
}

function loudnormFilter(l: Loudness): string {
  return `loudnorm=${TARGET}:measured_I=${l.inputI}:measured_TP=${l.inputTP}:measured_LRA=${l.inputLRA}:measured_thresh=${l.inputThresh}:offset=${l.targetOffset}:linear=true`;
}

/** Normalised streaming copy: AAC in an MP4 container, ready for progressive streaming. */
export async function makeStreamCopy(input: string, output: string, loudness: Loudness): Promise<void> {
  await run("ffmpeg", [
    "-y", "-hide_banner", "-i", input, "-vn", "-af", loudnormFilter(loudness),
    "-ar", "44100", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", output,
  ]);
}

/** Short preview with fade in and out (FR-ADM-03). Starts about a fifth into the song. */
export async function makePreview(
  input: string,
  output: string,
  durationSeconds: number,
  previewSeconds: number,
  loudness: Loudness,
): Promise<void> {
  const length = Math.min(previewSeconds, durationSeconds);
  const start = durationSeconds > previewSeconds + 10 ? Math.min(durationSeconds * 0.2, durationSeconds - previewSeconds) : 0;
  const fadeOutStart = Math.max(0, length - 2);
  await run("ffmpeg", [
    "-y", "-hide_banner", "-ss", start.toFixed(2), "-t", length.toFixed(2), "-i", input, "-vn",
    "-af", `${loudnormFilter(loudness)},afade=t=in:st=0:d=1.5,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2`,
    "-ar", "44100", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", output,
  ]);
}

/** Mono 8 kHz PCM piped into the peaks accumulator. The browser never decodes the audio. */
export function computePeaks(input: string, durationSeconds: number, buckets = 1000): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const sampleRate = 8000;
    const accumulator = new PeakAccumulator(Math.ceil(durationSeconds * sampleRate), buckets);
    const child = spawn("ffmpeg", ["-hide_banner", "-nostats", "-i", input, "-vn", "-ac", "1", "-ar", String(sampleRate), "-f", "s16le", "-"]);
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.stdout.on("data", (chunk: Buffer) => accumulator.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(accumulator.result());
      else reject(new Error(`ffmpeg peaks failed: ${stderr.slice(-400)}`));
    });
  });
}

export type MasterTags = { title: string; artist: string; isrc: string | null; album: string | null };

/** Download master in one format, with title, artist, ISRC and cover embedded (FR-SHOP-15). */
export async function makeMaster(
  input: string,
  output: string,
  format: "m4a" | "mp3" | "wav",
  tags: MasterTags,
  coverJpeg: string | null,
): Promise<void> {
  const metadata = ["-metadata", `title=${tags.title}`, "-metadata", `artist=${tags.artist}`];
  if (tags.isrc) metadata.push("-metadata", `isrc=${tags.isrc}`, "-metadata", `TSRC=${tags.isrc}`);
  if (tags.album) metadata.push("-metadata", `album=${tags.album}`);

  if (format === "wav" || !coverJpeg) {
    const codec = format === "wav" ? ["-c:a", "pcm_s16le"] : format === "mp3" ? ["-c:a", "libmp3lame", "-b:a", "320k"] : ["-c:a", "aac", "-b:a", "256k"];
    await run("ffmpeg", ["-y", "-hide_banner", "-i", input, "-vn", ...codec, ...metadata, ...(format === "m4a" ? ["-movflags", "+faststart"] : []), output]);
    return;
  }
  if (format === "mp3") {
    await run("ffmpeg", [
      "-y", "-hide_banner", "-i", input, "-i", coverJpeg, "-map", "0:a", "-map", "1:v",
      "-c:a", "libmp3lame", "-b:a", "320k", "-c:v", "mjpeg", "-id3v2_version", "3",
      "-metadata:s:v", "title=Cover", "-metadata:s:v", "comment=Cover (front)", ...metadata, output,
    ]);
    return;
  }
  await run("ffmpeg", [
    "-y", "-hide_banner", "-i", input, "-i", coverJpeg, "-map", "0:a", "-map", "1:v",
    "-c:a", "aac", "-b:a", "256k", "-c:v", "mjpeg", "-disposition:v:0", "attached_pic",
    "-movflags", "+faststart", ...metadata, output,
  ]);
}
