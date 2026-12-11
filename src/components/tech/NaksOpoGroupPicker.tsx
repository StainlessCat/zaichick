import React, { useMemo, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { NaksOpoGroupScope } from '../../types/welding';
import {
  getNaksOpoGroupDefinition,
  getNaksOpoPointDescription,
  getNaksOpoPointsForGroup,
  NAKS_OPO_GROUPS_CATALOG,
  sortNaksOpoPoints,
} from '../../utils/naksOpoCatalog';

export interface NaksOpoGroupPickerProps {
  value: NaksOpoGroupScope[];
  onChange: (next: NaksOpoGroupScope[]) => void;
  title?: string;
  emptyHint?: string;
  accent?: 'blue' | 'violet';
}

export const NaksOpoGroupPicker: React.FC<NaksOpoGroupPickerProps> = ({
  value,
  onChange,
  title = 'Группы технических устройств ОПО',
  emptyHint = 'Выберите группу ТУ ОПО из перечня и отметьте пункты аттестации.',
  accent = 'blue',
}) => {
  const [activeGroupCode, setActiveGroupCode] = useState<string>('');

  const activeDef = useMemo(
    () => getNaksOpoGroupDefinition(activeGroupCode),
    [activeGroupCode]
  );

  const activeEntry = useMemo(
    () =>
      activeGroupCode
        ? value.find((g) => g.group.trim().toUpperCase() === activeGroupCode.toUpperCase())
        : undefined,
    [activeGroupCode, value]
  );

  const activePointsSet = useMemo(
    () => new Set((activeEntry?.points || []).map((p) => p.trim())),
    [activeEntry]
  );

  const availablePoints = useMemo(
    () => getNaksOpoPointsForGroup(activeGroupCode),
    [activeGroupCode]
  );

  const handleTogglePoint = (groupCode: string, pointCode: string) => {
    const cleanGroup = groupCode.trim().toUpperCase();
    const cleanPoint = pointCode.trim();
    if (!cleanGroup || !cleanPoint) return;

    const idx = value.findIndex((g) => g.group.trim().toUpperCase() === cleanGroup);
    if (idx === -1) {
      onChange([...value, { group: cleanGroup, points: [cleanPoint] }]);
      return;
    }

    const currentPoints = (value[idx].points || []).map((p) => p.trim()).filter(Boolean);
    const exists = currentPoints.includes(cleanPoint);
    const nextPoints = exists
      ? currentPoints.filter((p) => p !== cleanPoint)
      : sortNaksOpoPoints([...currentPoints, cleanPoint]);

    if (nextPoints.length === 0) {
      onChange(value.filter((_, i) => i !== idx));
      return;
    }

    onChange(
      value.map((g, i) => (i === idx ? { group: cleanGroup, points: nextPoints } : g))
    );
  };

  const handleRemoveGroup = (groupIndex: number) => {
    const removed = value[groupIndex];
    const next = value.filter((_, i) => i !== groupIndex);
    onChange(next);
    if (
      removed &&
      activeGroupCode &&
      removed.group.trim().toUpperCase() === activeGroupCode.toUpperCase()
    ) {
      setActiveGroupCode('');
    }
  };

  const handleRemovePoint = (groupCode: string, pointCode: string) => {
    const cleanGroup = groupCode.trim().toUpperCase();
    const next = value
      .map((g) => {
        if (g.group.trim().toUpperCase() !== cleanGroup) return g;
        const pts = (g.points || []).filter((p) => p.trim() !== pointCode.trim());
        return { ...g, points: pts };
      })
      .filter((g) => (g.points || []).length > 0);
    onChange(next);
  };

  const badgeTone =
    accent === 'violet'
      ? 'bg-violet-50 border-violet-200 text-violet-900'
      : 'bg-[#1e3799]/5 border-[#1e3799]/20 text-[#1e3799]';

  const activePointClass =
    accent === 'violet'
      ? 'bg-violet-700 border-violet-700 text-white shadow-xs'
      : 'bg-[#1e3799] border-[#1e3799] text-white shadow-xs';

  return (
    <div className="p-2.5 rounded-md bg-white border border-slate-200 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
          <ShieldCheck className="w-3.5 h-3.5 text-[#1e3799]" />
          {title}
        </span>

        <div className="flex items-center gap-2 min-w-[240px]">
          <select
            aria-label={title}
            value={activeGroupCode}
            onChange={(e) => setActiveGroupCode(e.target.value)}
            className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px] font-semibold text-slate-800"
          >
            <option value="">— Выберите область аттестации ОПО —</option>
            {NAKS_OPO_GROUPS_CATALOG.map((g) => {
              const selectedCount =
                value.find((item) => item.group.trim().toUpperCase() === g.code)?.points
                  ?.length || 0;
              return (
                <option key={g.code} value={g.code}>
                  {g.code} — {g.title}
                  {selectedCount > 0 ? ` · выбрано: ${selectedCount}` : ''}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Панель выбора пунктов для выбранной области аттестации */}
      {activeDef && (
        <div className="rounded border border-slate-200 bg-slate-50/70 p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-slate-800">
              {activeDef.code} — {activeDef.title}
            </div>
            <button
              type="button"
              onClick={() => setActiveGroupCode('')}
              className="text-[10px] text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Свернуть список
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
            {availablePoints.map((pt) => {
              const checked = activePointsSet.has(pt.code);
              return (
                <button
                  key={pt.code}
                  type="button"
                  onClick={() => handleTogglePoint(activeDef.code, pt.code)}
                  className={`text-left px-2 py-1.5 rounded border text-[11px] leading-snug transition-colors cursor-pointer flex items-start gap-2 ${
                    checked
                      ? activePointClass
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`shrink-0 font-mono font-bold text-[10px] px-1.5 py-0.5 rounded ${
                      checked
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    п. {pt.code}
                  </span>
                  <span className="min-w-0">{pt.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Выбранные группы и пункты */}
      {value.length > 0 ? (
        <div className="space-y-1.5">
          {value.map((g, idx) => {
            const def = getNaksOpoGroupDefinition(g.group);
            const sortedPts = sortNaksOpoPoints(g.points || []);
            return (
              <div
                key={`${g.group}-${idx}`}
                className={`rounded border px-2 py-1.5 space-y-1 ${badgeTone}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveGroupCode(g.group.trim().toUpperCase())}
                    className="text-left text-[11px] font-bold hover:underline cursor-pointer"
                  >
                    {g.group}
                    {def ? ` — ${def.title}` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveGroup(idx)}
                    title={`Удалить группу ${g.group}`}
                    className="p-0.5 rounded hover:bg-rose-100 text-slate-500 hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {sortedPts.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {sortedPts.map((pt) => {
                      const desc = getNaksOpoPointDescription(g.group, pt);
                      return (
                        <span
                          key={pt}
                          title={desc || `п. ${pt}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-800 max-w-full"
                        >
                          <span className="font-mono font-bold text-[#1e3799] shrink-0">
                            п. {pt}
                          </span>
                          {desc && (
                            <span className="text-slate-600 truncate max-w-[260px]">
                              — {desc}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemovePoint(g.group, pt)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            title={`Убрать п. ${pt}`}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !activeDef && (
          <div className="text-[11px] text-slate-400">{emptyHint}</div>
        )
      )}
    </div>
  );
};
