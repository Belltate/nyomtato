type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) el.append(child);
  }
  return el;
}

let toastTimer = 0;

export function toast(message: string, kind: 'info' | 'error' = 'info'): void {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: `toast ${kind}`, role: 'status' }, message);
  document.body.append(el);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), kind === 'error' ? 6000 : 3500);
}

export function errorMessage(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Váratlan hiba történt.';
}

export function pickFiles(accept: string, options: { multiple?: boolean; capture?: boolean } = {}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = h('input', {
      type: 'file',
      accept,
      multiple: options.multiple === true,
      capture: options.capture ? 'environment' : undefined,
    });
    input.style.display = 'none';
    document.body.append(input);
    const done = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => done([...(input.files ?? [])]));
    input.addEventListener('cancel', () => done([]));
    input.click();
  });
}

export function select<T extends string>(
  options: { value: T; label: string; disabled?: boolean }[],
  value: T,
  onChange: (v: T) => void,
): HTMLSelectElement {
  const el = h(
    'select',
    { onchange: () => onChange(el.value as T) },
    ...options.map((o) => h('option', { value: o.value, disabled: o.disabled === true }, o.label)),
  );
  el.value = value;
  return el;
}

export function askPassword(wrong: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Jelszó' });
    const finish = (result: string | null) => {
      overlay.remove();
      resolve(result);
    };
    const overlay = h(
      'div',
      { class: 'overlay dialog' },
      h(
        'div',
        { class: 'card stack dialog-card' },
        h('strong', {}, wrong ? 'Hibás jelszó, próbáld újra.' : 'Ez a PDF jelszóval védett.'),
        input,
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'grow', onclick: () => finish(null) }, 'Mégse'),
          h('button', { class: 'primary grow', onclick: () => finish(input.value) }, 'Megnyitás'),
        ),
      ),
    );
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(input.value);
    });
    document.body.append(overlay);
    input.focus();
  });
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}
