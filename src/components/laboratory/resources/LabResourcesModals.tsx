import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useModalDismiss } from '../../../hooks/useModalDismiss';
import type {
  LabEquipmentCategory,
  LabEquipmentItem,
  LabOtkCard,
  LabPersonnelMember,
} from '../../../types/laboratory';
import type { LabConclusionMethodKey } from '../../../types/welding';
import { CANONICAL_LAB_METHODS } from '../../../utils/laboratoryLogic';

export const LAB_EQUIPMENT_CATEGORY_LABELS: Record<LabEquipmentCategory, string> = {
  ВИК_КОМПЛЕКТ: 'Комплект ВИК',
  ИИИ_АППАРАТ: 'Рентген-аппарат и ИИИ',
  ДЕФЕКТОСКОП_УЗК: 'Ультразвуковой дефектоскоп',
  ПЭП: 'Преобразователь ПЭП',
  ОБРАЗЕЦ_НО: 'Настроечный образец НО и СО',
  РАСХОДНИКИ_РНК: 'Плёнка, экраны и эталоны РНК',
  РАСХОДНИКИ_ПВК: 'Набор пенетрантов ПВК',
  ОБОРУДОВАНИЕ_МПК: 'Магнитопорошковый комплект',
};

interface PersonnelModalProps {
  isOpen: boolean;
  facilityId: string;
  initial: LabPersonnelMember | null;
  onSave: (payload: Omit<LabPersonnelMember, 'id' | 'createdAt' | 'updatedAt'>, id?: string) => Promise<void>;
  onClose: () => void;
}

