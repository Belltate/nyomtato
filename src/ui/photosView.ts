import { LAYOUTS, computeSlots, type FitMode, type LayoutId } from '../core/layout';
import { PAPERS, type PaperId } from '../core/units';
import { loadImageFile, type LoadedImage } from '../image/load';
import { newId, planJob, type PrintJob } from '../job';
import { loadSettings, saveSettings } from '../settings';
import { errorMessage, h, pickFiles, select, toast } from './dom';
import { openCropEditor } from './cropEditor';
import { openPreview } from './preview';

interface PhotoEntry {
  id: string;
  image: LoadedImage;
  url: string;
  fit: FitMode;
  copies: number;
}

const MAX_PHOTO_DIM = 3500;
const ADD_LABEL = '＋ Fotók hozzáadása';

export function createPhotosView(): HTMLElement {
  const settings = loadSettings();
  let paperId: PaperId = settings.paperId;
  let layoutId: LayoutId = settings.layoutId;
  let borderless = settings.borderless;
  const photos: PhotoEntry[] = [];

  const addBtn = h('button', { class: 'primary' }, ADD_LABEL);
  const optionsBox = h('div', { class: 'card stack' });
  const list = h('div', { class: 'stack' });
  const previewBtn = h('button', { class: 'primary' }, 'Előnézet és nyomtatás');
  const root = h('section', { class: 'stack' }, addBtn, optionsBox, list, h('div', { class: 'bottom-action' }, previewBtn));

  addBtn.addEventListener('click', () => void addPhotos());
  previewBtn.addEventListener('click', () => void showPreview());

  const slotCount = (p: PaperId, l: LayoutId, b: boolean) => computeSlots(PAPERS[p], LAYOUTS[l], b).length;

  function persist() {
    saveSettings({ paperId, layoutId, borderless });
  }

  function ensureLayoutFits() {
    if (slotCount(paperId, layoutId, borderless) === 0) layoutId = 'grid1';
  }

  /** In the 3.5×4.5 ID-photo layout every photo fills all slots, so copies follow the slot count. */
  let prevLayoutId: LayoutId = layoutId;
  function syncCopiesToLayout() {
    if (layoutId === 'id35x45') {
      const n = slotCount(paperId, layoutId, borderless);
      for (const p of photos) p.copies = n;
    } else if (prevLayoutId === 'id35x45') {
      for (const p of photos) p.copies = 1;
    }
    prevLayoutId = layoutId;
  }

  function currentJob(): PrintJob {
    return {
      title: 'fotok',
      paperId,
      layoutId,
      borderless,
      items: photos.map((p) => ({
        id: p.id,
        source: { type: 'image', blob: p.image.blob, width: p.image.width, height: p.image.height },
        fit: p.fit,
        copies: p.copies,
      })),
    };
  }

  function renderOptions() {
    const paperSelect = select(
      Object.values(PAPERS).map((p) => ({ value: p.id, label: p.label })),
      paperId,
      (v) => {
        paperId = v;
        ensureLayoutFits();
        syncCopiesToLayout();
        persist();
        render();
      },
    );
    const layoutSelect = select(
      Object.values(LAYOUTS).map((l) => ({ value: l.id, label: l.label, disabled: slotCount(paperId, l.id, borderless) === 0 })),
      layoutId,
      (v) => {
        layoutId = v;
        syncCopiesToLayout();
        persist();
        render();
      },
    );
    const borderlessBox = h('input', {
      type: 'checkbox',
      checked: borderless,
      onchange: () => {
        borderless = borderlessBox.checked;
        ensureLayoutFits();
        syncCopiesToLayout();
        persist();
        render();
      },
    });
    const n = slotCount(paperId, layoutId, borderless);
    optionsBox.replaceChildren(
      h('label', { class: 'field' }, 'Papír', paperSelect),
      h('label', { class: 'field' }, 'Elrendezés', layoutSelect),
      h('label', { class: 'check' }, borderlessBox, 'Szegély nélkül'),
      h(
        'p',
        { class: 'muted' },
        borderless
          ? `Egy lapra ${n} kép fér. A szegély nélküli nyomtatást nem minden nyomtató támogatja.`
          : `Egy lapra ${n} kép fér.`,
      ),
    );
  }

  function renderList() {
    if (photos.length === 0) {
      list.replaceChildren(h('div', { class: 'empty' }, 'Még nincs kiválasztott fotó. Koppints a „Fotók hozzáadása” gombra.'));
      return;
    }
    list.replaceChildren(
      ...photos.map((p, index) =>
        h(
          'div',
          { class: 'card item-row' },
          h('img', { class: 'thumb', src: p.url, alt: `${index + 1}. fotó` }),
          h(
            'div',
            { class: 'stack grow' },
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'small', onclick: () => { p.fit = p.fit === 'fill' ? 'fit' : 'fill'; render(); } },
                p.fit === 'fill' ? 'Kitöltés' : 'Teljes kép'),
              h(
                'div',
                { class: 'stepper' },
                h('button', { class: 'small', 'aria-label': 'Kevesebb', disabled: p.copies <= 1, onclick: () => { p.copies -= 1; render(); } }, '−'),
                h('span', {}, String(p.copies)),
                h('button', { class: 'small', 'aria-label': 'Több', onclick: () => { p.copies += 1; render(); } }, '+'),
                h('span', { class: 'muted' }, 'db'),
              ),
            ),
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'small', onclick: () => void editPhoto(p) }, '✂️ Vágás, forgatás'),
              h('button', { class: 'small danger', onclick: () => removePhoto(p) }, '🗑️ Törlés'),
            ),
          ),
        ),
      ),
    );
  }

  function renderAction() {
    if (photos.length === 0) {
      previewBtn.disabled = true;
      previewBtn.textContent = 'Előnézet és nyomtatás';
      return;
    }
    previewBtn.disabled = false;
    previewBtn.textContent = `Előnézet és nyomtatás (${planJob(currentJob()).length} lap)`;
  }

  function render() {
    renderOptions();
    renderList();
    renderAction();
  }

  function removePhoto(p: PhotoEntry) {
    URL.revokeObjectURL(p.url);
    photos.splice(photos.indexOf(p), 1);
    render();
  }

  async function editPhoto(p: PhotoEntry) {
    const edited = await openCropEditor(p.image);
    if (!edited || edited === p.image) return;
    URL.revokeObjectURL(p.url);
    p.image = edited;
    p.url = URL.createObjectURL(edited.blob);
    render();
  }

  async function addPhotos() {
    const files = await pickFiles('image/*', { multiple: true });
    if (files.length === 0) return;
    addBtn.disabled = true;
    const copies = layoutId === 'id35x45' ? slotCount(paperId, layoutId, borderless) : 1;
    let failed = 0;
    for (let i = 0; i < files.length; i++) {
      addBtn.textContent = `Képek betöltése… ${i + 1}/${files.length}`;
      try {
        const image = await loadImageFile(files[i], MAX_PHOTO_DIM);
        photos.push({ id: newId('foto'), image, url: URL.createObjectURL(image.blob), fit: 'fill', copies });
      } catch {
        failed += 1;
      }
    }
    addBtn.disabled = false;
    addBtn.textContent = ADD_LABEL;
    if (failed > 0) toast(`${failed} képet nem sikerült megnyitni. A HEIC formátumot Androidon nem lehet használni.`, 'error');
    render();
  }

  async function showPreview() {
    try {
      await openPreview(currentJob());
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  ensureLayoutFits();
  render();
  return root;
}
