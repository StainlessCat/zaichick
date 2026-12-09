import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import type { LRVItem } from '../../types/welding';
import { formatLrvSuggestionDisplay } from './incomingControlHelpers';

interface LrvCodeComboboxProps {
  value: string;
  selectedId?: string | null;
  rdCode: string;
  items: LRVItem[];
  onChange: (value: string, selectedItemId?: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export const LrvCodeCombobox: React.FC<LrvCodeComboboxProps> = ({
  value,
  selectedId,
  rdCode,
  items,
  onChange,
  placeholder = 'Выберите код ЛРВ',
  ariaLabel = 'Код ЛРВ',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isTypingFilter, setIsTypingFilter] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const displayItems = useMemo(
    () => items.map((item) => formatLrvSuggestionDisplay(item)),
    [items]
  );

  const filteredItems = useMemo(() => {
    if (!isTypingFilter) return displayItems;
    const tokens = value
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return displayItems;
    return displayItems.filter((item) =>
      tokens.every((token) => item.searchHaystack.includes(token))
    );
  }, [displayItems, isTypingFilter, value]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setIsTypingFilter(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  useEffect(() => {
    setHighlightedIdx((prev) => {
      if (filteredItems.length === 0) return 0;
      return Math.min(prev, filteredItems.length - 1);
    });
  }, [filteredItems.length]);

  const handleSelectOption = (itemId: string, lrvCodeValue: string) => {
    onChange(lrvCodeValue, itemId);
    setIsOpen(false);
    setIsTypingFilter(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIsTypingFilter(false);
        setIsOpen(true);
        setHighlightedIdx(0);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      setIsTypingFilter(false);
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

    if (e.key === 'Enter' && filteredItems.length > 0) {
      e.preventDefault();
      const target = filteredItems[highlightedIdx] || filteredItems[0];
      if (target) {
        handleSelectOption(target.id, target.lrvCode);
      }
    }
  };

  const emptyMessage = rdCode.trim()
    ? displayItems.length === 0
      ? 'Для выбранного шифра РД позиции в ЛРВ не найдены'
      : 'Совпадения по фильтру не найдены'
    : displayItems.length === 0
      ? 'В каталоге ЛРВ объекта нет позиций'
      : 'Совпадения по фильтру не найдены';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-label={ariaLabel}
          value={value}
          onFocus={() => {
            setIsTypingFilter(false);
            setIsOpen(true);
            setHighlightedIdx(0);
          }}
          onChange={(e) => {
            setIsTypingFilter(true);
            setIsOpen(true);
            setHighlightedIdx(0);
            onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full h-9 pl-3 pr-13 rounded-lg border border-slate-300 bg-white text-xs font-mono font-semibold text-[#1e3799] placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setIsTypingFilter(false);
              setIsOpen(true);
              setHighlightedIdx(0);
              inputRef.current?.focus();
            }}
            aria-label="Очистить код ЛРВ"
            title="Очистить код ЛРВ"
            className="absolute right-7 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setIsTypingFilter(false);
            setIsOpen((prev) => !prev);
            setHighlightedIdx(0);
            inputRef.current?.focus();
          }}
          aria-label="Открыть список кодов ЛРВ"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Подсказки кода ЛРВ"
          className="absolute left-0 top-full mt-1 w-full min-w-[360px] max-w-[520px] rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden"
        >
          <div className="max-h-64 overflow-y-auto py-1 divide-y divide-slate-100">
            {filteredItems.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-slate-500">
                {emptyMessage}
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const isSelected =
                  Boolean(selectedId && item.id === selectedId) ||
                  item.lrvCode.trim().toLowerCase() === value.trim().toLowerCase();
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOption(item.id, item.lrvCode);
                    }}
                    className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#e8f1fc] text-[#1e3799]'
                        : isHighlighted
                          ? 'bg-slate-50 text-slate-900'
                          : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-[#1e3799]">
                          {item.lrvCode}
                        </span>
                        {item.geometry && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-800">
                            Геометрия: {item.geometry}
                          </span>
                        )}
                        {item.diameterLabel && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[11px] font-semibold text-[#1e3799]">
                            Диаметр: {item.diameterLabel}
                          </span>
                        )}
                      </div>
                      {item.name && (
                        <div className="text-[11px] text-slate-600 truncate">
                          {item.name}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#1e3799] shrink-0 mt-0.5" />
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
