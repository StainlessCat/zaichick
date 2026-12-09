import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableRdOption {
  value: string;
  label?: string;
  sublabel?: string;
  badge?: string;
}

export interface SearchableRdSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableRdOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allOptionLabel?: string;
  invalidValueLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  ariaLabel?: string;
  className?: string;
  buttonClassName?: string;
  size?: 'sm' | 'md';
}

export const SearchableRdSelect: React.FC<SearchableRdSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Выберите шифр РД из СВОК…',
  searchPlaceholder = 'Поиск шифра или наименования…',
  emptyText = 'В СВОК объекта нет совпадений',
  allOptionLabel,
  invalidValueLabel,
  invalid = false,
  disabled = false,
  allowClear = false,
  ariaLabel = 'Шифр РД',
  className = '',
  buttonClassName = '',
  size = 'md',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedValue = (value || '').trim();
  const matchedOption = useMemo(
    () =>
      options.find(
        (opt) => opt.value.trim().toLowerCase() === normalizedValue.toLowerCase()
      ) || null,
    [normalizedValue, options]
  );

  const filteredItems = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const list: Array<SearchableRdOption & { isAll?: boolean }> = [];
    if (allOptionLabel) {
      const allHay = `${allOptionLabel} все`.toLowerCase();
      if (tokens.length === 0 || tokens.every((t) => allHay.includes(t))) {
        list.push({ value: 'ALL', label: allOptionLabel, isAll: true });
      }
    }

    for (const opt of options) {
      const hay = `${opt.value} ${opt.label || ''} ${opt.sublabel || ''} ${opt.badge || ''}`.toLowerCase();
      if (tokens.length === 0 || tokens.every((t) => hay.includes(t))) {
        list.push(opt);
      }
    }
    return list;
  }, [allOptionLabel, options, query]);

  useEffect(() => {
    if (!isOpen) return;
    setHighlightedIdx(0);
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen]);

  useEffect(() => {
    setHighlightedIdx((prev) => {
      if (filteredItems.length === 0) return 0;
      return Math.min(prev, filteredItems.length - 1);
    });
  }, [filteredItems.length]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setIsOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!disabled) setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredItems.length > 0
          ? (prev - 1 + filteredItems.length) % filteredItems.length
          : 0
      );
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[highlightedIdx];
      if (target) {
        handleSelect(target.value);
      }
    }
  };

  const heightCls = size === 'sm' ? 'h-8 text-xs rounded-md px-2.5' : 'h-9 text-xs rounded-lg px-3';
  const isAllSelected = Boolean(allOptionLabel && normalizedValue === 'ALL');

  const displayText = isAllSelected
    ? allOptionLabel
    : matchedOption
      ? matchedOption.label || matchedOption.value
      : normalizedValue
        ? invalidValueLabel || normalizedValue
        : placeholder;

  const isPlaceholderShown = !isAllSelected && !matchedOption && !normalizedValue;

  const canClear = Boolean(allowClear && !disabled && normalizedValue && !isAllSelected);

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={handleKeyDown}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => {
          if (disabled) return;
          setIsOpen((prev) => !prev);
        }}
        title={matchedOption?.sublabel ? `${displayText} — ${matchedOption.sublabel}` : displayText}
        className={`w-full ${heightCls} ${canClear ? 'pr-13' : ''} border flex items-center justify-between gap-2 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-[#1e3799]/25 focus:border-[#1e3799] disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer ${
          invalid
            ? 'border-amber-400 bg-amber-50/70 text-amber-950'
            : 'border-slate-300 bg-white text-slate-900 hover:border-slate-400'
        } ${buttonClassName}`}
      >
        <span
          className={`min-w-0 truncate ${
            isPlaceholderShown
              ? 'text-slate-400 font-normal'
              : isAllSelected
                ? 'font-medium text-slate-800'
                : 'font-mono font-medium'
          }`}
        >
          {displayText}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {canClear && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
            setQuery('');
            setIsOpen(false);
          }}
          aria-label="Очистить шифр РД"
          title="Очистить шифр РД"
          className="absolute right-7 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 top-full mt-1 w-full min-w-[290px] bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightedIdx(0);
                }}
                placeholder={searchPlaceholder}
                aria-label="Фильтр списка шифров РД"
                className="w-full h-8 pl-8 pr-7 bg-white border border-slate-300 rounded-md text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1e3799] focus:ring-1 focus:ring-[#1e3799]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Очистить строку поиска"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-100">
            {filteredItems.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                {emptyText}
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const isSelected =
                  item.value.trim().toLowerCase() === normalizedValue.toLowerCase();
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleSelect(item.value)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#e8f1fc] text-[#1e3799]'
                        : isHighlighted
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-xs truncate ${
                            item.isAll
                              ? 'font-semibold'
                              : 'font-mono font-semibold text-[#1e3799]'
                          }`}
                        >
                          {item.label || item.value}
                        </span>
                        {item.badge && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-700">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      {item.sublabel && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.sublabel}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
