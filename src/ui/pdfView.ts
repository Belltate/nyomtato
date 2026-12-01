import { h } from './dom';

export function createPdfView(): HTMLElement {
  return h('section', { class: 'empty' }, 'PDF – hamarosan');
}
