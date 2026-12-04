import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { LRVItem } from '../../types/welding';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';

interface PassportNonProjectBadgeProps {
  lrvItem?: LRVItem;
  onResetToProject?: () => void;
}

export const PassportNonProjectBadge: React.FC<PassportNonProjectBadgeProps> = ({
  lrvItem,
}) => {
  if (!lrvItem) return null;
  const resolved = resolveEffectiveLrvFields(lrvItem);
  if (!resolved.isSubstituted || !resolved.notice) return null;

  const { effective, projectBaseline, notice } = resolved;

  return (
    <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-[10px] text-amber-950 space-y-0.5">
      <div className="flex items-center justify-between gap-1 font-bold text-amber-900">
        <span className="inline-flex items-center gap-1">
          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
          <span>Непроектная замена · {notice.letterNumber || 'согласовано'}</span>
        </span>
        {effective.lrvCode !== projectBaseline.lrvCode && (
          <span className="font-mono text-[10px] text-amber-800">{effective.lrvCode}</span>
        )}
      </div>
      <div className="text-slate-600 flex items-center gap-1 leading-tight">
        <RotateCcw className="w-2.5 h-2.5 text-slate-400 shrink-0" />
        <span className="truncate" title={`${projectBaseline.lrvCode} · ${projectBaseline.shortName} · ${projectBaseline.material} · ${projectBaseline.ntd}`}>
          Проект: {projectBaseline.shortName}, {projectBaseline.material}, Ø{projectBaseline.diameterMm}×{projectBaseline.wallThickness}
        </span>
      </div>
    </div>
  );
};
