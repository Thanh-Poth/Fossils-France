import type { SiteType } from '../lib/types.ts';

/** Forme et couleur de chaque type de site : la forme seule suffit à les distinguer (daltonisme). */
export const SITE_STYLE: Record<SiteType, { color: string; shape: 'circle' | 'star' | 'square' | 'square-x' | 'triangle' | 'diamond' | 'hexagon' }> = {
  occurrence: { color: '#6a3d9a', shape: 'circle' },
  paleo: { color: '#b0306f', shape: 'star' },
  carriere: { color: '#8c5a2b', shape: 'square' },
  carriere_abandonnee: { color: '#7a7466', shape: 'square-x' },
  falaise: { color: '#2f4858', shape: 'triangle' },
  affleurement: { color: '#5a7a1f', shape: 'diamond' },
  inpg: { color: '#127a73', shape: 'hexagon' },
};

const SIZE = 22;

function path(ctx: CanvasRenderingContext2D, shape: string, s: number): void {
  const c = s / 2;
  const r = s / 2 - 2;
  ctx.beginPath();
  const poly = (n: number, rot: number, radius = r) => {
    for (let i = 0; i < n; i++) {
      const a = rot + (i * 2 * Math.PI) / n;
      const x = c + radius * Math.cos(a);
      const y = c + radius * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  switch (shape) {
    case 'circle':
      ctx.arc(c, c, r, 0, 2 * Math.PI);
      break;
    case 'square':
    case 'square-x':
      ctx.rect(2, 2, s - 4, s - 4);
      break;
    case 'triangle':
      ctx.moveTo(c, 1.5);
      ctx.lineTo(s - 1.5, s - 2);
      ctx.lineTo(1.5, s - 2);
      ctx.closePath();
      break;
    case 'diamond':
      poly(4, -Math.PI / 2);
      break;
    case 'hexagon':
      poly(6, 0);
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r + 1 : r * 0.48;
        const x = c + rr * Math.cos(a);
        const y = c + rr * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
  }
}

/** Dessine l'icône d'un type de site sur un canevas (aucune image externe). */
export function drawSiteIcon(type: SiteType, pixelRatio = 2): HTMLCanvasElement {
  const { color, shape } = SITE_STYLE[type];
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * pixelRatio;
  canvas.height = SIZE * pixelRatio;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas; // environnement sans rendu 2D (tests)
  ctx.scale(pixelRatio, pixelRatio);
  path(ctx, shape, SIZE);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  if (type === 'occurrence') {
    // Petite spirale d'ammonite.
    ctx.beginPath();
    for (let t = 0; t < 4 * Math.PI; t += 0.2) {
      const rr = 0.6 * t;
      const x = SIZE / 2 + rr * Math.cos(t);
      const y = SIZE / 2 + rr * Math.sin(t);
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (shape === 'square-x') {
    ctx.beginPath();
    ctx.moveTo(6, 6);
    ctx.lineTo(SIZE - 6, SIZE - 6);
    ctx.moveTo(SIZE - 6, 6);
    ctx.lineTo(6, SIZE - 6);
    ctx.stroke();
  }
  return canvas;
}

const urlCache = new Map<SiteType, string>();

export function siteIconUrl(type: SiteType): string {
  let url = urlCache.get(type);
  if (!url) {
    try {
      url = drawSiteIcon(type, 2).toDataURL('image/png');
    } catch {
      url = '';
    }
    urlCache.set(type, url);
  }
  return url;
}
