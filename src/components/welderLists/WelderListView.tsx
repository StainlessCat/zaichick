import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  Plus,
  Printer,
  Trash2,
  Users,
} from 'lucide-react';
import { useAppContext } from '../../context';
import {
  buildGostForm5Rows,
  buildVsnForm23Rows,
  buildWelderListHeaderContext,
  detectWelderListFormType,
  type ManualExtraSpecialist,
  type WelderListFormType,
} from './welderListBuilder';
import { WelderListPrintModal } from './print/WelderListPrintModal';
import { exportWelderListToXlsx } from './print/welderListExcelExport';

const STORAGE_PREFIX = 'ligatura_welder_list_prefs_v1::';

interface StoredObjectListPrefs {
  defaultStampOrderNumber: string;
  defaultStampOrderDate: string;
  defaultKssJournalNumber: string;
  weldingLeadName: string;
  mountingLeadName: string;
}

function loadObjectPrefs(objectKey: string): StoredObjectListPrefs {
  const fallback: StoredObjectListPrefs = {
    defaultStampOrderNumber: '',
    defaultStampOrderDate: '',
    defaultKssJournalNumber: 'Журнал КСС №1',
    weldingLeadName: '',
    mountingLeadName: '',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${objectKey}`);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<StoredObjectListPrefs>) };
  } catch {
    return fallback;
  }
}

export const WelderListView: React.FC = () => {
  const app = useAppContext();
  const {
    projectLineList,
    derivedFacilities,
    joints,
    welders,
    selectedObjectName,
    selectedRdCode,
  } = app;

  const scopedLines = useMemo(() => {
    if (!selectedObjectName || selectedObjectName === 'ALL') return projectLineList;
    return projectLineList.filter((l) => l.objectName === selectedObjectName);
  }, [projectLineList, selectedObjectName]);

  const rdOptions = useMemo(() => {
    return Array.from(
      new Set(scopedLines.map((l) => l.rdCode).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [scopedLines]);

  const [pickedRd, setPickedRd] = useState<string>(() => {
    if (selectedRdCode && selectedRdCode !== 'ALL' && rdOptions.includes(selectedRdCode)) {
      return selectedRdCode;
    }
    return rdOptions[0] || '';
  });

  useEffect(() => {
    if (rdOptions.length === 0) {
      setPickedRd('');
      return;
    }
    if (!pickedRd || !rdOptions.includes(pickedRd)) {
      setPickedRd(
        selectedRdCode && selectedRdCode !== 'ALL' && rdOptions.includes(selectedRdCode)
          ? selectedRdCode
          : rdOptions[0]
      );
    }
  }, [rdOptions, pickedRd, selectedRdCode]);

  const linesForRd = useMemo(() => {
    if (!pickedRd) return [];
    return scopedLines
      .filter((l) => l.rdCode === pickedRd)
      .sort((a, b) => a.lineNumber.localeCompare(b.lineNumber, 'ru', { numeric: true }));
  }, [scopedLines, pickedRd]);

  const [pickedLineId, setPickedLineId] = useState<string>('');

  useEffect(() => {
    if (linesForRd.length === 0) {
      setPickedLineId('');
      return;
    }
    if (!pickedLineId || !linesForRd.some((l) => l.id === pickedLineId)) {
      setPickedLineId(linesForRd[0].id);
    }
  }, [linesForRd, pickedLineId]);

  const selectedLine = useMemo(
    () => linesForRd.find((l) => l.id === pickedLineId) || null,
    [linesForRd, pickedLineId]
  );

  const selectedFacility = useMemo(() => {
    const objName = selectedLine?.objectName || selectedObjectName;
    if (!objName || objName === 'ALL') return derivedFacilities[0];
    return derivedFacilities.find((f) => f.name === objName) || derivedFacilities[0];
  }, [selectedLine, selectedObjectName, derivedFacilities]);

  const autoFormType: WelderListFormType = useMemo(
    () => (selectedLine ? detectWelderListFormType(selectedLine) : 'VSN_012_FORM_2_3'),
    [selectedLine]
  );

  const [manualFormType, setManualFormType] = useState<WelderListFormType | null>(null);
  useEffect(() => {
    setManualFormType(null);
  }, [pickedLineId]);

  const activeFormType = manualFormType ?? autoFormType;
  const isGost = activeFormType === 'GOST_32569_FORM_5';

  // Дата документа (обязательна для ВСН 012-88 Форма 2.3, для ГОСТ не используется)
  const [documentDate, setDocumentDate] = useState<string>('');
  const [dateError, setDateError] = useState<boolean>(false);

  const prefObjectKey = selectedFacility?.name || 'default';
  const [prefs, setPrefs] = useState<StoredObjectListPrefs>(() => loadObjectPrefs(prefObjectKey));

  useEffect(() => {
    setPrefs(loadObjectPrefs(prefObjectKey));
  }, [prefObjectKey]);

  const updatePref = <K extends keyof StoredObjectListPrefs>(
    key: K,
    value: StoredObjectListPrefs[K]
  ) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.localStorage.setItem(`${STORAGE_PREFIX}${prefObjectKey}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Ручные дополнительные специалисты для Формы 5 ГОСТ (операторы-термисты, доп. дефектоскописты)
  const [extraSpecialists, setExtraSpecialists] = useState<ManualExtraSpecialist[]>([]);
  const [newSpecName, setNewSpecName] = useState('');
  const [newSpecKind, setNewSpecKind] = useState<'termist' | 'defectoscopist'>('termist');
  const [newSpecGrade, setNewSpecGrade] = useState('');

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const headerContext = useMemo(
    () =>
      selectedLine
        ? buildWelderListHeaderContext(selectedLine, selectedFacility)
        : null,
    [selectedLine, selectedFacility]
  );

  const gostRows = useMemo(() => {
    if (!selectedLine) return [];
    return buildGostForm5Rows({
      line: selectedLine,
      facility: selectedFacility,
      joints,
      welders,
      defaultKssJournalNumber: prefs.defaultKssJournalNumber,
      extraSpecialists,
    });
  }, [selectedLine, selectedFacility, joints, welders, prefs.defaultKssJournalNumber, extraSpecialists]);

  const vsnRows = useMemo(() => {
    if (!selectedLine) return [];
    return buildVsnForm23Rows({
      line: selectedLine,
      facility: selectedFacility,
      joints,
      welders,
      defaultStampOrderNumber: prefs.defaultStampOrderNumber,
      defaultStampOrderDate: prefs.defaultStampOrderDate,
    });
  }, [
    selectedLine,
    selectedFacility,
    joints,
    welders,
    prefs.defaultStampOrderNumber,
    prefs.defaultStampOrderDate,
  ]);

  const handleAddExtraSpecialist = () => {
    const clean = newSpecName.trim();
    if (!clean) return;
    setExtraSpecialists((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: newSpecKind,
        fullName: clean,
        specialty: newSpecKind === 'termist' ? 'оператор-термист' : 'дефектоскопист',
        gradeOrLevel:
          newSpecGrade.trim() || (newSpecKind === 'defectoscopist' ? 'II уровень' : '5'),
      },
    ]);
    setNewSpecName('');
    setNewSpecGrade('');
  };

  const validateBeforeOutput = (): boolean => {
    if (!selectedLine || !headerContext) return false;
    if (!isGost && !documentDate.trim()) {
      setDateError(true);
      return false;
    }
    setDateError(false);
    return true;
  };

  const handleOpenPrint = () => {
    if (!validateBeforeOutput()) return;
    setIsPrintModalOpen(true);
  };

  const handleExportExcel = () => {
    if (!validateBeforeOutput() || !headerContext) return;
    exportWelderListToXlsx({
      formType: activeFormType,
      header: headerContext,
      gostRows,
      vsnRows,
      documentDate,
      weldingLeadName: prefs.weldingLeadName,
      mountingLeadName: prefs.mountingLeadName,
    });
  };

  const activeRowsCount = isGost ? gostRows.length : vsnRows.length;

  return (
    <div className="space-y-4 pb-10">
      {/* Верхняя панель управления */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#e6f1fc] text-[#1e3799] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">Список сварщиков на линию</h1>
              <p className="text-xs text-slate-500">
                Автоматический подбор сварщиков и удостоверений НАКС по фактической сварке стыков линии
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!selectedLine}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Выгрузить в Excel</span>
            </button>
            <button
              type="button"
              onClick={handleOpenPrint}
              disabled={!selectedLine}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 text-xs font-semibold text-white hover:bg-[#15276e] disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Печать А4</span>
            </button>
          </div>
        </div>

        {/* Выбор шифра РД, линии и формы */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Шифр РД *
            </label>
            <select
              value={pickedRd}
              onChange={(e) => setPickedRd(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
            >
              {rdOptions.length === 0 ? (
                <option value="">Нет линий в выбранном объекте</option>
              ) : (
                rdOptions.map((rd) => (
                  <option key={rd} value={rd}>
                    {rd}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Линия *
            </label>
            <select
              value={pickedLineId}
              onChange={(e) => setPickedLineId(e.target.value)}
              disabled={linesForRd.length === 0}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none disabled:bg-slate-50"
            >
              {linesForRd.length === 0 ? (
                <option value="">Выберите шифр РД</option>
              ) : (
                linesForRd.map((l) => (
                  <option key={l.id} value={l.id}>
                    Линия {l.lineNumber}
                    {l.weldingNtd ? ` — ${l.weldingNtd}` : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Форма бланка
            </label>
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200 h-9">
              <button
                type="button"
                onClick={() => setManualFormType('GOST_32569_FORM_5')}
                className={`rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  isGost
                    ? 'bg-[#1e3799] text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                ГОСТ 32569-2013
              </button>
              <button
                type="button"
                onClick={() => setManualFormType('VSN_012_FORM_2_3')}
                className={`rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  !isGost
                    ? 'bg-[#1e3799] text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                ВСН 012-88
              </button>
            </div>
          </div>
        </div>

        {/* Реквизиты бланка: дата (только ВСН), приказ / КСС, подписанты */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          {!isGost ? (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Дата списка *
              </label>
              <input
                type="date"
                value={documentDate}
                onChange={(e) => {
                  setDocumentDate(e.target.value);
                  if (e.target.value) setDateError(false);
                }}
                className={`w-full h-9 px-3 rounded-lg border text-xs font-mono ${
                  dateError
                    ? 'border-rose-500 bg-rose-50 focus:border-rose-600'
                    : 'border-slate-300 bg-white focus:border-[#1e3799]'
                } focus:outline-none`}
              />
              {dateError && (
                <div className="mt-1 flex items-center gap-1 text-[11px] text-rose-600 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Укажите дату для формы ВСН</span>
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                № журнала КСС по умолчанию
              </label>
              <input
                type="text"
                value={prefs.defaultKssJournalNumber}
                onChange={(e) => updatePref('defaultKssJournalNumber', e.target.value)}
                placeholder="Журнал КСС №1"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
              />
            </div>
          )}

          {!isGost && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Приказ о клейме № по умолчанию
                </label>
                <input
                  type="text"
                  value={prefs.defaultStampOrderNumber}
                  onChange={(e) => updatePref('defaultStampOrderNumber', e.target.value)}
                  placeholder="Напр.: ПЗ/ОД/87"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Дата приказа по умолчанию
                </label>
                <input
                  type="date"
                  value={prefs.defaultStampOrderDate}
                  onChange={(e) => updatePref('defaultStampOrderDate', e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono focus:border-[#1e3799] focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Руководитель работ по сварке
            </label>
            <input
              type="text"
              value={prefs.weldingLeadName}
              onChange={(e) => updatePref('weldingLeadName', e.target.value)}
              placeholder="Иванов И.И."
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Руководитель монтажных работ
            </label>
            <input
              type="text"
              value={prefs.mountingLeadName}
              onChange={(e) => updatePref('mountingLeadName', e.target.value)}
              placeholder="Петров П.П."
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
            />
          </div>
        </div>

        {/* Для ГОСТ 32569-2013: добавление операторов-термистов или доп. дефектоскопистов */}
        {isGost && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-end gap-2">
            <div className="min-w-[160px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Добавить вручную в список ГОСТ
              </label>
              <select
                value={newSpecKind}
                onChange={(e) => setNewSpecKind(e.target.value as 'termist' | 'defectoscopist')}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="termist">Оператор-термист</option>
                <option value="defectoscopist">Дефектоскопист</option>
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                ФИО специалиста
              </label>
              <input
                type="text"
                value={newSpecName}
                onChange={(e) => setNewSpecName(e.target.value)}
                placeholder="Сидоров С.С."
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <div className="w-36">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Разряд / уровень
              </label>
              <input
                type="text"
                value={newSpecGrade}
                onChange={(e) => setNewSpecGrade(e.target.value)}
                placeholder={newSpecKind === 'defectoscopist' ? 'II уровень' : '5'}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleAddExtraSpecialist}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-3 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить</span>
            </button>
            {extraSpecialists.length > 0 && (
              <div className="w-full flex flex-wrap gap-1.5 pt-1">
                {extraSpecialists.map((sp) => (
                  <span
                    key={sp.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-xs text-slate-700"
                  >
                    <span>
                      {sp.fullName} · {sp.specialty} · {sp.gradeOrLevel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExtraSpecialists((prev) => prev.filter((item) => item.id !== sp.id))
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Удалить специалиста"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Предварительная таблица сформированных строк */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-slate-800">
            {isGost ? 'Форма 5 · ГОСТ 32569-2013' : 'Форма № 2.3 · ВСН 012-88 Часть II'}
            {selectedLine ? ` — Линия ${selectedLine.lineNumber}` : ''}
          </div>
          <div className="text-slate-500 tabular-nums">
            Строк в списке: <strong className="text-slate-900">{activeRowsCount}</strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          {isGost ? (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#1e3799] text-white text-[11px]">
                  <th className="px-2.5 py-2 text-center w-12">№</th>
                  <th className="px-3 py-2 text-left">Фамилия, инициалы</th>
                  <th className="px-3 py-2 text-center">Специальность</th>
                  <th className="px-2.5 py-2 text-center">Разряд</th>
                  <th className="px-2.5 py-2 text-center">Личное клеймо</th>
                  <th className="px-2.5 py-2 text-center">Номер клейма</th>
                  <th className="px-3 py-2 text-center">№ журнала КСС</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {gostRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      По выбранной линии пока нет стыков с указанными клеймами сварщиков.
                    </td>
                  </tr>
                ) : (
                  gostRows.map((r) => (
                    <tr key={`${r.rowNum}-${r.shortName}-${r.specialty}`} className="hover:bg-slate-50">
                      <td className="px-2.5 py-2 text-center tabular-nums text-slate-500">
                        {r.rowNum}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">{r.shortName}</td>
                      <td className="px-3 py-2 text-center text-slate-700">{r.specialty}</td>
                      <td className="px-2.5 py-2 text-center text-slate-700">
                        {r.gradeOrLevel || '-'}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono font-semibold text-[#1e3799]">
                        {r.personalStamp}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-slate-700">
                        {r.stampNumber}
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700">{r.kssJournal}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#1e3799] text-white text-[11px]">
                  <th className="px-2 py-2 text-center w-10">№</th>
                  <th className="px-3 py-2 text-left">Фамилия, имя, отчество</th>
                  <th className="px-3 py-2 text-left">Удостоверение НАКС, вид работ</th>
                  <th className="px-2.5 py-2 text-center">Клеймо и приказ</th>
                  <th className="px-2 py-2 text-center">Разряд</th>
                  <th className="px-2 py-2 text-center">Вид</th>
                  <th className="px-2.5 py-2 text-center">Где получен</th>
                  <th className="px-2.5 py-2 text-center">Дата</th>
                  <th className="px-2.5 py-2 text-center">№ Протокола</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {vsnRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                      По выбранной линии пока нет стыков с указанными клеймами сварщиков.
                    </td>
                  </tr>
                ) : (
                  vsnRows.map((r) => (
                    <tr
                      key={`${r.rowNum}-${r.fullName}-${r.protocolNumber}-${r.admissionMethod}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-2 py-2 text-center tabular-nums text-slate-500">
                        {r.rowNum}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">{r.fullName}</td>
                      <td className="px-3 py-2 text-slate-700 whitespace-pre-line">
                        {r.certDetails}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-slate-800">
                        {r.stampAndOrder}
                      </td>
                      <td className="px-2 py-2 text-center text-slate-700">{r.grade || '-'}</td>
                      <td className="px-2 py-2 text-center font-semibold text-[#1e3799]">
                        {r.admissionMethod}
                      </td>
                      <td className="px-2.5 py-2 text-center text-slate-700">
                        {r.admissionPlace}
                      </td>
                      <td className="px-2.5 py-2 text-center tabular-nums text-slate-700">
                        {r.admissionDate}
                      </td>
                      <td className="px-2.5 py-2 text-center font-mono text-slate-700">
                        {r.protocolNumber}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {headerContext && (
        <WelderListPrintModal
          isOpen={isPrintModalOpen}
          formType={activeFormType}
          header={headerContext}
          gostRows={gostRows}
          vsnRows={vsnRows}
          documentDate={documentDate}
          weldingLeadName={prefs.weldingLeadName}
          mountingLeadName={prefs.mountingLeadName}
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}
    </div>
  );
};
