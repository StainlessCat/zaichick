import React, { useCallback, useMemo, useState } from 'react';
import { usePersistentState } from '../hooks/usePersistentState';
import {
  ClipboardCheck,
  FileCheck2,
  HardHat,
  Lock,
  PackageCheck,
  Users,
} from 'lucide-react';
import {
  ResponsibleForeman,
  TechCardDocumentMeta,
  TechCardItem,
  WelderDocumentMeta,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';
import { WeldersDirectoryView } from './tech/WeldersDirectoryView';
import { AdmissionSheetsDirectoryView } from './tech/AdmissionSheetsDirectoryView';
import { TechCardsDirectoryView } from './tech/TechCardsDirectoryView';
import { MaterialsDirectoryView } from './tech/MaterialsDirectoryView';
import { ResponsibleForemenDirectoryView } from './tech/ResponsibleForemenDirectoryView';
import { useAuth, useAppContext } from '../context';
import {
  computeTechUsageCounts,
  filterTechCardsByObject,
  filterWeldingMaterialsByObject,
  matchesAdmissionSheetObjectScope,
} from '../utils/weldingTechUtils';

export type SaveActionResult = Promise<{ ok: boolean; error?: string } | void> | void;

export interface WeldingTechViewProps {
  welders?: WelderProfile[];
  onSaveWelder: (welder: WelderProfile) => SaveActionResult;
  onDeleteWelder?: (stamp: string) => SaveActionResult;
  techCards?: TechCardItem[];
  onSaveTechCard: (card: TechCardItem) => SaveActionResult;
  onDeleteTechCard?: (id: string) => SaveActionResult;
  materials?: WeldingMaterialCertificate[];
  onSaveMaterial: (material: WeldingMaterialCertificate) => SaveActionResult;
  onDeleteMaterial?: (id: string) => SaveActionResult;
  foremen?: ResponsibleForeman[];
  onSaveForeman?: (foreman: ResponsibleForeman) => SaveActionResult;
  onDeleteForeman?: (id: string) => SaveActionResult;
  joints?: WeldJoint[];
  canEdit?: boolean;
  currentUserRoleLabel?: string;
}

export type TechTab = 'welders' | 'admission_sheets' | 'tech_cards' | 'materials' | 'responsible_persons';

export const WeldingTechView: React.FC<WeldingTechViewProps> = (props) => {
  const auth = useAuth();
  const app = useAppContext();

  const welders = props.welders ?? app.welders;
  const techCards = props.techCards ?? app.techCards;
  const materials = props.materials ?? app.weldingMaterials;
  const foremen = props.foremen ?? app.responsibleForemen ?? [];
  const joints = props.joints ?? app.joints;
  const canEdit = props.canEdit ?? auth.userPermissions.canEditWeldingTech;
  const canEditForemen =
    props.canEdit ??
    (auth.userPermissions.canEditWeldingTech || auth.userPermissions.canEditPrepAndWeldingFields);
  const currentUserRoleLabel = props.currentUserRoleLabel ?? auth.userPermissions.categoryLabel;

  const {
    onSaveWelder,
    onDeleteWelder,
    onSaveTechCard,
    onDeleteTechCard,
    onSaveMaterial,
    onDeleteMaterial,
    onSaveForeman,
    onDeleteForeman,
  } = props;
  const [activeTab, setActiveTab] = usePersistentState<TechTab>('weldingTech:activeTab', 'welders');

  const usageCounts = useMemo(
    () => computeTechUsageCounts(joints, techCards, welders, materials),
    [joints, techCards, welders, materials]
  );

  const totalAdmissionSheets = useMemo(
    () =>
      welders.reduce(
        (sum, w) =>
          sum +
          (w.admissionSheets || []).filter((sheet) =>
            matchesAdmissionSheetObjectScope(sheet.objectName, app.selectedObjectName)
          ).length,
        0
      ),
    [welders, app.selectedObjectName]
  );

  const facilityNames = useMemo(
    () =>
      Array.from(
        new Set(
          (app.derivedFacilities || [])
            .map((f) => f.name)
            .filter((name): name is string => Boolean(name && name.trim()))
        )
      ),
    [app.derivedFacilities]
  );

  const selectedFacility = useMemo(() => {
    const clean = (app.selectedObjectName || '').trim();
    if (!clean || clean === 'ALL') return null;
    return (
      (app.derivedFacilities || []).find(
        (f) => f.name.trim().toLowerCase() === clean.toLowerCase()
      ) || null
    );
  }, [app.derivedFacilities, app.selectedObjectName]);

  const { scopedTechCards } = useMemo(
    () =>
      filterTechCardsByObject(
        techCards,
        app.selectedObjectName,
        selectedFacility?.id ?? null,
        joints
      ),
    [techCards, app.selectedObjectName, selectedFacility?.id, joints]
  );

  const scopedMaterials = useMemo(
    () =>
      filterWeldingMaterialsByObject(
        materials,
        app.selectedObjectName,
        selectedFacility?.id ?? null
      ),
    [materials, app.selectedObjectName, selectedFacility?.id]
  );

  const handleWelderDocumentsChanged = useCallback(
    (welderId: string, docs: WelderDocumentMeta[]) => {
      app.setWelders((prev) =>
        prev.map((w) => (w.id === welderId ? { ...w, documents: docs } : w))
      );
    },
    [app.setWelders]
  );

  const handleTechCardDocumentsChanged = useCallback(
    (techCardId: string, docs: TechCardDocumentMeta[]) => {
      app.setTechCards((prev) =>
        prev.map((tc) =>
          tc.id === techCardId
            ? { ...tc, documents: docs, documentsCount: docs.length }
            : tc
        )
      );
    },
    [app.setTechCards]
  );

  return (
    <div className="space-y-4">
      {/* Верхняя панель с переключателями подразделов технологии сварки */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2.5 shadow-2xs flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('welders')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'welders'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Сварщики и бригады</span>
            <span
              className={`px-1.5 py-0.25 rounded text-[11px] font-mono font-bold ${
                activeTab === 'welders'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {welders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('admission_sheets')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'admission_sheets'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Допускные листы</span>
            <span
              className={`px-1.5 py-0.25 rounded text-[11px] font-mono font-bold ${
                activeTab === 'admission_sheets'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {totalAdmissionSheets}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tech_cards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'tech_cards'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Технологические карты</span>
            <span
              className={`px-1.5 py-0.25 rounded text-[11px] font-mono font-bold ${
                activeTab === 'tech_cards'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {scopedTechCards.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'materials'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5" />
            <span>Сварочные материалы и ВК</span>
            <span
              className={`px-1.5 py-0.25 rounded text-[11px] font-mono font-bold ${
                activeTab === 'materials'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {scopedMaterials.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('responsible_persons')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'responsible_persons'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <HardHat className="w-3.5 h-3.5" />
            <span>Ответственные лица</span>
            <span
              className={`px-1.5 py-0.25 rounded text-[11px] font-mono font-bold ${
                activeTab === 'responsible_persons'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {foremen.length}
            </span>
          </button>
        </div>
      </div>

      {!(activeTab === 'responsible_persons' ? canEditForemen : canEdit) && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Текущая роль — «{currentUserRoleLabel}». Редактирование справочников раздела «Технология сварки» доступно роли «Технолог по сварке».
            </span>
          </div>
          <span className="px-2 py-0.5 rounded bg-amber-200/70 text-amber-900 font-mono text-[11px] shrink-0">
            Только чтение
          </span>
        </div>
      )}

      {/* ВКЛАДКА 1: СВАРЩИКИ И БРИГАДНЫЕ КЛЕЙМА */}
      {activeTab === 'welders' && (
        <WeldersDirectoryView
          welders={welders}
          usageCounts={usageCounts.welderCounts}
          onSaveWelder={onSaveWelder}
          onDeleteWelder={onDeleteWelder}
          onWelderDocumentsChanged={handleWelderDocumentsChanged}
          canEdit={canEdit}
          currentUserRoleLabel={currentUserRoleLabel}
        />
      )}

      {/* ВКЛАДКА 2: ДОПУСКНЫЕ ЛИСТЫ КСС */}
      {activeTab === 'admission_sheets' && (
        <AdmissionSheetsDirectoryView
          welders={welders}
          facilityNames={facilityNames}
          defaultObjectName={app.selectedObjectName}
          onSaveWelder={onSaveWelder}
          onWelderDocumentsChanged={handleWelderDocumentsChanged}
          canEdit={canEdit}
        />
      )}

      {/* ВКЛАДКА 3: ТЕХНОЛОГИЧЕСКИЕ КАРТЫ */}
      {activeTab === 'tech_cards' && (
        <TechCardsDirectoryView
          techCards={scopedTechCards}
          allTechCards={techCards}
          facilities={app.derivedFacilities}
          selectedObjectName={app.selectedObjectName}
          selectedFacilityId={selectedFacility?.id ?? null}
          materials={scopedMaterials}
          usageCounts={usageCounts.techCardCounts}
          onSaveTechCard={onSaveTechCard}
          onDeleteTechCard={onDeleteTechCard}
          onTechCardDocumentsChanged={handleTechCardDocumentsChanged}
          canEdit={canEdit}
        />
      )}

      {/* ВКЛАДКА 4: СВАРОЧНЫЕ МАТЕРИАЛЫ И ВХОДНОЙ КОНТРОЛЬ */}
      {activeTab === 'materials' && (
        <MaterialsDirectoryView
          materials={scopedMaterials}
          selectedObjectName={app.selectedObjectName}
          selectedFacilityId={selectedFacility?.id ?? null}
          usageCounts={usageCounts.materialCounts}
          onSaveMaterial={onSaveMaterial}
          onDeleteMaterial={onDeleteMaterial}
          canEdit={canEdit}
        />
      )}

      {/* ВКЛАДКА 5: РЕЕСТР ОТВЕТСТВЕННЫХ ЛИЦ */}
      {activeTab === 'responsible_persons' && (
        <ResponsibleForemenDirectoryView
          foremen={foremen}
          onSaveForeman={
            onSaveForeman ||
            (async () => ({ ok: false, error: 'Обработчик сохранения не подключён.' }))
          }
          onDeleteForeman={onDeleteForeman}
          canEdit={canEditForemen}
        />
      )}
    </div>
  );
};
