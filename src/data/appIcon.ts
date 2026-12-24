function darkenHex(hex: string, ratio: number): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - ratio)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - ratio)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - ratio)));
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

export function buildAccentIconSvg(hex: string): string {
  const safe = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#0ea5e9';
  const deep = darkenHex(safe, 0.32);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${safe}"/>
      <stop offset="100%" stop-color="${deep}"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="30" fill="url(#g)"/>
  <rect x="6" y="6" width="116" height="116" rx="25" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="3"/>
  <text x="64" y="80" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-weight="900" font-size="52" letter-spacing="-2" fill="#ffffff">HZ</text>
</svg>`;
}

export function buildAccentIconSvgDataUrl(hex: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildAccentIconSvg(hex))}`;
}

export function applyFavicon(hex: string): void {
  if (typeof document === 'undefined') return;
  const href = buildAccentIconSvgDataUrl(hex);
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = 'image/svg+xml';
  link.href = href;
}

export async function buildAccentIconPngDataUrl(hex: string, size = 128): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(undefined);
        ctx.drawImage(img, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = buildAccentIconSvgDataUrl(hex);
  });
}
