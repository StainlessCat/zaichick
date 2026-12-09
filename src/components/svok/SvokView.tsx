import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  Download,
  Edit2,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppContext, useAuth } from '../../context';
import { parseSpreadsheetFile } from '../../utils/excelUtils';
import { canManageSvokSection } from '../../utils/rbac';
import {
  exportSvokToExcel,
  mergeSvokImportItems,
  parseSvokExcelRows,
  type SvokImportDuplicateMode,
} from '../../utils/svokExcelImport';
import { normalizeRdCodeForCompare } from '../../utils/svokValidation';
import { SvokImportPanel } from './SvokImportPanel';

export interface SvokSaveItemPayload {
  code: string;
  previousCode?: string;
  title: string;
  actualRevision: string;
  subObjectName?: string;
}

export interface SvokViewProps {
  onSaveFacilitySvok?: (
    facilityName: string,
    items: SvokSaveItemPayload[]
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const SvokView: React.FC<SvokViewProps> = ({ onSaveFacilitySvok }) => {
  const auth = useAuth();
  const app = useAppContext();

  const canAccess = auth.isAuthenticated && canManageSvokSection(auth.currentUser);

  const selectedObjectName = app.selectedObjectName;
  const facilities = app.derivedFacilities;
  const activeFacility = useMemo(() => {
    if (!selectedObjectName || selectedObjectName === 'ALL') return undefined;
    const clean = selectedObjectName.trim().toLowerCase();
    return (
      facilities.find((f) => f.name.trim().toLowerCase() === clean) ||
      facilities.find(
        (f) => Boolean(f.shortName) && f.shortName.trim().toLowerCase() === clean
      )
    );
  }, [facilities, selectedObjectName]);

  const [searchQuery, setSearchQuery] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const [formCode, setFormCode] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formSubObject, setFormSubObject] = useState('');
  const [formRevision, setFormRevision] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [rawImportRows, setRawImportRows] = useState<Record<string, unknown>[] | null>(null);
  const [importDuplicateMode, setImportDuplicateMode] =
    useState<SvokImportDuplicateMode>('upsert');

  const parsedImportRows = useMemo(() => {
    if (!rawImportRows || !activeFacility) return [];
    const existing = (activeFacility.rdCodes || []).map((rc) => ({
      code: rc.code || '',
      title: rc.title || '',
      actualRevision: rc.actualRevision || '',
      subObjectName: rc.subObjectName || '',
    }));
    return parseSvokExcelRows(rawImportRows, existing, importDuplicateMode);
  }, [activeFacility, importDuplicateMode, rawImportRows]);

  const svokEntries = useMemo(() => {
    if (!activeFacility) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = (activeFacility.rdCodes || []).map((rc) => ({
      code: rc.code || '',
      title: rc.title || '',
      subObjectName: rc.subObjectName || '',
      actualRevision: rc.actualRevision || '',
      contours: rc.contours || [],
    }));
    if (!q) return list;
    return list.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.subObjectName.toLowerCase().includes(q) ||
        item.actualRevision.toLowerCase().includes(q)
    );
  }, [activeFacility, searchQuery]);

