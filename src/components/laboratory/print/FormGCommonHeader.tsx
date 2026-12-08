import React from 'react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { formatDateDDMMYYYY } from '../../../utils/weldingLogic';
import { JointUnwrapSketchSvg } from '../sketch/JointUnwrapSketchEditor';
import { formatRuVerdictLower } from './printFormatHelpers';

export interface FormGEquipmentRow {
  content: React.ReactNode;
}

interface FormGHeaderProps {
  appendixCode: string; // напр. "Приложение Г.1"
  methodSubtitle: string; // напр. "визуальным и измерительным методом (ВИК, АВИК)"
  conclusion: LabDetailedConclusion;
  joint: WeldJoint;
  lineItem?: ProjectLineItem | null;
  profile: LabProfile;
  equipmentRows: FormGEquipmentRow[];
  showQualityLevelRow?: boolean;
  showPriorVikRow?: boolean;
}

export const FormGCommonHeader: React.FC<FormGHeaderProps> = ({
  appendixCode,
  methodSubtitle,
  conclusion,
  joint,
  lineItem,
  profile,
  equipmentRows,
  showQualityLevelRow = true,
  showPriorVikRow = true,
}) => {
  const ntdText =
    String(conclusion.methodParams?.ntdOverride ?? '').trim() ||
    profile.defaultNtd ||
    'СТО Газпром 15-1.3-004-2023 Изм. № 1';

  const routeName =
    String(conclusion.methodParams?.routeName ?? '').trim() ||
    lineItem?.lineName ||
    joint.objectName ||
    '';

  const pipelineSection =
    String(conclusion.methodParams?.pipelineSection ?? '').trim() ||
    joint.contour ||
    lineItem?.testContour ||
    '';

  const welderOrBrigade = joint.brigadeStamp
    ? `${joint.brigadeStamp}${joint.welderStamp ? `; ${joint.welderStamp}` : ''}`
    : joint.welderStamp || '-';

  const attestationText = [
    profile.attestationNumber || '',
    profile.attestationValidUntil
      ? `действ. до ${formatDateDDMMYYYY(profile.attestationValidUntil)}`
      : '',
  ]
    .filter(Boolean)
    .join(', ');

  const eqSpan = Math.max(1, equipmentRows.length);

  return (
    <div className="space-y-2 text-[9pt] leading-[1.2] text-black font-normal">
      {/* Верхний правый гриф стандарта */}
      <div className="text-right text-[9pt] leading-[1.15]">
        СТО Газпром 15-1.3-004-2023 Изм. № 1 {appendixCode}
      </div>

      {/* Двухблочная шапка бланка (как в ручных/машинных объектовых формах НТД) */}
      <div className="flex items-start justify-between gap-[3%]">
        {/* Левый блок */}
        <table className="w-[46%] border-collapse border border-black text-[9pt] leading-[1.2]">
          <tbody>
            <tr>
              <td className="border border-black px-1.5 py-[2px]" colSpan={2}>
                Наименование лаборатории НК: {profile.labName || ''}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]" colSpan={2}>
                Свидетельство об аттестации № {attestationText}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]" colSpan={2}>
                Нормативный документ: {ntdText}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]" colSpan={2}>
                Номер ОТК НК: {conclusion.otkCode || ''}
              </td>
            </tr>
            {equipmentRows.map((row, idx) => (
              <tr key={`eq-row-${idx}`}>
                {idx === 0 && (
                  <td
                    className="border border-black px-1.5 py-1 text-center align-middle w-[27%]"
                    rowSpan={eqSpan}
                  >
                    Средства контроля
                  </td>
                )}
                <td className="border border-black px-1.5 py-[3px] align-top">{row.content}</td>
              </tr>
            ))}
            {showPriorVikRow && conclusion.method !== 'ВИК' && (
              <tr>
                <td className="border border-black px-1.5 py-[2px]" colSpan={2}>
                  <div className="flex items-center justify-between gap-2">
                    <span>Заключение по ВИК № {conclusion.priorVikNumber || ''}</span>
                    <span className="whitespace-nowrap pr-2">
                      от{' '}
                      {conclusion.priorVikDate
                        ? formatDateDDMMYYYY(conclusion.priorVikDate)
                        : ''}
                    </span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Правый блок */}
        <table className="w-[51%] border-collapse border border-black text-[9pt] leading-[1.2]">
          <tbody>
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Наименование объекта: {joint.objectName || ''}
              </td>
            </tr>
            {showQualityLevelRow && (
              <tr>
                <td className="border border-black px-1.5 py-[2px]">
                  Уровень качества: {conclusion.qualityLevel || ''}
                </td>
              </tr>
            )}
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Объем контроля: {conclusion.controlVolumePct || 100}%
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Название трассы: {routeName}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Участок трубопровода, километраж: {pipelineSection}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Наименование организации подрядчика: {profile.contractorName || ''}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Наименование организации заказчика: {profile.customerName || ''}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-[2px]">
                Шифр бригады или клеймо сварщика: {welderOrBrigade}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Заголовок заключения */}
      <div className="text-center pt-[6px] pb-[2px] space-y-[1px]">
        <div className="text-[12pt] font-bold uppercase leading-[1.2]">
          ЗАКЛЮЧЕНИЕ № {conclusion.reportNumber || '______'}
        </div>
        <div className="text-[10.5pt] font-bold leading-[1.25]">
          от {formatDateDDMMYYYY(conclusion.reportDate) || '__________'}
        </div>
        <div className="text-[10.5pt] font-bold leading-[1.25]">
          по результатам контроля качества сварных соединений {methodSubtitle}
        </div>
      </div>

      <div className="text-center text-[11.5pt] font-bold uppercase leading-[1.2] pt-[4px] pb-[1px]">
        РЕЗУЛЬТАТЫ КОНТРОЛЯ
      </div>
    </div>
  );
};

