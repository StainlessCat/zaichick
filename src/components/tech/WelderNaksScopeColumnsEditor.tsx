import React, { useState } from 'react';
import { Columns3, Plus, Trash2 } from 'lucide-react';
import {
  NaksAttestationScopeColumn,
  WelderNaksCert,
} from '../../types/welding';
import {
  createPipeScopeColumn,
  createRebarScopeColumn,
  getCertScopeColumns,
  isRebarScopeColumn,
  NAKS_CERT_WELDING_POSITIONS,
  NAKS_DETAIL_TYPES,
  NAKS_ELECTRODE_COATINGS,
  NAKS_JOINT_ROOT_TYPES,
  NAKS_REBAR_JOINT_TYPES,
  NAKS_ROD_AXIS_POSITIONS,
  NAKS_SEAM_TYPES,
  STANDARD_NAKS_STEEL_GROUPS,
  syncCertFlatFieldsFromScopeColumns,
} from '../../utils/weldingLogic';

export interface WelderNaksScopeColumnsEditorProps {
  cert: WelderNaksCert;
  onChange: (patch: Partial<WelderNaksCert>) => void;
}

const STANDARD_POSITIONS = ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'];
const NAKS_DETAIL_TYPES_MAP = new Map<string, string>(
  NAKS_DETAIL_TYPES.map((d) => [d.code, d.label])
);

