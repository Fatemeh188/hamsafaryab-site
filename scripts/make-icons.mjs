// تولید آیکون‌های PWA از لوگوی اصلی:  npm run icons   (نیازمند sharp)
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const mark = (pad = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${64 + pad * 2} ${64 + pad * 2}">
<rect x="${-pad}" y="${-pad}" width="${64 + pad * 2}" height="${64 + pad * 2}" fill="#0d2b6e"/>
<rect width="64" height="64" rx="${pad ? 0 : 16}" fill="#0d2b6e"/>
<path d="M44 6.5a8.5 8.5 0 0 1 8.5 8.5c0 6.2-8.5 13-8.5 13s-8.5-6.8-8.5-13A8.5 8.5 0 0 1 44 6.5z" fill="#6ea0ff"/>
<circle cx="44" cy="15" r="3.2" fill="#0d2b6e"/>
<path d="M9 47.5V41c0-1.7.6-3.3 1.7-4.6l3.4-4.1a7 7 0 0 1 5.4-2.5h14.4a7 7 0 0 1 5.5 2.7l3 4.1c.9 1.2 1.4 2.7 1.4 4.2v6.7a2 2 0 0 1-2 2h-3.4a2 2 0 0 1-2-1.8H16.4a2 2 0 0 1-2 1.8H11a2 2 0 0 1-2-2z" fill="#fff"/>
<path d="M17.5 36.5l2.4-3a3.5 3.5 0 0 1 2.7-1.3h10v4.3z" fill="#9bbcf5"/>
<path d="M35.8 31.2h2.2a3.5 3.5 0 0 1 2.8 1.4l2 2.8c.2.3-.1.7-.4.7h-6.6z" fill="#9bbcf5"/>
<circle cx="19" cy="48" r="4.3" fill="#0d2b6e" stroke="#fff" stroke-width="1.5"/>
<circle cx="45" cy="48" r="4.3" fill="#0d2b6e" stroke="#fff" stroke-width="1.5"/>
</svg>`;

await mkdir("public/icons", { recursive: true });
const png = (svg, size, out) => sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png().toFile(out);
await png(mark(0), 192, "public/icons/icon-192.png");
await png(mark(0), 512, "public/icons/icon-512.png");
await png(mark(12), 512, "public/icons/maskable-512.png"); // ناحیه امن برای maskable
await png(mark(0), 180, "app/apple-icon.png");
await writeFile("app/icon.svg", mark(0));
console.log("آیکون‌ها ساخته شد");
