import React, { useEffect, useState } from 'react';
import { AlertTriangle, Repeat, RotateCcw, X } from 'lucide-react';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { LRVItem, WeldJoint } from '../../types/welding';
import { getJointsUsingLrvItem } from '../../utils/weldingLogic';
import {
  NonProjectSubstitutionInput,
  resolveEffectiveLrvFields,
} from '../../utils/materialControlLogic';

interface LrvSupersedeModalProps {
  item: LRVItem | null;
  initialTab?: 'substitute' | 'supersede';
  onClose: () => void;
  onConfirm: (item: LRVItem, letter: string, date: string) => void;
  onApplyNonProjectSubstitution?: (
    item: LRVItem,
    input: NonProjectSubstitutionInput
  ) => void;
  onClearNonProjectSubstitution?: (item: LRVItem) => void;
  joints?: WeldJoint[];
}

export const LrvSupersedeModal: React.FC<LrvSupersedeModalProps> = ({
  item,
  initialTab = 'substitute',
  onClose,
  onConfirm,
  onApplyNonProjectSubstitution,
  onClearNonProjectSubstitution,
  joints,
}) => {
  const [activeTab, setActiveTab] = useState<'substitute' | 'supersede'>(initialTab);
  const [letterInput, setLetterInput] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [reason, setReason] = useState('');
  const [replLrvCode, setReplLrvCode] = useState('');
  const [replShortName, setReplShortName] = useState('');
  const [replMaterial, setReplMaterial] = useState('');
  const [replNtd, setReplNtd] = useState('');
  const [replManufacturer, setReplManufacturer] = useState('');
  const [replDiameter, setReplDiameter] = useState('');
  const [replWall, setReplWall] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!item) return;
    setFormError('');
    setActiveTab(initialTab);
    const notice = item.replacementNotice;
    setLetterInput(notice?.letterNumber || item.replacementLetter || '');
    setDateInput(notice?.letterDate || item.replacementDate || new Date().toISOString().slice(0, 10));
    setApprovedBy(notice?.approvedBy || '');
    setReason(notice?.reason || '');
    setReplLrvCode(notice?.replacementLrvCode || '');
    setReplShortName(notice?.replacementShortName || item.shortName);
    setReplMaterial(notice?.replacementMaterial || item.material);
    setReplNtd(notice?.replacementNtd || item.ntd);
    setReplManufacturer(notice?.replacementManufacturer || item.manufacturer || '');
    setReplDiameter(
      notice?.replacementDiameterMm
        ? String(notice.replacementDiameterMm)
        : item.diameterMm
        ? String(item.diameterMm)
        : ''
    );
    setReplWall(
      notice?.replacementWallThickness
        ? String(notice.replacementWallThickness)
        : item.wallThickness
        ? String(item.wallThickness)
        : ''
    );
  }, [item, initialTab]);

  const affectedJoints = item && joints ? getJointsUsingLrvItem(item, joints) : [];
  const resolved = item ? resolveEffectiveLrvFields(item) : null;
  const isDirty = Boolean(
    item &&
      letterInput.trim() &&
      letterInput !== (item.replacementNotice?.letterNumber || item.replacementLetter || '')
  );

  const { handleRequestClose } = useModalDismiss({
    isOpen: Boolean(item),
    isDirty,
    onClose,
  });

  if (!item) return null;

  const handleSaveSubstitution = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!letterInput.trim()) {
      setFormError('Укажите номер письма или согласования непроектной замены.');
      return;
    }
    const parsedDiam = Number(replDiameter.replace(',', '.'));
    const parsedWall = Number(replWall.replace(',', '.'));

    onApplyNonProjectSubstitution?.(item, {
      letterNumber: letterInput.trim(),
      letterDate: dateInput || new Date().toISOString().slice(0, 10),
      approvedBy: approvedBy.trim() || 'Проектный институт',
      reason: reason.trim() || 'Согласованная замена материала без корректировки проекта',
      replacementLrvCode: replLrvCode.trim() || undefined,
      replacementShortName: replShortName.trim() || undefined,
      replacementMaterial: replMaterial.trim() || undefined,
      replacementNtd: replNtd.trim() || undefined,
      replacementManufacturer: replManufacturer.trim() || undefined,
      replacementDiameterMm: parsedDiam > 0 ? parsedDiam : undefined,
      replacementWallThickness: parsedWall > 0 ? parsedWall : undefined,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Замена или аннулирование позиции материала"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 zaychick-drawer-wrap"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] zaychick-drawer-panel">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/15 text-amber-200">
              {activeTab === 'substitute' ? (
                <Repeat className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold">
                Замена материала · {item.lrvCode}
              </h3>
              <p className="text-xs text-blue-100">
                Привязка к сварным стыкам: {affectedJoints.length} шт. · Проектные данные сохраняются в исходном слое
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Закрыть окно"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('substitute')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'substitute'
                ? 'border-[#1e3799] text-[#1e3799]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Непроектная замена с приоритетом
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('supersede')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'supersede'
                ? 'border-amber-600 text-amber-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Логическое аннулирование
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="text-[11px] font-bold text-slate-500">
              Неизменяемый проектный базис
            </div>
            <div className="font-semibold text-slate-800">
              {item.lrvCode} · {item.shortName} · ст. {item.material} · {item.ntd}
              {item.diameterMm > 0 ? ` · Ø${item.diameterMm}×${item.wallThickness} мм` : ''}
            </div>
            {item.manufacturer && (
              <div className="text-[11px] text-slate-500">Завод: {item.manufacturer}</div>
            )}
          </div>

          {activeTab === 'substitute' ? (
            <form onSubmit={handleSaveSubstitution} className="space-y-3.5">
              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 font-semibold">
                  {formError}
                </div>
              )}

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed">
                Замена записывается в приоритетный слой поверх проекта. Старые проектные поля не затираются, их можно вернуть в любой момент, а в таблицах, входном контроле и паспортах стыков приоритет отдаётся данным замены.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    № письма согласования
                  </label>
                  <input
                    type="text"
                    required
                    value={letterInput}
                    onChange={(e) => setLetterInput(e.target.value)}
                    placeholder="Исх. № 142/ПТО"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Дата согласования
                  </label>
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Кем согласовано
                  </label>
                  <input
                    type="text"
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
                    placeholder="Авторский надзор / ПИ"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Фактический код ЛРВ или аналога
                  </label>
                  <input
                    type="text"
                    value={replLrvCode}
                    onChange={(e) => setReplLrvCode(e.target.value)}
                    placeholder={item.lrvCode}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Фактическое наименование
                  </label>
                  <input
                    type="text"
                    value={replShortName}
                    onChange={(e) => setReplShortName(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Фактическая марка стали
                  </label>
                  <input
                    type="text"
                    value={replMaterial}
                    onChange={(e) => setReplMaterial(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Фактический НТД
                  </label>
                  <input
                    type="text"
                    value={replNtd}
                    onChange={(e) => setReplNtd(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Фактический завод-изготовитель
                  </label>
                  <input
                    type="text"
                    value={replManufacturer}
                    onChange={(e) => setReplManufacturer(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Факт. Ø, мм
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={replDiameter}
                      onChange={(e) => setReplDiameter(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Факт. S, мм
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={replWall}
                      onChange={(e) => setReplWall(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Обоснование замены
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Замена на эквивалентный материал согласно разрешению на отступление"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/25 outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <div>
                  {resolved?.isSubstituted && onClearNonProjectSubstitution && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearNonProjectSubstitution(item);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Вернуть проектный материал</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRequestClose}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#1e3799] text-white font-bold hover:bg-[#15276e] cursor-pointer"
                  >
                    Применить непроектную замену
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1.5 leading-relaxed">
                <div className="font-bold">
                  Позиция ЛРВ {item.lrvCode} привязана к сварным стыкам: {affectedJoints.length} шт.
                </div>
                <div>
                  Физическое удаление запрещено. Позиция будет логически аннулирована, перестанет предлагаться для новых стыков, но сохранится в истории уже сваренных соединений.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Номер письма аннулирования
                  </label>
                  <input
                    type="text"
                    value={letterInput}
                    onChange={(e) => setLetterInput(e.target.value)}
                    placeholder="Письмо № 142/ПТО"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1e3799]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Дата аннулирования
                  </label>
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#1e3799]/30"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleRequestClose}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => onConfirm(item, letterInput, dateInput)}
                  className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                >
                  Аннулировать позицию
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
