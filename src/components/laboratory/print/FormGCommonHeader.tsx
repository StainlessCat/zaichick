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
    '-';

  const pipelineSection =
    String(conclusion.methodParams?.pipelineSection ?? '').trim() ||
    joint.contour ||
    lineItem?.testContour ||
    '-';

  const welderOrBrigade = joint.brigadeStamp
    ? `${joint.brigadeStamp}${joint.welderStamp ? `; ${joint.welderStamp}` : ''}`
    : joint.welderStamp || '-';

  const attestationText = [
    profile.attestationNumber || '—',
    profile.attestationValidUntil
      ? `действ. до ${formatDateDDMMYYYY(profile.attestationValidUntil)}`
      : '',
  ]
    .filter(Boolean)
    .join(', ');

  const eqSpan = Math.max(1, equipmentRows.length);

  return (
    <div className="space-y-2.5 text-[9.5px] leading-[1.28] text-black font-serif">
      {/* Верхний правый гриф стандарта */}
      <div className="text-right text-[8.5px]">
        СТО Газпром 15-1.3-004-2023 Изм. № 1 {appendixCode}
      </div>

      {/* Двухблочная шапка бланка (как на объектовых заключениях) */}
      <div className="flex items-start justify-between gap-4">
        {/* Левый блок: ЛНК, аттестация, НД, ОТК, Средства контроля, ВИК */}
        <table className="w-[46%] border-collapse border border-black text-[9px] leading-[1.25]">
          <tbody>
            <tr>
              <td className="border border-black px-1.5 py-0.5" colSpan={2}>
                <span className="font-bold">Наименование лаборатории НК:</span>{' '}
                {profile.labName || '—'}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5" colSpan={2}>
                <span className="font-bold">Свидетельство об аттестации №</span> {attestationText}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5" colSpan={2}>
                <span className="font-bold">Нормативный документ:</span> {ntdText}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5" colSpan={2}>
                <span className="font-bold">Номер ОТК НК:</span> {conclusion.otkCode || '—'}
              </td>
            </tr>
            {equipmentRows.map((row, idx) => (
              <tr key={`eq-row-${idx}`}>
                {idx === 0 && (
                  <td
                    className="border border-black px-1.5 py-1 text-center align-middle font-bold w-[27%]"
                    rowSpan={eqSpan}
                  >
                    Средства контроля
                  </td>
                )}
                <td className="border border-black px-1.5 py-1 align-top">{row.content}</td>
              </tr>
            ))}
            {showPriorVikRow && conclusion.method !== 'ВИК' && (
              <tr>
                <td className="border border-black px-1.5 py-0.5" colSpan={2}>
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      <span className="font-bold">Заключение по ВИК №</span>{' '}
                      <span>{conclusion.priorVikNumber || ''}</span>
                    </span>
                    <span className="whitespace-nowrap">
                      <span className="font-bold">от</span>{' '}
                      <span>
                        {conclusion.priorVikDate ? formatDateDDMMYYYY(conclusion.priorVikDate) : ''}
                      </span>
                    </span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Правый блок: Объект, уровень качества, объём, трасса, участок, подрядчик, заказчик, сварщик */}
        <table className="w-[50%] border-collapse border border-black text-[9px] leading-[1.25]">
          <tbody>
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Наименование объекта:</span> {joint.objectName || '—'}
              </td>
            </tr>
            {showQualityLevelRow && (
              <tr>
                <td className="border border-black px-1.5 py-0.5">
                  <span className="font-bold">Уровень качества:</span>{' '}
                  {conclusion.qualityLevel || 'A'}
                </td>
              </tr>
            )}
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Объем контроля:</span>{' '}
                {conclusion.controlVolumePct || 100}%
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Название трассы:</span> {routeName}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Участок трубопровода, километраж:</span>{' '}
                {pipelineSection}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Наименование организации подрядчика:</span>{' '}
                {profile.contractorName || '—'}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Наименование организации заказчика:</span>{' '}
                {profile.customerName || '—'}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-0.5">
                <span className="font-bold">Шифр бригады или клеймо сварщика:</span>{' '}
                {welderOrBrigade}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Заголовок заключения */}
      <div className="text-center pt-2 pb-0.5 space-y-0.5">
        <div className="text-[12.5px] font-bold uppercase tracking-wide">
          ЗАКЛЮЧЕНИЕ № {conclusion.reportNumber || 'б/н'}
        </div>
        <div className="text-[10px] font-bold">
          от {formatDateDDMMYYYY(conclusion.reportDate) || '—'}
        </div>
        <div className="text-[10px] font-bold">
          по результатам контроля качества сварных соединений {methodSubtitle}
        </div>
      </div>

      <div className="text-center text-[11px] font-bold uppercase tracking-wide pt-0.5">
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
  const showUnwrapSketch =
    conclusion.result !== 'Годен' || (conclusion.sketchData?.markers?.length || 0) > 0;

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
    conclusion.conductedByCert ? `№ ${conclusion.conductedByCert}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const issuedQual = [
    conclusion.issuedByLevel ? `${conclusion.issuedByLevel} уровень` : '',
    conclusion.issuedByCert ? `№ ${conclusion.issuedByCert}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-3 pt-2 text-[9.5px] leading-snug text-black font-serif">
      {/* Итоговая строка с подчёркиванием как в оригинале */}
      <div className="flex items-start justify-between gap-6 pt-1">
        <div className="pt-0.5 whitespace-nowrap">Заключение о качестве сварного соединения</div>
        <div className="flex-1 max-w-[300px] text-center">
          <div className="border-b border-black px-2 pb-0.5 font-semibold">{verdictLabel}</div>
          <div className="text-[8.5px] pt-0.5">(годен, ремонт, вырезать)</div>
        </div>
      </div>

      {/* Детальная развёртка стыка по часам при ремонте/вырезке или наличии маркеров */}
      {showUnwrapSketch && (
        <div className="border border-black p-1.5">
          <JointUnwrapSketchSvg
            sketchData={conclusion.sketchData}
            diameterMm={joint.diameterMm}
            jointNumber={joint.jointNumber}
            compact
          />
        </div>
      )}

      {/* Таблица подписей + окно печати (штампа) лаборатории */}
      <table className="w-full border-collapse text-[9px]">
        <tbody>
          <tr>
            <td className="border border-black px-1.5 py-1.5 w-[15%]">Контроль провел</td>
            <td className="border border-black px-1.5 py-1.5 w-[21%]">
              ФИО {conclusion.conductedByName || '________________'}
            </td>
            <td className="border border-black px-1.5 py-1.5 w-[35%]">
              Уровень квалификации, удостоверение {conductedQual || '________________'}
            </td>
            <td className="border border-black px-1.5 py-1.5 w-[16%] align-bottom">
              <span className="text-[8.5px]">Подпись</span>
            </td>
            <td className="border border-black px-1.5 py-1.5 w-[13%] align-bottom whitespace-nowrap">
              <span className="text-[8.5px]">Дата</span> {conductedDate}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-1.5 py-1.5">Заключение выдал</td>
            <td className="border border-black px-1.5 py-1.5">
              ФИО {conclusion.issuedByName || '________________'}
            </td>
            <td className="border border-black px-1.5 py-1.5">
              Уровень квалификации, удостоверение {issuedQual || '________________'}
            </td>
            <td className="border border-black px-1.5 py-1.5 align-bottom">
              <span className="text-[8.5px]">Подпись</span>
            </td>
            <td className="border border-black px-1.5 py-1.5 align-bottom whitespace-nowrap">
              <span className="text-[8.5px]">Дата</span> {issuedDate}
            </td>
          </tr>
          <tr>
            <td colSpan={3} className="border-0 p-0" />
            <td
              colSpan={2}
              className="border border-black h-[22mm] align-bottom text-center pb-1 text-[8.5px]"
            >
              Печать (штамп) лаборатории
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
