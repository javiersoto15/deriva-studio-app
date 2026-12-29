// scripts/photo-bucket.ts — bucket constants and upload shared by
// upload-photos.ts and replace-photo.ts. Importing it has no side effects.

import { promises as fs } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

export const BUCKET = "deriva-photos";
export const VERSION_PREFIX = "v2";
export const WIDTHS = [480, 960, 1440, 1920] as const;
export const FORMATS = [
  { ext: "avif", mime: "image/avif", quality: 55 },
  { ext: "webp", mime: "image/webp", quality: 75 },
  { ext: "jpg", mime: "image/jpeg", quality: 82 }
] as const;

export type UploadFile = {
  slug: string;
  width: number;
  format: (typeof FORMATS)[number]["ext"];
  buffer: Buffer;
  contentType: string;
};

function runGcloud(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("gcloud", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`gcloud exited ${code}: ${stderr.trim()}`));
    });
  });
}

export async function upload(file: UploadFile): Promise<void> {
  const key = `${VERSION_PREFIX}/${file.slug}-${file.width}.${file.format}`;
  // Write to a temp file, then `gcloud storage cp` it. We set the
  // metadata flags directly on the cp call so the object lands with the
  // right Content-Type + Cache-Control on first upload.
  const tmp = path.join(tmpdir(), `deriva-upload-${process.pid}-${Date.now()}-${path.basename(key)}`);
  await fs.writeFile(tmp, file.buffer);
  try {
    await runGcloud([
      "storage",
      "cp",
      tmp,
      `gs://${BUCKET}/${key}`,
      `--content-type=${file.contentType}`,
      "--cache-control=public, max-age=300",
      "--quiet"
    ]);
  } finally {
    await fs.unlink(tmp).catch(() => undefined);
  }
  const kb = (file.buffer.length / 1024).toFixed(0);
  console.log(`  ✓ ${key.padEnd(40)} ${kb} KB`);
}
