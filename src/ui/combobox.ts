import { h } from './dom.ts';

export interface ComboOption {
  id: string;
  label: string;
  hint?: string;
  color?: string;
}

export interface ComboboxOptions {
  id: string;
  label: string;
  hideLabel?: boolean;
  placeholder?: string;
  /** Liste filtrée pour une saisie donnée (chaîne vide : liste complète ou rien). */
  search: (query: string) => ComboOption[] | Promise<ComboOption[]>;
  onSelect: (option: ComboOption) => void;
  /** Ouvre la liste dès la prise de focus (sélecteur à liste courte). */
  openOnFocus?: boolean;
}

/** Liste déroulante avec recherche, conforme au motif « combobox » de l'ARIA APG. */
export function combobox(opts: ComboboxOptions) {
  const listId = `${opts.id}-list`;
  const input = h('input', {
    id: opts.id,
    type: 'text',
    role: 'combobox',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': listId,
    placeholder: opts.placeholder,
  });
  const list = h('ul', { id: listId, role: 'listbox', class: 'listbox', 'aria-label': opts.label, hidden: true });
  const label = h('label', { for: opts.id, class: opts.hideLabel ? 'visually-hidden' : '' }, opts.label);
  const root = h('div', { class: 'picker' }, label, input, list);

  let options: ComboOption[] = [];
  let active = -1;
  let seq = 0;

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };

  const highlight = (i: number) => {
    active = i;
    list.querySelectorAll('li').forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
    const li = list.children[i] as HTMLElement | undefined;
    if (li) {
      input.setAttribute('aria-activedescendant', li.id);
      li.scrollIntoView({ block: 'nearest' });
    }
  };

  const choose = (i: number) => {
    const o = options[i];
    if (!o) return;
    input.value = o.label;
    close();
    opts.onSelect(o);
  };

  const render = async () => {
    const mine = ++seq;
    const result = await opts.search(input.value.trim());
    if (mine !== seq) return; // une saisie plus récente a déjà répondu
    options = result;
    list.replaceChildren(
      ...options.map((o, i) =>
        h(
          'li',
          { id: `${opts.id}-opt-${i}`, role: 'option', 'aria-selected': 'false', onclick: () => choose(i), onmousedown: (e: Event) => e.preventDefault() },
          o.color ? h('span', { class: 'swatch', style: `background:${o.color}`, 'aria-hidden': 'true' }) : null,
          h('span', {}, o.label),
          o.hint ? h('span', { class: 'hint' }, o.hint) : null,
        ),
      ),
    );
    const open = options.length > 0 && document.activeElement === input;
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    active = -1;
    if (open) highlight(0);
  };

  input.addEventListener('input', () => void render());
  input.addEventListener('focus', () => {
    if (opts.openOnFocus) {
      input.select();
      void render();
    }
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (list.hidden) void render();
      else highlight(Math.min(options.length - 1, active + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      highlight(Math.max(0, active - 1));
    } else if (e.key === 'Enter') {
      if (!list.hidden && active >= 0) {
        e.preventDefault();
        choose(active);
      }
    } else if (e.key === 'Escape') {
      close();
    }
  });

  return {
    root,
    input,
    setValue(text: string) {
      input.value = text;
    },
  };
}
