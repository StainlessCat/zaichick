import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Printer,
  Save,
  ShieldAlert,
  Snowflake,
  X,
} from 'lucide-react';
import type { SaveLabConclusionInput } from '../../../api/laboratoryApi';
import { useModalDismiss } from '../../../hooks/useModalDismiss';
import type {
  LabDetailedConclusion,
  LabDocumentMeta,
  LabEquipmentItem,
  LabOtkCard,
  LabPersonnelMember,
} from '../../../types/laboratory';
import type {
  ControlResult,
  InspectorProfile,
  LabConclusionMethodKey,
  ProjectLineItem,
  WeldJoint,
} from '../../../types/welding';
import { buildJointLabMarking } from '../../../utils/labMarking';
import { formatDateDDMMYY } from '../../../utils/weldingLogic';
import type { UploadLabDocParams } from '../hooks/useLabDocumentsState';
import { LabConclusionScanWidget } from '../library/LabConclusionScanWidget';
import { JointUnwrapSketchEditor } from '../sketch/JointUnwrapSketchEditor';
import { MethodParamsAndDefectsPanel } from './MethodParamsAndDefectsPanel';
import { useLabConclusionDrawerForm } from './useLabConclusionDrawerForm';

interface LabConclusionDrawerProps {
  isOpen: boolean;
  facilityId: string;
  joint: WeldJoint | null;
  lineItem?: ProjectLineItem | null;
  method: LabConclusionMethodKey;
  existingConclusion?: LabDetailedConclusion | null;
  requestId?: string | null;
  personnel: LabPersonnelMember[];
  inspectors: InspectorProfile[];
  equipment: LabEquipmentItem[];
  otkCards: LabOtkCard[];
  libraryDocs: LabDocumentMeta[];
  canEdit: boolean;
  onSaveConclusion: (
    input: SaveLabConclusionInput,
    attachedDocsMeta: LabDocumentMeta[]
  ) => Promise<LabDetailedConclusion>;
  onUploadDoc: (params: UploadLabDocParams) => Promise<LabDocumentMeta>;
  onPreviewDoc: (doc: LabDocumentMeta) => void;
  onOpenPrintFormG: (conclusion: LabDetailedConclusion) => void;
  onClose: () => void;
}

