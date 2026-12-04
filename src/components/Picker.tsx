import { Children, isValidElement, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';

export type PickerProps = {
  'aria-label': string;
  className?: string;
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
};

export function Picker({ 'aria-label': label, className, id, name, value, defaultValue, onValueChange, disabled,
  display, hint, children }: PickerProps & {
  display: (current: string) => ReactNode;
  hint?: boolean;
  children: (current: string, select: (value: string) => void) => ReactNode;
}) {
  const [stored, setStored] = useState(String(defaultValue ?? ''));
  const current = value === undefined ? stored : String(value);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const dialogId = useId();

  function close() {
    setOpen(false);
  }

  return <>
    {name && <input type="hidden" name={name} value={current} disabled={disabled} />}
    <button ref={button} id={id} type="button" disabled={disabled} aria-label={label}
      aria-describedby={dialogId + '-value'} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined}
      className={`hz-picker-trigger ${className ?? ''}`} onClick={event => { event.stopPropagation(); setOpen(true); }}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(true);
      }}>
      <span className="hz-picker-value">
        <span id={dialogId + '-value'} className="hz-picker-text" data-empty={hint || undefined}>{display(current)}</span>
        <ChevronDown className="hz-picker-chevron" aria-hidden="true" />
      </span>
    </button>
    {open && <PickerDialog id={dialogId} title={label} close={close} trigger={button.current}>
      {children(current, next => {
        if (next !== current) {
          if (value === undefined) setStored(next);
          onValueChange?.(next);
        }
        close();
      })}
    </PickerDialog>}
  </>;
}

function PickerDialog({ id, title, close, trigger, children }: {
  id: string; title: string; close: () => void; trigger: HTMLButtonElement | null; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    element.querySelector<HTMLElement>('[data-picker-focus]')?.focus();
    return () => {
      element.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [trigger]);

  return createPortal(<dialog ref={dialog} id={id} aria-labelledby={id + '-title'} className="hz-picker-dialog"
    onCancel={event => { event.preventDefault(); close(); }}
    onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}
    onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}>
    <div className="hz-picker-panel">
      <header className="hz-picker-header">
        <h2 id={id + '-title'}>{title}</h2>
        <button type="button" aria-label="إغلاق الاختيار" className="hz-picker-action size-10" onClick={close}>
          <X className="size-4" aria-hidden="true" />
        </button>
      </header>
      <div className="hz-picker-body">{children}</div>
    </div>
  </dialog>, document.body);
}

type Choice = { value: string; text: string; disabled?: boolean };

export function ThemedSelect({ children, ...props }: PickerProps & { children: ReactNode }) {
  const choices = Children.toArray(children).flatMap((child): Choice[] => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>(child) || child.type !== 'option') return [];
    const text = Children.toArray(child.props.children).join('').trim();
    return [{ value: String(child.props.value ?? text), text, disabled: child.props.disabled }];
  });
  return <Picker {...props} disabled={props.disabled || choices.length === 0}
    defaultValue={props.defaultValue ?? choices[0]?.value}
    display={current => choices.find(item => item.value === current)?.text ?? 'اختَر'}>
    {(current, select) => <Options choices={choices} current={current} select={select} label={props['aria-label']} />}
  </Picker>;
}

function Options({ choices, current, select, label }: {
  choices: Choice[]; current: string; select: (value: string) => void; label: string;
}) {
  const [query, setQuery] = useState('');
  const visible = choices.filter(choice => choice.text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const initial = visible.find(choice => !choice.disabled && choice.value === current) ?? visible.find(choice => !choice.disabled);
  const [focused, setFocused] = useState<string>();
  const list = useRef<HTMLDivElement>(null);

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    if (event.currentTarget.tagName === 'INPUT' && !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const items = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    if (!items.length) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : index === -1 ? (event.key === 'ArrowDown' ? 0 : items.length - 1)
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next].focus();
  }

  return <>
    {choices.length > 12 && <div className="hz-picker-search">
      <input type="search" className="hz-picker-input w-full" aria-label="بحث في الخيارات" placeholder="بحث في الخيارات"
        value={query} onChange={event => { setQuery(event.target.value); setFocused(undefined); }}
        onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); else navigate(event); }} />
    </div>}
    <div ref={list} role="listbox" aria-label={label} className="hz-picker-options" onKeyDown={navigate}>
      {visible.map(choice => <button key={choice.value} type="button" role="option"
        className="hz-picker-option" aria-selected={choice.value === current} disabled={choice.disabled}
        data-picker-focus={choice === initial || undefined}
        tabIndex={choice.value === (focused ?? initial?.value) ? 0 : -1}
        onFocus={() => setFocused(choice.value)} onClick={() => select(choice.value)}>
        <span>{choice.text}</span>{choice.value === current && <Check className="size-5 shrink-0" aria-hidden="true" />}
      </button>)}
    </div>
    {!visible.length && <p role="status" className="hz-picker-empty">مفيش اختيارات مطابقة.</p>}
  </>;
}
