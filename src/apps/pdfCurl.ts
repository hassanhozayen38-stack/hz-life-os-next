/** Draw the exposed sheet and its curled underside in strips along a tilted crease. */
export function drawPdfCurl(surface: HTMLCanvasElement, page: HTMLCanvasElement, progress: number, direction: number, slant: number) {
  const width = Math.min(900, page.width);
  const height = Math.round(width * page.height / page.width);
  if (surface.width !== width) surface.width = width;
  if (surface.height !== height) surface.height = height;
  const ctx = surface.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (progress >= 1) return;
  ctx.save();
  if (direction > 0) { ctx.translate(width, 0); ctx.scale(-1, 1); }
  const bands = 44;
  const depth = progress * (0.5 + 0.5 * progress ** 2);
  const bow = Math.sin(Math.PI * progress);
  for (let band = 0; band < bands; band++) {
    const y = Math.floor(height * band / bands);
    const h = Math.ceil(height * (band + 1) / bands) - y;
    const curve = (band + 0.5) / bands - 0.5;
    const crease = Math.max(0, Math.min(width, width * (1 - depth + bow * (slant * curve - 0.08 * curve ** 2))));
    const tail = Math.min(crease, width - crease) * (0.94 - 0.35 * bow);
    if (crease <= 0 || h <= 0) continue;
    const fy = page.height / height;
    const fw = page.width / width;
    ctx.save();
    if (direction > 0) { ctx.translate(crease, 0); ctx.scale(-1, 1); }
    ctx.drawImage(page, direction > 0 ? (width - crease) * fw : 0, y * fy, crease * fw, h * fy, 0, y, crease, h);
    ctx.restore();
    const x = crease - tail;
    if (tail < 0.5) continue;
    const paper = ctx.createLinearGradient(x, 0, crease, 0);
    paper.addColorStop(0, '#c5bbaa');
    paper.addColorStop(0.14, '#eee8df');
    paper.addColorStop(0.53, '#faf6ee');
    paper.addColorStop(0.87, '#dfd6c9');
    paper.addColorStop(1, '#b8ad9d');
    ctx.fillStyle = paper;
    ctx.fillRect(x, y, tail, h);
    ctx.save();
    ctx.globalAlpha = 0.13;
    if (direction < 0) { ctx.translate(2 * x + tail, 0); ctx.scale(-1, 1); }
    ctx.drawImage(page, direction > 0 ? 0 : crease * fw, y * fy, (width - crease) * fw, h * fy, x, y, tail, h);
    ctx.restore();
    const shade = ctx.createLinearGradient(crease, 0, crease + 0.10 * width * bow, 0);
    shade.addColorStop(0, 'rgb(32 23 15 / .28)');
    shade.addColorStop(1, 'rgb(32 23 15 / 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(crease, y, width * 0.10 * bow, h);
  }
  ctx.restore();
}
