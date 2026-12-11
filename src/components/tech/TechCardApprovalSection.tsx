import React, { useMemo, useRef, useState } from 'react';
import {
  FileCheck2,
  Paperclip,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  NaksOpoGroupScope,
  TechCardApprovalSignatory,
  TechCardApprovalStatus,
  TechCardItem,
} from '../../types/welding';
import {
  isTechCardPersistedUuid,
  TECH_CARD_APPROVAL_STATUS_OPTIONS,
} from '../../utils/techCardCompliance';
import { NaksOpoGroupPicker } from './NaksOpoGroupPicker';

export interface TechCardApprovalSectionProps {
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  isEditingExisting: boolean;
  positionSuggestions?: string[];
  onOpenDocuments?: () => void;
}

const DEFAULT_SIGNATORY_ROLES = [
  'Разработал',
  'Проверил',
  'Утвердил',
  'Согласовано ОТК',
  'Согласовано Заказчик',
];

interface PositionAutocompleteInputProps {
  value: string;
  onChange: (next: string) => void;
  suggestions: string[];
  placeholder?: string;
  ariaLabel?: string;
}

const PositionAutocompleteInput: React.FC<PositionAutocompleteInputProps> = ({
  value,
  onChange,
  suggestions,
  placeholder = 'Главный сварщик',
  ariaLabel = 'Должность подписанта',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    if (suggestions.length === 0) return [];
    const q = value.trim().toLowerCase();
    return suggestions
      .filter((item) => {
        const lower = item.toLowerCase();
        if (lower === q) return false;
        return !q || lower.includes(q);
      })
      .slice(0, 12);
  }, [suggestions, value]);

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={value}
        aria-label={ariaLabel}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setIsOpen(false);
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
      />
      {isOpen && filtered.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-40 overflow-y-auto rounded-md border border-slate-300 bg-white py-1 shadow-lg text-xs"
        >
          {filtered.map((item) => (
            <li key={item}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(item);
                  setIsOpen(false);
                  inputRef.current?.focus();
                }}
                className="w-full px-2.5 py-1.5 text-left text-slate-800 hover:bg-sky-50 hover:text-[#1e3799] cursor-pointer truncate"
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const TechCardApprovalSection: React.FC<TechCardApprovalSectionProps> = ({
  tcForm,
  setTcForm,
  isEditingExisting,
  positionSuggestions = [],
  onOpenDocuments,
}) => {
  const opoGroups: NaksOpoGroupScope[] = tcForm.requiredOpoGroups || [];
  const signatories: TechCardApprovalSignatory[] = tcForm.approvalSignatories || [];
  const docsCount = tcForm.documentsCount ?? tcForm.documents?.length ?? 0;
  const canOpenScans = Boolean(
    isEditingExisting && onOpenDocuments && isTechCardPersistedUuid(tcForm.id)
  );
  const roleSuggestionsId = React.useId();

  const handleAddSignatory = () => {
    setTcForm((prev) => {
      const existing = prev.approvalSignatories || [];
      return {
        ...prev,
        approvalSignatories: [
          ...existing,
          { role: '', organization: '', position: '', fullName: '', signedDate: '' },
        ],
      };
    });
  };

  const handleUpdateSignatory = (
    idx: number,
    patch: Partial<TechCardApprovalSignatory>
  ) => {
    setTcForm((prev) => ({
      ...prev,
      approvalSignatories: (prev.approvalSignatories || []).map((s, i) =>
        i === idx ? { ...s, ...patch } : s
      ),
    }));
  };

  const handleRemoveSignatory = (idx: number) => {
    setTcForm((prev) => ({
      ...prev,
      approvalSignatories: (prev.approvalSignatories || []).filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Код документа
          </label>
          <input
            type="text"
            value={tcForm.documentCode || ''}
            onChange={(e) =>
              setTcForm((prev) => ({ ...prev, documentCode: e.target.value }))
            }
            placeholder="Напр.: ЛГСС-РД-9477"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Редакция / Изм.
          </label>
          <input
            type="text"
            value={tcForm.revision || ''}
            onChange={(e) =>
              setTcForm((prev) => ({ ...prev, revision: e.target.value }))
            }
            placeholder="002"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Статус утверждения
          </label>
          <select
            value={tcForm.approvalStatus || ''}
            onChange={(e) =>
              setTcForm((prev) => ({
                ...prev,
                approvalStatus: e.target.value as TechCardApprovalStatus,
              }))
            }
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-medium"
          >
            <option value="">— Выберите —</option>
            {TECH_CARD_APPROVAL_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Дата утверждения
          </label>
          <input
            type="date"
            value={tcForm.approvedDate || ''}
            onChange={(e) =>
              setTcForm((prev) => ({ ...prev, approvedDate: e.target.value }))
            }
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
        <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(tcForm.isSpecialProcess)}
            onChange={(e) =>
              setTcForm((prev) => ({ ...prev, isSpecialProcess: e.target.checked }))
            }
            className="rounded border-slate-300 text-[#1e3799]"
          />
          <span className="font-semibold">
            Особо ответственный процесс
          </span>
        </label>

        {canOpenScans ? (
          <button
            type="button"
            onClick={onOpenDocuments}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-sky-300 bg-white text-[#1e3799] hover:bg-sky-50 text-xs font-semibold cursor-pointer"
          >
            <Paperclip className="w-3.5 h-3.5" />
            <span>Сканы ТК</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-600">
              · {docsCount}
            </span>
          </button>
        ) : (
          <span className="text-[11px] text-slate-500">
            Прикрепление PDF-сканов доступно после сохранения ТК
          </span>
        )}
      </div>

      <div className="pt-2 border-t border-slate-200 space-y-2.5">
        <div className="flex items-center gap-1.5 font-bold text-[#1e3799]">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Требования к аттестации персонала по ТК</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Уровень аттестации ИТР / руководства сваркой
            </label>
            <input
              type="text"
              value={tcForm.requiredSupervisorLevel || ''}
              onChange={(e) =>
                setTcForm((prev) => ({
                  ...prev,
                  requiredSupervisorLevel: e.target.value,
                }))
              }
              placeholder="Напр.: II–III уровень НАКС"
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <NaksOpoGroupPicker
          value={opoGroups}
          onChange={(next) =>
            setTcForm((prev) => ({
              ...prev,
              requiredOpoGroups: next,
            }))
          }
          title="Требуемые пункты ОПО НАКС для сварщиков"
          emptyHint="Выберите область аттестации ОПО и пункты из перечня НАКС."
          accent="violet"
        />
      </div>

      <div className="pt-2 border-t border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <FileCheck2 className="w-4 h-4 text-[#1e3799] shrink-0" />
            <span>Подписанты и лист согласования</span>
          </div>
          <button
            type="button"
            onClick={handleAddSignatory}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Добавить подписанта</span>
          </button>
        </div>

        <datalist id={roleSuggestionsId}>
          {DEFAULT_SIGNATORY_ROLES.map((role) => (
            <option key={role} value={role} />
          ))}
        </datalist>

        {signatories.length === 0 ? (
          <div className="p-2.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500">
            Сведения о разработчике и согласующих лицах не заполнены.
          </div>
        ) : (
          <div className="space-y-2">
            {signatories.map((sig, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end p-2.5 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    Роль
                  </label>
                  <input
                    type="text"
                    list={roleSuggestionsId}
                    value={sig.role}
                    onChange={(e) =>
                      handleUpdateSignatory(idx, { role: e.target.value })
                    }
                    placeholder="Утвердил"
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    Организация
                  </label>
                  <input
                    type="text"
                    value={sig.organization || ''}
                    onChange={(e) =>
                      handleUpdateSignatory(idx, { organization: e.target.value })
                    }
                    placeholder="АО «Ленгазспецстрой»"
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    Должность
                  </label>
                  <PositionAutocompleteInput
                    value={sig.position || ''}
                    onChange={(next) =>
                      handleUpdateSignatory(idx, { position: next })
                    }
                    suggestions={positionSuggestions}
                    placeholder="Главный сварщик"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    ФИО
                  </label>
                  <input
                    type="text"
                    value={sig.fullName || ''}
                    onChange={(e) =>
                      handleUpdateSignatory(idx, { fullName: e.target.value })
                    }
                    placeholder="Иванов И.И."
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end gap-1">
                  <div className="flex-1 min-w-0">
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      Дата
                    </label>
                    <input
                      type="date"
                      value={sig.signedDate || ''}
                      onChange={(e) =>
                        handleUpdateSignatory(idx, { signedDate: e.target.value })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSignatory(idx)}
                    title="Удалить подписанта"
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
