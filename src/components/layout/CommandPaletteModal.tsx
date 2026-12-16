import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  GitBranch,
  Layers,
  Package,
  Search,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import {
  buildCommandPaletteItems,
  COMMAND_PALETTE_GROUP_LABELS,
  type CommandPaletteGroup,
  type CommandPaletteItem,
  type CommandPaletteSearchContext,
} from '../../utils/commandPaletteSearch';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  context: CommandPaletteSearchContext;
  onSelect: (item: CommandPaletteItem) => void;
}

const GROUP_ORDER: CommandPaletteGroup[] = [
  'actions',
  'sections',
  'joints',
  'lines',
  'welders',
  'lrv',
];

function renderGroupIcon(group: CommandPaletteGroup) {
  switch (group) {
    case 'actions':
      return <Zap className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />;
    case 'sections':
      return <Compass className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    case 'joints':
      return <Layers className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />;
    case 'lines':
      return <GitBranch className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
    case 'welders':
      return <UserCheck className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
    case 'lrv':
      return <Package className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
  }
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  context,
  onSelect,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const items = useMemo(
    () => (isOpen ? buildCommandPaletteItems(query, context) : []),
    [isOpen, query, context]
  );

  const groupedSections = useMemo(() => {
    const map = new Map<CommandPaletteGroup, CommandPaletteItem[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return GROUP_ORDER.filter((g) => (map.get(g)?.length ?? 0) > 0).map((g) => ({
      group: g,
      label: COMMAND_PALETTE_GROUP_LABELS[g],
      items: map.get(g)!,
    }));
  }, [items]);

  const flatOrderedItems = useMemo(
    () => groupedSections.flatMap((g) => g.items),
    [groupedSections]
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-palette-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatOrderedItems.length === 0 ? 0 : (prev + 1) % flatOrderedItems.length
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatOrderedItems.length === 0
          ? 0
          : (prev - 1 + flatOrderedItems.length) % flatOrderedItems.length
      );
      return;
    }
    if (e.key === 'Enter' && flatOrderedItems[activeIndex]) {
      e.preventDefault();
      onSelect(flatOrderedItems[activeIndex]);
      onClose();
    }
  };

  let runningIdx = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-slate-900/50 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый поиск и команды"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-lg border border-slate-300 shadow-lg overflow-hidden flex flex-col max-h-[72vh]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Поле поиска */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 bg-white">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Номер стыка, линия, шифр РД, клеймо сварщика или раздел..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-500 bg-transparent border-0 focus:outline-none"
            aria-label="Строка быстрого поиска"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Очистить поиск"
              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono text-slate-600 bg-slate-100 border border-slate-300 rounded">
            Esc
          </kbd>
        </div>

        {/* Результаты */}
        <div ref={listRef} className="overflow-y-auto flex-1 py-2">
          {flatOrderedItems.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-500">
              Ничего не найдено по запросу «{query}»
            </div>
          ) : (
            groupedSections.map((sec) => (
              <div key={sec.group} className="mb-2 last:mb-0">
                <div className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {sec.label}
                </div>
                {sec.items.map((item) => {
                  const idx = runningIdx++;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-palette-idx={idx}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className={`w-full px-4 py-2 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-slate-100 text-[#1e3799]'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderGroupIcon(item.group)}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{item.title}</div>
                          {item.subtitle && (
                            <div className="text-[11px] text-slate-500 truncate tabular-nums">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.badge && (
                          <span className="px-1.5 py-0.5 text-[11px] font-medium rounded border border-slate-300 bg-slate-50 text-slate-700">
                            {item.badge}
                          </span>
                        )}
                        {isActive && <ArrowRight className="w-3.5 h-3.5 text-[#1e3799]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Подвал с подсказками клавиш */}
        <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 font-mono bg-white border border-slate-300 rounded">
                ↑↓
              </kbd>
              выбор
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 font-mono bg-white border border-slate-300 rounded">
                Enter
              </kbd>
              перейти
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 font-mono bg-white border border-slate-300 rounded">
                /
              </kbd>
              поиск на странице
            </span>
          </div>
          <span className="font-mono tabular-nums text-slate-500">
            Найдено: {flatOrderedItems.length}
          </span>
        </div>
      </div>
    </div>
  );
};
