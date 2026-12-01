import { fullQuad, isConvexQuad, type Quad } from '../core/homography';
import type { LoadedImage } from '../image/load';
import { h, toast } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAGNIFIER_CSS_PX = 120;
const ZOOM = 2.5;

export function openCornerEditor(image: LoadedImage, initial: Quad): Promise<Quad | null> {
  return new Promise((resolve) => {
    const quad: Quad = [{ ...initial[0] }, { ...initial[1] }, { ...initial[2] }, { ...initial[3] }];
    const url = URL.createObjectURL(image.blob);
    const img = h('img', { src: url, alt: 'A lefotózott lap', draggable: 'false' });

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${image.width} ${image.height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const polygon = document.createElementNS(SVG_NS, 'polygon');
    polygon.setAttribute('fill', 'rgba(37,99,235,0.18)');
    polygon.setAttribute('stroke', '#2563eb');
    polygon.setAttribute('stroke-width', String(Math.max(image.width, image.height) / 250));
    svg.append(polygon);

    const handles = quad.map(() => h('div', { class: 'handle' }));
    const stage = h('div', { class: 'editor-stage' }, img, svg, ...handles);
    stage.style.width = `min(100%, calc((100dvh - 190px) * ${image.width / image.height}))`;
    const magnifier = h('canvas', { class: 'magnifier', width: String(MAGNIFIER_CSS_PX * 2), height: String(MAGNIFIER_CSS_PX * 2) });

    const overlay = h(
      'div',
      { class: 'overlay' },
      h('div', { class: 'overlay-bar' },
        h('button', { class: 'ghost', onclick: () => finish(null) }, '✕ Mégse'),
        h('span', { class: 'grow' }, 'Húzd a pöttyöket a lap négy sarkára')),
      h('div', { class: 'overlay-body' }, stage),
      h('div', { class: 'overlay-actions' },
        h('button', {
          onclick: () => {
            fullQuad(image.width, image.height).forEach((p, i) => { quad[i] = p; });
            update();
          },
        }, 'Teljes kép'),
        h('button', {
          class: 'primary',
          onclick: () => {
            if (!isConvexQuad(quad)) {
              toast('A sarkok nem alkotnak érvényes négyszöget. Igazítsd őket a lap négy sarkára.', 'error');
              return;
            }
            finish(quad);
          },
        }, 'Kész')),
      magnifier,
    );
    const observer = new ResizeObserver(() => update());

    function finish(result: Quad | null) {
      observer.disconnect();
      URL.revokeObjectURL(url);
      overlay.remove();
      resolve(result);
    }

    function update() {
      const s = stage.clientWidth / image.width;
      polygon.setAttribute('points', quad.map((p) => `${p.x},${p.y}`).join(' '));
      handles.forEach((el, i) => {
        el.style.left = `${quad[i].x * s}px`;
        el.style.top = `${quad[i].y * s}px`;
      });
    }

    function drawMagnifier(x: number, y: number, s: number, clientX: number) {
      const ctx = magnifier.getContext('2d');
      if (!ctx) return;
      const size = magnifier.width;
      const k = (size / MAGNIFIER_CSS_PX) * ZOOM * s; // canvas px per image px
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);
      ctx.setTransform(k, 0, 0, k, size / 2 - x * k, size / 2 - y * k);
      ctx.drawImage(img, 0, 0, image.width, image.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.stroke();
      const fingerOnRight = clientX > window.innerWidth / 2;
      magnifier.style.left = fingerOnRight ? '16px' : 'auto';
      magnifier.style.right = fingerOnRight ? 'auto' : '16px';
    }

    function dragTo(i: number, e: PointerEvent) {
      const rect = stage.getBoundingClientRect();
      const s = rect.width / image.width;
      const x = Math.min(Math.max((e.clientX - rect.left) / s, 0), image.width);
      const y = Math.min(Math.max((e.clientY - rect.top) / s, 0), image.height);
      quad[i] = { x, y };
      update();
      drawMagnifier(x, y, s, e.clientX);
    }

    handles.forEach((el, i) => {
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
        magnifier.style.display = 'block';
        dragTo(i, e);
      });
      el.addEventListener('pointermove', (e) => {
        if (el.hasPointerCapture(e.pointerId)) dragTo(i, e);
      });
      const end = () => {
        magnifier.style.display = 'none';
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });

    document.body.append(overlay);
    observer.observe(stage);
  });
}
