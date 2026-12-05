import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  ClipboardList,
  Edit3,
  Plus,
  Save,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import type {
  LabEquipmentItem,
  LabOtkCard,
  LabPersonnelMember,
  LabProfile,
} from '../../../types/laboratory';
import { isDateExpired, isDateExpiringSoon } from '../hooks/useLabResourcesState';
import {
  LAB_EQUIPMENT_CATEGORY_LABELS,
  LabEquipmentModal,
  LabOtkCardModal,
  LabPersonnelModal,
} from './LabResourcesModals';

type ResourcesSubTab = 'profile' | 'personnel' | 'equipment' | 'otk';

interface LabResourcesTabProps {
  facilityId: string;
  profile: LabProfile;
  personnel: LabPersonnelMember[];
  equipment: LabEquipmentItem[];
  otkCards: LabOtkCard[];
  canEdit: boolean;
  onSaveProfile: (payload: Omit<LabProfile, 'id' | 'createdAt' | 'updatedAt'>) => Promise<LabProfile>;
  onSavePersonnel: (
    payload: Omit<LabPersonnelMember, 'id' | 'createdAt' | 'updatedAt'>,
    id?: string
  ) => Promise<LabPersonnelMember>;
  onDeletePersonnel: (id: string) => Promise<void>;
  onSaveEquipment: (
    payload: Omit<LabEquipmentItem, 'id' | 'createdAt' | 'updatedAt'>,
    id?: string
  ) => Promise<LabEquipmentItem>;
  onDeleteEquipment: (id: string) => Promise<void>;
  onSaveOtkCard: (
    payload: Omit<LabOtkCard, 'id' | 'createdAt' | 'updatedAt'>,
    id?: string
  ) => Promise<LabOtkCard>;
  onDeleteOtkCard: (id: string) => Promise<void>;
  onBanner: (type: 'success' | 'error', message: string) => void;
}

