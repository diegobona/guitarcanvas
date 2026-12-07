// Public-domain art is fetched at authoring time; visitors only load local WebP assets.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { inspirations } from "../lib/ai/inspiration";
import { getAiPickguardShape, getAiPickupLayout } from "../lib/ai/pickguardOptions";

async function main() {
  await mkdir("public/inspiration", { recursive: true });
  await mkdir("build/gallery", { recursive: true });
  const sources: Record<string, { title: string; artist: string; url: string; imageUrl: string; license: string }> = {};
  const images = new Map<number, Buffer>();
  for (const id of new Set(inspirations.map(item => item.artId))) {
    const response = await fetch(`https://api.artic.edu/api/v1/artworks/${id}?fields=id,title,artist_title,image_id,is_public_domain`, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Metadata ${id}: ${response.status}`);
    const { data, config } = await response.json() as { data: { is_public_domain: boolean; image_id: string; title: string; artist_title: string }; config: { iiif_url: string } };
    if (data.is_public_domain !== true || !data.image_id) throw new Error(`Not open-access: ${id}`);
    const imageUrl = `${config.iiif_url}/${data.image_id}/full/843,/0/default.jpg`;
    const sourceFile = `build/gallery/${id}.jpg`;
    let bytes: Buffer;
    try { bytes = await readFile(sourceFile); } catch {
      const image = await fetch(imageUrl, { signal: AbortSignal.timeout(30000) });
      if (!image.ok || !image.headers.get("Content-Type")?.includes("image")) throw new Error(`Image ${id}: ${image.status}`);
      bytes = Buffer.from(await image.arrayBuffer()); await writeFile(sourceFile, bytes);
    }
    // This textile was photographed on a gray mount; use only the patterned fabric.
    images.set(id, id === 149052 ? await sharp(bytes).extract({left:190,top:240,width:430,height:1200}).jpeg({quality:95}).toBuffer() : bytes);
    sources[id] = { title: data.title, artist: data.artist_title, url: `https://www.artic.edu/artworks/${id}`, imageUrl, license: "CC0 / Public domain — Art Institute of Chicago" };
  }
  await writeFile("lib/ai/inspiration-sources.json", JSON.stringify(sources, null, 2) + "\n");
  for (const item of inspirations) {
    if (process.argv.includes("--textile-only") && item.artId !== 149052) continue;
    const shape = getAiPickguardShape(item.shape);
    const layout = getAiPickupLayout(item.shape, shape.defaultLayout);
    const holes = layout.openings.map(([x,y,w,h,rot=0,r=Math.min(12,h/2)]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" transform="rotate(${rot} ${x+w/2} ${y+h/2})"/>`).join("")
      + shape.controls.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")
      + shape.screws.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.25"/>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${shape.width}" height="${shape.height}" viewBox="0 0 ${shape.width} ${shape.height}"><defs><mask id="guard"><path d="${shape.edge}" fill="white"/><g fill="black">${holes}</g></mask></defs><g mask="url(#guard)"><image href="data:image/jpeg;base64,${images.get(item.artId)!.toString("base64")}" width="${shape.width}" height="${shape.height}" preserveAspectRatio="xMidYMid slice"/><path d="${shape.edge}" fill="none" stroke="#fff4df" stroke-opacity=".6" stroke-width="2"/></g></svg>`;
    await sharp(Buffer.from(svg), { density: 180 }).trim().resize(520, 640, { fit: "inside" }).extend({ top: 35, bottom: 35, left: 35, right: 35, background: "#00000000" }).resize(640, 760, { fit:"contain", background:"#00000000" }).webp({ quality:88, effort:6 }).toFile(`public/inspiration/${item.shape}.webp`);
  }
  const tiles = await Promise.all(inspirations.map(async (item,i)=>({input:await sharp(`public/inspiration/${item.shape}.webp`).flatten({background:item.color}).resize(192,228).toBuffer(),left:(i%5)*192,top:Math.floor(i/5)*228})));
  await sharp({create:{width:960,height:684,channels:3,background:"white"}}).composite(tiles).png().toFile("build/gallery/contact-sheet.png");
  console.log(`Rendered ${inspirations.length} guards from ${images.size} verified public-domain artworks.`);
}
main().catch(error => { console.error(error); process.exitCode=1; });
