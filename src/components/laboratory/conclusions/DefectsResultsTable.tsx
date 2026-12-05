import React, { useState } from 'react';
import { Grid3X3, Plus, Trash2 } from 'lucide-react';
import type { LabDefectEntry } from '../../../types/laboratory';
import type { LabConclusionMethodKey } from '../../../types/welding';

interface DefectsResultsTableProps {
  method: LabConclusionMethodKey;
  diameterMm: number;
  defaultSensitivity: string;
  defects: LabDefectEntry[];
  onChangeDefects: (next: LabDefectEntry[]) => void;
  canEdit: boolean;
  requireDefectHighlight?: boolean;
}

export function buildRkBeltSections(
  diameterMm: number,
  stepMm: number,
  defaultSensitivity: string
): LabDefectEntry[] {
  const safeDia = Number.isFinite(diameterMm) && diameterMm > 0 ? diameterMm : 530;
  const perimeter = Math.max(100, Math.round(Math.PI * safeDia));
  const safeStep = Math.max(50, Math.min(2000, Math.round(stepMm || 300)));

  const rows: LabDefectEntry[] = [];
  let start = 0;
  let guard = 0;
  while (start < perimeter && guard < 120) {
    const endRaw = start + safeStep;
    const isLast = endRaw >= perimeter;
    const sectionLabel = isLast ? `${start}-0` : `${start}-${endRaw}`;
    rows.push({
      id: `rk-${start}-${guard}-${Date.now()}`,
      sectionCode: sectionLabel,
      clockPos: '',
      defectCode: '',
      defectName: '',
      dimensionsMm: '',
      coordinatesMm: '',
      sensitivityMm: defaultSensitivity || '0,5',
      verdict: 'Годен',
      notes: '',
    });
    start = endRaw;
    guard += 1;
  }
  return rows;
}

