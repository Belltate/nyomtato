import type { Rect } from '../core/layout';
import { blobToImage, type LoadedImage } from '../image/load';
import { bakeRotateCrop, drawRotated, rotatedSize, type Rotation } from '../image/transform';
import { errorMessage, h, toast } from './dom';

const MIN_CROP = 0.05;
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
const PREVIEW_MAX_PX = 1600;

export function openCropEditor(image: LoadedImage): Promise<LoadedImage | null> {
  return new Promise((resolve) => {
    let rotation: Rotation = 0;
    let crop: Rect = { ...FULL };
    let source: HTMLImageElement | null = null;

    const canvas = h('canvas', { class: 'base' });
    const box = h('div', { class: 'crop-box' });
    const handles = [0, 1, 2, 3].map(() => h('div', { class: 'handle' }));
    const stage = h('div', { class: 'editor-stage crop-stage' }, h('div', { class: 'crop-clip' }, canvas, box), ...handles);
    const doneBtn = h('button', { class: 'primary' }, 'Kész');
    const overlay = h(
      'div',
      { class: 'overlay' },
      h('div', { class: 'overlay-bar' },
        h('button', { class: 'ghost', onclick: () => finish(null) }, '✕ Mégse'),
        h('span', { class: 'grow' }, 'Vágás és forgatás')),
      h('div', { class: 'overlay-body' }, stage),
      h('div', { class: 'overlay-actions' },
        h('button', { 'aria-label': 'Forgatás balra', onclick: () => rotate(270) }, '⟲'),
        h('button', { 'aria-label': 'Forgatás jobbra', onclick: () => rotate(90) }, '⟳'),
        h('button', { onclick: () => { crop = { ...FULL }; update(); } }, 'Teljes kép'),
        doneBtn),
    );
    const observer = new ResizeObserver(() => update());

    function finish(result: LoadedImage | null) {
      observer.disconnect();
      overlay.remove();
      resolve(result);
    }

    function rotate(delta: 90 | 270) {
      rotation = ((rotation + delta) % 360) as Rotation;
      crop = { ...FULL };
      void drawBase();
    }

    async function drawBase() {
      source ??= await blobToImage(image.blob);
      const r = rotatedSize(image.width, image.height, rotation);
      const scale = Math.min(1, PREVIEW_MAX_PX / Math.max(r.w, r.h));
      canvas.width = Math.round(r.w * scale);
      canvas.height = Math.round(r.h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawRotated(ctx, source, image.width, image.height, rotation, scale);
      stage.style.width = `min(100%, calc((100dvh - 190px) * ${r.w / r.h}))`;
      update();
    }

    function update() {
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      Object.assign(box.style, {
        left: `${crop.x * W}px`,
        top: `${crop.y * H}px`,
        width: `${crop.w * W}px`,
        height: `${crop.h * H}px`,
      });
      const corners = [
        [crop.x, crop.y],
        [crop.x + crop.w, crop.y],
        [crop.x + crop.w, crop.y + crop.h],
        [crop.x, crop.y + crop.h],
      ];
      handles.forEach((el, i) => {
        el.style.left = `${corners[i][0] * W}px`;
        el.style.top = `${corners[i][1] * H}px`;
      });
    }

    function dragTo(i: number, e: PointerEvent) {
      const rect = stage.getBoundingClientRect();
      const px = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      const py = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
      let left = crop.x;
      let top = crop.y;
      let right = crop.x + crop.w;
      let bottom = crop.y + crop.h;
      if (i === 0 || i === 3) left = Math.min(px, right - MIN_CROP);
      else right = Math.max(px, left + MIN_CROP);
      if (i === 0 || i === 1) top = Math.min(py, bottom - MIN_CROP);
      else bottom = Math.max(py, top + MIN_CROP);
      crop = { x: left, y: top, w: right - left, h: bottom - top };
      update();
    }

    handles.forEach((el, i) => {
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      el.addEventListener('pointermove', (e) => {
        if (el.hasPointerCapture(e.pointerId)) dragTo(i, e);
      });
    });

    doneBtn.addEventListener('click', async () => {
      const untouched = rotation === 0 && crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
      if (untouched) {
        finish(image);
        return;
      }
      doneBtn.disabled = true;
      doneBtn.textContent = 'Mentés…';
      try {
        finish(await bakeRotateCrop(image, rotation, crop));
      } catch (e) {
        doneBtn.disabled = false;
        doneBtn.textContent = 'Kész';
        toast(errorMessage(e), 'error');
      }
    });

    document.body.append(overlay);
    observer.observe(stage);
    void drawBase();
  });
}
