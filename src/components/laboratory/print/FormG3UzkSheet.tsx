import React from 'react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { FormGCommonFooter, FormGCommonHeader } from './FormGCommonHeader';
import {
  formatDefectCoordinates,
  formatDefectDescription,
  formatRuVerdictLower,
  JointCrosshairSchemeSvg,
  resolveJointDisplayCode,
  resolveJointSizeDisplay,
} from './printFormatHelpers';

interface SheetProps {
  conclusion: LabDetailedConclusion;
  joint: WeldJoint;
  lineItem?: ProjectLineItem | null;
  profile: LabProfile;
}

export const FormG3UzkSheet: React.FC<SheetProps> = ({ conclusion, joint, lineItem, profile }) => {
  const eq = conclusion.equipmentSnapshot || {};
  const defects = Array.isArray(conclusion.defects) ? conclusion.defects : [];
  const jointCode = resolveJointDisplayCode(joint, conclusion);
  const jointSize = resolveJointSizeDisplay(joint, conclusion, false);

  const hasDefects = defects.some(
    (d) => d.defectCode || d.defectName || d.dimensionsMm || d.coordinatesMm || d.amplitudeOrDepth
  );

  const rows = hasDefects ? defects : [null];

  return (
    <div className="lab-print-sheet ntd-times-font bg-white mx-auto w-full max-w-[210mm] min-h-[275mm] p-[10mm] shadow-md print:shadow-none space-y-2.5 text-black">
      <FormGCommonHeader
        appendixCode="Приложение Г.3"
        methodSubtitle="ультразвуковым методом (УЗК, АУЗК)"
        conclusion={conclusion}
        joint={joint}
        lineItem={lineItem}
        profile={profile}
        showQualityLevelRow
        showPriorVikRow
        equipmentRows={[
          {
            content: (
              <>
                Дефектоскоп: {eq.deviceName || ''}
                {eq.deviceSerial ? ` № ${eq.deviceSerial}` : ''}; ПЭП: {eq.probeSpec || ''};{' '}
                Sэкв: {eq.sensitivityLevel || ''}
              </>
            ),
          },
          {
            content: (
              <>
                Настроечные образцы: {eq.calibrationBlock || ''}; Контактная среда:{' '}
                {eq.couplingAgent || ''}
                {eq.surfaceTempC ? `; t°C=${eq.surfaceTempC}` : ''}
              </>
            ),
          },
        ]}
      />

      <table className="w-full border-collapse border border-black text-[8.5pt] leading-[1.2]">
        <thead>
          <tr className="text-center font-normal">
            <th className="border border-black px-1 py-1.5 font-normal w-[14%]">
              Номер сварного соединения по журналу сварки
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[12%]">
              Диаметр и толщина стенки трубы, мм
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[13%]">
              Координаты выявленных дефектов по периметру сварного шва, мм
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[16%]">
              Эквивалентная площадь, глубина залегания, протяжённость
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[15%]">
              Описание выявленных дефектов
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[10%]">
              Заключение (годен, ремонт, вырезать)
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[12%]">
              Схема проконтролированного сварного соединения
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[8%]">Примечания</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d, idx) => (
            <tr key={d?.id || `uzk-${idx}`} className="text-center align-middle text-[9pt] font-normal">
              {idx === 0 && (
                <td className="border border-black px-1 py-5 h-[22mm]" rowSpan={rows.length}>
                  {jointCode}
                </td>
              )}
              {idx === 0 && (
                <td className="border border-black px-1 py-5" rowSpan={rows.length}>
                  {jointSize}
                </td>
              )}
              <td className="border border-black px-1 py-5">
                {d ? formatDefectCoordinates(d) : '-'}
              </td>
              <td className="border border-black px-1 py-5">
                {d
                  ? [d.amplitudeOrDepth, d.dimensionsMm].filter(Boolean).join('; ') || '-'
                  : '-'}
              </td>
              <td className="border border-black px-1 py-5">
                {d ? formatDefectDescription(d) : 'Дефекты не обнаружены'}
              </td>
              <td className="border border-black px-1 py-5">
                {formatRuVerdictLower(d ? d.verdict : conclusion.result)}
              </td>
              {idx === 0 && (
                <td className="border border-black px-1 py-1.5" rowSpan={rows.length}>
                  <JointCrosshairSchemeSvg sketchData={conclusion.sketchData} />
                </td>
              )}
              {idx === 0 && (
                <td className="border border-black px-1 py-5" rowSpan={rows.length}>
                  {conclusion.notes || ''}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <FormGCommonFooter conclusion={conclusion} joint={joint} />
    </div>
  );
};
