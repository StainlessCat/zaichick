import React from 'react';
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

export interface TechCardApprovalSectionProps {
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  isEditingExisting: boolean;
  onOpenDocuments?: () => void;
}

const DEFAULT_SIGNATORY_ROLES = [
  'Разработал',
  'Проверил',
  'Утвердил',
  'Согласовано ОТК',
  'Согласовано Заказчик',
];

const OPO_GROUP_SUGGESTIONS = ['НГДО', 'ГО', 'ОХНВП', 'КО', 'СК', 'МО'];

export const TechCardApprovalSection: React.FC<TechCardApprovalSectionProps> = ({
  tcForm,
  setTcForm,
  isEditingExisting,
  onOpenDocuments,
}) => {
  const opoGroups: NaksOpoGroupScope[] = tcForm.requiredOpoGroups || [];
  const signatories: TechCardApprovalSignatory[] = tcForm.approvalSignatories || [];
  const docsCount = tcForm.documentsCount ?? tcForm.documents?.length ?? 0;
  const canOpenScans = Boolean(
    isEditingExisting && onOpenDocuments && isTechCardPersistedUuid(tcForm.id)
  );

  const handleAddOpoGroup = () => {
    setTcForm((prev) => ({
      ...prev,
      requiredOpoGroups: [
        ...(prev.requiredOpoGroups || []),
        { group: 'НГДО', points: ['3'] },
      ],
    }));
  };

  const handleUpdateOpoGroup = (
    idx: number,
    patch: { group?: string; pointsText?: string }
  ) => {
    setTcForm((prev) => ({
      ...prev,
      requiredOpoGroups: (prev.requiredOpoGroups || []).map((item, i) => {
        if (i !== idx) return item;
        return {
          group: patch.group !== undefined ? patch.group : item.group,
          points:
            patch.pointsText !== undefined
              ? patch.pointsText
                  .split(/[,;\s]+/)
                  .map((p) => p.trim())
                  .filter(Boolean)
              : item.points,
        };
      }),
    }));
  };

  const handleRemoveOpoGroup = (idx: number) => {
    setTcForm((prev) => ({
      ...prev,
      requiredOpoGroups: (prev.requiredOpoGroups || []).filter((_, i) => i !== idx),
    }));
  };

  const handleAddSignatory = () => {
    setTcForm((prev) => {
      const existing = prev.approvalSignatories || [];
      const nextRole =
        DEFAULT_SIGNATORY_ROLES[existing.length] || 'Согласовано';
      return {
        ...prev,
        approvalSignatories: [
          ...existing,
          { role: nextRole, organization: '', fullName: '', signedDate: '' },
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
            value={tcForm.approvalStatus || 'Утверждена'}
            onChange={(e) =>
              setTcForm((prev) => ({
                ...prev,
                approvalStatus: e.target.value as TechCardApprovalStatus,
              }))
            }
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-medium"
          >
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-[#1e3799]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Требования к аттестации персонала по ТК</span>
          </div>
          <button
            type="button"
            onClick={handleAddOpoGroup}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Добавить группу ОПО</span>
          </button>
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

        {opoGroups.length === 0 ? (
          <div className="p-2.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500">
            Группы технических устройств ОПО не заданы. Например: НГДО п. 3.
          </div>
        ) : (
          <div className="space-y-2">
            {opoGroups.map((item, idx) => (
              <div
                key={idx}
                className="grid grid-cols-[140px_1fr_auto] gap-2 items-end p-2 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    Группа ОПО
                  </label>
                  <input
                    type="text"
                    list="tc-opo-group-list"
                    value={item.group}
                    onChange={(e) =>
                      handleUpdateOpoGroup(idx, { group: e.target.value })
                    }
                    placeholder="НГДО"
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    Пункты через запятую
                  </label>
                  <input
                    type="text"
                    value={(item.points || []).join(', ')}
                    onChange={(e) =>
                      handleUpdateOpoGroup(idx, { pointsText: e.target.value })
                    }
                    placeholder="3, 4"
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveOpoGroup(idx)}
                  title="Удалить группу ОПО"
                  className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <datalist id="tc-opo-group-list">
              {OPO_GROUP_SUGGESTIONS.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
        )}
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

        {signatories.length === 0 ? (
          <div className="p-2.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500">
            Сведения о разработчике и согласующих лицах не заполнены.
          </div>
        ) : (
          <div className="space-y-2">
            {signatories.map((sig, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-[140px_1fr_1fr_125px_auto] gap-2 items-end p-2 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    Роль
                  </label>
                  <input
                    type="text"
                    value={sig.role}
                    onChange={(e) =>
                      handleUpdateSignatory(idx, { role: e.target.value })
                    }
                    placeholder="Утвердил"
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded"
                  />
                </div>
                <div>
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
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">
                    ФИО и должность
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
                <div>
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
                  className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
