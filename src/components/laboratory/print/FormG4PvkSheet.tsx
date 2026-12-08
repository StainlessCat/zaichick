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

export const FormG4PvkSheet: React.FC<SheetProps> = ({ conclusion, joint, lineItem, profile }) => {
  const eq = conclusion.equipmentSnapshot || {};
  const defects = Array.isArray(conclusion.defects) ? conclusion.defects : [];
  const jointCode = resolveJointDisplayCode(joint, conclusion);
  const jointSize = resolveJointSizeDisplay(joint, conclusion, false);

  const hasDefects = defects.some(
    (d) => d.defectCode || d.defectName || d.dimensionsMm || d.coordinatesMm
  );
  const coordsText = hasDefects
    ? defects.map(formatDefectCoordinates).join('; ')
    : '';
  const descText = hasDefects
    ? defects.map(formatDefectDescription).join('; ')
    : 'Дефектов не обнаружено';

  const tempLabel = eq.surfaceTempC || eq.ambientTempC || '+20';
  const luxLabel = eq.luxLevel || '500 лк';
  const dwellLabel = String(conclusion.methodParams?.dwellTimeMin ?? '').trim();

  return (
    <div className="lab-print-sheet ntd-times-font bg-white mx-auto w-full max-w-[210mm] min-h-[275mm] p-[10mm] shadow-md print:shadow-none space-y-2.5 text-black">
      <FormGCommonHeader
        appendixCode="Приложение Г.4"
        methodSubtitle="капиллярным методом"
        conclusion={conclusion}
        joint={joint}
        lineItem={lineItem}
        profile={profile}
        showQualityLevelRow={false}
        showPriorVikRow
        equipmentRows={[
          {
            content: (
              <>
                Дефектоскопический набор: {eq.penetrantKit || ''}
                {eq.sensitivityLevel ? `; ${eq.sensitivityLevel}` : ''}
              </>
            ),
          },
          {
            content: <>Контрольные образцы: {eq.calibrationBlock || ''}</>,
          },
        ]}
      />

      <table className="w-full border-collapse border border-black text-[8.5pt] leading-[1.2]">
        <thead>
          <tr className="text-center font-normal">
            <th className="border border-black px-1 py-1.5 font-normal w-[13%]">
              Номер сварного соединения по журналу сварки
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[11%]">
              Диаметр и толщина стенки трубы, мм
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[16%]">
              Условия проведения контроля (температура, освещенность и др.)
            </th>
            <th className="border border-black px-1 py-1.5 font-normal w-[12%]">
              Координаты выявленных дефектов по периметру сварного шва, мм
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
            <th className="border border-black px-1 py-1.5 font-normal w-[11%]">Примечания</th>
          </tr>
        </thead>
        <tbody>
          <tr className="text-center align-middle text-[9pt] font-normal">
            <td className="border border-black px-1 py-5 h-[22mm]">{jointCode}</td>
            <td className="border border-black px-1 py-5">{jointSize}</td>
            <td className="border border-black px-1 py-5">
              <div>t°C={tempLabel}</div>
              <div>Освещенность {luxLabel}</div>
              {dwellLabel ? <div>Выдержка {dwellLabel}</div> : null}
            </td>
            <td className="border border-black px-1 py-5">{coordsText}</td>
            <td className="border border-black px-1 py-5">{descText}</td>
            <td className="border border-black px-1 py-5">
              {formatRuVerdictLower(conclusion.result)}
            </td>
            <td className="border border-black px-1 py-1.5">
              <JointCrosshairSchemeSvg sketchData={conclusion.sketchData} />
            </td>
            <td className="border border-black px-1 py-5">{conclusion.notes || ''}</td>
          </tr>
        </tbody>
      </table>

      <FormGCommonFooter conclusion={conclusion} joint={joint} />
    </div>
  );
};