function parseNumOrUndefined(val: string): number | undefined {
  if (!val.trim()) return undefined;
  const parsed = parseFloat(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export const WelderNaksScopeColumnsEditor: React.FC<
  WelderNaksScopeColumnsEditorProps
> = ({ cert, onChange }) => {
  const [customSteels, setCustomSteels] = useState<Record<number, string>>({});
  const [customRebarJoints, setCustomRebarJoints] = useState<Record<number, string>>({});

  const columns = getCertScopeColumns(cert);
  const effectiveColumns: NaksAttestationScopeColumn[] =
    columns.length > 0 ? columns : [createPipeScopeColumn(cert.weldingType)];

  const commitColumns = (nextCols: NaksAttestationScopeColumn[]) => {
    const synced = syncCertFlatFieldsFromScopeColumns(cert, nextCols);
    onChange({
      scopeColumns: synced.scopeColumns,
      steelGroups: synced.steelGroups,
      materialScopes: synced.materialScopes,
      detailTypes: synced.detailTypes,
      seamTypes: synced.seamTypes,
      electrodeCoatingTypes: synced.electrodeCoatingTypes,
      weldingMaterialsText: synced.weldingMaterialsText,
      weldingPositions: synced.weldingPositions,
      jointRootTypes: synced.jointRootTypes,
      rodAxisPositions: synced.rodAxisPositions,
      rebarJointTypes: synced.rebarJointTypes,
      minDiameterMm: synced.minDiameterMm,
      maxDiameterMm: synced.maxDiameterMm,
      minWallThicknessMm: synced.minWallThicknessMm,
      maxWallThicknessMm: synced.maxWallThicknessMm,
    });
  };

  const updateCol = (
    colIdx: number,
    patch: Partial<NaksAttestationScopeColumn>
  ) => {
    const next = effectiveColumns.map((c, i) =>
      i === colIdx ? { ...c, ...patch } : c
    );
    commitColumns(next);
  };

  const computePositionsUnion = (
    detailTypes: string[] | undefined,
    byDetail: Record<string, string[]> | undefined
  ): string[] | undefined => {
    const allowed = detailTypes && detailTypes.length > 0 ? new Set(detailTypes) : null;
    const union: string[] = [];
    for (const [detailCode, positions] of Object.entries(byDetail || {})) {
      if (allowed && !allowed.has(detailCode)) continue;
      for (const pos of positions || []) {
        if (pos && !union.includes(pos)) union.push(pos);
      }
    }
    return union.length > 0 ? union : undefined;
  };

  const toggleColArray = (
    colIdx: number,
    field:
      | 'detailTypes'
      | 'seamTypes'
      | 'steelGroups'
      | 'electrodeCoatingTypes'
      | 'weldingPositions'
      | 'jointRootTypes'
      | 'rodAxisPositions'
      | 'rebarJointTypes',
    code: string
  ) => {
    const col = effectiveColumns[colIdx];
    const current = col?.[field] || [];
    const exists = current.includes(code);
    const nextArr = exists
      ? current.filter((item) => item !== code)
      : [...current, code];

    if (field === 'detailTypes') {
      const nextByDetail: Record<string, string[]> = { ...(col?.weldingPositionsByDetail || {}) };
      if (exists) {
        delete nextByDetail[code];
      } else {
        nextByDetail[code] = nextByDetail[code] || [];
      }
      const hasByDetailKeys = Object.keys(nextByDetail).length > 0;
      const nextUnion = hasByDetailKeys
        ? computePositionsUnion(nextArr, nextByDetail)
        : nextArr.length > 0
          ? col?.weldingPositions
          : undefined;
      updateCol(colIdx, {
        detailTypes: nextArr.length > 0 ? nextArr : undefined,
        weldingPositionsByDetail: nextArr.length > 0 && hasByDetailKeys ? nextByDetail : undefined,
        weldingPositions: nextUnion,
      });
      return;
    }

    updateCol(colIdx, { [field]: nextArr.length > 0 ? nextArr : undefined });
  };

  const toggleDetailPosition = (colIdx: number, detailCode: string, posCode: string) => {
    const col = effectiveColumns[colIdx];
    const detailTypes = col?.detailTypes || [];
    const existingMap: Record<string, string[]> = { ...(col?.weldingPositionsByDetail || {}) };
    const current = existingMap[detailCode] || [];
    const exists = current.includes(posCode);
    const nextForDetail = exists
      ? current.filter((p) => p !== posCode)
      : [...current, posCode];
    existingMap[detailCode] = nextForDetail;
    const union = computePositionsUnion(detailTypes, existingMap);
    updateCol(colIdx, {
      weldingPositionsByDetail: existingMap,
      weldingPositions: union,
    });
  };

  const toggleStandardPositionsForDetail = (colIdx: number, detailCode: string) => {
    const col = effectiveColumns[colIdx];
    const detailTypes = col?.detailTypes || [];
    const existingMap: Record<string, string[]> = { ...(col?.weldingPositionsByDetail || {}) };
    const current = existingMap[detailCode] || [];
    const nextForDetail =
      current.length >= STANDARD_POSITIONS.length ? [] : [...STANDARD_POSITIONS];
    existingMap[detailCode] = nextForDetail;
    const union = computePositionsUnion(detailTypes, existingMap);
    updateCol(colIdx, {
      weldingPositionsByDetail: existingMap,
      weldingPositions: union,
    });
  };

  const handleAddColumn = (preset: 'pipe' | 'rebar') => {
    const base =
      columns.length > 0 ? columns : [createPipeScopeColumn(cert.weldingType)];
    const added =
      preset === 'rebar'
        ? createRebarScopeColumn(cert.weldingType)
        : createPipeScopeColumn(cert.weldingType);
    commitColumns([...base, added]);
  };

  const handleRemoveColumn = (colIdx: number) => {
    if (effectiveColumns.length <= 1) return;
    commitColumns(effectiveColumns.filter((_, i) => i !== colIdx));
  };

  const handleAddCustomSteel = (colIdx: number) => {
    const raw = (customSteels[colIdx] || '').trim();
    if (!raw) return;
    const current = effectiveColumns[colIdx]?.steelGroups || [];
    if (!current.includes(raw)) {
      updateCol(colIdx, { steelGroups: [...current, raw] });
    }
    setCustomSteels((prev) => ({ ...prev, [colIdx]: '' }));
  };

  const handleAddCustomRebarJoint = (colIdx: number) => {
    const raw = (customRebarJoints[colIdx] || '').trim();
    if (!raw) return;
    const current = effectiveColumns[colIdx]?.rebarJointTypes || [];
    if (!current.includes(raw)) {
      updateCol(colIdx, { rebarJointTypes: [...current, raw] });
    }
    setCustomRebarJoints((prev) => ({ ...prev, [colIdx]: '' }));
  };

  const showRebarRows = effectiveColumns.some((col) => isRebarScopeColumn(col));

  return (
    <div className="p-2.5 rounded-md bg-white border border-slate-200 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Columns3 className="w-3.5 h-3.5 text-[#1e3799]" />
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-700">
            Область распространения аттестации
          </span>
          <span className="text-[10px] text-slate-400">
            Пустое поле «до» означает «и выше»
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleAddColumn('pipe')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[10px] font-semibold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Колонка труб и листов</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddColumn('rebar')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[10px] font-semibold cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Колонка арматуры СК</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="w-full border-collapse text-left text-[11px] min-w-[620px]">
          <thead className="bg-slate-100/90 text-slate-700 border-b border-slate-200">
            <tr>
              <th className="py-1.5 px-2.5 font-bold w-44 min-w-[165px] border-r border-slate-200">
                Параметры сварки
              </th>
              {effectiveColumns.map((col, idx) => (
                <th
                  key={idx}
                  className="py-1.5 px-2.5 font-bold min-w-[230px] border-r last:border-r-0 border-slate-200"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <input
                      type="text"
                      value={col.label || ''}
                      onChange={(e) =>
                        updateCol(idx, { label: e.target.value })
                      }
                      placeholder={`Колонка ${idx + 1}`}
                      aria-label={`Название колонки ${idx + 1}`}
                      className="w-full px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[11px] font-semibold text-[#1e3799]"
                    />
                    {effectiveColumns.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveColumn(idx)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        title={`Удалить колонку ${idx + 1}`}
                        aria-label={`Удалить колонку ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {/* Вид деталей */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Вид деталей
              </td>
              {effectiveColumns.map((col, idx) => {
                const selected = col.detailTypes || [];
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top"
                  >
                    <div className="flex flex-wrap gap-1">
                      {NAKS_DETAIL_TYPES.map((item) => {
                        const active = selected.includes(item.code);
                        return (
                          <button
                            key={item.code}
                            type="button"
                            title={item.label}
                            onClick={() =>
                              toggleColArray(idx, 'detailTypes', item.code)
                            }
                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-[#1e3799] text-white border-[#1e3799]'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                            }`}
                          >
                            {item.code}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                );
              })}
            </tr>

            {/* Типы швов */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Типы швов
              </td>
              {effectiveColumns.map((col, idx) => {
                const selected = col.seamTypes || [];
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top"
                  >
                    <div className="flex flex-wrap gap-1">
                      {NAKS_SEAM_TYPES.map((item) => {
                        const active = selected.includes(item.code);
                        return (
                          <button
                            key={item.code}
                            type="button"
                            title={item.label}
                            onClick={() =>
                              toggleColArray(idx, 'seamTypes', item.code)
                            }
                            className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-[#1e3799] text-white border-[#1e3799]'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                            }`}
                          >
                            {item.code}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                );
              })}
            </tr>

            {/* Группа свариваемого материала */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Группа свариваемого материала
              </td>
              {effectiveColumns.map((col, idx) => {
                const selected = col.steelGroups || [];
                const options = Array.from(
                  new Set([...STANDARD_NAKS_STEEL_GROUPS, ...selected])
                );
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top space-y-1.5"
                  >
                    <div className="flex flex-wrap gap-1">
                      {options.map((sg) => {
                        const active = selected.includes(sg);
                        return (
                          <button
                            key={sg}
                            type="button"
                            onClick={() => toggleColArray(idx, 'steelGroups', sg)}
                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-[#1e3799] text-white border-[#1e3799]'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                            }`}
                          >
                            {sg}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={customSteels[idx] || ''}
                        onChange={(e) =>
                          setCustomSteels((prev) => ({
                            ...prev,
                            [idx]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomSteel(idx);
                          }
                        }}
                        placeholder="Своя группа, напр. 1(М01)"
                        aria-label={`Добавить группу стали для колонки ${idx + 1}`}
                        className="flex-1 min-w-0 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomSteel(idx)}
                        className="p-1 rounded border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title="Добавить группу стали"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                );
              })}
            </tr>

            {/* Сварочные материалы */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Сварочные материалы
              </td>
              {effectiveColumns.map((col, idx) => {
                const selected = col.electrodeCoatingTypes || [];
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top space-y-1.5"
                  >
                    <div className="flex flex-wrap gap-1">
                      {NAKS_ELECTRODE_COATINGS.map((item) => {
                        const active = selected.includes(item.code);
                        return (
                          <button
                            key={item.code}
                            type="button"
                            title={item.label}
                            onClick={() =>
                              toggleColArray(idx, 'electrodeCoatingTypes', item.code)
                            }
                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-sky-700 text-white border-sky-700'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                            }`}
                          >
                            {item.code}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={col.weldingMaterialsText || ''}
                      onChange={(e) =>
                        updateCol(idx, { weldingMaterialsText: e.target.value })
                      }
                      placeholder="Текст по бланку, напр. для групп 1(М01), (М07)"
                      aria-label={`Сварочные материалы колонки ${idx + 1}`}
                      className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded text-[10px]"
                    />
                  </td>
                );
              })}
            </tr>

            {/* Толщина деталей, мм */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Толщина деталей, мм
              </td>
              {effectiveColumns.map((col, idx) => (
                <td
                  key={idx}
                  className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top"
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={col.minWallThicknessMm ?? ''}
                      onChange={(e) =>
                        updateCol(idx, {
                          minWallThicknessMm: parseNumOrUndefined(e.target.value),
                        })
                      }
                      placeholder="от 3.0"
                      aria-label={`Толщина от для колонки ${idx + 1}`}
                      className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] tabular-nums"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={col.maxWallThicknessMm ?? ''}
                      onChange={(e) =>
                        updateCol(idx, {
                          maxWallThicknessMm: parseNumOrUndefined(e.target.value),
                        })
                      }
                      placeholder="и выше"
                      aria-label={`Толщина до для колонки ${idx + 1}`}
                      className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] tabular-nums"
                    />
                  </div>
                </td>
              ))}
            </tr>

            {/* Диаметр деталей / стержней, мм */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Диаметр, мм
              </td>
              {effectiveColumns.map((col, idx) => {
                const isRebar = isRebarScopeColumn(col);
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top space-y-1"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={col.minDiameterMm ?? ''}
                        onChange={(e) =>
                          updateCol(idx, {
                            minDiameterMm: parseNumOrUndefined(e.target.value),
                          })
                        }
                        placeholder={isRebar ? 'от 8.0' : 'от 28.5'}
                        aria-label={`Диаметр от для колонки ${idx + 1}`}
                        className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] tabular-nums"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={col.maxDiameterMm ?? ''}
                        onChange={(e) =>
                          updateCol(idx, {
                            maxDiameterMm: parseNumOrUndefined(e.target.value),
                          })
                        }
                        placeholder={isRebar ? 'до 40.0' : 'и выше'}
                        aria-label={`Диаметр до для колонки ${idx + 1}`}
                        className="w-full px-1.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] tabular-nums"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1 text-[10px] text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(col.isRebarDiameter)}
                        onChange={(e) =>
                          updateCol(idx, { isRebarDiameter: e.target.checked })
                        }
                        className="rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
                      />
                      <span>Диаметр арматурных стержней</span>
                    </label>
                  </td>
                );
              })}
            </tr>

            {/* Положения при сварке (отдельно для каждого выбранного вида деталей) */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Положения при сварке
              </td>
              {effectiveColumns.map((col, idx) => {
                const detailTypes = col.detailTypes || [];
                const legacyFlatSelected = col.weldingPositions || [];
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top space-y-2"
                  >
                    {detailTypes.length > 0 ? (
                      detailTypes.map((detailCode) => {
                        const detailPos =
                          col.weldingPositionsByDetail?.[detailCode] ??
                          (col.weldingPositionsByDetail === undefined ? legacyFlatSelected : []);
                        const detailLabel = NAKS_DETAIL_TYPES_MAP.get(detailCode) || detailCode;
                        return (
                          <div
                            key={detailCode}
                            className="p-1.5 rounded bg-slate-50/80 border border-slate-200 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[10px] font-bold text-[#1e3799] truncate"
                                title={detailLabel}
                              >
                                <span className="font-mono">{detailCode}</span>
                                {detailLabel !== detailCode && (
                                  <span className="font-normal text-slate-600">
                                    {' '}
                                    — {detailLabel}
                                  </span>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleStandardPositionsForDetail(idx, detailCode)}
                                className="text-[10px] font-semibold text-[#1e3799] hover:underline cursor-pointer shrink-0"
                              >
                                {detailPos.length >= STANDARD_POSITIONS.length
                                  ? 'Очистить'
                                  : 'Стандартные'}
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {NAKS_CERT_WELDING_POSITIONS.map((item) => {
                                const active = detailPos.includes(item.code);
                                return (
                                  <button
                                    key={item.code}
                                    type="button"
                                    title={item.label}
                                    onClick={() =>
                                      toggleDetailPosition(idx, detailCode, item.code)
                                    }
                                    className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                                      active
                                        ? 'bg-[#1e3799] text-white border-[#1e3799]'
                                        : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                                    }`}
                                  >
                                    {item.code}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    ) : legacyFlatSelected.length > 0 ? (
                      <>
                        <div className="flex flex-wrap gap-1">
                          {NAKS_CERT_WELDING_POSITIONS.map((item) => {
                            const active = legacyFlatSelected.includes(item.code);
                            return (
                              <button
                                key={item.code}
                                type="button"
                                title={item.label}
                                onClick={() =>
                                  toggleColArray(idx, 'weldingPositions', item.code)
                                }
                                className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                                  active
                                    ? 'bg-[#1e3799] text-white border-[#1e3799]'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                                }`}
                              >
                                {item.code}
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => updateCol(idx, { weldingPositions: undefined })}
                          className="text-[10px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
                        >
                          Очистить положения
                        </button>
                      </>
                    ) : (
                      <div className="text-[10px] text-slate-400">
                        Выберите вид деталей выше, чтобы задать положения сварки
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>

            {/* Вид соединения */}
            <tr>
              <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                Вид соединения
              </td>
              {effectiveColumns.map((col, idx) => {
                const selected = col.jointRootTypes || [];
                return (
                  <td
                    key={idx}
                    className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top"
                  >
                    <div className="flex flex-wrap gap-1">
                      {NAKS_JOINT_ROOT_TYPES.map((item) => {
                        const active = selected.includes(item.code);
                        return (
                          <button
                            key={item.code}
                            type="button"
                            title={item.label}
                            onClick={() =>
                              toggleColArray(idx, 'jointRootTypes', item.code)
                            }
                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-[#1e3799] text-white border-[#1e3799]'
                                : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                            }`}
                          >
                            {item.code}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                );
              })}
            </tr>

            {/* Арматурные строки (Положение осей стержней и Тип сварного соединения по ГОСТ 14098) */}
            {showRebarRows && (
              <>
                <tr>
                  <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                    Положение осей стержней
                  </td>
                  {effectiveColumns.map((col, idx) => {
                    const selected = col.rodAxisPositions || [];
                    return (
                      <td
                        key={idx}
                        className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top"
                      >
                        <div className="flex flex-wrap gap-1">
                          {NAKS_ROD_AXIS_POSITIONS.map((item) => {
                            const active = selected.includes(item.code);
                            return (
                              <button
                                key={item.code}
                                type="button"
                                title={item.label}
                                onClick={() =>
                                  toggleColArray(
                                    idx,
                                    'rodAxisPositions',
                                    item.code
                                  )
                                }
                                className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                                  active
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-emerald-400'
                                }`}
                              >
                                {item.code}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="py-2 px-2.5 font-semibold text-slate-600 bg-slate-50/70 border-r border-slate-200 align-top">
                    Тип сварного соединения
                  </td>
                  {effectiveColumns.map((col, idx) => {
                    const selected = col.rebarJointTypes || [];
                    const options = Array.from(
                      new Set([
                        ...NAKS_REBAR_JOINT_TYPES.map((r) => r.code),
                        ...selected,
                      ])
                    );
                    const labelMap = new Map(
                      NAKS_REBAR_JOINT_TYPES.map((r) => [r.code, r.label])
                    );
                    return (
                      <td
                        key={idx}
                        className="py-1.5 px-2 border-r last:border-r-0 border-slate-200 align-top space-y-1.5"
                      >
                        <div className="flex flex-wrap gap-1">
                          {options.map((code) => {
                            const active = selected.includes(code);
                            return (
                              <button
                                key={code}
                                type="button"
                                title={labelMap.get(code) || code}
                                onClick={() =>
                                  toggleColArray(idx, 'rebarJointTypes', code)
                                }
                                className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold cursor-pointer ${
                                  active
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-emerald-400'
                                }`}
                              >
                                {code}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={customRebarJoints[idx] || ''}
                            onChange={(e) =>
                              setCustomRebarJoints((prev) => ({
                                ...prev,
                                [idx]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCustomRebarJoint(idx);
                              }
                            }}
                            placeholder="Свой тип, напр. С15-Рс"
                            aria-label={`Добавить тип соединения арматуры для колонки ${idx + 1}`}
                            className="flex-1 min-w-0 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddCustomRebarJoint(idx)}
                            className="p-1 rounded border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            title="Добавить тип сварного соединения"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
