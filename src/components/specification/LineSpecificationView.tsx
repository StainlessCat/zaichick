import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  Hash,
  Loader2,
  Printer,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { useAppContext, useAuth, useIsDbConnected } from '../../context';
import {
  getLineSpecificationApi,
  upsertLineSpecificationApi,
  type LineSpecSectionNo,
  type LineSpecificationItemRecord,
  type LineSpecificationRecord,
} from '../../api/lineSpecificationsApi';
import type { LRVItem } from '../../types/welding';
import {
  buildInitialLineSpecificationItems,
  buildSpecificationItemFromLrv,
  buildSpecificationLineLabel,
  classifyLrvSection,
  renumberSpecificationItems,
} from './specificationBuilder';
import { SpecificationSectionTable } from './SpecificationSectionTable';
import { SpecificationPrintModal } from './print/SpecificationPrintModal';
import { exportLineSpecificationToXlsx } from './print/specificationExcelExport';

const LOCAL_SPEC_PREFIX = 'ligatura_line_spec_v1::';

function loadLocalSpec(lineKey: string): LineSpecificationRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SPEC_PREFIX}${lineKey}`);
    return raw ? (JSON.parse(raw) as LineSpecificationRecord) : null;
  } catch {
    return null;
  }
}

function saveLocalSpec(lineKey: string, rec: LineSpecificationRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_SPEC_PREFIX}${lineKey}`, JSON.stringify(rec));
  } catch {
    // ignore storage errors
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LineSpecificationView: React.FC = () => {
  const app = useAppContext();
  const auth = useAuth();
  const isDbConnected = useIsDbConnected();

  const {
    projectLineList,
    derivedFacilities,
    joints,
    lrvCatalog,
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

  const smuName =
    selectedFacility?.organizations?.contractor?.shortName ||
    selectedFacility?.organizations?.contractor?.fullName ||
    '';

  const [items, setItems] = useState<LineSpecificationItemRecord[]>([]);
  const [mountingLeadName, setMountingLeadName] = useState<string>('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [isPrintOpen, setIsPrintOpen] = useState(false);

  // Модалка подбора из Базы материалов (ЛРВ)
  const [lrvPickerSection, setLrvPickerSection] = useState<LineSpecSectionNo | null>(null);
  const [lrvSearch, setLrvSearch] = useState('');

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setToastMsg({ kind, text });
    window.setTimeout(() => setToastMsg(null), 4000);
  };

  // Загрузка сохранённой спецификации (PostgreSQL -> fallback localStorage -> автосборка из стыков)
  useEffect(() => {
    if (!selectedLine) {
      setItems([]);
      setVersion(undefined);
      return;
    }
    let cancelled = false;
    const lineKey = selectedLine.id || selectedLine.uniqueLineId;

    const load = async () => {
      setIsLoading(true);
      try {
        let loaded: LineSpecificationRecord | null = null;
        if (isDbConnected && auth.isAuthenticated && UUID_RE.test(selectedLine.id)) {
          try {
            loaded = await getLineSpecificationApi(selectedLine.id);
          } catch {
            loaded = null;
          }
        }
        if (!loaded) {
          loaded = loadLocalSpec(lineKey);
        }
        if (cancelled) return;

        if (loaded) {
          setItems(loaded.items);
          setMountingLeadName(loaded.mountingLeadName);
          setVersion(loaded.version);
        } else {
          const autoItems = buildInitialLineSpecificationItems({
            line: selectedLine,
            joints,
            lrvCatalog,
          });
          setItems(autoItems);
          setVersion(undefined);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedLine, isDbConnected, auth.isAuthenticated, joints, lrvCatalog]);

  const handleRebuildFromJoints = () => {
    if (!selectedLine) return;
    const autoItems = buildInitialLineSpecificationItems({
      line: selectedLine,
      joints,
      lrvCatalog,
    });
    // Сохраняем уже добавленные вручную позиции Блока 3
    const existingSec3 = items.filter((i) => i.sectionNo === 3);
    setItems(renumberSpecificationItems([...autoItems, ...existingSec3]));
    showToast('ok', 'Блоки 1 и 2 пересобраны по фактическим стыкам линии.');
  };

  const handleRenumberAll = () => {
    setItems((prev) => renumberSpecificationItems(prev));
  };

  const handleChangeItem = (id: string, patch: Partial<LineSpecificationItemRecord>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleMoveSection = (id: string, targetSection: LineSpecSectionNo) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, sectionNo: targetSection } : it))
    );
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleAddManualRow = (sectionNo: LineSpecSectionNo) => {
    const nextPos = String(items.length + 1);
    setItems((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sectionNo,
        positionNumber: nextPos,
        name: '',
        sizeText: '',
        pnText: '',
        materialNtd: '',
        quantityText: sectionNo === 1 ? '0,000 м' : '1 шт',
        sortOrder: prev.length,
      },
    ]);
  };

  const handlePickLrvItem = (lrv: LRVItem) => {
    if (!lrvPickerSection) return;
    const nextPos = String(items.length + 1);
    const created = buildSpecificationItemFromLrv(
      lrv,
      lrvPickerSection,
      nextPos,
      undefined,
      items.length
    );
    setItems((prev) => [...prev, created]);
    setLrvPickerSection(null);
    setLrvSearch('');
  };

  const handleSave = async () => {
    if (!selectedLine) return;
    setIsSaving(true);
    const lineKey = selectedLine.id || selectedLine.uniqueLineId;
    try {
      if (isDbConnected && auth.isAuthenticated && UUID_RE.test(selectedLine.id)) {
        const saved = await upsertLineSpecificationApi(selectedLine.id, {
          version,
          mountingLeadName,
          items,
        });
        setItems(saved.items);
        setVersion(saved.version);
        saveLocalSpec(lineKey, saved);
        showToast('ok', `Спецификация сохранена в базе (версия ${saved.version}).`);
      } else {
        const localRec: LineSpecificationRecord = {
          lineId: lineKey,
          mountingLeadName,
          version: (version || 0) + 1,
          items,
          updatedAt: new Date().toISOString(),
        };
        saveLocalSpec(lineKey, localRec);
        setVersion(localRec.version);
        showToast('ok', 'Спецификация сохранена локально.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось сохранить спецификацию';
      showToast('err', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const lrvPickerCandidates = useMemo(() => {
    if (!selectedLine || !lrvPickerSection) return [];
    const q = lrvSearch.trim().toLowerCase();
    return lrvCatalog
      .filter((item) => {
        if (selectedLine.rdCode && item.rdCode && item.rdCode !== selectedLine.rdCode) {
          return false;
        }
        if (q) {
          const hay = `${item.lrvCode} ${item.shortName} ${item.fullName || ''} ${item.material} ${item.ntd}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Сначала элементы, совпадающие по рекомендуемому блоку
        const aMatch = classifyLrvSection(a) === lrvPickerSection ? 0 : 1;
        const bMatch = classifyLrvSection(b) === lrvPickerSection ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return a.lrvCode.localeCompare(b.lrvCode, 'ru', { numeric: true });
      });
  }, [lrvCatalog, selectedLine, lrvPickerSection, lrvSearch]);

  const lineDesignation = selectedLine
    ? buildSpecificationLineLabel(selectedLine, selectedFacility)
    : '';

  const autoQuantityByKey = useMemo(() => {
    if (!selectedLine) return {};
    const autoItems = buildInitialLineSpecificationItems({
      line: selectedLine,
      joints,
      lrvCatalog,
    });
    const map: Record<string, string> = {};
    for (const it of autoItems) {
      const k = (it.lrvCode || it.name || '').trim().toUpperCase();
      if (k) map[k] = it.quantityText;
    }
    return map;
  }, [selectedLine, joints, lrvCatalog]);

  const sec1Items = items.filter((i) => i.sectionNo === 1);
  const sec2Items = items.filter((i) => i.sectionNo === 2);
  const sec3Items = items.filter((i) => i.sectionNo === 3);

  return (
    <div className="space-y-4 pb-10">
      {toastMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            toastMsg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Панель выбора линии и действий */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#e6f1fc] text-[#1e3799] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Спецификация изделий на линию
              </h1>
              <p className="text-xs text-slate-500">
                Форма 1 по ГОСТ 32569-2013 · приложение к исполнительному чертежу и АОСР
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRebuildFromJoints}
              disabled={!selectedLine}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              title="Пересобрать Блоки 1 и 2 по фактическим стыкам линии"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Собрать из стыков</span>
            </button>
            <button
              type="button"
              onClick={handleRenumberAll}
              disabled={items.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              title="Автоматически пронумеровать позиции 1..N сквозным порядком"
            >
              <Hash className="w-3.5 h-3.5" />
              <span>Перенумеровать</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!selectedLine || isSaving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Сохранить</span>
            </button>
            <button
              type="button"
              onClick={() =>
                selectedLine &&
                exportLineSpecificationToXlsx({
                  lineNumber: selectedLine.lineNumber,
                  lineDesignation,
                  smuName,
                  mountingLeadName,
                  items,
                })
              }
              disabled={!selectedLine}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Выгрузить в Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPrintOpen(true)}
              disabled={!selectedLine}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 text-xs font-semibold text-white hover:bg-[#15276e] disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Печать А4</span>
            </button>
          </div>
        </div>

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
                    {l.lineName ? ` — ${l.lineName}` : ''}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Руководитель монтажных работ
            </label>
            <input
              type="text"
              value={mountingLeadName}
              onChange={(e) => setMountingLeadName(e.target.value)}
              placeholder="Голобоков А.О."
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#1e3799]" />
          <span>Загрузка спецификации линии…</span>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-xs bg-white border border-slate-300" />
              <span>Расчётное количество по стыкам</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-xs bg-amber-50 border border-amber-400 border-l-[3px] border-l-amber-500" />
              <span>Количество задано или изменено вручную (при наведении виден расчёт и кнопка возврата)</span>
            </span>
          </div>

          <SpecificationSectionTable
            sectionNo={1}
            title="1. СВЕДЕНИЯ О ТРУБОПРОВОДАХ"
            subtitle="Только трубы (участвующие в монтаже линии, метраж с точностью до 0,001 м)"
            items={sec1Items}
            autoQuantityByKey={autoQuantityByKey}
            onChangeItem={handleChangeItem}
            onMoveSection={handleMoveSection}
            onDeleteItem={handleDeleteItem}
            onAddManualRow={handleAddManualRow}
            onOpenLrvPicker={setLrvPickerSection}
          />

          <SpecificationSectionTable
            sectionNo={2}
            title="2. СВЕДЕНИЯ О ФАСОННЫХ ДЕТАЛЯХ, ФЛАНЦАХ, АРМАТУРЕ И ДРУГИХ СОЕДИНЕНИЙ"
            subtitle="Отводы, тройники, переходы, фланцы, заглушки, запорно-регулирующая арматура"
            items={sec2Items}
            autoQuantityByKey={autoQuantityByKey}
            onChangeItem={handleChangeItem}
            onMoveSection={handleMoveSection}
            onDeleteItem={handleDeleteItem}
            onAddManualRow={handleAddManualRow}
            onOpenLrvPicker={setLrvPickerSection}
          />

          <SpecificationSectionTable
            sectionNo={3}
            title="3. СВЕДЕНИЯ О КРЕПЁЖНЫХ ДЕТАЛЯХ И ПРОКЛАДКАХ"
            subtitle="Дополнительные элементы входного контроля: опоры, прокладки, пробки, крепёж, заземление"
            items={sec3Items}
            autoQuantityByKey={autoQuantityByKey}
            onChangeItem={handleChangeItem}
            onMoveSection={handleMoveSection}
            onDeleteItem={handleDeleteItem}
            onAddManualRow={handleAddManualRow}
            onOpenLrvPicker={setLrvPickerSection}
          />
        </div>
      )}

      {/* Модалка подбора материала из ЛРВ выбранного шифра РД */}
      {lrvPickerSection !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Добавить из Базы материалов в Блок {lrvPickerSection}
                </div>
                <div className="text-xs text-slate-500">Шифр РД: {pickedRd || 'все'}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLrvPickerSection(null);
                  setLrvSearch('');
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={lrvSearch}
                  onChange={(e) => setLrvSearch(e.target.value)}
                  placeholder="Поиск по коду ЛРВ, наименованию, марке стали, НТД..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs focus:border-[#1e3799] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {lrvPickerCandidates.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  В базе материалов по этому шифру РД ничего не найдено.
                </div>
              ) : (
                lrvPickerCandidates.map((lrv) => (
                  <button
                    key={lrv.id}
                    type="button"
                    onClick={() => handlePickLrvItem(lrv)}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        <span className="font-mono text-[#1e3799] mr-2">{lrv.lrvCode}</span>
                        {lrv.fullName || lrv.shortName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {lrv.material} · {lrv.ntd} · по ЛРВ: {lrv.specQty} {lrv.unit}
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      Блок {classifyLrvSection(lrv)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {selectedLine && (
        <SpecificationPrintModal
          isOpen={isPrintOpen}
          lineNumber={selectedLine.lineNumber}
          lineDesignation={lineDesignation}
          smuName={smuName}
          mountingLeadName={mountingLeadName}
          items={items}
          onClose={() => setIsPrintOpen(false)}
        />
      )}
    </div>
  );
};