export const DefectsResultsTable: React.FC<DefectsResultsTableProps> = ({
  method,
  diameterMm,
  defaultSensitivity,
  defects,
  onChangeDefects,
  canEdit,
  requireDefectHighlight = false,
}) => {
  const [rkStepMm, setRkStepMm] = useState('300');
  const perimeter = Math.max(100, Math.round(Math.PI * (diameterMm || 530)));

  const handleAddDefectRow = () => {
    const nextRow: LabDefectEntry = {
      id: `def-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sectionCode: method === 'РК' ? `${defects.length + 1}` : '',
      clockPos: method === 'РК' ? '' : '12 ч',
      defectCode: '',
      defectName: '',
      dimensionsMm: '',
      coordinatesMm: '',
      amplitudeOrDepth: '',
      sensitivityMm: method === 'РК' ? defaultSensitivity || '0,5' : undefined,
      verdict: method === 'РК' ? 'Годен' : 'Ремонт',
      notes: '',
    };
    onChangeDefects([...defects, nextRow]);
  };

  const handleGenerateRkSections = () => {
    const step = Number(rkStepMm) || 300;
    const generated = buildRkBeltSections(diameterMm, step, defaultSensitivity || '0,5');
    onChangeDefects(generated);
  };

  const handleUpdateDefect = (id: string, patch: Partial<LabDefectEntry>) => {
    onChangeDefects(defects.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleRemoveDefect = (id: string) => {
    onChangeDefects(defects.filter((d) => d.id !== id));
  };

  return (
    <section
      className={`rounded-xl border p-3.5 space-y-2.5 bg-white ${
        requireDefectHighlight ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-800">
            {method === 'РК'
              ? 'Поучастковая расшифровка мерного пояса и дефекты для бланка Г.2'
              : 'Выявленные дефекты и координаты по периметру сварного шва'}
          </h4>
          <p className="text-[11px] text-slate-500">
            {method === 'РК'
              ? `Периметр шва ~${perimeter} мм. При пустых дефектах выводится «Дефекты не обнаружены».`
              : 'Обязательно заполняется при итоговой оценке «Ремонт» или «Вырезать».'}
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {method === 'РК' && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
                <span className="text-slate-600 font-medium">Шаг пояса, мм:</span>
                <input
                  type="number"
                  min={50}
                  max={2000}
                  step={50}
                  value={rkStepMm}
                  onChange={(e) => setRkStepMm(e.target.value)}
                  className="w-16 px-1.5 py-0.5 rounded border border-slate-300 bg-white font-mono text-center"
                />
                <button
                  type="button"
                  onClick={handleGenerateRkSections}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-blue-200 font-semibold text-[#1e3799] hover:bg-blue-50 cursor-pointer whitespace-nowrap"
                >
                  <Grid3X3 className="w-3 h-3" />
                  <span>Разбить на участки</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleAddDefectRow}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-[11px] font-semibold text-[#1e3799] hover:bg-blue-100 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить строку</span>
            </button>
          </div>
        )}
      </div>

      {defects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-center text-xs text-slate-500">
          {method === 'РК'
            ? 'Участки мерного пояса не добавлены. Нажмите «Разбить на участки» для формирования таблицы 0-300, 300-600… или оставьте пустым для одной сводной строки.'
            : 'Дефекты не внесены. При оценке «Годен» в печатной форме выводится «Дефекты не обнаружены».'}
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                {method === 'РК' && <th className="py-1.5 px-2">Участок пояса</th>}
                {method === 'РК' && <th className="py-1.5 px-2">Чувств., мм</th>}
                <th className="py-1.5 px-2">Координата, мм</th>
                {method !== 'РК' && <th className="py-1.5 px-2">Час</th>}
                <th className="py-1.5 px-2">Шифр / Запись дефекта</th>
                <th className="py-1.5 px-2">Расшифровка</th>
                <th className="py-1.5 px-2">Размеры, мм</th>
                {method === 'УЗК' && <th className="py-1.5 px-2">Глубина / дБ</th>}
                <th className="py-1.5 px-2">Оценка</th>
                <th className="py-1.5 px-2 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {defects.map((row) => (
                <tr key={row.id} className="bg-white">
                  {method === 'РК' && (
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.sectionCode || ''}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, { sectionCode: e.target.value })
                        }
                        placeholder="0-300"
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-mono"
                      />
                    </td>
                  )}
                  {method === 'РК' && (
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.sensitivityMm ?? defaultSensitivity ?? ''}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, { sensitivityMm: e.target.value })
                        }
                        placeholder="0,5"
                        className="w-16 px-2 py-1 rounded border border-slate-300 font-mono text-center"
                      />
                    </td>
                  )}
                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={row.coordinatesMm || ''}
                      onChange={(e) =>
                        handleUpdateDefect(row.id, { coordinatesMm: e.target.value })
                      }
                      placeholder="530; 532"
                      className="w-24 px-2 py-1 rounded border border-slate-300 font-mono"
                    />
                  </td>
                  {method !== 'РК' && (
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.clockPos}
                        onChange={(e) => handleUpdateDefect(row.id, { clockPos: e.target.value })}
                        placeholder="4 ч 30 мин"
                        className="w-20 px-2 py-1 rounded border border-slate-300 font-mono"
                      />
                    </td>
                  )}
                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={row.defectCode}
                      onChange={(e) =>
                        handleUpdateDefect(row.id, { defectCode: e.target.value })
                      }
                      placeholder={method === 'РК' ? 'Ва4х1≤2,5' : 'А, Ш, Нв'}
                      className="w-28 px-2 py-1 rounded border border-slate-300 font-mono"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={row.defectName}
                      onChange={(e) =>
                        handleUpdateDefect(row.id, { defectName: e.target.value })
                      }
                      placeholder={
                        method === 'РК' ? 'Аа0,6≤2,0; Ва2х0,8≤2,5' : 'Шлаковое включение'
                      }
                      className="w-full min-w-[140px] px-2 py-1 rounded border border-slate-300"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={row.dimensionsMm}
                      onChange={(e) =>
                        handleUpdateDefect(row.id, { dimensionsMm: e.target.value })
                      }
                      placeholder="1.5×8"
                      className="w-20 px-2 py-1 rounded border border-slate-300 font-mono"
                    />
                  </td>
                  {method === 'УЗК' && (
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.amplitudeOrDepth || ''}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, { amplitudeOrDepth: e.target.value })
                        }
                        placeholder="H=6 мм · +2 дБ"
                        className="w-28 px-2 py-1 rounded border border-slate-300 font-mono"
                      />
                    </td>
                  )}
                  <td className="p-1.5">
                    <select
                      disabled={!canEdit}
                      value={row.verdict}
                      onChange={(e) =>
                        handleUpdateDefect(row.id, {
                          verdict: e.target.value as LabDefectEntry['verdict'],
                        })
                      }
                      className="px-2 py-1 rounded border border-slate-300 bg-white font-semibold"
                    >
                      <option value="Годен">Годен</option>
                      <option value="Ремонт">Ремонт</option>
                      <option value="Вырезать">Вырезать</option>
                    </select>
                  </td>
                  <td className="p-1.5 text-right">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDefect(row.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
