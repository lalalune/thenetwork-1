import { readFile, writeFile, mkdir } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const output = process.argv[2];
const mode = process.argv[3];
const site = join(root, "sites/ntwrk.party/dist");
const plugin = join(root, "plugins/openai");
const { chromium } = await import(pathToFileURL(join(root, "tools/vibestack/node_modules/playwright/index.mjs")).href);
const html = await readFile(join(site, "index.html"), "utf8");
const match = html.match(/<link rel="icon" href="\/(favicon-[a-f0-9]+\.svg)" type="image\/svg\+xml">/);
if (!match) throw new Error("The built site has no default brand SVG");
const mark = await readFile(join(site, match[1]), "utf8");
const manifest = JSON.parse(await readFile(join(plugin, "plugin.json"), "utf8"));
const assets = manifest.extensions["com.openai"].interface;
const rasters = [
  { path: resolve(plugin, assets.composerIcon), size: 128, name: "Composer icon", display: 24 },
  { path: resolve(plugin, assets.logo), size: 512, name: "Package logo", display: 80 },
];
const browser = await chromium.launch({ headless: true, args: ["--disable-background-networking"] });
const recording = join(output, mode, "recording");
await mkdir(recording, { recursive: true });
const context = await browser.newContext({
  viewport: { width: 460, height: 160 },
  recordVideo: { dir: recording, size: { width: 460, height: 160 } },
});
await context.route(/^https?:\/\//, route => route.abort());
const page = await context.newPage();
const results = [];
for (const asset of rasters) {
  const resized = mark.replace("<svg ", `<svg width="${asset.size}" height="${asset.size}" `);
  const expected = await page.evaluate(async ({ svg, size }) => {
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    canvas.getContext("2d").drawImage(image, 0, 0, size, size);
    return canvas.toDataURL("image/png").split(",")[1];
  }, { svg: resized, size: asset.size });
  if (mode === "after") await writeFile(asset.path, Buffer.from(expected, "base64"));
  const bytes = await readFile(asset.path);
  const current = bytes.toString("base64");
  const equivalence = await page.evaluate(async ({ current, expected, size }) => {
    const pixels = async b64 => {
      const image = new Image();
      image.src = "data:image/png;base64," + b64;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      return { width: image.naturalWidth, height: image.naturalHeight, data: ctx.getImageData(0, 0, size, size).data };
    };
    const original = await pixels(current);
    const approved = await pixels(expected);
    return {
      width: original.width, height: original.height,
      samePixels: original.data.every((value, i) => value === approved.data[i]),
      cornerAlpha: original.data[3],
    };
  }, { current, expected, size: asset.size });
  if (equivalence.width !== asset.size || equivalence.height !== asset.size ||
      equivalence.samePixels !== (mode === "after") || bytes.length > 5 * 1024 * 1024) {
    throw new Error("Asset failed its expected size or brand comparison");
  }
  results.push({ ...equivalence, name: asset.name, display: asset.display, current, bytes: bytes.length });
}
const images = results.map(a => `<figure><img alt="${a.name}" src="data:image/png;base64,${a.current}" width="${a.display}" height="${a.display}"><figcaption>${a.name}</figcaption></figure>`).join("");
await page.setContent(`<!doctype html><html lang="en"><title>Package assets</title><style>
  *{box-sizing:border-box}body{margin:0;font:13px system-ui;display:grid;grid-template-columns:1fr 1fr}
  section{height:160px;display:flex;align-items:center;justify-content:space-evenly;background:#f9f9f9;color:#1c1c1c}
  section+section{background:#252525;color:#eee}figure{margin:0;text-align:center;width:98px;display:grid;grid-template-rows:88px auto;gap:8px;justify-items:center;align-items:center}
  img{display:block}
</style><section aria-label="Light surface">${images}</section><section aria-label="Dark surface">${images}</section>`);
await page.locator("img").evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
await page.screenshot({ path: join(output, mode, "preview.png") });
await page.waitForTimeout(900);
await context.close();
await browser.close();
const proof = { mode, chromium: browser.version(), builtSvg: match[1], assets: results.map(({ current, display, ...r }) => r) };
await writeFile(join(output, mode, "proof.json"), JSON.stringify(proof, null, 2) + "\n");
console.log(JSON.stringify(proof));
