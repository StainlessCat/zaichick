import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, UserPlus } from 'lucide-react';
import type { ResponsibleAutocompletePerson } from './incomingControlHelpers';

export type ResponsibleAutocompleteField =
  | 'organization'
  | 'position'
  | 'fullName'
  | 'quickPick';

interface SuggestionOption {
  id: string;
  kind: 'person' | 'text';
  primary: string;
  secondary?: string;
  badge?: string;
  person?: ResponsibleAutocompletePerson;
  textValue?: string;
}

interface ResponsibleAutocompleteInputProps {
  field: ResponsibleAutocompleteField;
  value: string;
  onChangeText: (value: string) => void;
  onSelectPerson: (person: ResponsibleAutocompletePerson) => void;
  peopleSuggestions: ResponsibleAutocompletePerson[];
  textSuggestions?: string[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
}

export const ResponsibleAutocompleteInput: React.FC<
  ResponsibleAutocompleteInputProps
> = ({
  field,
  value,
  onChangeText,
  onSelectPerson,
  peopleSuggestions,
  textSuggestions = [],
  placeholder,
  ariaLabel,
  className = '',
  inputClassName = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isTypingFilter, setIsTypingFilter] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const updatePopupDirection = () => {
    const el = inputRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < 230 && spaceAbove > spaceBelow);
  };

  const options = useMemo<SuggestionOption[]>(() => {
    const tokens = isTypingFilter
      ? value
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean)
      : [];

    const matchesTokens = (haystack: string) =>
      tokens.length === 0 || tokens.every((t) => haystack.includes(t));

    const result: SuggestionOption[] = [];

    if (field === 'organization' || field === 'position') {
      const seenTexts = new Set<string>();
      for (const text of textSuggestions) {
        const clean = text.trim();
        if (!clean || seenTexts.has(clean.toLowerCase())) continue;
        if (!matchesTokens(clean.toLowerCase())) continue;
        seenTexts.add(clean.toLowerCase());
        result.push({
          id: `text:${clean.toLowerCase()}`,
          kind: 'text',
          primary: clean,
          badge: field === 'organization' ? 'Организация' : 'Должность',
          textValue: clean,
        });
      }
    }

    for (const person of peopleSuggestions) {
      const hay = [
        person.fullName,
        person.position,
        person.organization,
        person.roleLabel || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!matchesTokens(hay)) continue;

      if (field === 'organization') {
        result.push({
          id: `person:${person.key}`,
          kind: 'person',
          primary: person.organization || person.fullName,
          secondary: [person.fullName, person.position].filter(Boolean).join(' · '),
          badge: person.sourceLabel,
          person,
        });
      } else if (field === 'position') {
        result.push({
          id: `person:${person.key}`,
          kind: 'person',
          primary: person.position || person.fullName,
          secondary: [person.fullName, person.organization].filter(Boolean).join(' · '),
          badge: person.sourceLabel,
          person,
        });
      } else {
        result.push({
          id: `person:${person.key}`,
          kind: 'person',
          primary: person.fullName,
          secondary: [person.position, person.organization].filter(Boolean).join(' · '),
          badge: person.sourceLabel,
          person,
        });
      }
    }

    return result;
  }, [field, isTypingFilter, peopleSuggestions, textSuggestions, value]);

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
      if (options.length === 0) return 0;
      return Math.min(prev, options.length - 1);
    });
  }, [options.length]);

  const handleSelectOption = (option: SuggestionOption) => {
    if (option.kind === 'person' && option.person) {
      onSelectPerson(option.person);
    } else if (option.kind === 'text' && option.textValue !== undefined) {
      onChangeText(option.textValue);
    }
    setIsOpen(false);
    setIsTypingFilter(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        updatePopupDirection();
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
        options.length > 0 ? (prev + 1) % options.length : 0
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        options.length > 0 ? (prev - 1 + options.length) % options.length : 0
      );
      return;
    }

    if (e.key === 'Enter' && options.length > 0) {
      e.preventDefault();
      const target = options[highlightedIdx] || options[0];
      if (target) {
        handleSelectOption(target);
      }
    }
  };

  const isQuickPick = field === 'quickPick';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className="relative">
        {isQuickPick && (
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-label={ariaLabel || placeholder}
          value={value}
          onFocus={() => {
            updatePopupDirection();
            setIsTypingFilter(false);
            if (options.length > 0 || isQuickPick) {
              setIsOpen(true);
              setHighlightedIdx(0);
            }
          }}
          onChange={(e) => {
            updatePopupDirection();
            setIsTypingFilter(true);
            setIsOpen(true);
            setHighlightedIdx(0);
            onChangeText(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={
            inputClassName ||
            `w-full ${
              isQuickPick ? 'h-8 pl-8 pr-7 rounded-lg' : 'h-9 pl-3 pr-7 rounded-lg'
            } border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none`
          }
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            updatePopupDirection();
            setIsTypingFilter(false);
            setIsOpen((prev) => !prev);
            setHighlightedIdx(0);
            inputRef.current?.focus();
          }}
          aria-label={`Показать подсказки: ${ariaLabel || placeholder || 'ответственные лица'}`}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          {isQuickPick ? (
            <UserPlus className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                isOpen ? 'rotate-180' : ''
              }`}
            />
          )}
        </button>
      </div>

      {isOpen && (isQuickPick || options.length > 0) && (
        <div
          role="listbox"
          aria-label={ariaLabel || placeholder}
          className={`absolute left-0 ${
            openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
          } w-full min-w-[260px] max-w-[420px] rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden`}
        >
          <div className="max-h-56 overflow-y-auto py-1 divide-y divide-slate-100">
            {options.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-slate-500">
                Совпадения не найдены. Можно ввести данные вручную.
              </div>
            ) : (
              options.map((option, idx) => {
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOption(option);
                    }}
                    className={`w-full px-3 py-2 text-left transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-[#e8f1fc] text-[#1e3799]'
                        : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-xs font-semibold truncate">
                        {option.primary}
                      </span>
                      {option.badge && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-600">
                          {option.badge}
                        </span>
                      )}
                    </div>
                    {option.secondary && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {option.secondary}
                      </div>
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
