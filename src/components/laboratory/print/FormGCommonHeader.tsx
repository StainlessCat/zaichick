import React from 'react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { buildJointLabMarking } from '../../../utils/labMarking';
import { formatDateDDMMYY } from '../../../utils/weldingLogic';

interface FormGHeaderProps {
  appendixTitle: string;
  formHeading: string;
  conclusion: LabDetailedConclusion;
  joint: WeldJoint;
  lineItem?: ProjectLineItem | null;
  profile: LabProfile;
}

export const FormGCommonHeader: React.FC<FormGHeaderProps> = ({
  appendixTitle,
  formHeading,
  conclusion,
  joint,
  lineItem,
  profile,
}) => {
  const { marking } = buildJointLabMarking(joint);
  const stageText =
    conclusion.stage === 'repair'
      ? `После ремонта № ${Math.max(1, conclusion.repairSeq || 1)}`
      : conclusion.stage === 'duplicate'
      ? 'Дублирующий'
      : 'Первичный';

  return (
    <div className="space-y-2.5 text-[10px] leading-snug text-black">
      <div className="flex items-start justify-between gap-4 border-b border-black pb-2">
        <div className="space-y-0.5 max-w-[68%]">
          <div className="font-bold uppercase tracking-wide">{profile.labName}</div>
          <div>
            Свидетельство об аттестации ЛНК: <span className="font-semibold">{profile.attestationNumber || '—'}</span>
            {profile.attestationValidUntil
              ? ` · до ${formatDateDDMMYY(profile.attestationValidUntil)}`
              : ''}
          </div>
          <div>
            Заказчик: <span className="font-semibold">{profile.customerName || '—'}</span> · Подрядчик:{' '}
            <span className="font-semibold">{profile.contractorName || '—'}</span>
          </div>
          <div>
            Объект строительства: <span className="font-semibold">{joint.objectName || '—'}</span> · Шифр РД:{' '}
            <span className="font-mono font-semibold">{joint.rdCode || '—'}</span>
          </div>
        </div>
        <div className="text-right shrink-0 space-y-0.5">
          <div className="font-bold">{appendixTitle}</div>
          <div>СТО Газпром 15-1.3-004-2023</div>
          <div className="text-[11px] font-bold mt-1">
            Заключение № <span className="font-mono">{conclusion.reportNumber || 'б/н'}</span> от{' '}
            <span className="font-mono">{formatDateDDMMYY(conclusion.reportDate)}</span>
          </div>
        </div>
      </div>

      <div className="text-center font-bold text-[12px] uppercase py-0.5">{formHeading}</div>

      <table className="w-full border-collapse border border-black text-[10px]">
        <tbody>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[22%]">
              Номер стыка и маркировка
            </td>
            <td className="border border-black px-2 py-1 font-mono font-bold w-[28%]">
              № {joint.jointNumber} · {marking}
            </td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100 w-[20%]">
              Линия / Участок
            </td>
            <td className="border border-black px-2 py-1 w-[30%]">
              {joint.lineNumber}
              {lineItem?.lineName ? ` · ${lineItem.lineName}` : ''}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Типоразмер Дн×S, мм
            </td>
            <td className="border border-black px-2 py-1 font-mono">
              {joint.diameterMm} × {joint.wallThickness} мм · Периметр ~{Math.round(Math.PI * joint.diameterMm)} мм
            </td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Свариваемые элементы
            </td>
            <td className="border border-black px-2 py-1">
              {joint.elem1Name || 'Труба'} {joint.elem1Material ? `· ${joint.elem1Material}` : ''} /{' '}
              {joint.elem2Name || 'Труба'} {joint.elem2Material ? `· ${joint.elem2Material}` : ''}
            </td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              Вид сварки, клеймо и дата
            </td>
            <td className="border border-black px-2 py-1">
              {joint.weldingType || '—'} · Клеймо{' '}
              <span className="font-mono font-semibold">{joint.welderStamp || '—'}</span> ·{' '}
              {formatDateDDMMYY(joint.weldingDate)}
            </td>
            <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
              НД, ОТК, уровень, объём
            </td>
            <td className="border border-black px-2 py-1">
              {profile.defaultNtd} · ОТК {conclusion.otkCode || '—'} · Уровень {conclusion.qualityLevel} ·{' '}
              {conclusion.controlVolumePct}% · {stageText}
            </td>
          </tr>
          {conclusion.method !== 'ВИК' && (
            <tr>
              <td className="border border-black px-2 py-1 font-semibold bg-slate-100">
                Предшествующий ВИК
              </td>
              <td className="border border-black px-2 py-1 font-mono" colSpan={3}>
                {conclusion.priorVikNumber
                  ? `Заключение ВИК № ${conclusion.priorVikNumber} от ${formatDateDDMMYY(
                      conclusion.priorVikDate || ''
                    )} — Годен`
                  : 'Сведения о ВИК подтверждены в журнале'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

interface FormGFooterProps {
  conclusion: LabDetailedConclusion;
  profile: LabProfile;
}

export const FormGCommonFooter: React.FC<FormGFooterProps> = ({ conclusion, profile }) => {
  return (
    <div className="space-y-3 pt-2 text-[10px] text-black">
      <div className="border border-black px-3 py-2 flex items-center justify-between gap-4 bg-slate-50">
        <div>
          <span className="font-bold uppercase">Итоговое заключение по качеству сварного соединения:</span>
          {conclusion.notes ? <div className="mt-0.5 text-[9.5px]">Примечание: {conclusion.notes}</div> : null}
        </div>
        <div className="font-bold text-[12px] uppercase border border-black px-3 py-1 bg-white">
          {conclusion.result}
          {conclusion.isDno ? ' · ДНО' : ''}
        </div>
      </div>

      <table className="w-full border-collapse text-[10px]">
        <tbody>
          <tr>
            <td className="w-1/2 pr-4 align-bottom py-2">
              <div className="font-semibold">Контроль провёл</div>
              <div className="mt-1">
                {conclusion.conductedByName || '________________'}{' '}
                {conclusion.conductedByLevel ? `· ${conclusion.conductedByLevel} ур.` : ''}{' '}
                {conclusion.conductedByCert ? `· уд. № ${conclusion.conductedByCert}` : ''}
              </div>
              <div className="border-b border-black mt-4" />
              <div className="text-[9px] text-slate-600 text-center">подпись, дата</div>
            </td>
            <td className="w-1/2 pl-4 align-bottom py-2">
              <div className="font-semibold">Заключение выдал</div>
              <div className="mt-1">
                {conclusion.issuedByName || '________________'}{' '}
                {conclusion.issuedByLevel ? `· ${conclusion.issuedByLevel} ур.` : ''}{' '}
                {conclusion.issuedByCert ? `· уд. № ${conclusion.issuedByCert}` : ''}
              </div>
              <div className="border-b border-black mt-4" />
              <div className="text-[9px] text-slate-600 text-center">подпись, М.П. {profile.labHead ? `· Нач. ЛНК ${profile.labHead}` : ''}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
