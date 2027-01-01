// Rasterize the existing app/icon.tsx mark for install surfaces.
import sharp from "sharp";
import { isotipoSvgMarkup } from "../src/brand/isotipo";

const mark = Buffer.from(isotipoSvgMarkup({ color: "#00311F" }));

async function icon(path: string, size: number, padding: number, alpha = false) {
  const background = { r: 255, g: 255, b: 255, alpha: alpha ? 0 : 1 };
  const output = sharp(mark).resize(size - 2 * padding).extend({
    top: padding, bottom: padding, left: padding, right: padding, background
  });
  if (!alpha) output.flatten({ background });
  await output.png().toFile(path);
}

async function generate() {
  for (const size of [192, 512]) {
    await icon(`public/brand/companion-${size}.png`, size, size / 8);
  }
  for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = `android/app/src/main/res/mipmap-${density}`;
    for (const name of ["ic_launcher", "ic_launcher_round"]) {
      await icon(`${dir}/${name}.png`, 48 * scale, 8 * scale);
    }
    await icon(`${dir}/ic_launcher_foreground.png`, 108 * scale, 24 * scale, true);
  }
}

void generate();
