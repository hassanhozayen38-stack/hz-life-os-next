import { contactRelations } from '../utils/contacts';
import { useState, useSyncExternalStore } from 'react';
import type { AppMeta } from '../data/appRegistry';
import type { BookHighlight, BookItem, CalendarEventItem, FlashcardItem, FocusSessionRecord, HabitItem, InboxCaptureItem, JournalEntry, KnowledgeNote, ParaItem, PersonItem, TaskItem } from '../types/lifeos';
import type { MarkdownVault } from '../vault/vault';

type Card = { id: string; title: string; detail?: string; text?: string; items?: string[] };
type Section = { label: string; cards: Card[] };
const joined = (...parts: Array<string | undefined>) => parts.filter(Boolean).join(' · ');

function sharedSections(app: AppMeta['id'], vault: MarkdownVault): Section[] {
  switch (app) {
    case 'tasks': return [{ label: 'قائمة المهام', cards: vault.read<TaskItem>('tasks', []).map(task => ({
      id: task.id, title: task.title, detail: joined(task.status === 'done' ? 'مكتملة' : task.status === 'in_progress' ? 'قيد التنفيذ' : 'مفتوحة', task.dueDate, task.startTime),
      text: task.description, items: task.subtasks.map(subtask => (subtask.done ? '✓ ' : '○ ') + subtask.title),
    })) }];
    case 'calendar': return [{ label: 'الأحداث', cards: vault.read<CalendarEventItem & { endDate?: string }>('calendarEvents', []).map(event => ({
      id: event.id, title: event.title, detail: joined(event.endDate && event.endDate !== event.date && !event.allDay ? `${event.date} – ${event.endDate}` : event.date,
        event.allDay ? 'طوال اليوم' : joined(event.startTime, event.endTime), event.location, event.calendarName),
    })).sort((a, b) => (b.detail ?? '').localeCompare(a.detail ?? '')) }];
    case 'habits': return [{ label: 'العادات وسجلها', cards: vault.read<HabitItem>('habits', []).map(habit => ({
      id: habit.id, title: habit.title, detail: joined(habit.schedule, habit.target === undefined ? undefined : `${habit.target} ${habit.unit ?? ''}`),
      items: Object.entries(habit.logs).sort(([a], [b]) => b.localeCompare(a)).map(([date, value]) => `${date} · ${value === true ? 'تم' : value === false || value === 'relapsed' ? 'لم تتم' : value}`),
    })) }];
    case 'para': {
      const records = vault.read<ParaItem>('paraItems', []);
      return ([['project', 'المشاريع'], ['area', 'المسؤوليات'], ['resource', 'المراجع'], ['archive', 'الأرشيف']] as const).map(([kind, label]) => ({
        label, cards: records.filter(record => record.kind === kind).map(record => ({
          id: record.id, title: record.title, detail: joined(record.dueDate, record.nextAction), text: record.subtitle,
          items: record.milestones?.map(item => (item.done ? '✓ ' : '○ ') + item.title),
        })),
      }));
    }
    case 'focus': return [{ label: 'سجل الجلسات', cards: vault.read<FocusSessionRecord>('focusSessions', []).map(session => ({
      id: session.id, title: session.mode === 'focus' ? 'جلسة تركيز' : session.mode === 'short_break' ? 'راحة قصيرة' : 'راحة طويلة',
      detail: `${session.date} · ${session.durationMinutes} دقيقة`,
    })) }];
    case 'library': {
      const books = vault.read<BookItem>('books', []);
      const notes = vault.read<BookHighlight>('readingNotes', []);
      return [{ label: 'الكتب', cards: books.map(book => ({
        id: book.id, title: book.title, detail: joined(book.author, `${book.currentPage ?? 0} / ${book.totalPages} صفحة`, book.categories.join('، ')), text: book.personalNotes,
        items: [...notes.filter(note => note.bookId === book.id), ...book.highlights].map(note => joined(`ص ${note.page}`, note.quote, note.note)),
      })) }];
    }
    case 'knowledge': return [
      { label: 'الملاحظات', cards: vault.read<KnowledgeNote>('notes', []).map(note => ({ id: note.id, title: note.title, detail: note.category, text: note.content })) },
      { label: 'بطاقات المراجعة', cards: vault.read<FlashcardItem>('flashcards', []).map(card => ({ id: card.id, title: card.front, detail: joined(card.deck, card.dueDate), text: card.back })) },
      { label: 'صندوق الوارد', cards: vault.read<InboxCaptureItem>('inboxCaptures', []).map(capture => ({ id: capture.id, title: capture.text, detail: capture.createdAt })) },
    ];
    case 'relationships': return [{ label: 'جهات التواصل', cards: vault.read<PersonItem>('people', []).map(person => ({
      id: person.id, title: person.name, detail: joined(contactRelations(person).join("، "), person.nextFollowUpDate), text: person.phoneOrEmail,
      items: person.logs.map(log => joined(log.date, log.channel, log.note)),
    })) }];
    case 'journal': return [{ label: 'التدوينات', cards: vault.read<JournalEntry>('journalEntries', []).map(entry => ({
      id: entry.id, title: entry.title, detail: joined(entry.date, entry.isDraft ? 'مسودة' : undefined, entry.mood), text: entry.content, items: entry.gratitude,
    })).sort((a, b) => (b.detail ?? '').localeCompare(a.detail ?? '')) }];
    default: return [];
  }
}

export function SharedAppView({ app, vault }: { app: AppMeta; vault: MarkdownVault }) {
  useSyncExternalStore(vault.subscribe, vault.getSnapshot);
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const sections = sharedSections(app.id, vault).map(section => ({ ...section, cards: section.cards.filter(card =>
    !query || [card.title, card.detail, card.text, ...(card.items ?? [])].join(' ').toLocaleLowerCase().includes(query)) }));

  return <section className="space-y-4">
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <h1 className="text-2xl font-bold">{app.nameAr}</h1>
      <input type="search" value={search} onChange={event => setSearch(event.target.value)} aria-label="بحث في التطبيق"
        placeholder="بحث في التطبيق" className="rounded-xl px-3 py-2 bg-surface border border-slate-500/25" />
    </div>
    {sections.filter(section => section.cards.length).map(section => <section key={section.label} className="space-y-2 rounded-2xl p-4 border border-slate-500/25 bg-surface">
      <h2 className="font-bold" style={{ color: app.accent }}>{section.label}</h2>
      {section.cards.map(card => <details key={card.id} className="rounded-xl bg-raised px-3 py-2.5">
        <summary className="cursor-pointer wrap-anywhere"><span className="font-semibold" dir="auto">{card.title}</span>
          {card.detail && <span className="ms-2 text-xs text-slate-400" dir="auto">{card.detail}</span>}
        </summary>
        {card.text && <p dir="auto" className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm">{card.text}</p>}
        {!!card.items?.length && <ul className="me-2 mt-3 list-disc ps-5 space-y-1 text-sm">
          {card.items.map((item, index) => <li dir="auto" className="whitespace-pre-wrap wrap-anywhere" key={index}>{item}</li>)}
        </ul>}
      </details>)}
    </section>)}
    {!sections.some(section => section.cards.length) && <p className="rounded-xl p-4 bg-surface text-sm">{query ? 'مفيش نتائج مطابقة.' : 'مفيش بيانات متزامنة للعرض.'}</p>}
  </section>;
}
