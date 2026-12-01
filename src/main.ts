import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { getSelectedPrinter, selectPrinter, type SavedPrinter } from './printers';
import { h } from './ui/dom';
import { createPdfView } from './ui/pdfView';
import { createPhotosView } from './ui/photosView';
import { createPrinterPicker } from './ui/printerPicker';
import { createScanView } from './ui/scanView';

type TabId = 'photos' | 'pdf' | 'scan';

const TABS: { id: TabId; label: string; create: () => HTMLElement }[] = [
  { id: 'photos', label: '📷 Fotók', create: createPhotosView },
  { id: 'pdf', label: '📄 PDF', create: createPdfView },
  { id: 'scan', label: '🧾 Szkennelés', create: createScanView },
];

const app = document.getElementById('app');
if (!app) throw new Error('Hiányzik az #app elem.');

const views = new Map<TabId, HTMLElement>();
const main = h('main', { class: 'view' });
const nav = h('nav', { class: 'tabs' });
const printerBtn = h('button', { class: 'small current-printer', 'aria-label': 'Nyomtató cseréje' });
const header = h('header', { class: 'topbar' }, h('h1', {}, 'Nyomtató'), printerBtn);
let currentTab: TabId = 'photos';

/** Start page: the tabs are only usable after a printer has been chosen. */
function showPicker(): void {
  printerBtn.hidden = true;
  app!.replaceChildren(
    header,
    createPrinterPicker((printer) => {
      selectPrinter(printer.id);
      showApp(printer);
    }),
  );
}

function showApp(printer: SavedPrinter): void {
  printerBtn.hidden = false;
  printerBtn.replaceChildren(h('span', {}, `🖨️ ${printer.name}`), h('span', { class: 'muted' }, 'Csere'));
  app!.replaceChildren(header, main, nav);
  show(currentTab);
}

printerBtn.addEventListener('click', showPicker);

function show(id: TabId): void {
  currentTab = id;
  let view = views.get(id);
  if (!view) {
    view = TABS.find((t) => t.id === id)!.create();
    views.set(id, view);
  }
  main.replaceChildren(view);
  for (const button of nav.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.tab === id);
  }
}

for (const tab of TABS) {
  nav.append(h('button', { 'data-tab': tab.id, onclick: () => show(tab.id) }, tab.label));
}

const saved = getSelectedPrinter();
if (saved) showApp(saved);
else showPicker();

registerSW({ immediate: true });