export const LabResourcesTab: React.FC<LabResourcesTabProps> = ({
  facilityId,
  profile,
  personnel,
  equipment,
  otkCards,
  canEdit,
  onSaveProfile,
  onSavePersonnel,
  onDeletePersonnel,
  onSaveEquipment,
  onDeleteEquipment,
  onSaveOtkCard,
  onDeleteOtkCard,
  onBanner,
}) => {
  const [subTab, setSubTab] = useState<ResourcesSubTab>('profile');

  // Паспорт ЛНК
  const [labForm, setLabForm] = useState<LabProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setLabForm(profile);
  }, [profile]);

  // Модалки ресурсов
  const [persModal, setPersModal] = useState<{ open: boolean; item: LabPersonnelMember | null }>({
    open: false,
    item: null,
  });
  const [equipModal, setEquipModal] = useState<{ open: boolean; item: LabEquipmentItem | null }>({
    open: false,
    item: null,
  });
  const [otkModal, setOtkModal] = useState<{ open: boolean; item: LabOtkCard | null }>({
    open: false,
    item: null,
  });

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facilityId) {
      onBanner('error', 'Выберите конкретный объект строительства для сохранения паспорта ЛНК.');
      return;
    }
    setSavingProfile(true);
    try {
      await onSaveProfile({
        facilityId,
        labName: labForm.labName.trim() || 'Лаборатория неразрушающего контроля',
        attestationNumber: labForm.attestationNumber.trim(),
        attestationValidUntil: labForm.attestationValidUntil || null,
        labHead: labForm.labHead.trim(),
        customerName: labForm.customerName.trim(),
        contractorName: labForm.contractorName.trim(),
        defaultNtd: labForm.defaultNtd.trim() || 'СТО Газпром 15-1.3-004-2023',
        notes: labForm.notes || null,
        version: labForm.version,
      });
      onBanner('success', 'Паспорт Лаборатории НК и реквизиты бланков сохранены.');
    } catch (err) {
      onBanner(
        'error',
        err instanceof Error ? err.message : 'Не удалось сохранить паспорт ЛНК.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Переключатель подразделов Ресурсов ЛНК */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'profile', label: 'Паспорт ЛНК', icon: Building2 },
              { id: 'personnel', label: 'Специалисты НК', count: personnel.length, icon: Users },
              { id: 'equipment', label: 'Приборы, ИИИ, НО и расходники', count: equipment.length, icon: Wrench },
              { id: 'otk', label: 'Карты ОТК НК', count: otkCards.length, icon: ClipboardList },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  subTab === item.id
                    ? 'bg-[#1e3799] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {'count' in item && (
                  <span
                    className={`px-1.5 py-0.2 rounded font-mono tabular-nums text-[10px] ${
                      subTab === item.id ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {canEdit && subTab === 'personnel' && (
          <button
            type="button"
            onClick={() => setPersModal({ open: true, item: null })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить специалиста</span>
          </button>
        )}

        {canEdit && subTab === 'equipment' && (
          <button
            type="button"
            onClick={() => setEquipModal({ open: true, item: null })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить прибор или НО</span>
          </button>
        )}

        {canEdit && subTab === 'otk' && (
          <button
            type="button"
            onClick={() => setOtkModal({ open: true, item: null })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить карту ОТК</span>
          </button>
        )}
      </div>

      {/* 1. Паспорт ЛНК */}
      {subTab === 'profile' && (
        <form
          onSubmit={(e) => void handleProfileSave(e)}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1e3799]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Паспорт Лаборатории неразрушающего контроля
                </h3>
                <p className="text-[11px] text-slate-500">
                  Реквизиты автоматически подставляются в шапки печатных форм Г.1–Г.5 и обложку Журнала Д.1
                </p>
              </div>
            </div>
            {isDateExpired(labForm.attestationValidUntil) && (
              <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Срок свидетельства об аттестации истёк</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Полное наименование ЛНК
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={labForm.labName}
                onChange={(e) => setLabForm((p) => ({ ...p, labName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Свидетельство об аттестации №
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={labForm.attestationNumber}
                onChange={(e) => setLabForm((p) => ({ ...p, attestationNumber: e.target.value }))}
                placeholder="№ 47А123456"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono bg-white disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Действует до
              </label>
              <input
                type="date"
                disabled={!canEdit}
                value={labForm.attestationValidUntil || ''}
                onChange={(e) =>
                  setLabForm((p) => ({ ...p, attestationValidUntil: e.target.value || null }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono bg-white disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Начальник ЛНК
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={labForm.labHead}
                onChange={(e) => setLabForm((p) => ({ ...p, labHead: e.target.value }))}
                placeholder="ФИО начальника лаборатории"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Основной НТД контроля
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={labForm.defaultNtd}
                onChange={(e) => setLabForm((p) => ({ ...p, defaultNtd: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Заказчик объекта
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={labForm.customerName}
                onChange={(e) => setLabForm((p) => ({ ...p, customerName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Строительно-монтажная организация
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={labForm.contractorName}
                onChange={(e) => setLabForm((p) => ({ ...p, contractorName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:bg-slate-50"
              />
            </div>
          </div>

          {canEdit && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Сохранить паспорт ЛНК</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* 2. Специалисты НК */}
      {subTab === 'personnel' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          {personnel.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Реестр аттестованных дефектоскопистов пуст. Добавьте специалистов для разделения ролей «Контроль провёл» и «Заключение выдал».
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#1e3799] text-white font-semibold">
                    <th className="py-2.5 px-3 border-r border-white/15">ФИО</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Уровень / Стаж</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Удостоверение и срок</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Методы НК</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Полномочия</th>
                    {canEdit && <th className="py-2.5 px-3 text-right">Действия</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {personnel.map((p) => {
                    const expired = isDateExpired(p.certExpiry);
                    const soon = isDateExpiringSoon(p.certExpiry);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {p.fullName}
                          {!p.isActive && (
                            <span className="ml-2 text-[11px] text-slate-400">· неактивен</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {p.certLevel} ур. · {p.experienceYears} л.
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          <span>{p.certNumber || '—'}</span>
                          {p.certExpiry && (
                            <span
                              className={`ml-2 font-semibold ${
                                expired
                                  ? 'text-rose-700'
                                  : soon
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              · до {p.certExpiry}
                              {expired ? ' · просрочено' : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#1e3799] font-semibold">
                          {p.allowedMethods.join(', ') || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {[
                            p.canConduct ? 'Проводит контроль' : null,
                            p.canIssueConclusion ? 'Выдаёт заключение' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setPersModal({ open: true, item: p })}
                              aria-label="Редактировать"
                              className="p-1.5 rounded text-slate-500 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeletePersonnel(p.id)}
                              aria-label="Удалить"
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 3. Приборы, ИИИ, НО и расходники */}
      {subTab === 'equipment' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          {equipment.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Реестр приборов, источников излучения, настроечных образцов и расходных материалов пуст.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#1e3799] text-white font-semibold">
                    <th className="py-2.5 px-3 border-r border-white/15">Категория / Метод</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Наименование</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Зав. № / Партия</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Поверка / Годен до</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Диапазон / Примечание</th>
                    {canEdit && <th className="py-2.5 px-3 text-right">Действия</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {equipment.map((eq) => {
                    const expired = isDateExpired(eq.validUntil);
                    const soon = isDateExpiringSoon(eq.validUntil);
                    return (
                      <tr key={eq.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">
                            {LAB_EQUIPMENT_CATEGORY_LABELS[eq.category] || eq.category}
                          </div>
                          <div className="font-mono text-[11px] text-[#1e3799]">{eq.method}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{eq.name}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">
                          {eq.serialOrBatch || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {eq.calibrationDate && <span>от {eq.calibrationDate} </span>}
                          {eq.validUntil ? (
                            <span
                              className={`font-semibold ${
                                expired
                                  ? 'text-rose-700'
                                  : soon
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              до {eq.validUntil}
                              {expired ? ' · просрочено' : ''}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {[eq.tempRange, eq.notes].filter(Boolean).join(' · ') || '—'}
                        </td>
                        {canEdit && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setEquipModal({ open: true, item: eq })}
                              aria-label="Редактировать"
                              className="p-1.5 rounded text-slate-500 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteEquipment(eq.id)}
                              aria-label="Удалить"
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4. Карты ОТК НК */}
      {subTab === 'otk' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          {otkCards.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Операционные технологические карты ОТК НК не заведены.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#1e3799] text-white font-semibold">
                    <th className="py-2.5 px-3 border-r border-white/15">Шифр ОТК</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Метод / Уровень</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Наименование</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Диапазон Дн×S, мм</th>
                    <th className="py-2.5 px-3 border-r border-white/15">Чувствительность / Режим</th>
                    {canEdit && <th className="py-2.5 px-3 text-right">Действия</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {otkCards.map((card) => (
                    <tr key={card.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#1e3799]">
                        {card.otkCode}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {card.method} · Ур. {card.qualityLevel}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900">{card.title}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        Дн {card.minDiameterMm ?? '0'}–{card.maxDiameterMm ?? '∞'} · S{' '}
                        {card.minWallMm ?? '0'}–{card.maxWallMm ?? '∞'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {card.sensitivitySpec || '—'}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setOtkModal({ open: true, item: card })}
                            aria-label="Редактировать"
                            className="p-1.5 rounded text-slate-500 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteOtkCard(card.id)}
                            aria-label="Удалить"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <LabPersonnelModal
        isOpen={persModal.open}
        facilityId={facilityId}
        initial={persModal.item}
        onSave={async (payload, id) => {
          await onSavePersonnel(payload, id);
          onBanner('success', id ? 'Данные специалиста обновлены.' : 'Специалист НК добавлен.');
        }}
        onClose={() => setPersModal({ open: false, item: null })}
      />

      <LabEquipmentModal
        isOpen={equipModal.open}
        facilityId={facilityId}
        initial={equipModal.item}
        onSave={async (payload, id) => {
          await onSaveEquipment(payload, id);
          onBanner('success', id ? 'Средство контроля обновлено.' : 'Средство контроля добавлено.');
        }}
        onClose={() => setEquipModal({ open: false, item: null })}
      />

      <LabOtkCardModal
        isOpen={otkModal.open}
        facilityId={facilityId}
        initial={otkModal.item}
        equipment={equipment}
        onSave={async (payload, id) => {
          await onSaveOtkCard(payload, id);
          onBanner('success', id ? 'Карта ОТК обновлена.' : 'Карта ОТК добавлена.');
        }}
        onClose={() => setOtkModal({ open: false, item: null })}
      />
    </div>
  );
};
