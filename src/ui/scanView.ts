import { defaultQuad, isLandscapeQuad, type Quad } from '../core/homography';
import { applyFilter, type ScanFilter } from '../image/filters';
import { blobToPixels, loadImageFile, pixelsToJpeg, type LoadedImage } from '../image/load';
import type { PixelImage } from '../image/pixels';
import { warpPerspective } from '../image/warp';
import { newId, type PrintJob } from '../job';
import { loadSettings, saveSettings } from '../settings';
import { openCornerEditor } from './cornerEditor';
import { errorMessage, h, pickFiles, select, toast } from './dom';
import { openPreview } from './preview';

interface ScanPage {
  id: string;
  original: LoadedImage;
  quad: Quad;
  /** straightened, unfiltered JPEG; filters are re-applied from this */
  warped: Blob;
  result: LoadedImage;
  url: string;
}

const SCAN_MAX_DIM = 2500;
const A4_SHORT_PX = 1654; // 210 mm at 200 dpi
const A4_LONG_PX = 2339; // 297 mm at 200 dpi
const FILTER_OPTIONS: { value: ScanFilter; label: string }[] = [
  { value: 'document', label: 'Dokumentum (fehér háttér, kevés tinta)' },
  { value: 'bw', label: 'Fekete-fehér' },
  { value: 'color', label: 'Eredeti színes' },
];

export function createScanView(): HTMLElement {
  let filter: ScanFilter = loadSettings().scanFilter;
  const pages: ScanPage[] = [];
  let busy = false;

  const cameraBtn = h('button', { class: 'primary grow' }, '📷 Fotó készítése');
  const galleryBtn = h('button', { class: 'grow' }, '🖼️ Kép választása');
  const filterSelect = select(FILTER_OPTIONS, filter, (v) => {
    filter = v;
    saveSettings({ scanFilter: v });
    void refilterAll();
  });
  const status = h('p', { class: 'muted' });
  const list = h('div', { class: 'stack' });
  const previewBtn = h('button', { class: 'primary', disabled: true }, 'Előnézet, nyomtatás, PDF');
  const root = h(
    'section',
    { class: 'stack' },
    h('div', { class: 'row' }, cameraBtn, galleryBtn),
    h('label', { class: 'field' }, 'Szűrő', filterSelect),
    status,
    list,
    h('div', { class: 'bottom-action' }, previewBtn),
  );

  cameraBtn.addEventListener('click', () => void addFrom(true));
  galleryBtn.addEventListener('click', () => void addFrom(false));
  previewBtn.addEventListener('click', () => void showPreview());

  function setBusy(text: string | null) {
    busy = text !== null;
    status.textContent = text ?? '';
    cameraBtn.disabled = busy;
    galleryBtn.disabled = busy;
    filterSelect.disabled = busy;
    list.inert = busy;
    renderAction();
  }

  async function filtered(px: PixelImage): Promise<LoadedImage> {
    const out = applyFilter(px, filter);
    return { blob: await pixelsToJpeg(out), width: out.width, height: out.height };
  }

  async function processPage(id: string, original: LoadedImage, quad: Quad): Promise<ScanPage> {
    const src = await blobToPixels(original.blob);
    const landscape = isLandscapeQuad(quad);
    const straight = warpPerspective(
      src,
      quad,
      landscape ? A4_LONG_PX : A4_SHORT_PX,
      landscape ? A4_SHORT_PX : A4_LONG_PX,
    );
    const warped = await pixelsToJpeg(straight);
    const result = await filtered(straight);
    return { id, original, quad, warped, result, url: URL.createObjectURL(result.blob) };
  }

  async function addFrom(capture: boolean) {
    const files = await pickFiles('image/*', { multiple: !capture, capture });
    for (const file of files) {
      try {
        setBusy('Kép betöltése…');
        const original = await loadImageFile(file, SCAN_MAX_DIM);
        setBusy(null);
        const quad = await openCornerEditor(original, defaultQuad(original.width, original.height));
        if (!quad) continue;
        setBusy('Lap kiegyenesítése…');
        pages.push(await processPage(newId('lap'), original, quad));
      } catch (e) {
        toast(errorMessage(e), 'error');
      } finally {
        setBusy(null);
      }
    }
    render();
  }

  async function refilterAll() {
    if (pages.length === 0) return;
    setBusy('Szűrő alkalmazása…');
    try {
      for (const page of pages) {
        const next = await filtered(await blobToPixels(page.warped));
        URL.revokeObjectURL(page.url);
        page.result = next;
        page.url = URL.createObjectURL(next.blob);
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
      render();
    }
  }

  async function editCorners(page: ScanPage) {
    if (busy) return;
    const quad = await openCornerEditor(page.original, page.quad);
    if (!quad) return;
    setBusy('Lap kiegyenesítése…');
    try {
      const next = await processPage(page.id, page.original, quad);
      URL.revokeObjectURL(page.url);
      Object.assign(page, next);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(null);
      render();
    }
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    [pages[index], pages[target]] = [pages[target], pages[index]];
    render();
  }

  function remove(index: number) {
    URL.revokeObjectURL(pages[index].url);
    pages.splice(index, 1);
    render();
  }

  function renderAction() {
    previewBtn.disabled = busy || pages.length === 0;
    previewBtn.textContent = pages.length > 0 ? `Előnézet, nyomtatás, PDF (${pages.length} lap)` : 'Előnézet, nyomtatás, PDF';
  }

  function render() {
    if (pages.length === 0) {
      list.replaceChildren(
        h('div', { class: 'empty' }, 'Fotózd le a papírt felülről, jó fényben. Utána a sarkokat még igazíthatod.'),
      );
    } else {
      list.replaceChildren(
        ...pages.map((page, i) =>
          h(
            'div',
            { class: 'card item-row' },
            h('img', { class: 'thumb doc', src: page.url, alt: `${i + 1}. lap` }),
            h(
              'div',
              { class: 'stack grow' },
              h('strong', {}, `${i + 1}. lap`),
              h(
                'div',
                { class: 'row' },
                h('button', { class: 'small', onclick: () => void editCorners(page) }, '✏️ Sarkok'),
                h('button', { class: 'small', 'aria-label': 'Feljebb', disabled: i === 0, onclick: () => move(i, -1) }, '⬆️'),
                h('button', { class: 'small', 'aria-label': 'Lejjebb', disabled: i === pages.length - 1, onclick: () => move(i, 1) }, '⬇️'),
                h('button', { class: 'small danger', 'aria-label': 'Törlés', onclick: () => remove(i) }, '🗑️'),
              ),
            ),
          ),
        ),
      );
    }
    renderAction();
  }

  async function showPreview() {
    const job: PrintJob = {
      title: 'szkenneles',
      paperId: 'A4',
      layoutId: 'grid1',
      borderless: false,
      items: pages.map((p) => ({
        id: p.id,
        source: { type: 'image' as const, blob: p.result.blob, width: p.result.width, height: p.result.height },
        fit: 'fit' as const,
        copies: 1,
      })),
    };
    // openPreview is not re-entrant: keep the button disabled while it runs.
    previewBtn.disabled = true;
    try {
      await openPreview(job);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      renderAction();
    }
  }

  render();
  return root;
}
