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

export const FormG2RnkSheet: React.FC<SheetProps> = ({ conclusion, joint, lineItem, profile }) => {
  const showSketch =
    conclusion.result !== 'Годен' || conclusion.sketchData.markers.length > 0;
  const eq = conclusion.equipmentSnapshot;

  return (
    <div className="lab-print-sheet bg-white mx-auto w-full max-w-[210mm] min-h-[297mm] p-[12mm] shadow-md print:shadow-none space-y-3 text-black">
      <FormGCommonHeader
        appendixTitle="Приложение Г.2"
        formHeading="Заключение по результатам радиографического контроля сварного соединения"
        conclusion={conclusion}
        joint={joint}
        lineItem={lineItem}
        profile={profile}
      />

      <table className="w-full border-collapse border border-black text-[10px]">
        <tbody>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[25%]">
              Источник ИИИ / Аппарат
            </td>
            <td className="border border-black px-2 py-1 w-[25%]">
              {eq.radiationSource || eq.deviceName || '—'}
              {eq.deviceSerial ? ` · № ${eq.deviceSerial}` : ''}
            </td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[25%]">
              Радиографическая плёнка
            </td>
            <td className="border border-black px-2 py-1 w-[25%]">{eq.filmType || '—'}</td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Усиливающие экраны
            </td>
            <td className="border border-black px-2 py-1">{eq.screens || '—'}</td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Эталон и чувствительность
            </td>
            <td className="border border-black px-2 py-1">
              {eq.iqBlock || '—'} · {eq.sensitivityLevel || '—'}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Схема и режим просвечивания
            </td>
            <td className="border border-black px-2 py-1" colSpan={3}>
              {eq.exposureParams || '—'}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse border border-black text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-black px-2 py-1 text-left">Участок / Снимок</th>
            <th className="border border-black px-2 py-1 text-left">Координата, ч</th>
            <th className="border border-black px-2 py-1 text-left">Шифр дефекта</th>
            <th className="border border-black px-2 py-1 text-left">Описание дефекта</th>
            <th className="border border-black px-2 py-1 text-left">Размеры, мм</th>
            <th className="border border-black px-2 py-1 text-left">Оценка</th>
          </tr>
        </thead>
        <tbody>
          {conclusion.defects.length === 0 ? (
            <tr>
              <td className="border border-black px-2 py-2 text-center" colSpan={6}>
                По результатам расшифровки радиографических снимков недопустимых дефектов не выявлено.
              </td>
            </tr>
          ) : (
            conclusion.defects.map((d) => (
              <tr key={d.id}>
                <td className="border border-black px-2 py-1 font-mono">{d.sectionCode || '—'}</td>
                <td className="border border-black px-2 py-1 font-mono">{d.clockPos || '—'}</td>
                <td className="border border-black px-2 py-1 font-mono font-semibold">{d.defectCode || '—'}</td>
                <td className="border border-black px-2 py-1">{d.defectName || '—'}</td>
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
