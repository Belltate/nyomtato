import { addPrinter, loadPrinterState, removePrinter, type SavedPrinter } from '../printers';
import { h } from './dom';

/** Start page: choose one of the user's saved printers, or add a new one. */
export function createPrinterPicker(onChosen: (printer: SavedPrinter) => void): HTMLElement {
  const list = h('div', { class: 'stack' });
  const nameInput = h('input', {
    type: 'text',
    placeholder: 'pl. Nappali HP',
    autocomplete: 'off',
    maxlength: '60',
  });
  const error = h('p', { class: 'muted error-text' });
  const addBtn = h('button', { class: 'primary' }, '＋ Hozzáadás');

  const root = h(
    'section',
    { class: 'stack picker' },
    h('h2', {}, 'Válaszd ki a nyomtatót'),
    h(
      'p',
      { class: 'muted' },
      'A böngésző nem tudja megkeresni a wifis nyomtatókat, ezért itt a saját nyomtatóidat veheted fel. ' +
        'Írd be a nevét úgy, ahogy a telefon nyomtatási ablakában látod.',
    ),
    list,
    h(
      'div',
      { class: 'card stack' },
      h('label', { class: 'field' }, 'Új nyomtató neve', nameInput),
      error,
      addBtn,
    ),
  );

  function add() {
    const result = addPrinter(nameInput.value);
    if (!result.ok) {
      error.textContent = result.error;
      nameInput.focus();
      return;
    }
    nameInput.value = '';
    error.textContent = '';
    render();
  }

  addBtn.addEventListener('click', add);
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) add();
  });

  function render() {
    const { printers, selectedId } = loadPrinterState();
    if (printers.length === 0) {
      list.replaceChildren(h('div', { class: 'empty' }, 'Még nincs felvett nyomtató. Add hozzá az elsőt lent.'));
      return;
    }
    list.replaceChildren(
      ...printers.map((printer) =>
        h(
          'div',
          { class: `card printer-row${printer.id === selectedId ? ' selected' : ''}` },
          h(
            'button',
            { class: 'printer-choose', onclick: () => onChosen(printer) },
            h('span', { class: 'printer-icon', 'aria-hidden': 'true' }, '🖨️'),
            h('span', { class: 'grow printer-name' }, printer.name),
            h('span', { class: 'muted' }, printer.id === selectedId ? 'Kiválasztva' : 'Kiválasztás ›'),
          ),
          h(
            'button',
            {
              class: 'small ghost danger',
              'aria-label': `${printer.name} törlése`,
              onclick: () => {
                removePrinter(printer.id);
                render();
              },
            },
            '🗑️',
          ),
        ),
      ),
    );
  }

  render();
  return root;
}
