import { Trash2 } from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import type { TrashCollection } from '../vault/vault';

export function TrashRecordButton({ kind, id, label, bookId, text, after }: { kind: TrashCollection; id: string; label: string; bookId?: string; text?: string; after?: () => void }) {
  const { vault, pushToast, deleteHabit, restoreHabit } = useLifeOS();
  const title = `نقل ${label} إلى السلة`;
  return <button type="button" aria-label={title} title={title} className="inline-flex items-center gap-1.5 p-2 rounded-lg shrink-0 text-rose-500 hover:bg-rose-500/10"
    onClick={event => {
      event.stopPropagation();
      let trashedId = id;
      if (kind === 'habits') deleteHabit(id);
      else if (kind === 'readingNotes' && bookId) {
        const moved = vault.trashReadingNote(bookId, id);
        if (!moved) return;
        trashedId = moved;
      }
      else if (!vault.trashRecord(kind, id)) return;
      after?.();
      pushToast({ tone: 'success', message: 'تم النقل إلى السلة', onUndo: () => {
        try {
          if (kind === 'habits') restoreHabit(id);
          else vault.restoreRecord(kind, trashedId);
        } catch (error) { pushToast({ tone: 'error', message: (error as Error).message }); }
      } });
    }}><Trash2 aria-hidden="true" className="size-4" />{text}</button>;
}