  const refCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeFacility) return map;
    const objNorm = activeFacility.name.trim().toLowerCase();
    const shortNorm = activeFacility.shortName?.trim().toLowerCase() || '';
    const matchesFacility = (objName?: string | null, rowFacilityId?: string | null) => {
      if (rowFacilityId && rowFacilityId === activeFacility.id) return true;
      const norm = (objName || '').trim().toLowerCase();
      return Boolean(norm) && (norm === objNorm || (Boolean(shortNorm) && norm === shortNorm));
    };
    const bump = (rd: string) => {
      const k = normalizeRdCodeForCompare(rd);
      if (!k) return;
      map.set(k, (map.get(k) || 0) + 1);
    };
    for (const l of app.projectLineList) {
      if (matchesFacility(l.objectName, l.facilityId)) bump(l.rdCode);
    }
    for (const item of app.lrvCatalog) {
      if (matchesFacility(item.objectName, item.facilityId)) bump(item.rdCode);
    }
    for (const j of app.joints) {
      if (matchesFacility(j.objectName, j.facilityId)) bump(j.rdCode);
    }
    return map;
  }, [activeFacility, app.projectLineList, app.lrvCatalog, app.joints]);

  if (!canAccess) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-2xs space-y-2">
        <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-sm font-bold text-slate-900">
          Раздел СВОК доступен только суперадминистратору и администратору ПТО
        </h2>
        <p className="text-xs text-slate-500">
          Обратитесь к администратору отдела ПТО или суперадминистратору для управления перечнем шифров РД.
        </p>
      </div>
    );
  }

  if (!activeFacility) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#e8f1fc] text-[#1e3799] flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              СВОК — перечень шифров РД
            </h2>
            <p className="text-xs text-slate-500">
              Выберите объект строительства в верхнем меню для просмотра и редактирования СВОК.
            </p>
          </div>
        </div>
        {facilities.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {facilities.map((fac) => (
              <button
                key={fac.id}
                type="button"
                onClick={() => {
                  app.setSelectedObjectName(fac.name);
                  app.setSelectedRdCode('ALL');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-[#e8f1fc] hover:border-[#1e3799]/40 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                {fac.name}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const resetForm = () => {
    setFormCode('');
    setFormTitle('');
    setFormSubObject('');
    setFormRevision('');
    setIsAdding(false);
    setEditingCode(null);
  };

  const persistSvokList = async (
    nextItems: SvokSaveItemPayload[],
    successMsg: string
  ) => {
    if (!onSaveFacilitySvok) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsSaving(true);
    try {
      const res = await onSaveFacilitySvok(activeFacility.name, nextItems);
      if (res.ok) {
        setFeedbackSuccess(successMsg);
        resetForm();
      } else {
        setFeedbackError(res.error || 'Не удалось сохранить изменения СВОК');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenAdd = () => {
    setConfirmDeleteCode(null);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setEditingCode(null);
    setFormCode('');
    setFormTitle('');
    setFormSubObject('');
    setFormRevision('');
    setIsAdding(true);
  };

  const handleOpenEdit = (entry: {
    code: string;
    title: string;
    subObjectName: string;
    actualRevision: string;
  }) => {
    setConfirmDeleteCode(null);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setIsAdding(false);
    setEditingCode(entry.code);
    setFormCode(entry.code);
    setFormTitle(entry.title);
    setFormSubObject(entry.subObjectName);
    setFormRevision(entry.actualRevision);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formCode.trim();
    const cleanTitle = formTitle.trim();
    const cleanSubObject = formSubObject.trim();
    const cleanRev = formRevision.trim();

    if (!cleanCode) {
      setFeedbackError('Укажите шифр РД');
      return;
    }

    const existingList = activeFacility.rdCodes || [];
    const normNew = normalizeRdCodeForCompare(cleanCode);
    const duplicate = existingList.find(
      (rc) =>
        normalizeRdCodeForCompare(rc.code) === normNew &&
        (!editingCode || normalizeRdCodeForCompare(rc.code) !== normalizeRdCodeForCompare(editingCode))
    );
    if (duplicate) {
      setFeedbackError(`Шифр РД «${cleanCode}» уже присутствует в СВОК этого объекта`);
      return;
    }

    let nextItems: SvokSaveItemPayload[];
    if (editingCode) {
      nextItems = existingList.map((rc) =>
        rc.code === editingCode
          ? {
              code: cleanCode,
              previousCode: editingCode,
              title: cleanTitle,
              actualRevision: cleanRev,
              subObjectName: cleanSubObject,
            }
          : {
              code: rc.code,
              title: rc.title || '',
              actualRevision: rc.actualRevision || '',
              subObjectName: rc.subObjectName || '',
            }
      );
      await persistSvokList(nextItems, `Комплект РД «${cleanCode}» обновлён`);
    } else {
      nextItems = [
        ...existingList.map((rc) => ({
          code: rc.code,
          title: rc.title || '',
          actualRevision: rc.actualRevision || '',
          subObjectName: rc.subObjectName || '',
        })),
        {
          code: cleanCode,
          title: cleanTitle,
          actualRevision: cleanRev,
          subObjectName: cleanSubObject,
        },
      ];
      await persistSvokList(nextItems, `Комплект РД «${cleanCode}» добавлен в СВОК`);
    }
  };

  const handleDeleteEntry = async (codeToDelete: string) => {
    const refs = refCountByCode.get(normalizeRdCodeForCompare(codeToDelete)) || 0;
    if (refs > 0) {
      setFeedbackError(
        `Невозможно удалить шифр РД «${codeToDelete}»: в базе имеются связанные записи — ${refs} шт.`
      );
      setConfirmDeleteCode(null);
      return;
    }
    const nextItems: SvokSaveItemPayload[] = (activeFacility.rdCodes || [])
      .filter((rc) => rc.code !== codeToDelete)
      .map((rc) => ({
        code: rc.code,
        title: rc.title || '',
        actualRevision: rc.actualRevision || '',
        subObjectName: rc.subObjectName || '',
      }));
    setConfirmDeleteCode(null);
    await persistSvokList(nextItems, `Шифр РД «${codeToDelete}» удалён из СВОК`);
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const rows = await parseSpreadsheetFile(file);
      if (!rows || rows.length === 0) {
        setFeedbackError(`В файле «${file.name}» не найдены строки для импорта.`);
        return;
      }
      setIsAdding(false);
      setEditingCode(null);
      setImportFileName(file.name);
      setRawImportRows(rows);
    } catch (err) {
      setFeedbackError(
        err instanceof Error && err.message
          ? err.message
          : `Не удалось прочитать файл «${file.name}».`
      );
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!rawImportRows || !activeFacility) return;
    const existing = (activeFacility.rdCodes || []).map((rc) => ({
      code: rc.code || '',
      title: rc.title || '',
      actualRevision: rc.actualRevision || '',
      subObjectName: rc.subObjectName || '',
    }));
    const merged = mergeSvokImportItems(existing, parsedImportRows, importDuplicateMode);
    if (merged.addedCount === 0 && merged.updatedCount === 0) {
      setFeedbackError('Нет новых или обновляемых шифров РД для импорта.');
      return;
    }
    const parts: string[] = [];
    if (merged.addedCount > 0) parts.push(`добавлено: ${merged.addedCount}`);
    if (merged.updatedCount > 0) parts.push(`обновлено: ${merged.updatedCount}`);
    const summary = `Импорт СВОК завершён · ${parts.join(', ')}`;
    await persistSvokList(merged.nextItems, summary);
    setRawImportRows(null);
    setImportFileName('');
  };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#e8f1fc] text-[#1e3799] flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-bold text-slate-900 truncate">
                СВОК · {activeFacility.name}
              </h1>
              <p className="text-xs text-slate-500">
                Источник истины по шифрам РД, выданным в производство работ. Всего комплектов: {(activeFacility.rdCodes || []).length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по шифру или наименованию..."
                aria-label="Поиск в СВОК"
                className="h-9 pl-8 pr-3 bg-slate-50 border border-slate-300 rounded-lg text-xs w-60 focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleExcelFileChange(e)}
              className="hidden"
              aria-label="Загрузить Excel со списком СВОК"
            />

            <button
              type="button"
              onClick={() => exportSvokToExcel([], activeFacility.name, true)}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#1e3799]" />
              <span>Шаблон Excel</span>
            </button>

            {(activeFacility.rdCodes || []).length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportSvokToExcel(
                    (activeFacility.rdCodes || []).map((rc) => ({
                      code: rc.code || '',
                      title: rc.title || '',
                      actualRevision: rc.actualRevision || '',
                      subObjectName: rc.subObjectName || '',
                    })),
                    activeFacility.name,
                    false
                  )
                }
                className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#1e3799]" />
                <span>Выгрузить в Excel</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#1e3799]" />
              <span>Импорт Excel</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить шифр РД</span>
            </button>
          </div>
        </div>

        {feedbackError && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-xs font-medium flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{feedbackError}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackError(null)}
              className="p-1 text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {feedbackSuccess && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedbackSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackSuccess(null)}
              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {(isAdding || editingCode !== null) && (
          <form
            onSubmit={handleSubmitForm}
            className="p-3.5 rounded-xl bg-slate-50 border border-[#1e3799]/25 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Шифр РД *
              </label>
              <input
                type="text"
                required
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                placeholder="Напр.: 0092.049.Р.13/1 0004 УКПГ.045.0077.001-ТХ3"
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Наименование комплекта
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Напр.: Технологические трубопроводы УКПГ"
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1 truncate">
                Ревизия
              </label>
              <input
                type="text"
                value={formRevision}
                onChange={(e) => setFormRevision(e.target.value)}
                placeholder="Изм. 1"
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
              />
            </div>

            <div className="md:col-span-9">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Подобъект для этого шифра РД
              </label>
              <input
                type="text"
                value={formSubObject}
                onChange={(e) => setFormSubObject(e.target.value)}
                placeholder="Если не указано — используется подобъект из паспорта объекта"
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
              />
            </div>

            <div className="md:col-span-3 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={resetForm}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="h-9 px-3.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? 'Сохранение...' : editingCode ? 'Сохранить' : 'Добавить'}
              </button>
            </div>
          </form>
        )}
      </div>

      {rawImportRows && (
        <SvokImportPanel
          fileName={importFileName}
          parsedRows={parsedImportRows}
          duplicateMode={importDuplicateMode}
          isSaving={isSaving}
          onChangeDuplicateMode={setImportDuplicateMode}
          onDownloadTemplate={() => exportSvokToExcel([], activeFacility.name, true)}
          onSelectAnotherFile={() => fileInputRef.current?.click()}
          onConfirmImport={() => void handleConfirmExcelImport()}
          onClose={() => {
            setRawImportRows(null);
            setImportFileName('');
          }}
        />
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto table-scroll-container">
          <table className="w-full text-xs border-collapse text-left">
            <thead>
              <tr className="bg-[#1e3799] text-white">
                <th className="py-2.5 px-3.5 font-semibold w-[26%]">Шифр РД</th>
                <th className="py-2.5 px-3.5 font-semibold w-[32%]">
                  Наименование комплекта
                </th>
                <th className="py-2.5 px-3.5 font-semibold w-[22%]">Подобъект</th>
                <th className="py-2.5 px-3.5 font-semibold w-[11%]">
                  Актуальная ревизия
                </th>
                <th className="py-2.5 px-3 text-center font-semibold w-[9%]">
                  Действия
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {svokEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400 text-xs">
                    {searchQuery.trim()
                      ? 'По поисковому запросу комплекты РД не найдены.'
                      : 'Список СВОК пуст. Добавьте первый шифр РД для этого объекта.'}
                  </td>
                </tr>
              ) : (
                svokEntries.map((entry) => {
                  const isConfirmingDel = confirmDeleteCode === entry.code;
                  return (
                    <tr
                      key={entry.code}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-2.5 px-3.5 font-mono font-bold text-[#1e3799] break-all">
                        {entry.code}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-800">
                        {entry.title || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-2.5 px-3.5 text-slate-700">
                        {entry.subObjectName ? (
                          <span>{entry.subObjectName}</span>
                        ) : activeFacility.subObjectName ? (
                          <span className="text-slate-400">
                            {activeFacility.subObjectName}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 font-mono font-semibold text-slate-700">
                        {entry.actualRevision ? (
                          <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px]">
                            {entry.actualRevision}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {isConfirmingDel ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleDeleteEntry(entry.code)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                            >
                              Да
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCode(null)}
                              className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-[11px] font-medium hover:bg-slate-200 cursor-pointer"
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(entry)}
                              title="Редактировать запись СВОК"
                              className="p-1.5 rounded-md text-slate-500 hover:text-[#1e3799] hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCode(entry.code)}
                              title="Удалить шифр РД из СВОК"
                              className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
