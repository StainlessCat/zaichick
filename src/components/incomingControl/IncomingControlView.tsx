import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FolderOpen,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  IC_FORM_SHORT_LABELS,
  type IncomingControlAct,
  type IncomingControlDocumentMeta,
} from '../../types/incomingControl';
import type { LRVItem, RecordStatus } from '../../types/welding';
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';
import { findMatchingFacility } from '../../utils/jointDerived';
import { collectQualityDocTitleSuggestions } from '../../utils/qualityDocTitleHistory';
import { IncomingControlActModal } from './IncomingControlActModal';
import { IncomingControlActsTable } from './IncomingControlActsTable';
import { IncomingControlDocPreviewModal } from './IncomingControlDocPreviewModal';
import { exportIncomingControlJournalToXlsx } from './incomingControlExcelExport';
import { IncomingControlLibraryTab } from './IncomingControlLibraryTab';
import { IncomingControlPrintModal } from './IncomingControlPrintModal';
import { IncomingControlResponsibleCatalogTab } from './IncomingControlResponsibleCatalogTab';
import { useIncomingControlState } from './useIncomingControlState';

type IcSubTab = 'acts' | 'library' | 'responsible';

interface IncomingControlViewProps {
  onUpdateLrvBatches?: (item: LRVItem) => Promise<void> | void;
}

