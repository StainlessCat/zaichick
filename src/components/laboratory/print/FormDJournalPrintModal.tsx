import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { LabProfile } from '../../../types/laboratory';
import type { JournalD2Row } from '../../../utils/laboratoryLogic';
import { formatDateDDMMYYYY } from '../../../utils/weldingLogic';

interface FormDJournalPrintModalProps {
  isOpen: boolean;
  rows: JournalD2Row[];
  profile: LabProfile;
  facilityName: string;
  rdCodeFilter: string;
  methodFilter: string;
  onClose: () => void;
}

export const FormDJournalPrintModal: React.FC<FormDJournalPrintModalProps> = ({
  isOpen,
  rows,
  profile,
  facilityName,
  rdCodeFilter,
  methodFilter,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('lab-printing-journal');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.classList.remove('lab-printing-journal');
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const year = new Date().getFullYear();

  const handlePrint = () => {
    document.body.classList.add('lab-printing-journal');
    window.print();
  };

  return createPortal(
    <div className="lab-journal-portal fixed inset-0 z-[80] flex flex-col bg-slate-900/75">
      <div className="lab-journal-toolbar flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-bold text-slate-900">
            Печать Журнала регистрации результатов контроля качества
          </div>
          <div className="text-xs text-slate-500">
            Приложения Д.1 и Д.2 · СТО Газпром 15-1.3-004-2023 · Альбомная ориентация А4
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 text-xs font-semibold text-white hover:bg-[#15276e] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Печать Д.1 и Д.2</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть печать журнала"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="lab-journal-scroll min-h-0 flex-1 overflow-y-auto p-6 space-y-6">
        <div className="lab-journal-print-root ntd-times-font mx-auto w-full max-w-[297mm] space-y-6">
          {/* Обложка Д.1 */}
          <div className="bg-white p-[14mm] shadow-md print:shadow-none min-h-[190mm] flex flex-col justify-between border border-slate-200 print:border-0 break-after-page">
            <div className="flex justify-between text-[11px] text-black">
              <div>
                <div className="font-bold uppercase">{profile.customerName || 'Заказчик'}</div>
                <div>{profile.contractorName || 'Подрядная организация'}</div>
              </div>
              <div className="text-right font-semibold">
                Приложение Д.1 · СТО Газпром 15-1.3-004-2023
              </div>
            </div>

            <div className="text-center space-y-4 my-10 text-black">
              <div className="text-xl font-bold uppercase tracking-wide">
                ЖУРНАЛ
              </div>
              <div className="text-base font-semibold max-w-2xl mx-auto">
                регистрации результатов контроля качества сварных соединений неразрушающими методами
              </div>
              <div className="text-sm pt-4">
                Объект строительства:{' '}
                <span className="font-bold underline">{facilityName || 'Все объекты'}</span>
              </div>
              <div className="text-xs">
                Лаборатория НК: <span className="font-semibold">{profile.labName}</span> · Свидетельство №{' '}
                <span className="font-mono font-semibold">{profile.attestationNumber || '—'}</span>
              </div>
              <div className="text-xs">
                Шифр РД:{' '}
                <span className="font-mono font-semibold">
                  {rdCodeFilter === 'ALL' ? 'Все шифры проекта' : rdCodeFilter}
                </span>{' '}
                · Метод контроля:{' '}
                <span className="font-mono font-semibold">
                  {methodFilter === 'ALL' ? 'ВИК, РК, УЗК, ПВК, МПК' : methodFilter}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 text-xs text-black pt-6 border-t border-black">
              <div>
                <div>Начат: «___» ____________ {year} г.</div>
                <div className="mt-2">Окончен: «___» ____________ {year} г.</div>
              </div>
              <div className="text-right">
                <div>Начальник ЛНК: {profile.labHead || '__________________'}</div>
                <div className="mt-4">Подпись _________________ М.П.</div>
              </div>
            </div>
          </div>

          {/* Таблица Д.2 (21 графа) */}
          <div className="bg-white p-[8mm] shadow-md print:shadow-none border border-slate-200 print:border-0 text-black">
            <div className="flex items-center justify-between text-[10px] mb-2">
              <div className="font-bold uppercase">
                Приложение Д.2 · Журнал регистрации результатов контроля качества сварных соединений
              </div>
              <div>Всего записей: {rows.length}</div>
            </div>

            <table className="w-full border-collapse border border-black text-[8pt] leading-[1.15]">
              <thead>
                <tr className="bg-white text-center font-normal">
                  <th className="border border-black px-1 py-1 font-normal">1. №</th>
                  <th className="border border-black px-1 py-1 font-normal">2. Объект и линия</th>
                  <th className="border border-black px-1 py-1 font-normal">3. Шифр РД</th>
                  <th className="border border-black px-1 py-1 font-normal">4. Стык</th>
                  <th className="border border-black px-1 py-1 font-normal">5. Дн×S, мм</th>
                  <th className="border border-black px-1 py-1 font-normal">6. Сварка</th>
                  <th className="border border-black px-1 py-1 font-normal">7. Клеймо</th>
                  <th className="border border-black px-1 py-1 font-normal">8. Дата сварки</th>
                  <th className="border border-black px-1 py-1 font-normal">9. Метод</th>
                  <th className="border border-black px-1 py-1 font-normal">10. Этап</th>
                  <th className="border border-black px-1 py-1 font-normal">11. № закл.</th>
                  <th className="border border-black px-1 py-1 font-normal">12. Дата закл.</th>
                  <th className="border border-black px-1 py-1 font-normal">13. ОТК</th>
                  <th className="border border-black px-1 py-1 font-normal">14. Ур.</th>
                  <th className="border border-black px-1 py-1 font-normal">15. Объём</th>
                  <th className="border border-black px-1 py-1 font-normal">16. Приборы и НО</th>
                  <th className="border border-black px-1 py-1 font-normal">17. Дефекты</th>
                  <th className="border border-black px-1 py-1 font-normal">18. Оценка</th>
                  <th className="border border-black px-1 py-1 font-normal">19. Контроль провёл</th>
                  <th className="border border-black px-1 py-1 font-normal">20. Заключение выдал</th>
                  <th className="border border-black px-1 py-1 font-normal">21. Примечание</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td className="border border-black px-2 py-4 text-center" colSpan={21}>
                      Записи по заданным фильтрам отсутствуют.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={`${r.seqNo}-${r.reportNumber}`}>
                      <td className="border border-black px-1 py-1 text-center">{r.seqNo}</td>
                      <td className="border border-black px-1 py-1">{r.objectAndLine}</td>
                      <td className="border border-black px-1 py-1">{r.rdCode}</td>
                      <td className="border border-black px-1 py-1 text-center">
                        {r.jointNumber}
                      </td>
                      <td className="border border-black px-1 py-1">{r.diameterWall}</td>
                      <td className="border border-black px-1 py-1">{r.weldingType}</td>
                      <td className="border border-black px-1 py-1">{r.welderStamp}</td>
                      <td className="border border-black px-1 py-1 text-center whitespace-nowrap">
                        {r.weldingDate !== '—' ? formatDateDDMMYYYY(r.weldingDate) : ''}
                      </td>
                      <td className="border border-black px-1 py-1 text-center">
                        {r.method}
                      </td>
                      <td className="border border-black px-1 py-1">{r.stageLabel}</td>
                      <td className="border border-black px-1 py-1">{r.reportNumber}</td>
                      <td className="border border-black px-1 py-1 text-center whitespace-nowrap">
                        {r.reportDate ? formatDateDDMMYYYY(r.reportDate) : ''}
                      </td>
                      <td className="border border-black px-1 py-1">{r.otkCode}</td>
                      <td className="border border-black px-1 py-1 text-center">
                        {r.qualityLevel}
                      </td>
                      <td className="border border-black px-1 py-1 text-center">
                        {r.controlVolumePct}
                      </td>
                      <td className="border border-black px-1 py-1">{r.equipmentAndBlocks}</td>
                      <td className="border border-black px-1 py-1">{r.defectsSummary}</td>
                      <td className="border border-black px-1 py-1">{r.result}</td>
                      <td className="border border-black px-1 py-1">{r.conductedBy}</td>
                      <td className="border border-black px-1 py-1">{r.issuedBy}</td>
                      <td className="border border-black px-1 py-1">
                        {r.hasSignedScan ? 'Скан прикреплён' : ''} {r.notes}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <style>{`
        .ntd-times-font,
        .ntd-times-font * {
          font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          font-variant-numeric: tabular-nums;
        }
        @media print {
          @page {
            size: A4 landscape;
            margin: 0;
          }
          html,
          body.lab-printing-journal {
            margin: 0 !important;
            padding: 0 !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          body.lab-printing-journal > *:not(.lab-journal-portal) {
            display: none !important;
          }
          .lab-journal-portal {
            position: static !important;
            inset: auto !important;
            display: block !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .lab-journal-portal .lab-journal-toolbar {
            display: none !important;
          }
          .lab-journal-portal .lab-journal-scroll {
            display: block !important;
            overflow: visible !important;
            padding: 8mm !important;
            margin: 0 !important;
          }
          .lab-journal-print-root {
            position: static !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          .lab-journal-print-root * {
            font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          }
        }
      `}</style>
    </div>,
    document.body
  );
};
