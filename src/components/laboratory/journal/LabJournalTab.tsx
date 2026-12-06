import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  Search,
  Upload,
} from 'lucide-react';
import type {
  LabDetailedConclusion,
  LabDocumentMeta,
  LabProfile,
} from '../../../types/laboratory';
import type {
  LabConclusionMethodKey,
  ProjectLineItem,
  WeldJoint,
} from '../../../types/welding';
import { buildJournalD2Rows, CANONICAL_LAB_METHODS } from '../../../utils/laboratoryLogic';
import { buildXlsxBinary } from '../../../utils/xlsxBuilder';
import { triggerBlobDownload } from '../../../utils/excel/commonExcel';
import { formatDateDDMMYY } from '../../../utils/weldingLogic';
import type { UploadLabDocParams } from '../hooks/useLabDocumentsState';
import { FormDJournalPrintModal } from '../print/FormDJournalPrintModal';

interface LabJournalTabProps {
  facilityId: string;
  facilityName: string;
  conclusions: LabDetailedConclusion[];
  joints: WeldJoint[];
  lineList: ProjectLineItem[];
  profile: LabProfile;
  selectedRdCode: string;
  libraryDocs: LabDocumentMeta[];
  canEdit: boolean;
  onOpenConclusion: (jointId: string, method: LabConclusionMethodKey) => void;
  onPrintFormG?: (conclusion: LabDetailedConclusion, joint: WeldJoint) => void;
  onUploadDoc: (params: UploadLabDocParams) => Promise<LabDocumentMeta>;
  onPreviewDoc: (doc: LabDocumentMeta) => void;
}

