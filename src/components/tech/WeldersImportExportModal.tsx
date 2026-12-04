import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { WelderProfile } from '../../types/welding';
import {
  parseCsvTextToRows,
  parseSpreadsheetWorkbook,
} from '../../utils/excel/commonExcel';
import {
  downloadWeldersImportTemplateXlsx,
  exportWeldersToJson,
  exportWeldersToXlsx,
  mergeImportedWelder,
  parseWeldersImportJson,
  parseWeldersImportRows,
  parseWeldersImportWorkbook,
  WelderImportParseResult,
} from '../../utils/welderImportExport';

export interface WeldersImportExportModalProps {
  isOpen: boolean;
  welders: WelderProfile[];
  canEdit: boolean;
  contextMode?: 'welders' | 'admission_sheets';
  onSaveWelder: (
    welder: WelderProfile
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onClose: () => void;
}

type ImportMode = 'upsert' | 'skip_existing';

const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 МБ

export const WeldersImportExportModal: React.FC<WeldersImportExportModalProps> = ({
  isOpen,
  welders,
  canEdit,
  contextMode = 'welders',
  onSaveWelder,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<WelderImportParseResult | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('upsert');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [importReport, setImportReport] = useState<{
    saved: number;
    skipped: number;
    failed: string[];
  } | null>(null);

  const existingByStamp = useMemo(() => {
    const map = new Map<string, WelderProfile>();
    for (const w of welders) {
      map.set(w.stamp.trim().toLowerCase(), w);
    }
    return map;
  }, [welders]);

  const previewRows = useMemo(() => {
    if (!parseResult) return [];
    return parseResult.welders.map((imported) => {
      const existing = existingByStamp.get(imported.stamp.trim().toLowerCase());
      const action: 'create' | 'update' | 'skip' = !existing
        ? 'create'
        : importMode === 'upsert'
          ? 'update'
          : 'skip';
      return { imported, existing, action };
    });
  }, [parseResult, existingByStamp, importMode]);

  const summary = useMemo(() => {
    let create = 0;
    let update = 0;
    let skip = 0;
    let certsCount = 0;
    let sheetsCount = 0;
    for (const row of previewRows) {
      if (row.action === 'create') create += 1;
      else if (row.action === 'update') update += 1;
      else skip += 1;
      certsCount += row.imported.naksCerts?.length || 0;
      sheetsCount += row.imported.admissionSheets?.length || 0;
    }
    return { create, update, skip, actionable: create + update, certsCount, sheetsCount };
  }, [previewRows]);

  if (!isOpen) return null;

  const resetImportState = () => {
    setSelectedFileName('');
    setParseResult(null);
    setImportReport(null);
    setImportProgress(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (isImporting || isParsing) return;
    resetImportState();
    onClose();
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setImportReport(null);
    setParseResult(null);
    setSelectedFileName(file.name);

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setParseResult({
        welders: [],
        errors: ['Размер файла превышает допустимый предел 10 МБ.'],
        warnings: [],
      });
      return;
    }

    const lower = file.name.toLowerCase();
    setIsParsing(true);
    try {
      if (lower.endsWith('.json')) {
        const text = await file.text();
        setParseResult(parseWeldersImportJson(text));
      } else if (lower.endsWith('.csv')) {
        const text = await file.text();
        const rows = parseCsvTextToRows(text);
        setParseResult(parseWeldersImportRows(rows));
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const workbook = await parseSpreadsheetWorkbook(file);
        setParseResult(parseWeldersImportWorkbook(workbook, welders));
      } else {
        setParseResult({
          welders: [],
          errors: ['Поддерживаются файлы форматов Excel, CSV и JSON.'],
          warnings: [],
        });
      }
    } catch (err) {
      setParseResult({
        welders: [],
        errors: [
          err instanceof Error
            ? err.message
            : 'Не удалось прочитать файл для импорта.',
        ],
        warnings: [],
      });
    } finally {
      setIsParsing(false);
    }
  };

  const handleRunImport = async () => {
    if (isImporting || summary.actionable === 0) return;

    const toProcess = previewRows.filter((r) => r.action !== 'skip');
    setIsImporting(true);
    setImportReport(null);
    setImportProgress({ done: 0, total: toProcess.length });

    let saved = 0;
    const failed: string[] = [];

    for (let i = 0; i < toProcess.length; i++) {
      const { imported, existing } = toProcess[i];
      const payload = mergeImportedWelder(existing, imported);
      try {
        const res = await onSaveWelder(payload);
        if (res && res.ok === false) {
          failed.push(`${imported.stamp}: ${res.error || 'ошибка сохранения'}`);
        } else {
          saved += 1;
        }
      } catch (err) {
        failed.push(
          `${imported.stamp}: ${err instanceof Error ? err.message : 'ошибка сохранения'}`
        );
      }
      setImportProgress({ done: i + 1, total: toProcess.length });
    }

    setIsImporting(false);
    setImportReport({
      saved,
      skipped: summary.skip,
      failed,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Импорт и экспорт данных о сварщиках"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={handleClose}
      />
      <div className="relative z-10 w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col zaychick-drawer-panel">
        <div className="flex items-center justify-between px-6 py-4 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-sky-300" />
            <div>
              <h2 className="text-sm font-bold">
                {contextMode === 'admission_sheets'
                  ? 'Импорт и экспорт допускных листов КСС и данных НАКС'
                  : 'Импорт и экспорт данных о сварщиках, НАКС и допускных листах'}
              </h2>
              <p className="text-[11px] text-sky-200">
                В справочнике сейчас: {welders.length} записей
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isImporting || isParsing}
            className="p-1 rounded text-sky-100 hover:text-white cursor-pointer"
            aria-label="Закрыть окно"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Секция 1: Экспорт */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <ArrowUpFromLine className="w-4 h-4 text-[#1e3799]" />
              <h3 className="text-xs font-bold text-slate-900">Выгрузка справочника</h3>
            </div>
            <p className="text-[11px] text-slate-600">
              Книга Excel включает три листа: сварщики, удостоверения НАКС с разбивкой по колонкам области и допускные листы КСС. Выгрузка в JSON сохраняет все вложенные допуски, протоколы и допускные листы.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={welders.length === 0}
                onClick={() => exportWeldersToXlsx(welders)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e3799] text-white font-semibold hover:bg-[#15276e] disabled:opacity-50 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Выгрузить в Excel</span>
              </button>
              <button
                type="button"
                disabled={welders.length === 0}
                onClick={() => exportWeldersToJson(welders)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-300 bg-sky-50 text-[#1e3799] font-semibold hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
              >
                <FileJson className="w-4 h-4" />
                <span>Выгрузить в JSON</span>
              </button>
              <button
                type="button"
                onClick={downloadWeldersImportTemplateXlsx}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span>Скачать шаблон Excel</span>
              </button>
            </div>
          </div>

          {/* Секция 2: Импорт */}
          {canEdit && (
            <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ArrowDownToLine className="w-4 h-4 text-[#1e3799]" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Загрузка сварщиков из файла
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="welder-import-mode"
                      checked={importMode === 'upsert'}
                      onChange={() => setImportMode('upsert')}
                      className="text-[#1e3799] focus:ring-[#1e3799]"
                    />
                    <span>Обновлять существующих по клейму</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="welder-import-mode"
                      checked={importMode === 'skip_existing'}
                      onChange={() => setImportMode('skip_existing')}
                      className="text-[#1e3799] focus:ring-[#1e3799]"
                    />
                    <span>Добавлять только новых</span>
                  </label>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Поддерживаются многолистовые книги Excel с удостоверениями НАКС и допускными листами КСС, отдельные таблицы допускных листов, плоские таблицы CSV и файлы JSON. Существующие сканы и допускные листы при дозагрузке сохраняются.
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.json"
                  onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isParsing || isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-300 bg-sky-50 text-[#1e3799] font-semibold hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
                >
                  {isParsing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{isParsing ? 'Чтение файла...' : 'Выбрать файл'}</span>
                </button>
                {selectedFileName && (
                  <span className="text-[11px] font-mono text-slate-700 bg-slate-100 px-2.5 py-1 rounded border border-slate-200">
                    {selectedFileName}
                  </span>
                )}
                {selectedFileName && !isImporting && (
                  <button
                    type="button"
                    onClick={resetImportState}
                    className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>

              {/* Ошибки и предупреждения разбора */}
              {parseResult && parseResult.errors.length > 0 && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Ошибки разбора файла:</span>
                  </div>
                  <ul className="list-disc pl-5 text-[11px] space-y-0.5 max-h-28 overflow-y-auto">
                    {parseResult.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {parseResult && parseResult.warnings.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                  <div className="font-bold text-[11px]">Предупреждения:</div>
                  <ul className="list-disc pl-5 text-[11px] space-y-0.5 max-h-24 overflow-y-auto">
                    {parseResult.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Предпросмотр импортируемых сварщиков */}
              {previewRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2 font-semibold">
                      <span className="text-slate-700">
                        Распознано сварщиков:{' '}
                        <span className="font-mono text-[#1e3799]">{previewRows.length}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Новых: {summary.create}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-[#1e3799] border border-sky-200">
                        Обновление: {summary.update}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                        НАКС: {summary.certsCount}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                        ДЛ КСС: {summary.sheetsCount}
                      </span>
                      {summary.skip > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                          Пропуск: {summary.skip}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full border-collapse text-left text-[11px]">
                      <thead className="sticky top-0 bg-slate-100 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="py-1.5 px-2.5 font-bold">Клеймо</th>
                          <th className="py-1.5 px-2.5 font-bold">ФИО</th>
                          <th className="py-1.5 px-2.5 font-bold">Способы</th>
                          <th className="py-1.5 px-2.5 font-bold">НАКС</th>
                          <th className="py-1.5 px-2.5 font-bold">ДЛ КСС</th>
                          <th className="py-1.5 px-2.5 font-bold text-right">Действие</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewRows.map(({ imported, action }) => (
                          <tr
                            key={imported.stamp}
                            className={action === 'skip' ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-sky-50/40'}
                          >
                            <td className="py-1.5 px-2.5 font-mono font-bold text-[#1e3799]">
                              {imported.stamp}
                            </td>
                            <td className="py-1.5 px-2.5 font-medium text-slate-800">
                              {imported.fullName}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono">
                              {(imported.allowedMethods || []).join(', ')}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono">
                              {(imported.naksCerts || []).length > 0
                                ? (imported.naksCerts || [])
                                    .map((c) => `${c.weldingType}: ${c.certNumber}`)
                                    .join('; ')
                                : imported.certNumber || '—'}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-slate-700">
                              {(imported.admissionSheets || []).length > 0
                                ? (imported.admissionSheets || [])
                                    .map((s) => `№${s.number}`)
                                    .join(', ')
                                : '—'}
                            </td>
                            <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                              {action === 'create' && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                  Новый
                                </span>
                              )}
                              {action === 'update' && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#1e3799] border border-sky-200 font-semibold">
                                  Обновление
                                </span>
                              )}
                              {action === 'skip' && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 font-semibold">
                                  Пропуск
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Итог импорта */}
              {importReport && (
                <div
                  className={`p-3 rounded-lg border space-y-1 ${
                    importReport.failed.length > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Импорт завершён: сохранено {importReport.saved}, пропущено{' '}
                      {importReport.skipped}
                      {importReport.failed.length > 0
                        ? `, ошибок ${importReport.failed.length}`
                        : ''}
                      .
                    </span>
                  </div>
                  {importReport.failed.length > 0 && (
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                      {importReport.failed.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-6 py-3.5 border-t border-slate-200 bg-slate-50 shrink-0 text-xs">
          <div className="text-[11px] text-slate-500">
            {isImporting && importProgress
              ? `Сохранение ${importProgress.done} из ${importProgress.total}...`
              : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isImporting || isParsing}
              onClick={handleClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Закрыть
            </button>
            {canEdit && previewRows.length > 0 && (
              <button
                type="button"
                disabled={isImporting || summary.actionable === 0}
                onClick={handleRunImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e3799] text-white font-semibold hover:bg-[#15276e] disabled:opacity-50 cursor-pointer"
              >
                {isImporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowDownToLine className="w-4 h-4" />
                )}
                <span>
                  {isImporting
                    ? 'Импорт...'
                    : `Импортировать · ${summary.actionable}`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
