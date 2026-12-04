import { useState, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import { TrashRecordButton } from './TrashRecordButton';
import type { TrashCollection } from '../vault/vault';

type EditField = { name: string; label: string; value: string; type?: 'date' | 'time' | 'textarea'; required?: boolean };

export function RecordEditButton({ kind, id, label, fields, save, bookId, afterTrash }: {
  kind: TrashCollection; id: string; label: string; fields: EditField[];
  save: (value: (field: string) => string) => void; bookId?: string; afterTrash?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const title = `تعديل ${label}`;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (fields.some(field => field.required && !String(values.get(field.name) ?? '').trim())) return;
    save(name => String(values.get(name) ?? '').trim());
    close();
  }
  return <>
    <button type="button" aria-label={title} title={title} onClick={event => { event.stopPropagation(); setOpen(true); }}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg p-2 text-xs hover:bg-raised"><Pencil className="size-4" />تعديل</button>
    {open && <div className="fixed inset-0 z-[65] grid place-items-center bg-slate-950/65 p-4" onClick={event => { event.stopPropagation(); close(); }}>
      <form role="dialog" aria-modal="true" aria-label={title} onSubmit={submit} onClick={event => event.stopPropagation()}
        onKeyDown={event => { if (event.key === 'Escape') close(); }}
        className="max-h-[85dvh] w-full max-w-md space-y-3 overflow-auto rounded-2xl border border-slate-500/25 bg-surface p-5 text-sm shadow-xl">
        <h2 className="font-bold">{title}</h2>
        {fields.map((field, index) => {
          const props = { name: field.name, defaultValue: field.value, required: field.required, autoFocus: index === 0,
            className: 'mt-1 block w-full rounded-lg border border-slate-500/30 bg-inset px-3 py-2' };
          return <label className="block" key={field.name}>{field.label}
            {field.type === 'textarea' ? <textarea {...props} dir="auto" rows={3} /> : <input {...props} dir="auto" type={field.type ?? 'text'} />}
          </label>;
        })}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TrashRecordButton kind={kind} id={id} label={label} bookId={bookId} text="نقل للسلة" after={() => { close(); afterTrash?.(); }} />
          <div className="flex gap-2"><button className="p-2" type="button" onClick={close}>إلغاء</button>
            <button className="rounded-lg bg-sky-600 px-4 py-2 text-white" type="submit">حفظ</button></div>
        </div>
      </form></div>}
  </>;
}
