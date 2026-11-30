import React from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck } from 'lucide-react';
import type {
  TechCardItem,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../../types/welding';
import {
  formatAdmissionSheetScopeSummary,
  formatDateDDMMYY,
  validateWelderAdmissionSheetScope,
} from '../../utils/weldingLogic';

export interface PassportWelderAdmissionSummaryProps {
  form: WeldJoint;
  selectedProfiles: WelderProfile[];
  selectedTechCard?: TechCardItem;
  weldingMaterialsList: WeldingMaterialCertificate[];
}

export const PassportWelderAdmissionSummary: React.FC<
  PassportWelderAdmissionSummaryProps
> = ({ form, selectedProfiles, selectedTechCard, weldingMaterialsList }) => {
  if (selectedProfiles.length === 0) return null;

  const matchedMat = weldingMaterialsList.find(
    (m) => m.brandAndDiameter === form.weldingMaterials
  );
  const effectiveJointKind = form.jointKind || selectedTechCard?.jointKind;

  const evaluations = selectedProfiles
    .map((wp) => ({
      wp,
      result: validateWelderAdmissionSheetScope(wp, {
        weldingType: form.weldingType,
        weldingDate: form.weldingDate,
        objectName: form.objectName,
        diameterMm: form.diameterMm,
        wallThickness: form.wallThickness,
        elem1WallThickness: form.elem1WallThickness,
        elem2WallThickness: form.elem2WallThickness,
        steelGroup: selectedTechCard?.steelGroup,
        elem1Material: form.elem1Material,
        elem2Material: form.elem2Material,
        elem1Name: form.elem1Name,
        elem2Name: form.elem2Name,
        jointKind: effectiveJointKind,
        weldingPosition: form.weldingPosition,
        electrodeCoatingType: matchedMat?.electrodeCoatingType,
      }),
    }))
    .filter((entry) => entry.result.hasStructuredSheets && entry.result.matchedSheet);

  if (evaluations.length === 0) return null;

  const allErrors = evaluations.flatMap((e) =>
    e.result.errors.map((err) => `${e.wp.stamp}: ${err.message}`)
  );
  const allWarnings = evaluations.flatMap((e) =>
    e.result.warnings.map((w) => `${e.wp.stamp}: ${w.message}`)
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-[11px]">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 shrink-0">
          <ClipboardCheck className="w-3.5 h-3.5 text-[#1e3799]" />
          <span>Допускной лист КСС:</span>
        </span>
        {evaluations.map(({ wp, result }) => {
          const sheet = result.matchedSheet!;
          const hasErr = result.errors.length > 0;
          const hasWarn = result.warnings.length > 0;
          const summary = formatAdmissionSheetScopeSummary(sheet);
          const badgeStyle = hasErr
            ? 'bg-rose-50 text-rose-800 border-rose-300'
            : hasWarn
              ? 'bg-amber-50 text-amber-900 border-amber-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200';
          return (
            <span
              key={`${wp.stamp}-${sheet.id}`}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-mono ${badgeStyle}`}
              title={summary}
            >
              {hasErr || hasWarn ? (
                <AlertTriangle className="w-3 h-3 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              )}
              <span className="font-bold">{wp.stamp}</span>
              <span>
                № {sheet.number || 'б/н'}
                {sheet.date ? ` от ${formatDateDDMMYY(sheet.date)}` : ''}
              </span>
              {summary && (
                <span className="font-sans opacity-85 hidden sm:inline">
                  · {summary}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {allErrors.length > 0 && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold">Нарушение по Допускному листу КСС:</span>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-800">
              {allErrors.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {allWarnings.length > 0 && (
        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold">Замечания по области Допускного листа КСС:</span>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-800">
              {allWarnings.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