export const LabConclusionDrawer: React.FC<LabConclusionDrawerProps> = (props) => {
  const {
    isOpen,
    facilityId,
    joint,
    method,
    existingConclusion,
    libraryDocs,
    canEdit,
    onUploadDoc,
    onPreviewDoc,
    onOpenPrintFormG,
    onClose,
  } = props;

  const form = useLabConclusionDrawerForm(props);
  const { handleRequestClose } = useModalDismiss({ isOpen, isDirty: false, onClose });

  if (!isOpen || !joint || !form.siteProfile) return null;

  const { marking } = buildJointLabMarking(joint);
  const needsDefectAndSketch = form.result === 'Ремонт' || form.result === 'Вырезать';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]">
      <div className="w-full max-w-5xl bg-slate-50 h-full flex flex-col shadow-2xl border-l border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-[#1e3799] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-white/15 font-mono text-xs font-bold">
                {method}
              </span>
              <h3 className="text-sm font-bold truncate">
                Карточка заключения · Стык № {joint.jointNumber} · {joint.lineNumber}
              </h3>
            </div>
            <div className="text-[11px] text-sky-100 truncate mt-0.5">
              Маркировка: {marking} · РД {joint.rdCode} · Дн×S {joint.diameterMm}×{joint.wallThickness} мм
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Закрыть карточку"
            className="p-1.5 rounded-lg hover:bg-white/10 text-sky-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Технологическая лента стыка */}
          <section className="rounded-xl border border-slate-200 bg-white p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Свариваемые элементы</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {joint.elem1Name || 'Труба'} / {joint.elem2Name || 'Труба'}
              </div>
              <div className="text-[11px] text-slate-500">
                {joint.elem1Material || '—'} · {joint.elem2Material || '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Сварка и клеймо</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {joint.weldingType || '—'} · {joint.welderStamp || '—'}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {formatDateDDMMYY(joint.weldingDate)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Температура при сварке</div>
              <div className="font-semibold text-slate-800 mt-0.5 font-mono">
                {joint.ambientTemp || 'Не указана'}
              </div>
              <div className="text-[11px] text-slate-500">
                Уровень качества {form.siteProfile.qualityLevel}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Первичный ВИК</div>
              <div className="font-semibold text-slate-800 mt-0.5 font-mono">
                {form.priorVikNumber ? `№ ${form.priorVikNumber}` : joint.vikResult || 'Нет данных'}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {form.priorVikDate ? formatDateDDMMYY(form.priorVikDate) : ''}
              </div>
            </div>
          </section>

          {/* Предупреждения НТД */}
          {(form.siteProfile.coldWeather.isColdWeather ||
            (!form.siteProfile.hasPriorVikPassed && method !== 'ВИК') ||
            form.siteProfile.reRepairProhibited ||
            form.siteProfile.isDirectBranch) && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs text-amber-950">
              {form.siteProfile.coldWeather.isColdWeather && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Snowflake className="w-4 h-4 text-sky-700 shrink-0" />
                    <span className="font-medium">{form.siteProfile.coldWeather.summaryText}</span>
                  </div>
                  {!form.siteProfile.coldWeather.holdSatisfied && canEdit && (
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.bypassColdHold}
                        onChange={(e) => form.setBypassColdHold(e.target.checked)}
                        className="rounded border-amber-400"
                      />
                      <span>Подтвердить проведение НК после фактической выдержки</span>
                    </label>
                  )}
                </div>
              )}

              {!form.siteProfile.hasPriorVikPassed && method !== 'ВИК' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      ВИК со статусом «Годен» не зарегистрирован. По СТО Газпром физический НК выполняется после ВИК.
                    </span>
                  </div>
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.bypassVikCheck}
                        onChange={(e) => form.setBypassVikCheck(e.target.checked)}
                        className="rounded border-amber-400"
                      />
                      <span>ВИК подтверждён бумажным актом</span>
                    </label>
                  )}
                </div>
              )}

              {form.siteProfile.reRepairProhibited && (
                <div className="flex items-center gap-2 text-rose-800 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Стык уже проходил ремонт. Повторный ремонт участка запрещён — при недопустимом дефекте выбирайте «Вырезать».
                  </span>
                </div>
              )}

              {form.siteProfile.isDirectBranch && form.siteProfile.branchRuleLabel && (
                <div className="text-[11px] font-medium text-amber-900">
                  {form.siteProfile.branchRuleLabel}
                </div>
              )}
            </section>
          )}

          {/* Основные реквизиты заключения и специалисты */}
          <section className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">№ заключения</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.reportNumber}
                  onChange={(e) => form.setReportNumber(e.target.value)}
                  placeholder="РК-010/25"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Дата заключения</label>
                <input
                  type="date"
                  disabled={!canEdit}
                  value={form.reportDate}
                  onChange={(e) => form.setReportDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Этап контроля</label>
                <select
                  disabled={!canEdit}
                  value={form.stage}
                  onChange={(e) =>
                    form.setStage(e.target.value as 'primary' | 'repair' | 'duplicate')
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="primary">Первичный</option>
                  <option value="repair">После ремонта</option>
                  <option value="duplicate">Дублирующий</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Итоговая оценка</label>
                <select
                  disabled={!canEdit}
                  value={form.result}
                  onChange={(e) => form.setResult(e.target.value as ControlResult)}
                  className={`w-full px-2.5 py-1.5 rounded-lg border font-bold ${
                    form.result === 'Годен'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : form.result === 'Ремонт'
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : form.result === 'Вырезать'
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  <option value="Годен">Годен</option>
                  <option value="Ремонт">Ремонт</option>
                  <option value="Вырезать">Вырезать</option>
                  <option value="В работе">В работе</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Карта ОТК НК</label>
                <select
                  disabled={!canEdit}
                  value={form.otkCardId}
                  onChange={(e) => form.handleApplyOtkCard(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Без привязки к карте</option>
                  {form.methodOtkCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.otkCode} · {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Шифр ОТК</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.otkCode}
                  onChange={(e) => form.setOtkCode(e.target.value)}
                  placeholder="ОТК-РК-159"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Уровень качества</label>
                <select
                  disabled={!canEdit}
                  value={form.qualityLevel}
                  onChange={(e) => form.setQualityLevel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-semibold"
                >
                  <option value="А">А</option>
                  <option value="В">В</option>
                  <option value="С">С</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Объём контроля, %</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  disabled={!canEdit}
                  value={form.controlVolumePct}
                  onChange={(e) => form.setControlVolumePct(Number(e.target.value) || 100)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Контроль провёл</span>
                  {form.conductCandidates.length > 0 && canEdit && (
                    <select
                      value={form.conductedById}
                      onChange={(e) => form.handleSelectConductor(e.target.value)}
                      className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 text-[11px]"
                    >
                      <option value="">Выбрать из штата...</option>
                      {form.conductCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName} · {p.certLevel} ур.
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.conductedByName}
                    onChange={(e) => form.setConductedByName(e.target.value)}
                    placeholder="ФИО дефектоскописта"
                    className="col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.conductedByLevel}
                    onChange={(e) => form.setConductedByLevel(e.target.value)}
                    placeholder="Ур."
                    className="col-span-1 px-2 py-1.5 rounded-lg border border-slate-300 font-mono text-center"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.conductedByCert}
                    onChange={(e) => form.setConductedByCert(e.target.value)}
                    placeholder="№ удост."
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Заключение выдал</span>
                  {form.issueCandidates.length > 0 && canEdit && (
                    <select
                      value={form.issuedById}
                      onChange={(e) => form.handleSelectIssuer(e.target.value)}
                      className="px-2 py-0.5 rounded border border-slate-300 bg-slate-50 text-[11px]"
                    >
                      <option value="">Выбрать из штата...</option>
                      {form.issueCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName} · {p.certLevel} ур.
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.issuedByName}
                    onChange={(e) => form.setIssuedByName(e.target.value)}
                    placeholder="ФИО специалиста"
                    className="col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.issuedByLevel}
                    onChange={(e) => form.setIssuedByLevel(e.target.value)}
                    placeholder="Ур."
                    className="col-span-1 px-2 py-1.5 rounded-lg border border-slate-300 font-mono text-center"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.issuedByCert}
                    onChange={(e) => form.setIssuedByCert(e.target.value)}
                    placeholder="№ удост."
                    className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={form.isDno}
                  onChange={(e) => form.setIsDno(e.target.checked)}
                  className="rounded border-slate-300 text-[#1e3799]"
                />
                <span className="font-semibold text-slate-700">Допуск по ДНО</span>
              </label>

              <button
                type="button"
                onClick={() => form.setShowSketchAlways((prev) => !prev)}
                className="text-[11px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
              >
                {form.showSketchAlways || needsDefectAndSketch
                  ? 'Скрыть развёртку стыка'
                  : 'Открыть развёртку стыка'}
              </button>
            </div>
            {/* Реквизиты печатного бланка Приложения Г */}
            <details className="pt-2 border-t border-slate-100">
              <summary className="text-[11px] font-semibold text-slate-600 cursor-pointer select-none hover:text-[#1e3799]">
                Реквизиты шапки и таблицы печатного бланка
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2.5">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Название трассы</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={String(form.methodParams.routeName ?? '')}
                    onChange={(e) =>
                      form.setMethodParams((prev) => ({ ...prev, routeName: e.target.value }))
                    }
                    placeholder={props.lineItem?.lineName || joint.objectName || 'Авто из объекта'}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Участок трубопровода, километраж
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={String(form.methodParams.pipelineSection ?? '')}
                    onChange={(e) =>
                      form.setMethodParams((prev) => ({ ...prev, pipelineSection: e.target.value }))
                    }
                    placeholder={joint.contour || 'Авто из контура / линии'}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Обозначение стыка для бланка
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={String(form.methodParams.jointWeldJournalLabel ?? '')}
                    onChange={(e) =>
                      form.setMethodParams((prev) => ({
                        ...prev,
                        jointWeldJournalLabel: e.target.value,
                      }))
                    }
                    placeholder={marking}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Диаметр и толщина для бланка
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={String(form.methodParams.pipeSizeDisplay ?? '')}
                    onChange={(e) =>
                      form.setMethodParams((prev) => ({ ...prev, pipeSizeDisplay: e.target.value }))
                    }
                    placeholder={`${joint.diameterMm}×${joint.wallThickness}`}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                {method !== 'ВИК' && (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Заключение по ВИК №
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={form.priorVikNumber}
                        onChange={(e) => form.setPriorVikNumber(e.target.value)}
                        placeholder="№ заключения ВИК"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Дата заключения ВИК
                      </label>
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={form.priorVikDate}
                        onChange={(e) => form.setPriorVikDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                  </>
                )}
              </div>
            </details>
          </section>

          <MethodParamsAndDefectsPanel
            method={method}
            diameterMm={joint.diameterMm}
            equipmentSnapshot={form.equipmentSnapshot}
            onChangeSnapshot={(patch) =>
              form.setEquipmentSnapshot((prev) => ({ ...prev, ...patch }))
            }
            methodParams={form.methodParams}
            onChangeMethodParam={(k, v) =>
              form.setMethodParams((prev) => ({ ...prev, [k]: v }))
            }
            defects={form.defects}
            onChangeDefects={form.setDefects}
            methodEquipment={form.methodEquipment}
            canEdit={canEdit}
            requireDefectHighlight={needsDefectAndSketch && form.defects.length === 0}
          />

          {(needsDefectAndSketch ||
            form.showSketchAlways ||
            form.sketchData.markers.length > 0) && (
            <JointUnwrapSketchEditor
              facilityId={facilityId}
              conclusionId={existingConclusion?.id}
              jointNumber={joint.jointNumber}
              jointMarking={marking}
              rdCode={joint.rdCode}
              diameterMm={joint.diameterMm}
              method={method}
              reportNumber={form.reportNumber}
              reportDate={form.reportDate}
              sketchData={form.sketchData}
              onChange={form.setSketchData}
              libraryDocs={libraryDocs}
              canEdit={canEdit}
              onUploadDoc={onUploadDoc}
              onAttachUploadedDoc={(doc) => {
                form.setAttachedDocs((prev) =>
                  prev.some((a) => a.doc.id === doc.id)
                    ? prev
                    : [...prev, { doc, role: 'DEFECT_SKETCH' }]
                );
              }}
              onPreviewDoc={onPreviewDoc}
              onError={(msg) => form.setErrorMsg(msg)}
              requireSketchHighlight={
                needsDefectAndSketch &&
                form.sketchData.markers.length === 0 &&
                form.sketchData.photoDocIds.length === 0
              }
            />
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
            <label className="block font-semibold text-slate-700 mb-1">
              Примечание по контролю
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={form.notes}
              onChange={(e) => form.setNotes(e.target.value)}
              placeholder="Дополнительные сведения для журнала Д.2 и бланка Г"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300"
            />
          </section>

          <LabConclusionScanWidget
            facilityId={facilityId}
            conclusionId={existingConclusion?.id}
            reportNumber={form.reportNumber}
            reportDate={form.reportDate}
            method={method}
            jointMarking={marking}
            rdCode={joint.rdCode}
            libraryDocs={libraryDocs}
            attachedDocs={form.attachedDocs}
            canEdit={canEdit}
            onAttachDoc={(doc, role) =>
              form.setAttachedDocs((prev) =>
                prev.some((a) => a.doc.id === doc.id) ? prev : [...prev, { doc, role }]
              )
            }
            onDetachDoc={(docId) =>
              form.setAttachedDocs((prev) => prev.filter((a) => a.doc.id !== docId))
            }
            onUploadDoc={onUploadDoc}
            onPreviewDoc={onPreviewDoc}
            onError={(msg) => form.setErrorMsg(msg)}
          />
        </div>

        <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            {form.errorMsg && (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{form.errorMsg}</span>
              </div>
            )}
            {!form.errorMsg && form.savedNotice && (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{form.savedNotice}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRequestClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Закрыть
            </button>

            <button
              type="button"
              onClick={() => {
                const previewConc = form.buildPreviewConclusion() || existingConclusion;
                if (previewConc) onOpenPrintFormG(previewConc);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-[#1e3799] hover:bg-blue-100 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Печать формы Г</span>
            </button>

            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={form.saving}
                  onClick={() => void form.handleSave(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1e3799] bg-white hover:bg-blue-50 disabled:border-slate-300 disabled:text-slate-400 text-[#1e3799] text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{form.saving ? 'Сохранение...' : 'Сохранить'}</span>
                </button>
                <button
                  type="button"
                  disabled={form.saving}
                  onClick={() => void form.handleSave(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{form.saving ? 'Сохранение...' : 'Сохранить и печать Г'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
