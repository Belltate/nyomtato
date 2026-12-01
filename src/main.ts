import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { h } from './ui/dom';
import { createPdfView } from './ui/pdfView';
import { createPhotosView } from './ui/photosView';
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

function show(id: TabId): void {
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

app.append(h('header', { class: 'topbar' }, h('h1', {}, 'Nyomtató')), main, nav);
show('photos');

registerSW({ immediate: true });
