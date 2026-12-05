import React from 'react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { JointUnwrapSketchSvg } from '../sketch/JointUnwrapSketchEditor';
import { FormGCommonFooter, FormGCommonHeader } from './FormGCommonHeader';

interface SheetProps {
  conclusion: LabDetailedConclusion;
  joint: WeldJoint;
  lineItem?: ProjectLineItem | null;
  profile: LabProfile;
}

export const FormG1VikSheet: React.FC<SheetProps> = ({ conclusion, joint, lineItem, profile }) => {
  const showSketch =
    conclusion.result !== 'Годен' || conclusion.sketchData.markers.length > 0;

  return (
    <div className="lab-print-sheet bg-white mx-auto w-full max-w-[210mm] min-h-[297mm] p-[12mm] shadow-md print:shadow-none space-y-3 text-black">
      <FormGCommonHeader
        appendixTitle="Приложение Г.1"
        formHeading="Заключение по результатам визуального и измерительного контроля сварного соединения"
        conclusion={conclusion}
        joint={joint}
        lineItem={lineItem}
        profile={profile}
      />

      <table className="w-full border-collapse border border-black text-[10px]">
        <tbody>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[30%]">
              Комплект средств ВИК
            </td>
            <td className="border border-black px-2 py-1">
              {conclusion.equipmentSnapshot.vikKit || conclusion.equipmentSnapshot.deviceName || '—'}
              {conclusion.equipmentSnapshot.deviceSerial
                ? ` · зав. № ${conclusion.equipmentSnapshot.deviceSerial}`
                : ''}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Освещённость поверхности / Смещение кромок
            </td>
            <td className="border border-black px-2 py-1">
              Освещённость: {conclusion.equipmentSnapshot.luxLevel || '≥ 500 лк'} · Смещение кромок:{' '}
              {String(conclusion.methodParams.edgeDisplacementMm ?? 'в пределах нормы')}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse border border-black text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-black px-2 py-1 text-left">Положение</th>
            <th className="border border-black px-2 py-1 text-left">Шифр / Вид дефекта</th>
            <th className="border border-black px-2 py-1 text-left">Размеры, мм</th>
            <th className="border border-black px-2 py-1 text-left">Оценка</th>
          </tr>
        </thead>
        <tbody>
          {conclusion.defects.length === 0 ? (
            <tr>
              <td className="border border-black px-2 py-2 text-center" colSpan={4}>
                Наружных дефектов формы, геометрии шва и околошовной зоны не выявлено.
              </td>
            </tr>
          ) : (
            conclusion.defects.map((d) => (
              <tr key={d.id}>
                <td className="border border-black px-2 py-1 font-mono">{d.clockPos || '—'}</td>
                <td className="border border-black px-2 py-1">
                  {d.defectCode ? `${d.defectCode} · ` : ''}
                  {d.defectName || '—'}
                </td>
                <td className="border border-black px-2 py-1 font-mono">{d.dimensionsMm || '—'}</td>
                <td className="border border-black px-2 py-1 font-semibold">{d.verdict}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {showSketch && (
        <div className="border border-black p-2">
          <JointUnwrapSketchSvg
            sketchData={conclusion.sketchData}
            diameterMm={joint.diameterMm}
            jointNumber={joint.jointNumber}
            compact
          />
        </div>
      )}

      <FormGCommonFooter conclusion={conclusion} profile={profile} />
    </div>
  );
};
