import { h } from './dom';

export function createScanView(): HTMLElement {
  return h('section', { class: 'empty' }, 'Szkennelés – hamarosan');
}
