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

export const FormG3UzkSheet: React.FC<SheetProps> = ({ conclusion, joint, lineItem, profile }) => {
  const showSketch =
    conclusion.result !== 'Годен' || conclusion.sketchData.markers.length > 0;
  const eq = conclusion.equipmentSnapshot;

  return (
    <div className="lab-print-sheet bg-white mx-auto w-full max-w-[210mm] min-h-[297mm] p-[12mm] shadow-md print:shadow-none space-y-3 text-black">
      <FormGCommonHeader
        appendixTitle="Приложение Г.3"
        formHeading="Заключение по результатам ультразвукового контроля сварного соединения"
        conclusion={conclusion}
        joint={joint}
        lineItem={lineItem}
        profile={profile}
      />

      <table className="w-full border-collapse border border-black text-[10px]">
        <tbody>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[25%]">
              Дефектоскоп УЗК
            </td>
            <td className="border border-black px-2 py-1 w-[25%]">
              {eq.deviceName || '—'}
              {eq.deviceSerial ? ` · № ${eq.deviceSerial}` : ''}
            </td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[25%]">
              Преобразователь ПЭП
            </td>
            <td className="border border-black px-2 py-1 w-[25%]">{eq.probeSpec || '—'}</td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Настроечный образец НО / СО
            </td>
            <td className="border border-black px-2 py-1">{eq.calibrationBlock || '—'}</td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Эквивалентная площадь / дБ
            </td>
            <td className="border border-black px-2 py-1 font-mono">{eq.sensitivityLevel || '—'}</td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Контактная среда и температура
            </td>
            <td className="border border-black px-2 py-1" colSpan={3}>
              {eq.couplingAgent || '—'} · Температура поверхности: {eq.surfaceTempC || '—'}
            </td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse border border-black text-[10px]">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-black px-2 py-1 text-left">Положение, ч</th>
            <th className="border border-black px-2 py-1 text-left">Шифр / Описание</th>
            <th className="border border-black px-2 py-1 text-left">Протяжённость, мм</th>
            <th className="border border-black px-2 py-1 text-left">Глубина / Амплитуда</th>
            <th className="border border-black px-2 py-1 text-left">Оценка</th>
          </tr>
        </thead>
        <tbody>
          {conclusion.defects.length === 0 ? (
            <tr>
              <td className="border border-black px-2 py-2 text-center" colSpan={5}>
                Внутренних несплошностей с амплитудой выше контрольного уровня не обнаружено.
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
                <td className="border border-black px-2 py-1 font-mono">{d.amplitudeOrDepth || '—'}</td>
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