export const IncomingControlView: React.FC<IncomingControlViewProps> = ({
  onUpdateLrvBatches,
}) => {
  const app = useAppContext();
  const { userPermissions: permissions, isAuthenticated } = useAuth();

  const canAccess = isAuthenticated && permissions.canAccessIncomingControlSection;
  const canManage = isAuthenticated && permissions.canManageIncomingControl;
  const canApprove =
    isAuthenticated &&
    (permissions.isSuperAdmin ||
      (permissions.isDeptAdmin &&
        (permissions.department === 'VK' || permissions.department === 'OMTO')));
  const canUnlock = isAuthenticated && permissions.canUnlockRecords;

  const facilities = app.derivedFacilities;

  // Global object selection — single source of truth across the entire application
  const activeFacility = useMemo(() => {
    if (app.selectedObjectName && app.selectedObjectName !== 'ALL') {
      return (
        findMatchingFacility(facilities, app.selectedObjectName) ||
        facilities[0] ||
        null
      );
    }
    return facilities[0] || null;
  }, [app.selectedObjectName, facilities]);

  const activeFacilityId = activeFacility?.id || null;

  const [activeTab, setActiveTab] = useState<IcSubTab>('acts');
  const [formFilter, setFormFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [search, setSearch] = useState<string>('');

  const [actModalOpen, setActModalOpen] = useState(false);
  const [editingAct, setEditingAct] = useState<IncomingControlAct | null>(null);
  const [cloneSourceAct, setCloneSourceAct] = useState<IncomingControlAct | null>(null);
  const [printingAct, setPrintingAct] = useState<IncomingControlAct | null>(null);
  const [previewDocsState, setPreviewDocsState] = useState<{
    title: string;
    documents: IncomingControlDocumentMeta[];
    initialDocId?: string;
  } | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Inline modal confirmations (avoids window.confirm / window.prompt)
  const [pendingDeleteAct, setPendingDeleteAct] = useState<IncomingControlAct | null>(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<IncomingControlDocumentMeta | null>(
    null
  );
  const [pendingUnlock, setPendingUnlock] = useState<{
    act: IncomingControlAct;
    targetStatus: RecordStatus;
    reason: string;
  } | null>(null);

  const icState = useIncomingControlState(canAccess, activeFacilityId, onUpdateLrvBatches);

  const objectActs = useMemo(() => {
    if (!activeFacilityId) return icState.acts;
    const effectiveId = icState.resolvedFacilityId;
    return icState.acts.filter(
      (act) =>
        act.facilityId === activeFacilityId ||
        (effectiveId !== null && act.facilityId === effectiveId)
    );
  }, [activeFacilityId, icState.acts, icState.resolvedFacilityId]);

  const objectDocuments = useMemo(() => {
    if (!activeFacilityId) return icState.documents;
    const effectiveId = icState.resolvedFacilityId;
    return icState.documents.filter(
      (doc) =>
        doc.facilityId === activeFacilityId ||
        (effectiveId !== null && doc.facilityId === effectiveId)
    );
  }, [activeFacilityId, icState.documents, icState.resolvedFacilityId]);

  const qualityDocTitleSuggestions = useMemo(
    () => collectQualityDocTitleSuggestions(icState.acts),
    [icState.acts]
  );

  const filteredActs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return objectActs.filter((act) => {
      if (formFilter !== 'ALL' && act.formType !== formFilter) return false;
      if (statusFilter !== 'ALL' && act.recordStatus !== statusFilter) return false;
      if (dateFrom && act.actDate < dateFrom) return false;
      if (dateTo && act.actDate > dateTo) return false;
      if (q) {
        const hay = [
          act.actNumber,
          act.rdCode || '',
          act.inspectionType || '',
          ...act.supportingDocs.flatMap((d) => [d.title, d.number]),
          ...act.items.flatMap((i) => [
            i.lrvCode,
            i.rdCode,
            i.productName,
            i.geometry || '',
            i.certificateNumber,
            i.manufacturer || '',
            i.heatNumber || '',
            i.batchNumber || '',
            ...i.serialNumbers,
          ]),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dateFrom, dateTo, formFilter, objectActs, search, statusFilter]);

  const kpis = useMemo(() => {
    const conducted = filteredActs.filter(
      (a) => a.recordStatus === 'VERIFIED' || a.recordStatus === 'LOCKED'
    ).length;
    const totalCerts = filteredActs.reduce((acc, a) => acc + a.items.length, 0);
    const libraryCount = objectDocuments.filter((d) => d.scope === 'LIBRARY').length;
    return {
      totalActs: filteredActs.length,
      conducted,
      totalCerts,
      libraryCount,
    };
  }, [filteredActs, objectDocuments]);

  if (!canAccess) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            Доступ к разделу ограничен
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Оформление актов входного контроля и ведение библиотеки документов доступно только
            сотрудникам отделов ВК и ОМТО. Сканы привязанных актов и сертификатов вы можете
            просматривать непосредственно из каталога ЛРВ, паспорта стыка и справочника сварочных
            материалов.
          </p>
        </div>
      </div>
    );
  }

  const showToast = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage((prev) => (prev === msg ? null : prev)), 4000);
  };

  const handleOpenCreate = () => {
    setEditingAct(null);
    setCloneSourceAct(null);
    setActModalOpen(true);
  };

  const handleOpenEdit = (act: IncomingControlAct) => {
    setCloneSourceAct(null);
    setEditingAct(act);
    setActModalOpen(true);
  };

  const handleCloneAct = (act: IncomingControlAct) => {
    setEditingAct(null);
    setCloneSourceAct(act);
    setActModalOpen(true);
  };

  const executeStatusChange = async (
    act: IncomingControlAct,
    target: RecordStatus,
    reason?: string
  ) => {
    try {
      await icState.changeActStatus(act, target, reason);
      showToast(
        target === 'VERIFIED'
          ? `Акт № ${act.actNumber} проведён и синхронизирован с базой материалов`
          : target === 'LOCKED'
            ? `Акт № ${act.actNumber} закрыт от изменений`
            : `Статус акта № ${act.actNumber} обновлён`
      );
    } catch (err) {
      showToast(formatApiErrorForUser(err, 'Ошибка изменения статуса акта.'));
    }
  };

  const handleStatusChange = (act: IncomingControlAct, target: RecordStatus) => {
    if (act.recordStatus === 'LOCKED' && target !== 'LOCKED') {
      setPendingUnlock({ act, targetStatus: target, reason: '' });
      return;
    }
    void executeStatusChange(act, target);
  };

  const confirmDeleteAct = async () => {
    if (!pendingDeleteAct) return;
    const act = pendingDeleteAct;
    setPendingDeleteAct(null);
    try {
      await icState.deleteAct(act);
      showToast(`Акт № ${act.actNumber} удалён`);
    } catch (err) {
      showToast(formatApiErrorForUser(err, 'Ошибка удаления акта.'));
    }
  };

  const confirmDeleteLibraryDoc = async () => {
    if (!pendingDeleteDoc) return;
    const doc = pendingDeleteDoc;
    setPendingDeleteDoc(null);
    try {
      await icState.deleteDocument(doc.id);
      showToast('Документ удалён из библиотеки');
    } catch (err) {
      showToast(formatApiErrorForUser(err, 'Ошибка удаления документа.'));
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 px-2 py-2 sm:px-4">
      {/* Заголовок и основные действия */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Входной контроль</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            {activeFacility && (
              <>
                <span className="font-medium text-slate-700">
                  {activeFacility.shortName || activeFacility.name}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>Актов: {kpis.totalActs}</span>
            <span aria-hidden="true">·</span>
            <span>Проведено: {kpis.conducted}</span>
            <span aria-hidden="true">·</span>
            <span>Сертификатов: {kpis.totalCerts}</span>
            <span aria-hidden="true">·</span>
            <span>В библиотеке: {kpis.libraryCount}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void icState.reloadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${icState.loading ? 'animate-spin' : ''}`} />
            <span>Обновить</span>
          </button>
          <button
            type="button"
            disabled={filteredActs.length === 0}
            onClick={() => exportIncomingControlJournalToXlsx(filteredActs)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Выгрузить в Excel</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 py-2 text-xs font-medium text-white hover:bg-[#15276e] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Создать акт</span>
            </button>
          )}
        </div>
      </div>

      {/* Вкладки раздела (без локального выбора объекта) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('acts')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'acts'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Акты входного контроля</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'library'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Библиотека документов</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('responsible')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'responsible'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Ответственные лица</span>
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {actionMessage}
        </div>
      )}

      {icState.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
          {icState.error}
        </div>
      )}

      {activeTab === 'acts' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по № акта, коду ЛРВ, шифру РД, геометрии, сертификату, заводу, плавке…"
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <select
              value={formFilter}
              onChange={(e) => setFormFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1e3799] focus:outline-none"
            >
              <option value="ALL">Все формы</option>
              <option value="FORM_2_1">{IC_FORM_SHORT_LABELS.FORM_2_1}</option>
              <option value="FORM_3_3">{IC_FORM_SHORT_LABELS.FORM_3_3}</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1e3799] focus:outline-none"
            >
              <option value="ALL">Все статусы</option>
              <option value="DRAFT">Черновик</option>
              <option value="VERIFIED">Проведён</option>
              <option value="LOCKED">Закрыт</option>
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Дата с"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 tabular-nums focus:border-[#1e3799] focus:outline-none"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Дата по"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 tabular-nums focus:border-[#1e3799] focus:outline-none"
            />
          </div>

          <IncomingControlActsTable
            acts={filteredActs}
            loading={icState.loading}
            canManage={canManage}
            canApprove={canApprove}
            canUnlock={canUnlock}
            onEdit={handleOpenEdit}
            onClone={handleCloneAct}
            onPrint={(act) => setPrintingAct(act)}
            onPreviewDocs={(act) =>
              setPreviewDocsState({
                title: `Документы акта ВК № ${act.actNumber}`,
                documents: act.documents,
              })
            }
            onChangeStatus={handleStatusChange}
            onDelete={(act) => setPendingDeleteAct(act)}
            onCreateFirst={handleOpenCreate}
          />
        </div>
      )}

      {activeTab === 'library' && (
        <IncomingControlLibraryTab
          documents={objectDocuments}
          activeFacility={activeFacility}
          canManage={canManage}
          onUpload={icState.uploadDocument}
          onPreview={(doc) =>
            setPreviewDocsState({
              title: doc.title || doc.originalFilename,
              documents: [doc],
              initialDocId: doc.id,
            })
          }
          onDelete={(doc) => setPendingDeleteDoc(doc)}
        />
      )}

      {activeTab === 'responsible' && (
        <IncomingControlResponsibleCatalogTab
          activeFacility={activeFacility}
          responsiblePersons={icState.responsiblePersons}
          headerDefaults={icState.headerDefaults}
          canWrite={canManage}
          onSavePerson={icState.saveResponsiblePerson}
          onDeletePerson={icState.deleteResponsiblePerson}
          onSaveHeaderDefaults={icState.saveHeaderDefaults}
        />
      )}

      <IncomingControlActModal
        isOpen={actModalOpen}
        editingAct={editingAct}
        cloneSourceAct={cloneSourceAct}
        activeFacility={activeFacility}
        lrvCatalog={app.lrvCatalog}
        libraryDocuments={objectDocuments}
        responsiblePersons={icState.responsiblePersons}
        acts={objectActs}
        headerDefaults={icState.headerDefaults}
        qualityDocTitleSuggestions={qualityDocTitleSuggestions}
        suggestNextNumber={icState.suggestNextNumber}
        onSaveHeaderDefaults={icState.saveHeaderDefaults}
        onUploadDocument={icState.uploadDocument}
        onPreviewDoc={(doc) =>
          setPreviewDocsState({
            title: doc.title || doc.originalFilename,
            documents: [doc],
            initialDocId: doc.id,
          })
        }
        onClose={() => {
          setActModalOpen(false);
          setEditingAct(null);
          setCloneSourceAct(null);
        }}
        onSave={async (draft) => {
          const saved = await icState.saveAct(draft);
          showToast(
            draft.conductImmediately
              ? `Акт № ${saved.actNumber} проведён и синхронизирован с базой материалов`
              : `Акт № ${saved.actNumber} сохранён`
          );
          return saved;
        }}
      />

      <IncomingControlPrintModal
        act={printingAct}
        facilities={facilities}
        onClose={() => setPrintingAct(null)}
      />

      <IncomingControlDocPreviewModal
        isOpen={Boolean(previewDocsState)}
        onClose={() => setPreviewDocsState(null)}
        title={previewDocsState?.title}
        documents={previewDocsState?.documents}
        initialDocId={previewDocsState?.initialDocId}
        isServerConnected={icState.isServerConnected}
      />

      {/* Подтверждение удаления акта */}
      {pendingDeleteAct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Удаление акта ВК № {pendingDeleteAct.actNumber}
            </h3>
            <p className="text-xs text-slate-600">
              Связанные автоматические партии в базе материалов будут отозваны. Продолжить удаление?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteAct(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteAct()}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                Удалить акт
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Подтверждение удаления документа из библиотеки */}
      {pendingDeleteDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Удаление документа</h3>
            <p className="text-xs text-slate-600">
              Удалить «{pendingDeleteDoc.title || pendingDeleteDoc.originalFilename}» из библиотеки
              объекта?
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteDoc(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteLibraryDoc()}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                Удалить файл
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модальное окно ввода причины разблокировки закрытого акта */}
      {pendingUnlock && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Снятие блокировки акта № {pendingUnlock.act.actNumber}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Причина разблокировки
              </label>
              <textarea
                rows={3}
                value={pendingUnlock.reason}
                onChange={(e) =>
                  setPendingUnlock((prev) =>
                    prev ? { ...prev, reason: e.target.value } : null
                  )
                }
                placeholder="Укажите основание для внесения правок"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingUnlock(null)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={!pendingUnlock.reason.trim()}
                onClick={() => {
                  const current = pendingUnlock;
                  setPendingUnlock(null);
                  void executeStatusChange(
                    current.act,
                    current.targetStatus,
                    current.reason.trim()
                  );
                }}
                className="rounded-lg bg-[#1e3799] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#15276e] disabled:opacity-50 cursor-pointer"
              >
                Подтвердить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