export const LabJournalTab: React.FC<LabJournalTabProps> = ({
  facilityId,
  facilityName,
  conclusions,
  joints,
  lineList,
  profile,
  selectedRdCode,
  libraryDocs,
  canEdit,
  onOpenConclusion,
  onPrintFormG,
  onUploadDoc,
  onPreviewDoc,
}) => {
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [uploadingJournal, setUploadingJournal] = useState(false);
  const journalScanInputRef = useRef<HTMLInputElement | null>(null);

  const allRows = useMemo(
    () =>
      buildJournalD2Rows({
        conclusions,
        joints,
        lineList,
        rdCodeFilter: selectedRdCode,
        methodFilter,
      }),
    [conclusions, joints, lineList, methodFilter, selectedRdCode]
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter(
      (r) =>
        r.jointNumber.toLowerCase().includes(q) ||
        r.reportNumber.toLowerCase().includes(q) ||
        r.objectAndLine.toLowerCase().includes(q) ||
        r.welderStamp.toLowerCase().includes(q) ||
        r.conductedBy.toLowerCase().includes(q)
    );
  }, [allRows, query]);

  const journalScans = useMemo(
    () => libraryDocs.filter((d) => d.docType === 'JOURNAL_SCAN'),
    [libraryDocs]
  );

  const handleExportD2Excel = () => {
    const headers = [
      '1. № п/п',
      '2. Объект и линия',
      '3. Шифр РД',
      '4. № стыка',
      '5. Дн×S, мм',
      '6. Вид сварки',
      '7. Клеймо',
      '8. Дата сварки',
      '9. Метод НК',
      '10. Этап',
      '11. № заключения',
      '12. Дата заключения',
      '13. Шифр ОТК',
      '14. Уровень',
      '15. Объём, %',
      '16. Приборы и НО',
      '17. Дефекты',
      '18. Оценка',
      '19. Контроль провёл',
      '20. Заключение выдал',
      '21. Примечание',
    ];
    const dataRows = rows.map((r) => [
      r.seqNo,
      r.objectAndLine,
      r.rdCode,
      r.jointNumber,
      r.diameterWall,
      r.weldingType,
      r.welderStamp,
      r.weldingDate !== '—' ? formatDateDDMMYY(r.weldingDate) : '—',
      r.method,
      r.stageLabel,
      r.reportNumber,
      r.reportDate ? formatDateDDMMYY(r.reportDate) : '—',
      r.otkCode,
      r.qualityLevel,
      r.controlVolumePct,
      r.equipmentAndBlocks,
      r.defectsSummary,
      r.result,
      r.conductedBy,
      r.issuedBy,
      r.hasSignedScan ? `Скан прикреплён. ${r.notes}` : r.notes,
    ]);

    const bytes = buildXlsxBinary([
      {
        name: 'Журнал Д.2',
        headers,
        rows: dataRows,
        columnWidths: [
          8, 28, 16, 10, 12, 12, 10, 12, 9, 14, 18, 12, 14, 8, 10, 26, 28, 14, 22, 22, 20,
        ],
      },
    ]);
    const stamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerBlobDownload(blob, `ZAYCHICK_Zhurnal_D2_${stamp}.xlsx`);
  };

  const handleUploadJournalScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploadingJournal(true);
    try {
      await onUploadDoc({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType: 'JOURNAL_SCAN',
        docDate: new Date().toISOString().slice(0, 10),
        method: methodFilter !== 'ALL' ? methodFilter : undefined,
        rdCode: selectedRdCode !== 'ALL' ? selectedRdCode : undefined,
        title: `Скан подписанного журнала Д.2${
          methodFilter !== 'ALL' ? ` · ${methodFilter}` : ''
        }`,
      });
    } finally {
      setUploadingJournal(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="ALL">Все методы НК</option>
            {CANONICAL_LAB_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <div className="relative min-w-[230px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Стык, № заключения, клеймо, ФИО..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <input
                ref={journalScanInputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleUploadJournalScan(e)}
              />
              <button
                type="button"
                disabled={uploadingJournal}
                onClick={() => journalScanInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {uploadingJournal ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#1e3799]" />
                )}
                <span>Загрузить скан Д.2</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportD2Excel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Выгрузить Д.2 в Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPrintOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Печать Д.1 и Д.2</span>
          </button>
        </div>
      </div>

      {journalScans.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">Сканы подписанных журналов Д.2:</span>
          {journalScans.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => onPreviewDoc(doc)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-[#1e3799] font-medium hover:bg-blue-100 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{doc.title || doc.originalFilename}</span>
            </button>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Детализированных заключений для формирования Журнала Д.2 пока нет. Откройте карточку любого стыка во вкладке «Заключения ЛНК» и сохраните заключение.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                  <th className="py-2.5 px-3">№</th>
                  <th className="py-2.5 px-3">Стык</th>
                  <th className="py-2.5 px-3">Линия / РД</th>
                  <th className="py-2.5 px-3">Метод</th>
                  <th className="py-2.5 px-3">№ и дата закл.</th>
                  <th className="py-2.5 px-3">ОТК / Ур.</th>
                  <th className="py-2.5 px-3">Приборы и НО</th>
                  <th className="py-2.5 px-3">Дефекты</th>
                  <th className="py-2.5 px-3">Оценка</th>
                  <th className="py-2.5 px-3">Специалисты</th>
                  <th className="py-2.5 px-3 text-right">Документ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((r) => {
                  const conc = conclusions.find((c) => c.id === r.conclusionId);
                  return (
                    <tr
                      key={`${r.seqNo}-${r.reportNumber}`}
                      onClick={() => conc && onOpenConclusion(conc.jointId, conc.method)}
                      className="hover:bg-slate-50/70 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono text-slate-500">{r.seqNo}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        {r.jointNumber}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{r.objectAndLine}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {r.rdCode} · {r.diameterWall} · {r.welderStamp}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#1e3799]">
                        {r.method}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        <div className="font-semibold text-slate-800">{r.reportNumber}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.reportDate ? formatDateDDMMYY(r.reportDate) : '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {r.otkCode} · {r.qualityLevel}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600 max-w-[180px] truncate">
                        {r.equipmentAndBlocks}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-700 max-w-[200px] truncate">
                        {r.defectsSummary}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{r.result}</td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-600">
                        <div>Провёл: {r.conductedBy}</div>
                        <div>Выдал: {r.issuedBy}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {conc && onPrintFormG && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const joint = joints.find((j) => j.id === conc.jointId);
                                if (joint) onPrintFormG(conc, joint);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>Печать Г</span>
                            </button>
                          )}
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                              r.hasSignedScan
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {r.hasSignedScan ? 'Скан есть' : 'Нет скана'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <FormDJournalPrintModal
        isOpen={isPrintOpen}
        rows={rows}
        profile={profile}
        facilityName={facilityName}
        rdCodeFilter={selectedRdCode}
        methodFilter={methodFilter}
        onClose={() => setIsPrintOpen(false)}
      />
    </div>
  );
};