export const LabPersonnelModal: React.FC<PersonnelModalProps> = ({
  isOpen,
  facilityId,
  initial,
  onSave,
  onClose,
}) => {
  const [fullName, setFullName] = useState('');
  const [certLevel, setCertLevel] = useState('II');
  const [certNumber, setCertNumber] = useState('');
  const [certExpiry, setCertExpiry] = useState('');
  const [experienceYears, setExperienceYears] = useState('3');
  const [allowedMethods, setAllowedMethods] = useState<LabConclusionMethodKey[]>(['ВИК', 'РК']);
  const [canConduct, setCanConduct] = useState(true);
  const [canIssueConclusion, setCanIssueConclusion] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFullName(initial?.fullName || '');
    setCertLevel(initial?.certLevel || 'II');
    setCertNumber(initial?.certNumber || '');
    setCertExpiry(initial?.certExpiry || '');
    setExperienceYears(String(initial?.experienceYears ?? 3));
    setAllowedMethods(initial?.allowedMethods || ['ВИК', 'РК']);
    setCanConduct(initial?.canConduct ?? true);
    setCanIssueConclusion(initial?.canIssueConclusion ?? true);
    setIsActive(initial?.isActive ?? true);
    setNotes(initial?.notes || '');
  }, [initial, isOpen]);

  const { handleRequestClose } = useModalDismiss({ isOpen, isDirty: false, onClose });
  if (!isOpen) return null;

  const toggleMethod = (m: LabConclusionMethodKey) => {
    setAllowedMethods((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          facilityId,
          fullName: fullName.trim(),
          certLevel: certLevel.trim() || 'II',
          certNumber: certNumber.trim(),
          certExpiry: certExpiry || null,
          experienceYears: Math.max(0, parseInt(experienceYears || '0', 10) || 0),
          allowedMethods,
          canConduct,
          canIssueConclusion,
          isActive,
          notes: notes.trim() || null,
        },
        initial?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 zaychick-drawer-wrap" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-xl border border-slate-200 shadow-lg w-full max-w-xl flex flex-col overflow-hidden zaychick-drawer-panel"
      >
        <div className="px-5 py-3.5 bg-[#1e3799] text-white flex items-center justify-between">
          <h3 className="text-sm font-bold">
            {initial ? 'Редактирование специалиста НК' : 'Добавление специалиста НК'}
          </h3>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Закрыть окно"
            className="p-1 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">ФИО специалиста</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Иванов Иван Иванович"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Уровень квалификации</label>
              <select
                value={certLevel}
                onChange={(e) => setCertLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="I">I уровень</option>
                <option value="II">II уровень</option>
                <option value="III">III уровень</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Стаж работы, лет</label>
              <input
                type="number"
                min={0}
                max={60}
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">№ удостоверения</label>
              <input
                type="text"
                value={certNumber}
                onChange={(e) => setCertNumber(e.target.value)}
                placeholder="№ 0045-1234"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Срок действия до</label>
              <input
                type="date"
                value={certExpiry}
                onChange={(e) => setCertExpiry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div>
            <div className="font-semibold text-slate-700 mb-1.5">Аттестованные методы НК</div>
            <div className="flex flex-wrap gap-2">
              {CANONICAL_LAB_METHODS.map((m) => (
                <label
                  key={m}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer font-mono font-semibold ${
                    allowedMethods.includes(m)
                      ? 'bg-blue-50 border-[#1e3799] text-[#1e3799]'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={allowedMethods.includes(m)}
                    onChange={() => toggleMethod(m)}
                    className="rounded border-slate-300 text-[#1e3799]"
                  />
                  <span>{m}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={canConduct}
                onChange={(e) => setCanConduct(e.target.checked)}
                className="rounded border-slate-300 text-[#1e3799]"
              />
              <span>Контроль провёл</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={canIssueConclusion}
                onChange={(e) => setCanIssueConclusion(e.target.checked)}
                className="rounded border-slate-300 text-[#1e3799]"
              />
              <span>Заключение выдал</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-[#1e3799]"
              />
              <span>Действующий сотрудник</span>
            </label>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleRequestClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving || !fullName.trim()}
            className="px-4 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
          >
            Сохранить
          </button>
        </div>
      </form>
    </div>
  );
};

interface EquipmentModalProps {
  isOpen: boolean;
  facilityId: string;
  initial: LabEquipmentItem | null;
  onSave: (payload: Omit<LabEquipmentItem, 'id' | 'createdAt' | 'updatedAt'>, id?: string) => Promise<void>;
  onClose: () => void;
}

export const LabEquipmentModal: React.FC<EquipmentModalProps> = ({
  isOpen,
  facilityId,
  initial,
  onSave,
  onClose,
}) => {
  const [category, setCategory] = useState<LabEquipmentCategory>('ИИИ_АППАРАТ');
  const [method, setMethod] = useState<LabConclusionMethodKey>('РК');
  const [name, setName] = useState('');
  const [serialOrBatch, setSerialOrBatch] = useState('');
  const [calibrationDate, setCalibrationDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [tempRange, setTempRange] = useState('');
  const [specNote, setSpecNote] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCategory(initial?.category || 'ИИИ_АППАРАТ');
    setMethod(initial?.method || 'РК');
    setName(initial?.name || '');
    setSerialOrBatch(initial?.serialOrBatch || '');
    setCalibrationDate(initial?.calibrationDate || '');
    setValidUntil(initial?.validUntil || '');
    setTempRange(initial?.tempRange || '');
    setSpecNote(initial?.notes || '');
    setIsActive(initial?.isActive ?? true);
  }, [initial, isOpen]);

  const { handleRequestClose } = useModalDismiss({ isOpen, isDirty: false, onClose });
  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          facilityId,
          category,
          method,
          name: name.trim(),
          serialOrBatch: serialOrBatch.trim(),
          params: initial?.params || {},
          calibrationDate: calibrationDate || null,
          validUntil: validUntil || null,
          tempRange: tempRange.trim() || null,
          isActive,
          notes: specNote.trim() || null,
        },
        initial?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 zaychick-drawer-wrap" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-xl border border-slate-200 shadow-lg w-full max-w-xl flex flex-col overflow-hidden zaychick-drawer-panel"
      >
        <div className="px-5 py-3.5 bg-[#1e3799] text-white flex items-center justify-between">
          <h3 className="text-sm font-bold">
            {initial ? 'Редактирование средства контроля' : 'Добавление прибора, НО или расходника'}
          </h3>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Закрыть окно"
            className="p-1 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Категория</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as LabEquipmentCategory)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                {(Object.keys(LAB_EQUIPMENT_CATEGORY_LABELS) as LabEquipmentCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {LAB_EQUIPMENT_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Метод НК</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as LabConclusionMethodKey)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-semibold"
              >
                {CANONICAL_LAB_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Наименование, тип или марка
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например: Арина-7, УСД-60, НО-24-30-6, AGFA D7"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Заводской № / Партия</label>
              <input
                type="text"
                value={serialOrBatch}
                onChange={(e) => setSerialOrBatch(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Температурный диапазон</label>
              <input
                type="text"
                value={tempRange}
                onChange={(e) => setTempRange(e.target.value)}
                placeholder="от -40 до +50 °C"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Дата поверки / паспорта</label>
              <input
                type="date"
                value={calibrationDate}
                onChange={(e) => setCalibrationDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Срок действия до</label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Примечание и параметры</label>
              <input
                type="text"
                value={specNote}
                onChange={(e) => setSpecNote(e.target.value)}
                placeholder="Угол ввода, частота, фокус, № свидетельства..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-1.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-[#1e3799]"
            />
            <span>Используется в работе</span>
          </label>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleRequestClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="px-4 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
          >
            Сохранить
          </button>
        </div>
      </form>
    </div>
  );
};

interface OtkCardModalProps {
  isOpen: boolean;
  facilityId: string;
  initial: LabOtkCard | null;
  equipment: LabEquipmentItem[];
  onSave: (payload: Omit<LabOtkCard, 'id' | 'createdAt' | 'updatedAt'>, id?: string) => Promise<void>;
  onClose: () => void;
}

export const LabOtkCardModal: React.FC<OtkCardModalProps> = ({
  isOpen,
  facilityId,
  initial,
  equipment,
  onSave,
  onClose,
}) => {
  const [otkCode, setOtkCode] = useState('');
  const [title, setTitle] = useState('');
  const [method, setMethod] = useState<LabConclusionMethodKey>('РК');
  const [qualityLevel, setQualityLevel] = useState('А');
  const [minDiameterMm, setMinDiameterMm] = useState('');
  const [maxDiameterMm, setMaxDiameterMm] = useState('');
  const [minWallMm, setMinWallMm] = useState('');
  const [maxWallMm, setMaxWallMm] = useState('');
  const [steelGroups, setSteelGroups] = useState('');
  const [weldingType, setWeldingType] = useState('');
  const [sensitivitySpec, setSensitivitySpec] = useState('');
  const [defaultEquipmentIds, setDefaultEquipmentIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setOtkCode(initial?.otkCode || '');
    setTitle(initial?.title || '');
    setMethod(initial?.method || 'РК');
    setQualityLevel(initial?.qualityLevel || 'А');
    setMinDiameterMm(initial?.minDiameterMm != null ? String(initial.minDiameterMm) : '');
    setMaxDiameterMm(initial?.maxDiameterMm != null ? String(initial.maxDiameterMm) : '');
    setMinWallMm(initial?.minWallMm != null ? String(initial.minWallMm) : '');
    setMaxWallMm(initial?.maxWallMm != null ? String(initial.maxWallMm) : '');
    setSteelGroups(initial?.steelGroups || '');
    setWeldingType(initial?.weldingType || '');
    setSensitivitySpec(initial?.sensitivitySpec || '');
    setDefaultEquipmentIds(initial?.defaultEquipmentIds || []);
  }, [initial, isOpen]);

  const { handleRequestClose } = useModalDismiss({ isOpen, isDirty: false, onClose });
  if (!isOpen) return null;

  const methodEquip = equipment.filter((e) => e.method === method);

  const toggleEquip = (id: string) => {
    setDefaultEquipmentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otkCode.trim() || !title.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          facilityId,
          otkCode: otkCode.trim(),
          title: title.trim(),
          method,
          qualityLevel: qualityLevel || 'А',
          minDiameterMm: minDiameterMm ? Number(minDiameterMm) : null,
          maxDiameterMm: maxDiameterMm ? Number(maxDiameterMm) : null,
          minWallMm: minWallMm ? Number(minWallMm) : null,
          maxWallMm: maxWallMm ? Number(maxWallMm) : null,
          steelGroups: steelGroups.trim() || null,
          weldingType: weldingType.trim() || null,
          edgePrep: null,
          sensitivitySpec: sensitivitySpec.trim() || null,
          defaultEquipmentIds,
          notes: null,
        },
        initial?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 zaychick-drawer-wrap" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-xl border border-slate-200 shadow-lg w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden zaychick-drawer-panel"
      >
        <div className="px-5 py-3.5 bg-[#1e3799] text-white flex items-center justify-between">
          <h3 className="text-sm font-bold">
            {initial ? 'Редактирование карты ОТК НК' : 'Новая операционная технологическая карта ОТК НК'}
          </h3>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Закрыть окно"
            className="p-1 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Шифр ОТК</label>
              <input
                type="text"
                required
                value={otkCode}
                onChange={(e) => setOtkCode(e.target.value)}
                placeholder="ОТК-РК-108-426"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Метод НК</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as LabConclusionMethodKey)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-semibold"
              >
                {CANONICAL_LAB_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Уровень качества</label>
              <select
                value={qualityLevel}
                onChange={(e) => setQualityLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-semibold"
              >
                <option value="А">А</option>
                <option value="В">В</option>
                <option value="С">С</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Наименование карты</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Радиографический контроль стыков трубопроводов через две стенки"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Дн от, мм</label>
                <input
                  type="number"
                  step="0.1"
                  value={minDiameterMm}
                  onChange={(e) => setMinDiameterMm(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Дн до, мм</label>
                <input
                  type="number"
                  step="0.1"
                  value={maxDiameterMm}
                  onChange={(e) => setMaxDiameterMm(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">S от, мм</label>
                <input
                  type="number"
                  step="0.1"
                  value={minWallMm}
                  onChange={(e) => setMinWallMm(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">S до, мм</label>
                <input
                  type="number"
                  step="0.1"
                  value={maxWallMm}
                  onChange={(e) => setMaxWallMm(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Вид сварки / стали</label>
              <input
                type="text"
                value={weldingType}
                onChange={(e) => setWeldingType(e.target.value)}
                placeholder="РД, РАД+РД · 09Г2С"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">
                Чувствительность, схема прозвучивания или режим контроля
              </label>
              <input
                type="text"
                value={sensitivitySpec}
                onChange={(e) => setSensitivitySpec(e.target.value)}
                placeholder="Например: Канавка № 1 ГОСТ 7512, 0.2 мм; либо БЦО Ø6 мм"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          {methodEquip.length > 0 && (
            <div>
              <div className="font-semibold text-slate-700 mb-1.5">
                Привязанные приборы и образцы для автоподстановки
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 border border-slate-200 rounded-lg bg-slate-50">
                {methodEquip.map((eq) => (
                  <label
                    key={eq.id}
                    className="flex items-center gap-2 px-2 py-1 rounded bg-white border border-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={defaultEquipmentIds.includes(eq.id)}
                      onChange={() => toggleEquip(eq.id)}
                      className="rounded border-slate-300 text-[#1e3799]"
                    />
                    <span className="truncate">
                      {eq.name} {eq.serialOrBatch ? `· № ${eq.serialOrBatch}` : ''}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleRequestClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={saving || !otkCode.trim() || !title.trim()}
            className="px-4 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
          >
            Сохранить карту ОТК
          </button>
        </div>
      </form>
    </div>
  );
};
