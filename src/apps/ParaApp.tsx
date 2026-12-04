import { RecordEditButton } from '../components/RecordEditButton';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Circle,
  Image as ImageIcon,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { DynamicIcon, ICON_REGISTRY } from '../components/BrandMark';
import { UNSPLASH_CATALOG } from '../data/seedData';
import { googleRpc } from '../vault/google';
import { localImage } from '../vault/image';
import { useLifeOS } from '../store/LifeOSContext';
import type { ParaItem, ParaKind } from '../types/lifeos';
import { calculateProjectProgress, TODAY_ISO } from '../utils/lifeOsLogic';

type ParaTab = 'project' | 'area' | 'resource' | 'archive' | 'unclassified';

const COVER_COLORS = ['#0EA5E9', '#6366F1', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#14B8A6', '#475569'];

const PARA_TEMPLATES = [
  { kind: 'project' as const, title: 'قالب إطلاق ميزة جديدة', subtitle: 'مراحل التصميم، التطوير، والاختبار', iconName: 'Rocket', color: '#0EA5E9' },
  { kind: 'area' as const, title: 'قالب مجال مسؤولية مستمرة', subtitle: 'مؤشرات الأداء والعادات الداعمة', iconName: 'Compass', color: '#10B981' },
  { kind: 'resource' as const, title: 'قالب مرجع معرفي متعدد الربط', subtitle: 'ملخصات وروابط ومصادر موثّقة', iconName: 'BookMarked', color: '#8B5CF6' },
];

export function ParaApp() {
  const {
    paraItems,
    addParaItem,
    updateParaItem,
    archiveParaItem,
    restoreParaItem,
    tasks,
    toggleTaskComplete,
    habits,
    notes,
    focusedItemId,
    clearFocusedItem,
    navigateToApp,
  } = useLifeOS();

  const [tab, setTab] = useState<ParaTab>('project');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [coverPickerItemId, setCoverPickerItemId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  useEffect(() => {
    if (focusedItemId && paraItems.some((p) => p.id === focusedItemId)) {
      const target = paraItems.find((p) => p.id === focusedItemId)!;
      setTab(target.kind);
      setSelectedId(target.id);
      clearFocusedItem();
    }
  }, [focusedItemId, paraItems, clearFocusedItem]);

  const unclassifiedTasks = useMemo(() => {
    const available = new Set(paraItems.map(item => item.id));
    return tasks.filter(task => !task.deletedAt && !available.has(task.projectId ?? '') && !available.has(task.areaId ?? ''));
  }, [tasks, paraItems]);

  const selectedItem = paraItems.find((p) => p.id === selectedId) ?? null;
  const coverPickerItem = paraItems.find((p) => p.id === coverPickerItemId) ?? null;

  const visibleItems = useMemo(() => {
    if (tab === 'unclassified') return [];
    return paraItems.filter((p) => p.kind === tab);
  }, [paraItems, tab]);

  return (
    <div className="space-y-5">
      {/* Header keeping PARA names in English with Arabic descriptions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">
            PARA <span className="font-sans text-base font-normal text-slate-500">— تنظيم حياتك ومشاريعك</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Projects / Areas / Resources / Archives مع أغلفة بصرية وربط مباشر بالمهام والعادات والملاحظات
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplates((v) => !v)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-medium flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span>قوالب جاهزة</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const targetKind: ParaKind = tab === 'unclassified' || tab === 'archive' ? 'project' : tab;
              const created = addParaItem({
                kind: targetKind,
                title:
                  targetKind === 'project'
                    ? 'مشروع جديد'
                    : targetKind === 'area'
                      ? 'مجال جديد (Area)'
                      : 'مورد معرفي جديد',
                subtitle: 'اضغط على تخصيص الغلاف لاختيار لون وأيقونة أو صورة من Unsplash',
                coverMode: 'color_icon',
                color: '#0EA5E9',
                iconName: targetKind === 'project' ? 'Rocket' : targetKind === 'area' ? 'Layers' : 'BookMarked',
                status: 'active',
                areaId: targetKind === 'project' ? 'area-product' : undefined,
              });
              setTab(targetKind);
              setSelectedId(created.id);
            }}
            className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء عنصر جديد</span>
          </button>
        </div>
      </div>

      {/* Templates Drawer */}
      {showTemplates && (
        <div className="p-4 rounded-2xl border border-violet-500/30 bg-violet-500/5 grid grid-cols-1 md:grid-cols-3 gap-3">
          {PARA_TEMPLATES.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => {
                const created = addParaItem({
                  kind: tpl.kind,
                  title: tpl.title,
                  subtitle: tpl.subtitle,
                  coverMode: 'color_icon',
                  color: tpl.color,
                  iconName: tpl.iconName,
                  status: 'active',
                  milestones:
                    tpl.kind === 'project'
                      ? [
                          { id: 'tm-1', title: 'تحديد النطاق والمعايير', done: false },
                          { id: 'tm-2', title: 'المراجعة والإطلاق', done: false },
                        ]
                      : undefined,
                });
                setShowTemplates(false);
                setTab(tpl.kind);
                setSelectedId(created.id);
              }}
              className="p-3.5 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 hover:border-violet-500/50 text-right flex items-center gap-3"
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: tpl.color }}
              >
                <DynamicIcon name={tpl.iconName} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white">{tpl.title}</div>
                <div className="text-[11px] text-slate-500 truncate">{tpl.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* PARA Tabs (English PARA section names + Arabic Unclassified) */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 w-fit">
        {([
          ['project', 'Projects', paraItems.filter((p) => p.kind === 'project').length],
          ['area', 'Areas', paraItems.filter((p) => p.kind === 'area').length],
          ['resource', 'Resources', paraItems.filter((p) => p.kind === 'resource').length],
          ['archive', 'Archives', paraItems.filter((p) => p.kind === 'archive').length],
          ['unclassified', 'غير مصنّف', unclassifiedTasks.length],
        ] as [ParaTab, string, number][]).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setSelectedId(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong'
            }`}
          >
            <span className={id !== 'unclassified' ? 'font-display' : ''}>{label}</span>
            <span className="font-mono-num text-[11px] opacity-80">({count})</span>
          </button>
        ))}
      </div>

      {/* DETAIL VIEW when an Area / Project / Resource / Archive is selected */}
      {selectedItem ? (
        <ParaDetailView
          item={selectedItem}
          allPara={paraItems}
          tasks={tasks}
          habits={habits}
          notes={notes}
          onBack={() => setSelectedId(null)}
          onCustomizeCover={() => setCoverPickerItemId(selectedItem.id)}
          onUpdate={(patch) => updateParaItem(selectedItem.id, patch)}
          onArchive={() => archiveParaItem(selectedItem.id)}
          onRestore={() => restoreParaItem(selectedItem.id)}
          onToggleTask={toggleTaskComplete}
          onOpenItem={(id) => setSelectedId(id)}
          onOpenTask={(tid) => navigateToApp('tasks', { focusItemId: tid })}
        />
      ) : tab === 'unclassified' ? (
        /* Unclassified bucket */
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
          <h2 className="text-base font-bold">عناصر غير مصنّفة داخل PARA</h2>
          <p className="text-xs text-slate-500">
            هذه المهام لا ترتبط بأي Project أو Area بعد — افتح أي مهمة لربطها مباشرة.
          </p>
          {unclassifiedTasks.length === 0 ? (
            <div className="py-8 text-center text-sm text-emerald-500">
              ممتاز! جميع المهام مصنّفة ضمن Projects أو Areas.
            </div>
          ) : (
            <div className="space-y-2">
              {unclassifiedTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-medium">{t.title}</span>
                  <button
                    type="button"
                    onClick={() => navigateToApp('tasks', { focusItemId: t.id })}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold shrink-0"
                  >
                    تصنيف في المهام
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        /* Visual Gallery Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleItems.map((item) => {
            const prog = item.kind === 'project' ? calculateProjectProgress(item.id, tasks) : null;
            const parentArea = item.areaId ? paraItems.find((p) => p.id === item.areaId) : null;
            return (
              <article
                key={item.id}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface overflow-hidden flex flex-col justify-between transition-colors hover:border-sky-500/60"
              >
                {/* Visual Card Cover (Solid Color + Big Centered Icon OR Image with Scrim) */}
                <div className="relative h-40 overflow-hidden">
                  {item.coverMode === 'image' && item.coverImage ? (
                    <>
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
                      {item.coverAttribution && (
                        <span className="absolute bottom-2 left-3 text-[10px] text-white/80">
                          {item.coverAttribution}
                        </span>
                      )}
                    </>
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-white"
                      style={{
                        background: `linear-gradient(135deg, ${item.color} 0%, ${item.color}bb 100%)`,
                      }}
                    >
                      <DynamicIcon name={item.iconName} className="w-16 h-16 drop-shadow-sm opacity-95" />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setCoverPickerItemId(item.id)}
                    aria-label={`تخصيص غلاف ${item.title}`}
                    className="absolute top-3 left-3 px-2.5 py-1.5 rounded-lg bg-slate-950/65 hover:bg-slate-950/85 text-white text-[11px] font-medium backdrop-blur-sm flex items-center gap-1"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>تخصيص الغلاف</span>
                  </button>
                </div>

                {/* Card Details */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-display capitalize">{item.kind}</span>
                      {parentArea && <span className="truncate">{parentArea.title}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="text-base font-bold text-slate-900 dark:text-white hover:text-sky-500 text-right mt-1 block"
                    >
                      {item.title}
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{item.subtitle}</p>
                  </div>

                  {prog && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono-num">
                        <span className="text-slate-500">
                          {prog.completed}/{prog.total} مهام
                        </span>
                        <span className="font-bold text-sky-600 dark:text-sky-400">{prog.percent}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-strong overflow-hidden">
                        <div className="h-full bg-sky-500 rounded-full" style={{ width: `${prog.percent}%` }} />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      فتح المساحة ←
                    </button>
                    {item.kind === 'archive' ? (
                      <button
                        type="button"
                        onClick={() => restoreParaItem(item.id)}
                        className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => archiveParaItem(item.id)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>أرشفة</span>
                      </button>
                    )}
                    <EditPara item={item} update={patch => updateParaItem(item.id, patch)} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Notion-style Cover & Icon Picker Modal (Color + Searchable Icon Library + Device Upload + In-App Unsplash Search) */}
      {coverPickerItem && (
        <CoverPickerModal
          item={coverPickerItem}
          onClose={() => setCoverPickerItemId(null)}
          onSave={(patch) => {
            updateParaItem(coverPickerItem.id, patch);
            setCoverPickerItemId(null);
          }}
        />
      )}
    </div>
  );
}

function EditPara({ item, update, afterTrash }: { item: ParaItem; update: (patch: Partial<ParaItem>) => void; afterTrash?: () => void }) {
  return <RecordEditButton kind="paraItems" id={item.id} label={item.title} afterTrash={afterTrash}
    fields={[{ name: 'title', label: 'العنوان', value: item.title, required: true },
      { name: 'subtitle', label: 'الوصف', value: item.subtitle ?? '', type: 'textarea' }]}
    save={value => update({ title: value('title'), subtitle: value('subtitle') })} />;
}

function ParaDetailView({
  item,
  allPara,
  tasks,
  habits,
  notes,
  onBack,
  onCustomizeCover,
  onUpdate,
  onArchive,
  onRestore,
  onToggleTask,
  onOpenItem,
  onOpenTask,
}: {
  item: ParaItem;
  allPara: ParaItem[];
  tasks: ReturnType<typeof useLifeOS>['tasks'];
  habits: ReturnType<typeof useLifeOS>['habits'];
  notes: ReturnType<typeof useLifeOS>['notes'];
  onBack: () => void;
  onCustomizeCover: () => void;
  onUpdate: (patch: Partial<ParaItem>) => void;
  onArchive: () => void;
  onRestore: () => void;
  onToggleTask: (id: string) => void;
  onOpenItem: (id: string) => void;
  onOpenTask: (id: string) => void;
}) {
  const isProject = item.kind === 'project';
  const isArea = item.kind === 'area';

  const childProjects = isArea ? allPara.filter((p) => p.kind === 'project' && p.areaId === item.id) : [];
  const linkedTasks = tasks.filter(
    (t) =>
      !t.deletedAt &&
      (isProject ? t.projectId === item.id : isArea ? t.areaId === item.id || childProjects.some((cp) => cp.id === t.projectId) : false)
  );
  const linkedHabits = habits.filter((h) => !h.deletedAt && (isArea ? h.areaId === item.id : h.projectId === item.id));
  const linkedResources = allPara.filter(
    (p) =>
      p.kind === 'resource' &&
      (isProject ? p.linkedProjectIds?.includes(item.id) : isArea ? p.linkedAreaIds?.includes(item.id) : false)
  );
  const linkedNotes = notes.filter((n) => !n.deletedAt && (n.projectId === item.id || n.areaId === item.id));
  const parentArea = item.areaId ? allPara.find((p) => p.id === item.areaId) : null;
  const prog = isProject ? calculateProjectProgress(item.id, tasks) : null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-sky-500"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى جاليري PARA</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCustomizeCover}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-semibold flex items-center gap-1.5"
          >
            <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
            <span>تغيير الغلاف / الأيقونة</span>
          </button>
          {item.kind === 'archive' ? (
            <button
              type="button"
              onClick={onRestore}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
            >
              استعادة من Archives
            </button>
          ) : (
            <button
              type="button"
              onClick={onArchive}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              أرشفة مع حفظ الروابط
            </button>
          )}
          <EditPara key={item.id} item={item} update={onUpdate} afterTrash={onBack} />
        </div>
      </div>

      {/* Hero Cover Banner */}
      <div className="relative h-48 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
        {item.coverMode === 'image' && item.coverImage ? (
          <>
            <img
              src={item.coverImage}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
          </>
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-white"
            style={{ background: `linear-gradient(135deg, ${item.color} 0%, #0F172A 100%)` }}
          >
            <DynamicIcon name={item.iconName} className="w-20 h-20 opacity-90" />
          </div>
        )}
        <div className="absolute bottom-4 right-5 left-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-white">
          <div>
            <div className="text-xs opacity-85 font-display">
              {item.kind.toUpperCase()}
              {parentArea ? ` · ${parentArea.title}` : ''}
            </div>
            <h2 className="text-2xl font-bold mt-0.5">{item.title}</h2>
            <p className="text-xs opacity-90 mt-0.5">{item.subtitle}</p>
          </div>
          {prog && (
            <div className="text-left">
              <div className="text-2xl font-bold font-mono-num">{prog.percent}%</div>
              <div className="text-[11px] opacity-85">محسوب تلقائيًا من المهام</div>
            </div>
          )}
        </div>
      </div>

      {/* Project Next Action & Milestones */}
      {isProject && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold">الحالة والخطوة التالية</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500">الحالة:</span>
                <div className="font-semibold mt-0.5">{item.status === 'active' ? 'نشط' : 'مكتمل'}</div>
              </div>
              <div>
                <span className="text-slate-500">الموعد المستهدف:</span>
                <div className="font-semibold font-mono-num mt-0.5">{item.dueDate ?? 'غير محدد'}</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs">
              <span className="text-sky-600 dark:text-sky-400 font-semibold">الخطوة التالية: </span>
              <span>{item.nextAction ?? 'أضف الخطوة القادمة'}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold">المراحل (Milestones)</h3>
            <div className="space-y-2">
              {(item.milestones ?? []).map((ms) => (
                <div key={ms.id} className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ms.done}
                      onChange={() =>
                        onUpdate({
                          milestones: (item.milestones ?? []).map((m) =>
                            m.id === ms.id ? { ...m, done: !m.done } : m
                          ),
                        })
                      }
                      className="accent-sky-600"
                    />
                    <span className={ms.done ? 'line-through text-slate-400' : ''}>{ms.title}</span>
                  </label>
                  <button type="button" aria-label={`حذف المرحلة ${ms.title}`} className="p-1 rounded text-rose-500 hover:bg-rose-500/10"
                    onClick={() => onUpdate({ milestones: (item.milestones ?? []).filter(stage => stage.id !== ms.id) })}><X className="size-4" /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Connected Items Grid (Projects in Area, Linked Tasks, Habits, Resources, Notes) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {isArea && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold">المشروعات التابعة (Projects · {childProjects.length})</h3>
            <div className="space-y-2">
              {childProjects.map((cp) => {
                const cpProg = calculateProjectProgress(cp.id, tasks);
                return (
                  <button
                    key={cp.id}
                    type="button"
                    onClick={() => onOpenItem(cp.id)}
                    className="w-full p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-right hover:border-sky-500/50"
                  >
                    <span className="text-sm font-semibold">{cp.title}</span>
                    <span className="text-xs font-mono-num text-sky-500 font-bold">{cpProg.percent}%</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold">المهام المرتبطة ({linkedTasks.length})</h3>
          {linkedTasks.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد مهام مرتبطة بعد.</p>
          ) : (
            <div className="space-y-2">
              {linkedTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-xl bg-subtle flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.id)}
                      aria-label={t.status === 'done' ? `إعادة فتح ${t.title}` : `إكمال ${t.title}`}
                    >
                      {t.status === 'done' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTask(t.id)}
                      className={`text-xs font-medium truncate ${t.status === 'done' ? 'line-through text-slate-400' : ''}`}
                    >
                      {t.title}
                    </button>
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-400 shrink-0">{t.dueDate ?? TODAY_ISO}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold">
            الموارد والملاحظات والعادات ({linkedResources.length + linkedNotes.length + linkedHabits.length})
          </h3>
          <div className="space-y-2 text-xs">
            {linkedResources.map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20">
                <span className="font-semibold">Resource: </span>
                <span>{r.title}</span>
              </div>
            ))}
            {linkedNotes.map((n) => (
              <div key={n.id} className="p-2.5 rounded-xl bg-subtle border border-slate-200/70 dark:border-slate-800">
                <span className="font-semibold">ملاحظة: </span>
                <span>{n.title}</span>
              </div>
            ))}
            {linkedHabits.map((h) => (
              <div key={h.id} className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="font-semibold">عادة: </span>
                <span>{h.title}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function CoverPickerModal({
  item,
  onClose,
  onSave,
}: {
  item: ParaItem;
  onClose: () => void;
  onSave: (patch: Partial<ParaItem>) => void;
}) {
  const [tab, setTab] = useState<'color_icon' | 'unsplash' | 'device'>(
    item.coverMode === 'image' ? 'unsplash' : 'color_icon'
  );
  const [color, setColor] = useState(item.color);
  const [iconName, setIconName] = useState(item.iconName);
  const [iconQuery, setIconQuery] = useState('');
  const [unsplashQuery, setUnsplashQuery] = useState('');
  const [selectedUnsplashId, setSelectedUnsplashId] = useState('');
  const [photos, setPhotos] = useState<Array<{ id: string; url?: string; thumbnail?: string; title: string; sourceLabel: string; profile?: string; gradient?: string }>>([]);
  const [photoError, setPhotoError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const { account } = useLifeOS();
  const demo = new URLSearchParams(location.search).get('demo') === '1';

  React.useEffect(() => {
    const query = unsplashQuery.trim();
    if (tab !== 'unsplash' || demo || !account || query.length < 2) return;
    let ignore = false;
    setPhotoError('');
    const timer = window.setTimeout(() => {
      setPhotoBusy(true);
      void googleRpc<{ results: Array<{
        id: string; description?: string; alt_description?: string;
        urls: { regular: string; small: string }; user: { name: string; links: { html: string } };
      }> }>('covers.search', account.id, query).then(({ results }) => {
        if (ignore) return;
        const found = results.map(photo => ({
          id: photo.id, url: photo.urls.regular, thumbnail: photo.urls.small, title: photo.alt_description ?? photo.description ?? 'Unsplash',
          sourceLabel: photo.user.name + ' / Unsplash', profile: photo.user.links.html + '?utm_source=hz_life_os&utm_medium=referral',
        }));
        setPhotos(found); setSelectedUnsplashId(found[0]?.id ?? '');
      }).catch(error => { if (!ignore) setPhotoError(error.message); })
        .finally(() => { if (!ignore) setPhotoBusy(false); });
    }, 500);
    return () => { ignore = true; clearTimeout(timer); };
  }, [account, demo, tab, unsplashQuery]);

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    return Object.entries(ICON_REGISTRY).filter(
      ([key, meta]) =>
        !q ||
        key.toLowerCase().includes(q) ||
        meta.labelAr.toLowerCase().includes(q) ||
        meta.keywords.toLowerCase().includes(q)
    );
  }, [iconQuery]);

  const filteredPhotos: typeof photos = demo ? UNSPLASH_CATALOG.filter(photo => !unsplashQuery.trim() ||
    (photo.title + ' ' + photo.queryTags.join(' ')).toLowerCase().includes(unsplashQuery.trim().toLowerCase())) : photos;
  const selectedPhoto = filteredPhotos.find(photo => photo.id === selectedUnsplashId) ?? filteredPhotos[0];

  const handleDeviceUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    void localImage(file).then(url => onSave({ coverMode: 'image', coverImage: url, coverAttribution: 'ملف محلي · ' + file.name }))
      .catch(error => setPhotoError(error.message));
  };

  const savePhoto = async () => {
    if (!selectedPhoto) return;
    setPhotoBusy(true); setPhotoError('');
    try {
      if (!demo && account) await googleRpc('covers.select', account.id, selectedPhoto.id);
      onSave({ coverMode: 'image', coverImage: selectedPhoto.url, coverAttribution: selectedPhoto.sourceLabel,
        coverAttributionUrl: selectedPhoto.profile });
    } catch (error) { setPhotoError((error as Error).message); }
    finally { setPhotoBusy(false); }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`تخصيص غلاف ${item.title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">تخصيص بطاقة «{item.title}»</h2>
            <p className="text-xs text-slate-500">اختر لونًا وأيقونة كبيرة أو صورة غلاف من Unsplash أو جهازك</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الغلاف"
            className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Picker Mode Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-muted">
          <button
            type="button"
            onClick={() => setTab('color_icon')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
              tab === 'color_icon' ? 'bg-surface dark:bg-sky-600 text-sky-700 dark:text-white' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>لون + أيقونة كبيرة</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('unsplash')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
              tab === 'unsplash' ? 'bg-surface dark:bg-sky-600 text-sky-700 dark:text-white' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>بحث Unsplash داخل التطبيق</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('device')}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
              tab === 'device' ? 'bg-surface dark:bg-sky-600 text-sky-700 dark:text-white' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>من الجهاز</span>
          </button>
        </div>

        {tab === 'color_icon' && (
          <div className="space-y-4">
            {/* Live Preview */}
            <div
              className="h-32 rounded-xl flex items-center justify-center text-white"
              style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}bb 100%)` }}
            >
              <DynamicIcon name={iconName} className="w-14 h-14" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {COVER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`اختيار اللون ${c}`}
                  className={`w-8 h-8 rounded-full border-2 ${color === c ? 'border-white ring-2 ring-sky-500' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <div className="space-y-2">
              <input
                value={iconQuery}
                onChange={(e) => setIconQuery(e.target.value)}
                placeholder="ابحث في مكتبة الأيقونات (مثل: رياضة، كتب، عمل، design)..."
                className="w-full h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
              />
              <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 max-h-40 overflow-y-auto p-1">
                {filteredIcons.map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIconName(key)}
                    title={meta.labelAr}
                    aria-label={meta.labelAr}
                    className={`h-11 rounded-xl border flex items-center justify-center transition-colors ${
                      iconName === key
                        ? 'border-sky-500 bg-sky-500/15 text-sky-500'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-muted dark:hover:bg-strong'
                    }`}
                  >
                    <DynamicIcon name={key} className="w-5 h-5" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onSave({ coverMode: 'color_icon', color, iconName })}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
              >
                اعتماد اللون والأيقونة
              </button>
            </div>
          </div>
        )}

        {tab === 'unsplash' && (
          <div className="space-y-4">
            <input
              value={unsplashQuery}
              onChange={(e) => setUnsplashQuery(e.target.value)}
              placeholder="ابحث في صور Unsplash (مثل: مكتب، جبال، workspace، architecture)..."
              className="w-full h-10 px-3.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
            />

            {!account && !demo && <p className="text-xs text-slate-500">اربط حساب Google لاستخدام بحث Unsplash.</p>}
            {photoBusy && <p className="text-xs text-slate-500">جارٍ تحميل الصور…</p>}
            {selectedPhoto && <div className="relative h-36 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <img src={selectedPhoto.url} alt={selectedPhoto.title} className="w-full h-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent text-white flex items-center justify-between text-xs">
                <span className="font-semibold">{selectedPhoto.title}</span>
                {selectedPhoto.profile ? <a href={selectedPhoto.profile} target="_blank" rel="noreferrer" className="underline">{selectedPhoto.sourceLabel}</a> : selectedPhoto.sourceLabel}
              </div>
            </div>}

            {/* Thumbnails */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {filteredPhotos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedUnsplashId(p.id)}
                  className={`relative h-16 rounded-xl overflow-hidden border-2 transition-all ${
                    selectedUnsplashId === p.id ? 'border-sky-500 ring-2 ring-sky-500/40' : 'border-transparent'
                  }`}
                >
                  {p.url ? (
                    <img src={p.thumbnail ?? p.url} alt={p.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full" style={{ background: p.gradient }} />
                  )}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                يُحفظ مصدر الصورة تلقائيًا: {selectedPhoto?.sourceLabel}
              </span>
              <button
                type="button"
                disabled={!selectedPhoto || photoBusy}
                onClick={() => void savePhoto()}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
              >
                اختيار هذه الصورة كغلاف
              </button>
            </div>
          </div>
        )}

        {photoError && <p role="alert" className="text-xs text-amber-500">{photoError}</p>}
        {tab === 'device' && (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
            <Upload className="w-8 h-8 text-sky-500 mx-auto" />
            <div className="text-sm font-semibold">اختر صورة غلاف من جهازك</div>
            <p className="text-xs text-slate-500">تدعم JPG وPNG وWebP وتُحفظ داخل مجلد أصول مساحة العمل</p>
            <label className="inline-block px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer">
              استعراض الملفات
              <input type="file" accept="image/*" onChange={handleDeviceUpload} className="hidden" />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
