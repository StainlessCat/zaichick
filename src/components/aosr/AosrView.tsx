import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCheck2,
  FileSpreadsheet,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useAppContext, useAuth, useSyncStatus } from '../../context';
import { getAosrByLine, saveAosrByLine } from '../../api/aosrApi';
import { getLineSpecificationApi } from '../../api/lineSpecificationsApi';
import type { AosrDraft, AosrWorkMode } from './aosrTypes';
import {
  buildDefaultAosrDraft,
  formatAosrDateParts,
  formatAosrWorkPoint1Text,
  recomputeAosrTotalLength,
} from './aosrBuilder';
import { AosrPrintModal } from './print/AosrPrintModal';
import { downloadAosrXlsx } from './print/aosrExcelExport';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AosrView: React.FC = () => {
  const {
    joints,
    projectLineList,
    lrvCatalog,
    weldingMaterials,
    derivedFacilities,
    selectedObjectName,
  } = useAppContext();
  const { userPermissions } = useAuth();
  const { isDbConnected } = useSyncStatus();

  const canEdit =
    userPermissions.canEditPrepAndWeldingFields || userPermissions.canCreateOrDeleteJoints;

  const facilityLines = useMemo(() => {
    if (!selectedObjectName || selectedObjectName === 'ALL') return projectLineList;
    return projectLineList.filter((l) => l.objectName === selectedObjectName);
  }, [projectLineList, selectedObjectName]);

  const rdOptions = useMemo(
    () => Array.from(new Set(facilityLines.map((l) => l.rdCode).filter(Boolean))).sort(),
    [facilityLines]
  );

  const [selectedRd, setSelectedRd] = useState<string>('');
  const [selectedLineId, setSelectedLineId] = useState<string>('');
  const [draft, setDraft] = useState<AosrDraft | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isPrintOpen, setIsPrintOpen] = useState(false);

  const linesForRd = useMemo(
    () =>
      selectedRd
        ? facilityLines.filter((l) => l.rdCode === selectedRd)
        : facilityLines,
    [facilityLines, selectedRd]
  );

  useEffect(() => {
    if (rdOptions.length > 0 && (!selectedRd || !rdOptions.includes(selectedRd))) {
      setSelectedRd(rdOptions[0]);
    }
  }, [rdOptions, selectedRd]);

  useEffect(() => {
    if (linesForRd.length > 0 && (!selectedLineId || !linesForRd.some((l) => l.id === selectedLineId))) {
      setSelectedLineId(linesForRd[0].id);
    } else if (linesForRd.length === 0) {
      setSelectedLineId('');
      setDraft(null);
    }
  }, [linesForRd, selectedLineId]);

  const activeLine = useMemo(
    () => linesForRd.find((l) => l.id === selectedLineId) || null,
    [linesForRd, selectedLineId]
  );

  const activeFacility = useMemo(() => {
    if (!activeLine) return null;
    return (
      derivedFacilities.find((f) => f.name === activeLine.objectName) ||
      derivedFacilities[0] ||
      null
    );
  }, [derivedFacilities, activeLine]);

  // Загрузка сохранённого АОСР с сервера (или автогенерация черновика)
  useEffect(() => {
    if (!activeLine) {
      setDraft(null);
      setVersion(null);
      return;
    }
    let cancelled = false;
    setStatusMsg(null);

    const load = async () => {
      setIsLoading(true);
      try {
        if (isDbConnected && UUID_RE.test(activeLine.id)) {
          const saved = await getAosrByLine(activeLine.id);
          if (!cancelled && saved && saved.payload && saved.payload.workIntroText !== undefined) {
            setDraft({
              ...saved.payload,
              actNumber: saved.actNumber || saved.payload.actNumber,
              actDate: saved.actDate || saved.payload.actDate,
              workMode: saved.workMode || saved.payload.workMode,
            });
            setVersion(saved.version);
            setIsLoading(false);
            return;
          }
          // Подтягиваем сохранённую спецификацию линии, если есть
          const savedSpec = await getLineSpecificationApi(activeLine.id).catch(() => null);
          if (!cancelled) {
            setDraft(
              buildDefaultAosrDraft({
                facility: activeFacility,
                line: activeLine,
                joints,
                lrvCatalog,
                weldingMaterials,
                specItems: savedSpec?.items ?? null,
              })
            );
            setVersion(null);
          }
        } else {
          const storageKey = `ligatura_aosr_${activeLine.id}`;
          const raw = window.localStorage.getItem(storageKey);
          if (raw) {
            const parsed = JSON.parse(raw) as AosrDraft;
            if (!cancelled) {
              setDraft(parsed);
              setVersion(null);
              setIsLoading(false);
              return;
            }
          }
          if (!cancelled) {
            setDraft(
              buildDefaultAosrDraft({
                facility: activeFacility,
                line: activeLine,
                joints,
                lrvCatalog,
                weldingMaterials,
              })
            );
            setVersion(null);
          }
        }
      } catch {
        if (!cancelled) {
          setDraft(
            buildDefaultAosrDraft({
              facility: activeFacility,
              line: activeLine,
              joints,
              lrvCatalog,
              weldingMaterials,
            })
          );
          setVersion(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [activeLine?.id, isDbConnected]);

  const handleRebuildFromBase = async () => {
    if (!activeLine) return;
    setStatusMsg(null);
    let specItems = null;
    if (isDbConnected && UUID_RE.test(activeLine.id)) {
      const savedSpec = await getLineSpecificationApi(activeLine.id).catch(() => null);
      specItems = savedSpec?.items ?? null;
    }
    const rebuilt = buildDefaultAosrDraft({
      facility: activeFacility,
      line: activeLine,
      joints,
      lrvCatalog,
      weldingMaterials,
      specItems,
    });
    setDraft(rebuilt);
    setStatusMsg({ type: 'ok', text: 'Черновик АОСР пересчитан из базы данных.' });
  };

  const handleSave = async () => {
    if (!activeLine || !draft) return;
    setIsSaving(true);
    setStatusMsg(null);
    try {
      if (isDbConnected && UUID_RE.test(activeLine.id)) {
        const saved = await saveAosrByLine(activeLine.id, draft, version);
        setVersion(saved.version);
        setStatusMsg({ type: 'ok', text: `АОСР № ${draft.actNumber || 'б/н'} сохранён в БД.` });
      } else {
        window.localStorage.setItem(`ligatura_aosr_${activeLine.id}`, JSON.stringify(draft));
        setStatusMsg({ type: 'ok', text: 'АОСР сохранён локально.' });
      }
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ошибка сохранения АОСР.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const updateDraft = (patch: Partial<AosrDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleWorkModeChange = (mode: AosrWorkMode) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const contractorName =
        activeFacility?.organizations?.contractor?.shortName?.trim() ||
        activeFacility?.organizations?.contractor?.fullName?.trim() ||
        '';
      return {
        ...prev,
        workMode: mode,
        executorOrgName:
          mode === 'contractor' ? contractorName || prev.executorOrgName : prev.executorOrgName,
      };
    });
  };

  const handleActIdentityChange = (nextNum: string, nextDate: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const dStr = formatAosrDateParts(nextDate).dotted;
      const suffix = `${nextNum ? `№ ${nextNum}` : '№ ___'}${dStr ? ` от ${dStr} г.` : ''}`;
      const reg1 = `Реестр № 1 применяемых материалов к АОСР ${suffix}`;
      const reg2 = `Реестр № 2 приложенных документов к АОСР ${suffix}`;
      return {
        ...prev,
        actNumber: nextNum,
        actDate: nextDate,
        registry1Title: reg1,
        registry2Title: reg2,
        attachmentsLines: [reg1, reg2],
      };
    });
  };

  const handleLengthCellChange = (
    rowId: string,
    field: 'pipesLengthM' | 'constructionLengthM' | 'diameterLabel',
    value: string
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextRows = prev.lengthRows.map((r) => {
        if (r.id !== rowId) return r;
        if (field === 'pipesLengthM') {
          return { ...r, pipesLengthM: value, isManualPipes: value.trim() !== r.autoPipesLengthM.trim() };
        }
        if (field === 'constructionLengthM') {
          return {
            ...r,
            constructionLengthM: value,
            isManualConstruction: value.trim() !== r.autoConstructionLengthM.trim(),
          };
        }
        return { ...r, diameterLabel: value };
      });
      const autoSum = recomputeAosrTotalLength(nextRows);
      return {
        ...prev,
        lengthRows: nextRows,
        totalConstructionLengthM: prev.isManualTotalLength ? prev.totalConstructionLengthM : autoSum,
      };
    });
  };

  const handleResetLengthRow = (rowId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextRows = prev.lengthRows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              pipesLengthM: r.autoPipesLengthM,
              constructionLengthM: r.autoConstructionLengthM,
              isManualPipes: false,
              isManualConstruction: false,
            }
          : r
      );
      const autoSum = recomputeAosrTotalLength(nextRows);
      return {
        ...prev,
        lengthRows: nextRows,
        totalConstructionLengthM: prev.isManualTotalLength ? prev.totalConstructionLengthM : autoSum,
      };
    });
  };

  if (facilityLines.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Для выбранного объекта нет технологических линий в лайнлисте.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Панель выбора линии и действий */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Шифр РД
            </label>
            <select
              value={selectedRd}
              onChange={(e) => setSelectedRd(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white min-w-[220px]"
            >
              {rdOptions.map((rd) => (
                <option key={rd} value={rd}>
                  {rd}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Технологическая линия
            </label>
            <select
              value={selectedLineId}
              onChange={(e) => setSelectedLineId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white min-w-[200px]"
            >
              {linesForRd.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lineNumber} {l.product ? `· ${l.product}` : ''}
                </option>
              ))}
            </select>
          </div>

          {draft && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Схема выполнения работ
              </label>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => handleWorkModeChange('contractor')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    draft.workMode === 'contractor'
                      ? 'bg-[#005fb8] text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Генподрядчик
                </button>
                <button
                  type="button"
                  onClick={() => handleWorkModeChange('subcontractor')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    draft.workMode === 'subcontractor'
                      ? 'bg-[#005fb8] text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Субподрядчик
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={handleRebuildFromBase}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Пересчитать из базы</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={handleSave}
              disabled={!draft || isSaving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#005fb8] text-white text-xs font-semibold hover:bg-[#004f9a] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Сохранение...' : 'Сохранить'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsPrintOpen(true)}
            disabled={!draft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Печать</span>
          </button>
          <button
            type="button"
            onClick={() => draft && downloadAosrXlsx(draft)}
            disabled={!draft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Выгрузить в Excel</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {isLoading || !draft ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          Загрузка данных АОСР...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Левая колонка: реквизиты, пп. 1–7, доп. сведения */}
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <FileCheck2 className="w-4 h-4 text-[#005fb8]" />
                <span>Реквизиты акта и объект строительства</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    № акта
                  </label>
                  <input
                    type="text"
                    value={draft.actNumber}
                    onChange={(e) => handleActIdentityChange(e.target.value, draft.actDate)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Дата составления
                  </label>
                  <input
                    type="date"
                    value={draft.actDate}
                    onChange={(e) => handleActIdentityChange(draft.actNumber, e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Экземпляров
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={draft.copiesCount}
                    onChange={(e) =>
                      updateDraft({ copiesCount: Math.max(1, Number(e.target.value) || 3) })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Объект капитального строительства
                  </label>
                  <input
                    type="text"
                    value={draft.objectTitle}
                    onChange={(e) => updateDraft({ objectTitle: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Подобъект / комплект
                    </label>
                    <input
                      type="text"
                      value={draft.subObjectTitle}
                      onChange={(e) => updateDraft({ subObjectTitle: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Адрес объекта
                    </label>
                    <input
                      type="text"
                      value={draft.objectAddress}
                      onChange={(e) => updateDraft({ objectAddress: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Лицо, выполнившее работы
                  </label>
                  <input
                    type="text"
                    value={draft.executorOrgName}
                    onChange={(e) => updateDraft({ executorOrgName: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Пункт 1: работы и строительная длина */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  1. Предъявленные работы и строительная длина
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({
                      lengthRows: [
                        ...draft.lengthRows,
                        {
                          id: `len-${Date.now()}`,
                          diameterLabel: '',
                          pipesLengthM: '',
                          constructionLengthM: '',
                          autoPipesLengthM: '',
                          autoConstructionLengthM: '',
                          isManualPipes: true,
                          isManualConstruction: true,
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005fb8] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить диаметр</span>
                </button>
              </div>

              <input
                type="text"
                value={draft.workIntroText}
                onChange={(e) => updateDraft({ workIntroText: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
              />

              {draft.lengthRows.length > 0 && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase text-slate-500 px-1">
                    <div className="col-span-4">Типоразмер Ø×S, мм</div>
                    <div className="col-span-3">Трубы, м</div>
                    <div className="col-span-4">Lстр, м</div>
                    <div className="col-span-1" />
                  </div>
                  {draft.lengthRows.map((row) => (
                    <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={row.diameterLabel}
                        onChange={(e) =>
                          handleLengthCellChange(row.id, 'diameterLabel', e.target.value)
                        }
                        className="col-span-4 px-2 py-1 border border-slate-300 rounded text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={row.pipesLengthM}
                        onChange={(e) =>
                          handleLengthCellChange(row.id, 'pipesLengthM', e.target.value)
                        }
                        title={
                          row.isManualPipes
                            ? `Изменено вручную (расчёт: ${row.autoPipesLengthM || '0'} м)`
                            : 'Расчётное значение из стыков'
                        }
                        className={`col-span-3 px-2 py-1 border rounded text-xs font-mono ${
                          row.isManualPipes
                            ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold'
                            : 'border-slate-300'
                        }`}
                      />
                      <div className="col-span-4 flex items-center gap-1">
                        <input
                          type="text"
                          value={row.constructionLengthM}
                          onChange={(e) =>
                            handleLengthCellChange(row.id, 'constructionLengthM', e.target.value)
                          }
                          title={
                            row.isManualConstruction
                              ? `Изменено вручную (расчёт: ${row.autoConstructionLengthM || '0'} м)`
                              : 'Расчётная Lстр из перечня линий'
                          }
                          className={`w-full px-2 py-1 border rounded text-xs font-mono ${
                            row.isManualConstruction
                              ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold'
                              : 'border-slate-300'
                          }`}
                        />
                        {(row.isManualPipes || row.isManualConstruction) &&
                          (row.autoPipesLengthM || row.autoConstructionLengthM) && (
                            <button
                              type="button"
                              onClick={() => handleResetLengthRow(row.id)}
                              title="Вернуть расчётную длину"
                              className="p-1 rounded text-amber-700 hover:bg-amber-100 cursor-pointer shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft({
                            lengthRows: draft.lengthRows.filter((r) => r.id !== row.id),
                          })
                        }
                        className="col-span-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Удалить строку"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-700">
                  Общая строительная длина Lстр, м:
                </span>
                <input
                  type="text"
                  value={draft.totalConstructionLengthM}
                  onChange={(e) =>
                    updateDraft({
                      totalConstructionLengthM: e.target.value,
                      isManualTotalLength:
                        e.target.value.trim() !== draft.autoTotalConstructionLengthM.trim(),
                    })
                  }
                  className={`w-32 px-2.5 py-1 border rounded text-xs font-mono ${
                    draft.isManualTotalLength
                      ? 'bg-amber-50 border-amber-400 text-amber-950 font-semibold'
                      : 'border-slate-300'
                  }`}
                />
                {draft.isManualTotalLength && draft.autoTotalConstructionLengthM && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft({
                        totalConstructionLengthM: draft.autoTotalConstructionLengthM,
                        isManualTotalLength: false,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Сбросить к расчёту</span>
                  </button>
                )}
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700 italic">
                {formatAosrWorkPoint1Text(draft)}
              </div>
            </div>

            {/* Пункты 2, 4, 5, 6, 7 */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-800">
                Пункты 2, 4, 5, 6, 7 и дополнительные сведения
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    2. Шифр РД с изм.
                  </label>
                  <input
                    type="text"
                    value={draft.rdDocText}
                    onChange={(e) => updateDraft({ rdDocText: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Листы чертежей
                  </label>
                  <input
                    type="text"
                    value={draft.rdSheets}
                    onChange={(e) => updateDraft({ rdSheets: e.target.value })}
                    placeholder="1.1–1.29, 2, 3, 4"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    ГИП
                  </label>
                  <input
                    type="text"
                    value={draft.gipName}
                    onChange={(e) => updateDraft({ gipName: e.target.value })}
                    placeholder="И.О. Фамилия"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    5. Дата начала работ
                  </label>
                  <input
                    type="date"
                    value={draft.startDate}
                    onChange={(e) => updateDraft({ startDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    5. Дата окончания работ
                  </label>
                  <input
                    type="date"
                    value={draft.endDate}
                    onChange={(e) => updateDraft({ endDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  4. Предъявлены документы соответствия
                </label>
                <input
                  type="text"
                  value={draft.registry2Title}
                  onChange={(e) => updateDraft({ registry2Title: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  6. Работы выполнены в соответствии с
                </label>
                <textarea
                  rows={2}
                  value={draft.complianceText}
                  onChange={(e) => updateDraft({ complianceText: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  7. Разрешается производство последующих работ
                </label>
                <input
                  type="text"
                  value={draft.nextWorksText}
                  onChange={(e) => updateDraft({ nextWorksText: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Дополнительные сведения (письма о техрешениях и замене МТР — по строке на письмо)
                </label>
                <textarea
                  rows={3}
                  value={draft.additionalLetters.join('\n')}
                  onChange={(e) =>
                    updateDraft({ additionalLetters: e.target.value.split('\n') })
                  }
                  placeholder="Письмо о согласовании замены МТР № ... от ..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {/* Правая колонка: п. 3 (Материалы) + Организации и комиссия */}
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">
                3. Применённые материалы и сварочные материалы
              </div>
              <textarea
                rows={10}
                value={draft.materialsLines.join('\n')}
                onChange={(e) =>
                  updateDraft({ materialsLines: e.target.value.split('\n') })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono leading-relaxed"
              />
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Ссылка на реестр материалов
                </label>
                <input
                  type="text"
                  value={draft.registry1Title}
                  onChange={(e) => updateDraft({ registry1Title: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-800">
                Организации в шапке и комиссия
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Застройщик / технический заказчик
                  </label>
                  <input
                    type="text"
                    value={draft.customerOrgText}
                    onChange={(e) => updateDraft({ customerOrgText: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Лицо, осуществляющее строительство
                  </label>
                  <input
                    type="text"
                    value={draft.contractorOrgText}
                    onChange={(e) => updateDraft({ contractorOrgText: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Лицо, осуществляющее подготовку ПД
                  </label>
                  <input
                    type="text"
                    value={draft.designerOrgText}
                    onChange={(e) => updateDraft({ designerOrgText: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                {(
                  [
                    ['customerSkRep', 'СК застройщика / заказчика'],
                    ['contractorRep', 'Представитель лица, осуществляющего строительство'],
                    ['contractorSkRep', 'СК лица, осуществляющего строительство'],
                    ['designerRep', 'Представитель проектировщика'],
                    ...(draft.workMode === 'subcontractor'
                      ? ([['subcontractorRep', 'Представитель лица, выполнившего работы']] as const)
                      : []),
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="grid grid-cols-12 gap-2 items-start">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        {label}
                      </label>
                      <input
                        type="text"
                        value={draft[key].details}
                        onChange={(e) =>
                          updateDraft({
                            [key]: { ...draft[key], details: e.target.value },
                          })
                        }
                        placeholder="Должность, организация, ФИО, № НРС, приказ..."
                        className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                        Подпись: ФИО
                      </label>
                      <input
                        type="text"
                        value={draft[key].shortName}
                        onChange={(e) =>
                          updateDraft({
                            [key]: { ...draft[key], shortName: e.target.value },
                          })
                        }
                        placeholder="Фамилия И.О."
                        className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                    </div>
                  </div>
                ))}

                <div className="pt-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Иные представители
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft({
                          otherReps: [
                            ...draft.otherReps,
                            { id: `oth-${Date.now()}`, details: '', shortName: '' },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005fb8] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Добавить представителя</span>
                    </button>
                  </div>
                  {draft.otherReps.map((rep) => (
                    <div key={rep.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={rep.details}
                        onChange={(e) =>
                          updateDraft({
                            otherReps: draft.otherReps.map((r) =>
                              r.id === rep.id ? { ...r, details: e.target.value } : r
                            ),
                          })
                        }
                        placeholder="Должность, организация, ФИО, приказ..."
                        className="col-span-7 px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                      <input
                        type="text"
                        value={rep.shortName}
                        onChange={(e) =>
                          updateDraft({
                            otherReps: draft.otherReps.map((r) =>
                              r.id === rep.id ? { ...r, shortName: e.target.value } : r
                            ),
                          })
                        }
                        placeholder="Фамилия И.О."
                        className="col-span-4 px-2 py-1 border border-slate-300 rounded text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft({
                            otherReps: draft.otherReps.filter((r) => r.id !== rep.id),
                          })
                        }
                        className="col-span-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {draft && (
        <AosrPrintModal
          isOpen={isPrintOpen}
          draft={draft}
          onClose={() => setIsPrintOpen(false)}
        />
      )}
    </div>
  );
};
