// news-image-20261129 — entry program.
//
// What this program does, in plain terms: the picture for the entry is the
// file entry.png that sits next to this source file. When the grader runs
// the program it must place that picture at /output/entry.png, byte for
// byte, every single time. So the whole job here is one faithful copy,
// plus a self-check that complains loudly (on stderr, never by changing
// the copy) if the picture ever breaks the contest limits.

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The picture's home: the folder this file lives in.
const here = fileURLToPath(new URL(".", import.meta.url));
const picturePath = join(here, "entry.png");

// Where the grader wants the picture. Locally, MAKEFUN_OUTPUT_DIR can
// stand in for /output so a dry run does not need root's folders.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const outPath = join(outDir, "entry.png");

// Step 1: the copy itself. Deterministic by construction — same input
// bytes in, same output bytes out, on every run. The output folder is
// created first so a local dry run works even where /output (or the
// stand-in named by MAKEFUN_OUTPUT_DIR) does not exist yet.
mkdirSync(outDir, { recursive: true });
copyFileSync(picturePath, outPath);

// Step 2: measure the picture we just shipped and warn about any limit
// it crosses. The limits come straight from the bounty rules: at most
// 1 MiB (1048576 bytes) and at most 1024 x 1024 pixels, and the bytes
// must really be a PNG or a JPEG (the name proves nothing).
const LIMITS = { maxBytes: 1048576, maxWidth: 1024, maxHeight: 1024 };

const bytes = readFileSync(picturePath);
const warnings = checkPicture(bytes, LIMITS);
for (const warning of warnings) {
  console.error(`entry.png warning: ${warning}`);
}
if (warnings.length === 0) {
  console.error(
    `entry.png ok: ${bytes.length} bytes, copied to ${outPath}`,
  );
}

// Work out the pixel size from the header bytes alone.
// PNG: the IHDR chunk starts at byte 8; width and height are the two
// big-endian 32-bit numbers at offsets 16 and 20.
// JPEG: walk the segments after the SOI marker until a start-of-frame
// segment (0xC0-0xCF, except 0xC4, 0xC8, 0xCC) shows its dimensions.
function pictureSize(
  data: Buffer,
): { width: number; height: number } | null {
  const isPng =
    data.length >= 24 &&
    data[0] === 0x89 &&
    data[1] === 0x50 && // P
    data[2] === 0x4e && // N
    data[3] === 0x47; // G
  if (isPng) {
    return {
      width: data.readUInt32BE(16),
      height: data.readUInt32BE(20),
    };
  }

  const isJpeg = data.length >= 4 && data[0] === 0xff && data[1] === 0xd8;
  if (isJpeg) {
    let pos = 2;
    while (pos + 4 <= data.length) {
      if (data[pos] !== 0xff) return null;
      const marker = data[pos + 1];
      const segLen = data.readUInt16BE(pos + 2);
      const isFrame =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;
      if (isFrame && pos + 9 <= data.length) {
        return {
          height: data.readUInt16BE(pos + 5),
          width: data.readUInt16BE(pos + 7),
        };
      }
      if (segLen < 2) return null;
      pos += 2 + segLen;
    }
  }
  return null;
}

// Compare a picture against the contest limits; returns one human line
// per problem found, or an empty list when the picture is inside them.
function checkPicture(
  data: Buffer,
  limits: { maxBytes: number; maxWidth: number; maxHeight: number },
): string[] {
  const problems: string[] = [];
  if (data.length > limits.maxBytes) {
    problems.push(
      `${data.length} bytes is over the ${limits.maxBytes}-byte cap`,
    );
  }
  const size = pictureSize(data);
  if (size === null) {
    problems.push("header is neither PNG nor JPEG, size unreadable");
  } else if (size.width > limits.maxWidth || size.height > limits.maxHeight) {
    problems.push(
      `${size.width}x${size.height} pixels is over the ` +
        `${limits.maxWidth}x${limits.maxHeight} cap`,
    );
  }
  return problems;
}
