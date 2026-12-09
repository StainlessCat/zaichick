import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type {
  SvokImportDuplicateMode,
  SvokParsedImportRow,
} from '../../utils/svokExcelImport';

interface SvokImportPanelProps {
  fileName: string;
  parsedRows: SvokParsedImportRow[];
  duplicateMode: SvokImportDuplicateMode;
  isSaving: boolean;
  onChangeDuplicateMode: (mode: SvokImportDuplicateMode) => void;
  onDownloadTemplate: () => void;
  onSelectAnotherFile: () => void;
  onConfirmImport: () => void;
  onClose: () => void;
}

export const SvokImportPanel: React.FC<SvokImportPanelProps> = ({
  fileName,
  parsedRows,
  duplicateMode,
  isSaving,
  onChangeDuplicateMode,
  onDownloadTemplate,
  onSelectAnotherFile,
  onConfirmImport,
  onClose,
}) => {
  const newCount = parsedRows.filter((r) => r.status === 'new').length;
  const updateCount = parsedRows.filter((r) => r.status === 'update').length;
  const skipCount = parsedRows.filter((r) => r.status === 'skip').length;
  const dupFileCount = parsedRows.filter((r) => r.status === 'duplicate_in_file').length;
  const invalidCount = parsedRows.filter((r) => r.status === 'invalid').length;
  const actionableCount = newCount + updateCount;

  return (
    <div className="bg-white rounded-xl border-2 border-[#1e3799]/30 p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h3 className="font-display text-sm font-bold text-[#1e3799] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Импорт шифров РД в СВОК · {fileName}</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Проверьте распознанные столбцы «Шифр РД», «Наименование комплекта», «Подобъект» и «Актуальная ревизия» перед записью в базу.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownloadTemplate}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#1e3799]" />
            <span>Шаблон Excel</span>
          </button>
          <button
            type="button"
            onClick={onSelectAnotherFile}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#1e3799]" />
            <span>Выбрать другой файл</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть панель импорта"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Новых: {newCount}</span>
          </span>
          <span className="font-semibold text-[#1e3799]">
            Обновится: {updateCount}
          </span>
          {skipCount > 0 && (
            <span className="font-medium text-slate-600">
              Пропущено совпадений: {skipCount}
            </span>
          )}
          {dupFileCount > 0 && (
            <span className="font-semibold text-amber-800">
              Дубликатов в файле: {dupFileCount}
            </span>
          )}
          {invalidCount > 0 && (
            <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Ошибок: {invalidCount}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
            <input
              type="radio"
              name="svok-dup-mode"
              checked={duplicateMode === 'upsert'}
              onChange={() => onChangeDuplicateMode('upsert')}
              className="text-[#1e3799]"
            />
            <span>Добавить новые и обновить существующие</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
            <input
              type="radio"
              name="svok-dup-mode"
              checked={duplicateMode === 'add_only'}
              onChange={() => onChangeDuplicateMode('add_only')}
              className="text-[#1e3799]"
            />
            <span>Только добавить новые</span>
          </label>
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse text-left">
          <thead className="bg-slate-100 text-slate-700 sticky top-0">
            <tr>
              <th className="py-2 px-3 font-semibold w-14">Стр.</th>
              <th className="py-2 px-3 font-semibold w-32">Статус</th>
              <th className="py-2 px-3 font-semibold w-[26%]">Шифр РД</th>
              <th className="py-2 px-3 font-semibold">Наименование комплекта</th>
              <th className="py-2 px-3 font-semibold w-[22%]">Подобъект</th>
              <th className="py-2 px-3 font-semibold w-28">Ревизия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {parsedRows.map((row) => {
              const rowBg =
                row.status === 'invalid'
                  ? 'bg-rose-50/70'
                  : row.status === 'duplicate_in_file'
                    ? 'bg-amber-50/70'
                    : row.status === 'update'
                      ? 'bg-blue-50/50'
                      : row.status === 'skip'
                        ? 'bg-slate-50 text-slate-500'
                        : 'bg-white';

              const statusBadge =
                row.status === 'new'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : row.status === 'update'
                    ? 'bg-blue-100 text-[#1e3799] border-blue-200'
                    : row.status === 'skip'
                      ? 'bg-slate-200 text-slate-700 border-slate-300'
                      : row.status === 'duplicate_in_file'
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-rose-100 text-rose-800 border-rose-300';

              const statusLabel =
                row.status === 'new'
                  ? 'Новый'
                  : row.status === 'update'
                    ? 'Обновление'
                    : row.status === 'skip'
                      ? 'Пропуск'
                      : row.status === 'duplicate_in_file'
                        ? 'Дубль в файле'
                        : 'Ошибка';

              return (
                <tr key={`${row.rowNumber}-${row.code}`} className={rowBg}>
                  <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                    {row.rowNumber}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span
                      title={row.reason}
                      className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge}`}
                    >
                      {statusLabel}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-900 break-all">
                    {row.code || <span className="text-rose-700">Пусто</span>}
                  </td>
                  <td className="py-2 px-3 text-slate-700">
                    {row.title || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="py-2 px-3 text-slate-600">
                    {row.subObjectName || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="py-2 px-3 font-mono text-slate-700">
                    {row.actualRevision || <span className="text-slate-400">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="h-9 px-4 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
        >
          Отмена
        </button>
        <button
          type="button"
          disabled={isSaving || actionableCount === 0}
          onClick={onConfirmImport}
          className="h-9 px-4 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          {isSaving
            ? 'Сохранение…'
            : `Импортировать в СВОК · ${actionableCount}`}
        </button>
      </div>
    </div>
  );
};
