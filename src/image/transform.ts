import type { Rect } from '../core/layout';
import { blobToImage, canvasToJpeg, type LoadedImage } from './load';

export type Rotation = 0 | 90 | 180 | 270;

export function rotatedSize(w: number, h: number, rotation: Rotation): { w: number; h: number } {
  return rotation % 180 === 0 ? { w, h } : { w: h, h: w };
}

/** Draws `img` turned clockwise by `rotation` so that it fills the rotated size × scale. */
export function drawRotated(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  srcW: number,
  srcH: number,
  rotation: Rotation,
  scale: number,
): void {
  const r = rotatedSize(srcW, srcH, rotation);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(r.w / 2, r.h / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();
}

export async function bakeRotateCrop(src: LoadedImage, rotation: Rotation, crop: Rect): Promise<LoadedImage> {
  const img = await blobToImage(src.blob);
  const r = rotatedSize(src.width, src.height, rotation);
  const cx = Math.round(crop.x * r.w);
  const cy = Math.round(crop.y * r.h);
  const width = Math.max(1, Math.round(crop.w * r.w));
  const height = Math.max(1, Math.round(crop.h * r.h));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('A rajzolás nem támogatott ezen az eszközön.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(-cx, -cy);
  drawRotated(ctx, img, src.width, src.height, rotation, 1);
  const blob = await canvasToJpeg(canvas);
  canvas.width = 0;
  canvas.height = 0;
  return { blob, width, height };
}