interface FormGFooterProps {
  conclusion: LabDetailedConclusion;
  joint: WeldJoint;
}

export const FormGCommonFooter: React.FC<FormGFooterProps> = ({ conclusion, joint }) => {
  const safeSketch = conclusion.sketchData || {
    zeroMarkMode: '12h' as const,
    flowDirection: 'right' as const,
    perimeterMm: Math.max(100, Math.round(Math.PI * (joint.diameterMm || 159))),
    markers: [],
    photoDocIds: [],
  };
  const showUnwrapSketch =
    conclusion.result !== 'Годен' || (safeSketch.markers?.length || 0) > 0;

  const verdictLabel = [
    formatRuVerdictLower(conclusion.result),
    conclusion.isDno ? 'допуск по ДНО' : '',
  ]
    .filter(Boolean)
    .join(', ');

  const conductedDate = formatDateDDMMYYYY(conclusion.reportDate);
  const issuedDate = formatDateDDMMYYYY(conclusion.reportDate);

  const conductedQual = [
    conclusion.conductedByLevel ? `${conclusion.conductedByLevel} уровень` : '',
    conclusion.conductedByCert ? `№${conclusion.conductedByCert}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const issuedQual = [
    conclusion.issuedByLevel ? `${conclusion.issuedByLevel} уровень` : '',
    conclusion.issuedByCert ? `№${conclusion.issuedByCert}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-3 pt-2 text-[9.5pt] leading-[1.2] text-black font-normal">
      {/* Итоговая строка с подчёркиванием под ручной бланк */}
      <div className="flex items-start justify-between gap-6 pt-1">
        <div className="text-[10.5pt] pt-[1px] whitespace-nowrap">
          Заключение о качестве сварного соединения
        </div>
        <div className="flex-1 max-w-[84mm] text-center">
          <div className="border-b border-black px-2 pb-[1px] text-[10.5pt] min-h-[16px]">
            {verdictLabel}
          </div>
          <div className="text-[8pt] pt-[1px]">(годен, ремонт, вырезать)</div>
        </div>
      </div>

      {/* Блок подписей в ручном бланковом виде (линии с подписями под ними) */}
      <div className="space-y-3 pt-2 text-[9.5pt] leading-[1.15]">
        {[
          {
            role: 'Контроль провел',
            name: conclusion.conductedByName || '',
            qual: conductedQual,
            date: conductedDate,
          },
          {
            role: 'Заключение выдал',
            name: conclusion.issuedByName || '',
            qual: issuedQual,
            date: issuedDate,
          },
        ].map((sig) => (
          <div
            key={sig.role}
            className="grid grid-cols-[95pt_1.2fr_1.7fr_0.85fr_0.85fr] items-start gap-2.5"
          >
            <div className="pt-[2px] whitespace-nowrap">{sig.role}</div>

            <div className="min-w-0 text-center">
              <div className="border-b border-black px-1 pb-[1px] min-h-[16px] whitespace-nowrap overflow-hidden">
                {sig.name}
              </div>
              <div className="text-[7.5pt] pt-[1px]">(ФИО)</div>
            </div>

            <div className="min-w-0 text-center">
              <div className="border-b border-black px-1 pb-[1px] min-h-[16px] whitespace-nowrap overflow-hidden">
                {sig.qual}
              </div>
              <div className="text-[7.5pt] pt-[1px]">(уровень квалификации, № удостоверения)</div>
            </div>

            <div className="min-w-0 text-center">
              <div className="border-b border-black px-1 pb-[1px] min-h-[16px]" />
              <div className="text-[7.5pt] pt-[1px]">(подпись)</div>
            </div>

            <div className="min-w-0 text-center">
              <div className="border-b border-black px-1 pb-[1px] min-h-[16px] whitespace-nowrap">
                {sig.date}
              </div>
              <div className="text-[7.5pt] pt-[1px]">(дата)</div>
            </div>
          </div>
        ))}

        <div className="flex justify-end pt-4 pr-6">
          <div className="text-center text-[8.5pt]">Печать (штамп) лаборатории</div>
        </div>
      </div>

      {/* Детальная развёртка стыка по часам при ремонте/вырезке или наличии маркеров */}
      {showUnwrapSketch && (
        <div className="border border-black p-1.5 break-inside-avoid">
          <JointUnwrapSketchSvg
            sketchData={safeSketch}
            diameterMm={joint.diameterMm}
            jointNumber={joint.jointNumber}
            compact
          />
        </div>
      )}
    </div>
  );
};
