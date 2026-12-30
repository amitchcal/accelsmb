// Draws every AccelSMB app icon from one shape. Run with: node scripts/icons.mjs
import sharp from "sharp";
const draw = (scale, corner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${corner}" fill="#0a5c50"/>
<g transform="translate(256 256) scale(${scale}) translate(-256 -256)"><path fill="#fff" d="M228 112h56l136 286h-80L256 216 172 398H92z"/><circle cx="256" cy="356" r="42" fill="#f2a516"/></g></svg>`);
for (const [file, size, scale, corner] of [
  ["apps/web/public/icon-180.png", 180, 0.9, 0], ["apps/web/public/icon-192.png", 192, 1, 112], ["apps/web/public/icon-512.png", 512, 1, 112], ["apps/web/public/icon-maskable-512.png", 512, 0.72, 0],
  ["apps/mobile/assets/icon.png", 1024, 0.9, 0], ["apps/mobile/assets/adaptive-icon.png", 1024, 0.62, 0],
]) { const png = sharp(draw(scale, corner), { density: 300 }).resize(size, size); await (corner ? png : png.flatten({ background: "#0a5c50" })).png().toFile(file); }
