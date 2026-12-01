import { h } from './dom';

export function createPhotosView(): HTMLElement {
  return h('section', { class: 'empty' }, 'Fotók – hamarosan');
}
