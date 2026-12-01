import { PAPERS, type PaperSize } from '../core/units';
import { PRINT_DPI, planJob, type PrintJob, type ResolvedImage } from '../job';
import { buildPdf } from '../output/pdfExport';
import { buildSheet, clearPrint, preparePrint } from '../output/printDom';
import { pdfFileName, sharePdf } from '../output/share';
import { getSelectedPrinter } from '../printers';
import { CancelledError, releaseImages, resolveImages } from '../resolve';
import { errorMessage, h, isStandalone, toast } from './dom';

const CSS_PX_PER_MM = 96 / 25.4;
const SHARE_LABEL = '📤 PDF / Megosztás';

function scaledSheet(sheet: HTMLElement, paper: PaperSize): HTMLElement {
  const wrap = h('div', { class: 'sheet-wrap' }, sheet);
  wrap.style.aspectRatio = `${paper.widthMm} / ${paper.heightMm}`;
  const fit = () => {
    sheet.style.transform = `scale(${wrap.clientWidth / (paper.widthMm * CSS_PX_PER_MM)})`;
  };
  new ResizeObserver(fit).observe(wrap);
  return wrap;
}

export async function openPreview(job: PrintJob): Promise<void> {
  const plans = planJob(job);
  if (plans.length === 0) {
    toast('Ez az elrendezés nem fér rá a kiválasztott papírra.', 'error');
    return;
  }
  const paper = PAPERS[job.paperId];
  const status = h('p', { class: 'muted' }, 'Lapok előkészítése…');
  const body = h('div', { class: 'overlay-body' }, status);
  const printBtn = h('button', { class: 'primary', disabled: true }, '🖨️ Nyomtatás');
  const shareBtn = h('button', { disabled: true }, SHARE_LABEL);
  const closeBtn = h('button', { class: 'ghost' }, '✕ Vissza');
  const printer = getSelectedPrinter();
  const overlay = h(
    'div',
    { class: 'overlay' },
    h('div', { class: 'overlay-bar' }, closeBtn, h('span', { class: 'grow' }, `Előnézet – ${plans.length} lap`)),
    printer
      ? h('p', { class: 'printer-tip' }, 'A nyomtatási ablakban ezt a nyomtatót válaszd: ', h('strong', {}, printer.name))
      : null,
    body,
    isStandalone()
      ? h('p', { class: 'tip' }, 'Ha a Nyomtatás gomb nem nyit ablakot, koppints a „PDF / Megosztás” gombra, és ott válaszd a Nyomtatást.')
      : null,
    h('div', { class: 'overlay-actions' }, shareBtn, printBtn),
  );
  document.body.append(overlay);

  let images: Map<string, ResolvedImage> | null = null;
  let closed = false;
  let printToken: number | undefined;
  closeBtn.addEventListener('click', () => {
    if (closed) return;
    closed = true;
    clearPrint(printToken);
    if (images) releaseImages(images);
    overlay.remove();
  });

  try {
    images = await resolveImages(
      job,
      PRINT_DPI,
      (done, total) => {
        status.textContent = `Lapok előkészítése… ${done}/${total}`;
      },
      () => closed,
    );
  } catch (e) {
    if (closed || e instanceof CancelledError) return;
    toast(errorMessage(e), 'error');
    closeBtn.click();
    return;
  }
  if (closed) {
    releaseImages(images);
    return;
  }

  const ready = images;
  body.replaceChildren(...plans.map((plan) => scaledSheet(buildSheet(job, plan, ready), paper)));
  printToken = preparePrint(job, plans, ready);
  printBtn.disabled = false;
  shareBtn.disabled = false;

  // window.print() runs synchronously inside the tap so that Safari treats it as user-initiated.
  printBtn.addEventListener('click', () => window.print());

  let pdfBytes: Uint8Array | null = null;
  shareBtn.addEventListener('click', async () => {
    shareBtn.disabled = true;
    try {
      if (!pdfBytes) {
        shareBtn.textContent = 'PDF készítése…';
        pdfBytes = await buildPdf(job, plans, ready);
      }
      const result = await sharePdf(pdfBytes, pdfFileName(job.title));
      if (result === 'blocked') toast('A PDF elkészült. Koppints még egyszer a megosztáshoz.');
      else if (result === 'downloaded') toast('A PDF letöltve.');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      shareBtn.disabled = false;
      shareBtn.textContent = SHARE_LABEL;
    }
  });
}
