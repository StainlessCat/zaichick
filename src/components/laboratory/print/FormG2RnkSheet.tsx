import React from 'react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { FormGCommonFooter, FormGCommonHeader } from './FormGCommonHeader';
import {
  formatDefectCoordinates,
  formatDefectDescription,
  formatRuVerdictLower,
  resolveJointDisplayCode,
  resolveJointSizeDisplay,
} from './printFormatHelpers';

interface SheetProps {
  conclusion: LabDetailedConclusion;
  joint: WeldJoint;
  lineItem?: ProjectLineItem | null;
  profile: LabProfile;
}

export const FormG2RnkSheet: React.FC<SheetProps> = ({ conclusion, joint, lineItem, profile }) => {
  const eq = conclusion.equipmentSnapshot;
  const jointCode = resolveJointDisplayCode(joint, conclusion);
  const jointSize = resolveJointSizeDisplay(joint, conclusion, true);
  const perimeter = Math.max(100, Math.round(Math.PI * (joint.diameterMm || 159)));

  const sourceLine = [
    eq.radiationSource || eq.deviceName || '—',
    eq.deviceSerial ? `№ ${eq.deviceSerial}` : '',
    eq.exposureParams || '',
  ]
    .filter(Boolean)
    .join('; ');

  const rkRows =
    conclusion.defects.length > 0
      ? conclusion.defects
      : [
          {
            id: 'default-full-perimeter',
            sectionCode: `0-${perimeter}`,
            clockPos: '',
            defectCode: '',
            defectName: '',
            dimensionsMm: '',
            coordinatesMm: '',
            sensitivityMm: eq.sensitivityLevel || '0,5',
            verdict: conclusion.result === 'Ремонт' || conclusion.result === 'Вырезать' ? conclusion.result : ('Годен' as const),
          },
        ];

  const defaultSensitivity = eq.sensitivityLevel || '0,5';

  return (
    <div className="lab-print-sheet bg-white mx-auto w-full max-w-[210mm] min-h-[275mm] p-[10mm] shadow-md print:shadow-none space-y-2 text-black font-serif">
      <FormGCommonHeader
        appendixCode="Приложение Г.2"
        methodSubtitle="радиационным неразрушающим методом (РК, ЦР, КР)"
        conclusion={conclusion}
        joint={joint}
        lineItem={lineItem}
        profile={profile}
        showQualityLevelRow
        showPriorVikRow
        equipmentRows={[
          {
            content: (
              <div className="space-y-0.5 text-[8.5px] leading-[1.2]">
                <div>
                  Источник ионизирующего излучения (тип/марка, диапазон напряжений, размер
                  фокусного пятна)
                </div>
                <div className="font-semibold">{sourceLine}</div>
                <div>Тип детектора / плёнка: {eq.filmType || '—'}</div>
                <div>Тип защитного экрана: {eq.protectiveScreens || '-'}</div>
                <div>Тип усиливающего экрана: {eq.screens || '-'}</div>
                {eq.iqBlock ? <div>Эталон чувствительности: {eq.iqBlock}</div> : null}
              </div>
            ),
          },
        ]}
      />

      <table className="w-full border-collapse border border-black text-[8.5px] leading-[1.18]">
        <thead>
          <tr className="text-center font-normal">
            <th className="border border-black px-1 py-1 font-normal w-[13%]">
              Номер сварного соединения по журналу сварки
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[13%]">
              Диаметр и толщина (Радиационная/номинальная) стенки трубы, мм
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[14%]">
              Номер участка контроля (координаты мерного пояса)
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[10%]">
              Чувствительность контроля, мм
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[14%]">
              Координаты выявленных дефектов по периметру сварного шва, мм
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[20%]">
              Описание выявленных дефектов
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[9%]">
              Заключение (годен, ремонт, вырезать)
            </th>
            <th className="border border-black px-1 py-1 font-normal w-[7%]">Примечания</th>
          </tr>
        </thead>
        <tbody>
          {rkRows.map((row, idx) => {
            const hasDefectText = Boolean(
              row.defectCode?.trim() || row.defectName?.trim() || row.dimensionsMm?.trim()
            );
            const rowCoords =
              row.coordinatesMm?.trim() || row.clockPos?.trim()
                ? formatDefectCoordinates(row)
                : '-';
            const rowDesc = hasDefectText
              ? formatDefectDescription(row)
              : 'Дефекты не обнаружены';

            return (
              <tr key={row.id || `rk-row-${idx}`} className="text-center align-middle">
                {idx === 0 && (
                  <td
                    className="border border-black px-1 py-1 font-semibold"
                    rowSpan={rkRows.length}
                  >
                    {jointCode}
                  </td>
                )}
                {idx === 0 && (
                  <td className="border border-black px-1 py-1" rowSpan={rkRows.length}>
                    {jointSize}
                  </td>
                )}
                <td className="border border-black px-1 py-0.5">{row.sectionCode || `${idx + 1}`}</td>
                <td className="border border-black px-1 py-0.5">
                  {row.sensitivityMm || defaultSensitivity}
                </td>
                <td className="border border-black px-1 py-0.5">{rowCoords}</td>
                <td className="border border-black px-1 py-0.5">{rowDesc}</td>
                <td className="border border-black px-1 py-0.5">
                  {formatRuVerdictLower(row.verdict)}
                </td>
                {idx === 0 && (
                  <td className="border border-black px-1 py-1" rowSpan={rkRows.length}>
                    {conclusion.notes || ''}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>

      <FormGCommonFooter conclusion={conclusion} joint={joint} />
    </div>
  );
};
