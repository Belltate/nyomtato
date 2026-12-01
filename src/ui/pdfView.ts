import type { LayoutId } from '../core/layout';
import { formatPageRange, parsePageRange } from '../core/pageRange';
import type { PrintJob } from '../job';
import { PdfPasswordError, openPdf, renderPdfPage, type LoadedPdf } from '../pdf/render';
import { loadSettings, saveSettings } from '../settings';
import { askPassword, errorMessage, h, pickFiles, select, toast } from './dom';
import { openPreview } from './preview';

const PER_PAGE_LAYOUT: Record<1 | 2 | 4, LayoutId> = { 1: 'grid1', 2: 'grid2', 4: 'grid4' };
const THUMB_WIDTH_PX = 160;

export function createPdfView(): HTMLElement {
  let perPage = loadSettings().pdfPerPage;
  let pdf: LoadedPdf | null = null;
  let selected = new Set<number>();
  let generation = 0;
  const thumbUrls: string[] = [];
  const thumbButtons: HTMLButtonElement[] = [];

  const openBtn = h('button', { class: 'primary' }, '📂 PDF megnyitása');
  const empty = h('div', { class: 'empty' }, 'Nyisd meg a nyomtatandó PDF-et. Az oldalakat utána egyenként is kiválaszthatod.');
  const info = h('div', { class: 'card stack' });
  const grid = h('div', { class: 'page-grid' });
  const rangeInput = h('input', { type: 'text', placeholder: 'pl. 1-3, 5' });
  const rangeError = h('p', { class: 'muted error-text' });
  const previewBtn = h('button', { class: 'primary', disabled: true }, 'Előnézet és nyomtatás');
  const root = h('section', { class: 'stack' }, openBtn, empty, info, grid, h('div', { class: 'bottom-action' }, previewBtn));
  info.hidden = true;

  openBtn.addEventListener('click', () => void openFile());
  previewBtn.addEventListener('click', () => void showPreview());
  rangeInput.addEventListener('change', () => applyRange());

  async function openFile() {
    const [file] = await pickFiles('application/pdf,.pdf');
    if (!file) return;
    openBtn.disabled = true;
    openBtn.textContent = 'PDF megnyitása…';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let password: string | undefined;
      for (;;) {
        try {
          setPdf(await openPdf(file.name, bytes, password));
          break;
        } catch (e) {
          if (!(e instanceof PdfPasswordError)) throw e;
          const answer = await askPassword(e.wrongPassword);
          if (answer === null) break;
          password = answer;
        }
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      openBtn.disabled = false;
      openBtn.textContent = pdf ? '📂 Másik PDF megnyitása' : '📂 PDF megnyitása';
    }
  }

  function setPdf(next: LoadedPdf) {
    generation += 1;
    for (const url of thumbUrls) URL.revokeObjectURL(url);
    thumbUrls.length = 0;
    void pdf?.doc.destroy();
    pdf = next;
    selected = new Set(next.pages.map((_, i) => i + 1));
    empty.hidden = true;
    renderInfo();
    renderGrid();
    syncSelection();
    void loadThumbnails(generation, next);
  }

  function renderInfo() {
    if (!pdf) {
      info.hidden = true;
      return;
    }
    const doc = pdf;
    info.hidden = false;
    const perPageSelect = select(
      [
        { value: '1', label: '1 oldal egy lapon' },
        { value: '2', label: '2 oldal egy lapon' },
        { value: '4', label: '4 oldal egy lapon' },
      ],
      String(perPage) as '1' | '2' | '4',
      (v) => {
        perPage = Number(v) as 1 | 2 | 4;
        saveSettings({ pdfPerPage: perPage });
        syncSelection();
      },
    );
    info.replaceChildren(
      h('strong', {}, doc.name),
      h('span', { class: 'muted' }, `${doc.pages.length} oldal`),
      h('label', { class: 'field' }, 'Nyomtatandó oldalak', rangeInput),
      rangeError,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'small', onclick: () => { selected = new Set(doc.pages.map((_, i) => i + 1)); syncSelection(); } }, 'Mind'),
        h('button', { class: 'small', onclick: () => { selected.clear(); syncSelection(); } }, 'Egyik sem'),
      ),
      h('label', { class: 'field' }, 'Oldalak egy lapon', perPageSelect),
    );
  }

  function renderGrid() {
    thumbButtons.length = 0;
    if (!pdf) {
      grid.replaceChildren();
      return;
    }
    grid.replaceChildren(
      ...pdf.pages.map((page, i) => {
        const n = i + 1;
        const placeholder = h('div', { class: 'thumb-placeholder' });
        placeholder.style.aspectRatio = `${page.widthPt} / ${page.heightPt}`;
        const button = h(
          'button',
          {
            class: 'page-thumb',
            'aria-label': `${n}. oldal`,
            onclick: () => {
              if (selected.has(n)) selected.delete(n);
              else selected.add(n);
              syncSelection();
            },
          },
          placeholder,
          h('span', { class: 'num' }, String(n)),
        );
        thumbButtons.push(button);
        return button;
      }),
    );
  }

  function syncSelection() {
    thumbButtons.forEach((b, i) => b.classList.toggle('selected', selected.has(i + 1)));
    rangeInput.value = formatPageRange([...selected]);
    rangeError.textContent = '';
    const count = selected.size;
    previewBtn.disabled = count === 0;
    previewBtn.textContent =
      count === 0 ? 'Válassz ki legalább egy oldalt' : `Előnézet és nyomtatás (${Math.ceil(count / perPage)} lap)`;
  }

  function applyRange() {
    if (!pdf) return;
    const result = parsePageRange(rangeInput.value, pdf.pages.length);
    if (!result.ok) {
      rangeError.textContent = result.error;
      // The old selection no longer matches the field text, so block printing until the range is fixed.
      previewBtn.disabled = true;
      previewBtn.textContent = 'Javítsd az oldaltartományt';
      return;
    }
    selected = new Set(result.pages);
    syncSelection();
  }

  async function loadThumbnails(gen: number, doc: LoadedPdf) {
    for (let i = 0; i < doc.pages.length; i++) {
      if (gen !== generation) return;
      try {
        const dpi = (THUMB_WIDTH_PX / doc.pages[i].widthPt) * 72;
        const blob = await renderPdfPage(doc, i + 1, dpi);
        if (gen !== generation) return;
        const url = URL.createObjectURL(blob);
        thumbUrls.push(url);
        thumbButtons[i]?.firstElementChild?.replaceWith(h('img', { src: url, alt: '' }));
      } catch {
        // A missing thumbnail does not block printing; the placeholder stays.
      }
    }
  }

  async function showPreview() {
    if (!pdf || selected.size === 0) return;
    const doc = pdf;
    const job: PrintJob = {
      title: doc.name.replace(/\.pdf$/i, ''),
      paperId: 'A4',
      layoutId: PER_PAGE_LAYOUT[perPage],
      borderless: false,
      items: [...selected]
        .sort((a, b) => a - b)
        .map((n) => ({ id: `pdf-${n}`, source: { type: 'pdfPage' as const, pdf: doc, pageNumber: n }, fit: 'fit' as const, copies: 1 })),
    };
    // openPreview is not re-entrant (one shared print root), so block a second open while it is showing.
    previewBtn.disabled = true;
    try {
      await openPreview(job);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      syncSelection();
    }
  }

  return root;
}
