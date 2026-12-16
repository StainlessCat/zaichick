import { useModalDismiss } from '../hooks/useModalDismiss';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CloudSun,
  Gauge,
  Layers,
  Lock,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import {
  ControlResult,
  InspectorProfile,
  JointType,
  NdtMethod,
  UserAccount,
  WelderProfile,
  WeldJoint,
} from '../types/welding';
import {
  calculateEquivalentDiaInch,
  fetchAmbientTemperatureAuto,
  formatDateDDMMYY,
  getEpcWallThicknessFactor,
  GOST_16037_JOINT_TYPES,
  mmToInchDiameter,
  NAKS_WELDING_POSITIONS,
} from '../utils/weldingLogic';
import {
  filterBulkPatchByRole,
  getUserRolePermissions,
} from '../utils/rbac';
import { AppContext } from '../context/AppContext';
import {
  SmartAutocompleteInput,
  type SmartAutocompleteOption,
} from './passport/SmartAutocompleteInput';

interface BulkEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedJoints: WeldJoint[];
  welders: WelderProfile[];
  inspectors: InspectorProfile[];
  facilityCoords: {
    latitude: number;
    longitude: number;
    weatherArchive?: Record<string, string>;
    weatherStation?: string;
  };
  currentUser?: UserAccount;
  onApplyBulkUpdate: (patch: Partial<WeldJoint>) => void;
}

export const BulkEditModal: React.FC<BulkEditModalProps> = ({
  isOpen,
  onClose,
  selectedJoints,
  welders,
  inspectors,
  facilityCoords,
  currentUser,
  onApplyBulkUpdate,
}) => {
  const appCtx = useContext(AppContext);
  const allTestCircuits = appCtx?.testCircuits ?? [];
  const responsibleForemen = appCtx?.responsibleForemen ?? [];

  const rbac = getUserRolePermissions(currentUser);
  const canSaveAnyBulk =
    rbac.canEditPrepAndWeldingFields ||
    rbac.canEditNdtFields ||
    rbac.canManageTestCircuits;

  const selectedObjectNames = useMemo(
    () => Array.from(new Set(selectedJoints.map((j) => j.objectName).filter(Boolean))),
    [selectedJoints]
  );

  const availableCircuitsForSelection = useMemo(() => {
    if (selectedObjectNames.length === 1) {
      return allTestCircuits.filter((c) => c.objectName === selectedObjectNames[0]);
    }
    return allTestCircuits;
  }, [allTestCircuits, selectedObjectNames]);

  const getTodayIso = () => new Date().toISOString().slice(0, 10);
  const isSingleJointMode = selectedJoints.length === 1;
  const singleJoint = isSingleJointMode ? selectedJoints[0] : null;

  // Полный ряд стандартных наружных диаметров трубопроводов
  const STANDARD_OUTER_DIAMETERS_MM = useMemo(
    () => [
      12, 14, 16, 18, 20, 21.3, 25, 26, 28, 32, 33.7, 38, 42, 45, 48.3, 57,
      60.3, 76, 89, 102, 108, 114.3, 133, 159, 165, 168.3, 180, 219, 245, 273,
      325, 355.6, 377, 426, 457, 508, 530, 610, 630, 720, 820, 920, 1020, 1120,
      1220, 1320, 1420, 1520, 1620, 1720, 1820,
    ],
    []
  );

  // Флаги включения конкретных полей для массовой замены
  const [enableDiameter, setEnableDiameter] = useState(false);
  const [diameterMm, setDiameterMm] = useState<number>(159);
  const [wallThickness, setWallThickness] = useState<number>(8.0);

  const [enableJointType, setEnableJointType] = useState(false);
  const [jointType, setJointType] = useState<JointType>('Монтажный');

  const [enableWelder, setEnableWelder] = useState(
    rbac.canEditPrepAndWeldingFields
  );
  const [selectedStamp, setSelectedStamp] = useState<string>(
    welders[0]?.stamp || 'А142'
  );

  const [enableResponsiblePerson, setEnableResponsiblePerson] = useState(false);
  const [responsiblePerson, setResponsiblePerson] = useState<string>('');

  const [enableWeldingDate, setEnableWeldingDate] = useState(false);
  const [weldingDate, setWeldingDate] = useState<string>(() => getTodayIso());
  const [ambientTemp, setAmbientTemp] = useState<string>('');
  const [weatherSource, setWeatherSource] = useState<string>('');
  const [loadingWeather, setLoadingWeather] = useState(false);

  const [enableWeldingSpecs, setEnableWeldingSpecs] = useState(false);
  const [weldingType, setWeldingType] = useState<string>('РАД+РД');
  const [gostJointType, setGostJointType] = useState<string>('С17');
  const [weldingPosition, setWeldingPosition] = useState<string>('В1');
  const [weldingMaterials, setWeldingMaterials] = useState<string>(
    'Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0'
  );
  const [techCardNumber, setTechCardNumber] = useState<string>('ТК-045-РАД/РД-01');

  const [enableVik, setEnableVik] = useState(
    !rbac.canEditPrepAndWeldingFields && rbac.canEditNdtFields
  );
  const [vikResult, setVikResult] = useState<ControlResult>('Годен');
  const [vikDate, setVikDate] = useState<string>(() => getTodayIso());
  const [vikInspector, setVikInspector] = useState<string>(
    inspectors[0]?.fullName || 'Лебедев К.М.'
  );

  const [enableNdt, setEnableNdt] = useState(false);
  const [ndtType, setNdtType] = useState<NdtMethod>('РК');
  const [ndtResult, setNdtResult] = useState<ControlResult>('Годен');
  const [ndtDate, setNdtDate] = useState<string>(() => getTodayIso());
  const [ndtInspector, setNdtInspector] = useState<string>(
    inspectors[0]?.fullName || 'Лебедев К.М.'
  );

  const [enableTestCircuit, setEnableTestCircuit] = useState(
    !rbac.canEditPrepAndWeldingFields &&
      !rbac.canEditNdtFields &&
      rbac.canManageTestCircuits
  );
  const [selectedTestCircuitId, setSelectedTestCircuitId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const today = getTodayIso();
    setWeldingDate(singleJoint?.weldingDate || today);
    setVikDate(singleJoint?.vikDate || today);
    setNdtDate(singleJoint?.ndtDate || today);
    setAmbientTemp(singleJoint?.ambientTemp || '');
    setWeatherSource(singleJoint?.weatherSource || '');
    if (singleJoint?.diameterMm) setDiameterMm(singleJoint.diameterMm);
    if (singleJoint?.wallThickness) setWallThickness(singleJoint.wallThickness);
    if (singleJoint?.welderStamp) setSelectedStamp(singleJoint.welderStamp);
    setResponsiblePerson(singleJoint?.responsiblePerson || '');

    if (!rbac.canEditPrepAndWeldingFields) {
      setEnableDiameter(false);
      setEnableJointType(false);
      setEnableWelder(false);
      setEnableResponsiblePerson(false);
      setEnableWeldingDate(false);
      setEnableWeldingSpecs(false);
      if (rbac.canEditNdtFields) {
        setEnableVik(true);
      } else if (rbac.canManageTestCircuits) {
        setEnableTestCircuit(true);
      }
    }
    if (!rbac.canEditNdtFields) {
      setEnableVik(false);
      setEnableNdt(false);
    }
    if (!rbac.canManageTestCircuits) {
      setEnableTestCircuit(false);
    }
  }, [
    isOpen,
    singleJoint,
    rbac.canEditPrepAndWeldingFields,
    rbac.canEditNdtFields,
    rbac.canManageTestCircuits,
  ]);

  // Автоподстановка температуры из архива метеостанции объекта при смене даты сварки
  useEffect(() => {
    if (!isOpen || !enableWeldingDate || !weldingDate) return;
    const archivedVal = facilityCoords.weatherArchive?.[weldingDate];
    if (archivedVal !== undefined && String(archivedVal).trim() !== '') {
      const raw = String(archivedVal).trim();
      const num = Number(raw);
      const fmt =
        !raw.startsWith('+') && !raw.startsWith('-') && !Number.isNaN(num) && num > 0
          ? `+${num}`
          : raw;
      setAmbientTemp(fmt);
      setWeatherSource(
        facilityCoords.weatherStation
          ? `Архив метеостанции ${facilityCoords.weatherStation}`
          : 'Архив метеостанции объекта'
      );
    }
  }, [isOpen, enableWeldingDate, weldingDate, facilityCoords.weatherArchive, facilityCoords.weatherStation]);

  const isDirty = Boolean(
    enableDiameter ||
    enableJointType ||
    enableWelder ||
    enableResponsiblePerson ||
    enableWeldingDate ||
    enableWeldingSpecs ||
    enableVik ||
    enableNdt ||
    enableTestCircuit
  );

  const { handleRequestClose } = useModalDismiss({
    isOpen,
    isDirty,
    onClose,
    confirmMessage: 'В форме массового редактирования есть не применённые параметры. Закрыть без сохранения?',
  });

  if (!isOpen) return null;

  const activeWelder = welders.find((w) => w.stamp === selectedStamp);

  const handleAutoWeather = async () => {
    setLoadingWeather(true);
    const res = await fetchAmbientTemperatureAuto(
      facilityCoords.latitude,
      facilityCoords.longitude,
      weldingDate,
      facilityCoords.weatherArchive,
      { stationName: facilityCoords.weatherStation }
    );
    setAmbientTemp(res.tempC);
    setWeatherSource(res.source);
    setLoadingWeather(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveAnyBulk) return;
    const rawPatch: Partial<WeldJoint> = {};

    if (rbac.canEditPrepAndWeldingFields) {
      if (enableDiameter) {
        rawPatch.diameterMm = Number(diameterMm);
        rawPatch.diameterInch = mmToInchDiameter(Number(diameterMm));
        rawPatch.equivDiameterInch = calculateEquivalentDiaInch(
          Number(diameterMm),
          Number(wallThickness)
        );
        rawPatch.wallThickness = Number(wallThickness);
      }

      if (enableJointType) {
        rawPatch.jointType = jointType;
      }

      if (enableWelder && activeWelder) {
        rawPatch.welderStamp = activeWelder.stamp;
        rawPatch.welderStampsList = activeWelder.isBrigade
          ? activeWelder.brigadeMembers && activeWelder.brigadeMembers.length > 0
            ? activeWelder.brigadeMembers
            : [activeWelder.stamp]
          : [activeWelder.stamp];
        rawPatch.brigadeStamp = activeWelder.isBrigade ? activeWelder.stamp : '';
        rawPatch.welderFullName = activeWelder.fullName;
        rawPatch.welderCertNumber = activeWelder.certNumber;
      }

      if (enableResponsiblePerson) {
        rawPatch.responsiblePerson = responsiblePerson.trim();
      }

      if (enableWeldingDate) {
        rawPatch.weldingDate = weldingDate;
        if (ambientTemp.trim() !== '') {
          rawPatch.ambientTemp = ambientTemp.trim();
        }
        if (weatherSource) {
          rawPatch.weatherSource = weatherSource;
        }
      }

      if (enableWeldingSpecs) {
        rawPatch.weldingType = weldingType;
        rawPatch.gostJointType = gostJointType;
        rawPatch.weldingPosition = weldingPosition;
        rawPatch.weldingMaterials = weldingMaterials;
        rawPatch.techCardNumber = techCardNumber;
      }
    }

    if (rbac.canEditNdtFields) {
      if (enableVik) {
        rawPatch.vikResult = vikResult;
        rawPatch.vikDate = vikDate;
        rawPatch.vikInspector = vikInspector;
      }

      if (enableNdt) {
        rawPatch.ndtType = ndtType;
        rawPatch.ndtResult = ndtResult;
        rawPatch.ndtDate = ndtDate;
        rawPatch.ndtInspector = ndtInspector;
      }
    }

    if (rbac.canManageTestCircuits && enableTestCircuit) {
      if (selectedTestCircuitId === '__CLEAR__') {
        rawPatch.testCircuitId = null;
        rawPatch.contour = '';
      } else if (selectedTestCircuitId) {
        const matchedCircuit = allTestCircuits.find((c) => c.id === selectedTestCircuitId);
        rawPatch.testCircuitId = selectedTestCircuitId;
        if (matchedCircuit) {
          rawPatch.contour = matchedCircuit.name;
        }
      }
    }

    const patch = currentUser
      ? filterBulkPatchByRole(rawPatch, currentUser)
      : rawPatch;

    onApplyBulkUpdate(patch);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Массовое редактирование стыков"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 zaychick-drawer-backdrop"
        onClick={handleRequestClose}
      />

      <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl shadow-lg border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden zaychick-drawer-panel">
        {/* Шапка цвета #1e3799 */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-sky-300" />
            <div>
              <h2 className="font-display text-base font-bold">
                {isSingleJointMode && singleJoint
                  ? `Быстрое редактирование стыка № ${singleJoint.jointNumber}`
                  : `Массовое редактирование стыков · ${selectedJoints.length} шт.`}
              </h2>
              <p className="text-xs text-sky-200">
                {isSingleJointMode
                  ? `Правка параметров выбранного стыка · ${rbac.categoryLabel}`
                  : `Групповое изменение полей с учётом прав доступа · ${rbac.categoryLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Закрыть массовое редактирование"
            className="p-1.5 rounded-lg text-sky-100 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Предупреждение о защите номера стыка и статус Field-Level RBAC */}
          <div className="flex flex-col gap-2 p-3.5 rounded-lg bg-[#e8f1fc] border border-[#1e3799]/25 text-xs text-slate-800">
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#1e3799] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#1e3799]">
                  Номер стыка заблокирован от группового изменения.
                </span>{' '}
                Выбрано стыков:{' '}
                <span className="font-mono font-semibold">
                  {selectedJoints.map((j) => `${j.uniqueLineId} [ст.${j.jointNumber}]`).join(', ')}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sky-200/80">
              <span className="inline-flex items-center gap-1 font-semibold text-[#1e3799]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Роль: {rbac.categoryLabel}</span>
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    rbac.canEditPrepAndWeldingFields
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                      : 'bg-white/80 border-slate-200 text-slate-500'
                  }`}
                >
                  {rbac.canEditPrepAndWeldingFields ? (
                    <Unlock className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Lock className="w-3 h-3 text-slate-400" />
                  )}
                  <span>Подготовка/Сварка</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    rbac.canEditNdtFields
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                      : 'bg-white/80 border-slate-200 text-slate-500'
                  }`}
                >
                  {rbac.canEditNdtFields ? (
                    <Unlock className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Lock className="w-3 h-3 text-slate-400" />
                  )}
                  <span>ВИК / НК</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    rbac.canManageTestCircuits
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold'
                      : 'bg-white/80 border-slate-200 text-slate-500'
                  }`}
                >
                  {rbac.canManageTestCircuits ? (
                    <Unlock className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Lock className="w-3 h-3 text-slate-400" />
                  )}
                  <span>Контуры</span>
                </span>
              </div>
            </div>
          </div>

          {/* Блок полей подготовки и сварки (доступно Инженеру ПТО) */}
          <fieldset
            disabled={!rbac.canEditPrepAndWeldingFields}
            className={`space-y-5 border-0 p-0 m-0 min-w-0 ${
              !rbac.canEditPrepAndWeldingFields
                ? 'opacity-65 pointer-events-none select-none'
                : ''
            }`}
          >
          {/* 1. Назначение клейма сварщика */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enableWelder}
                onChange={(e) => setEnableWelder(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
              />
              <span className="text-sm font-bold text-slate-900">
                Присвоить клеймо сварщика, ФИО и № удостоверения НАКС
              </span>
            </label>

            {enableWelder && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 pl-6">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Выберите клеймо сварщика
                  </label>
                  <select
                    value={selectedStamp}
                    onChange={(e) => setSelectedStamp(e.target.value)}
                    aria-label="Выберите клеймо сварщика для массового назначения"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
                  >
                    {welders.map((w) => (
                      <option key={w.stamp} value={w.stamp}>
                        {w.stamp} — {w.fullName} ({w.certNumber})
                      </option>
                    ))}
                  </select>
                </div>
                {activeWelder && (
                  <div className="p-2.5 rounded bg-white border border-slate-200 text-xs space-y-1">
                    <div className="text-slate-500">
                      ФИО: <span className="font-semibold text-slate-800">{activeWelder.fullName}</span>
                    </div>
                    <div className="text-slate-500">
                      НАКС: <span className="font-mono text-slate-800">{activeWelder.certNumber}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 1б. Ответственное лицо (прораб / мастер) — независимо от сварщика */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enableResponsiblePerson}
                onChange={(e) => setEnableResponsiblePerson(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
              />
              <span className="text-sm font-bold text-slate-900">
                Назначить ответственное лицо
              </span>
            </label>

            {enableResponsiblePerson && (
              <div className="pt-1 pl-6 space-y-1.5">
                <label className="block text-xs font-medium text-slate-600">
                  Ответственный мастер / прораб из реестра или вручную
                </label>
                <SmartAutocompleteInput
                  value={responsiblePerson}
                  onChangeText={setResponsiblePerson}
                  onSelectOption={(opt) => setResponsiblePerson(opt.value)}
                  options={responsibleForemen
                    .filter((f) => {
                      const q = responsiblePerson.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        f.fullName.toLowerCase().includes(q) ||
                        (f.position || '').toLowerCase().includes(q) ||
                        (f.naksLevel || '').toLowerCase().includes(q) ||
                        (f.certNumber || '').toLowerCase().includes(q) ||
                        (f.opoGroups || []).some((g) => g.group.toLowerCase().includes(q))
                      );
                    })
                    .map(
                      (f): SmartAutocompleteOption => {
                        const metaParts: string[] = [];
                        if (f.position) metaParts.push(f.position);
                        if (f.certNumber) {
                          metaParts.push(
                            `Уд. № ${f.certNumber}${
                              f.naksExpiryDate
                                ? ` до ${formatDateDDMMYY(f.naksExpiryDate)}`
                                : f.certDate
                                  ? ` от ${formatDateDDMMYY(f.certDate)}`
                                  : ''
                            }`
                          );
                        }
                        return {
                          key: f.id,
                          value: f.fullName,
                          label: f.fullName,
                          accentLabel: f.naksLevel || undefined,
                          meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
                        };
                      }
                    )}
                  placeholder="Выберите ответственное лицо или введите ФИО"
                  ariaLabel="Ответственное лицо"
                  showChevron
                  emptyText="Нет записей в реестре ответственных лиц"
                  inputClassName="px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-medium"
                />
              </div>
            )}
          </div>

          {/* 2. Изменение диаметра и толщины стенки */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enableDiameter}
                onChange={(e) => setEnableDiameter(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
              />
              <span className="text-sm font-bold text-slate-900">
                Изменить диаметр и толщину стенки
              </span>
            </label>

            {enableDiameter && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1 pl-6">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Диаметр, мм
                  </label>
                  <select
                    value={diameterMm}
                    onChange={(e) => setDiameterMm(Number(e.target.value))}
                    aria-label="Диаметр, мм"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
                  >
                    {STANDARD_OUTER_DIAMETERS_MM.map((d) => (
                      <option key={d} value={d}>
                        {d} мм · {mmToInchDiameter(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Дюйм-диаметр
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={mmToInchDiameter(diameterMm)}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-md text-xs font-mono text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Толщина стенки, мм
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="2"
                    max="60"
                    value={wallThickness}
                    onChange={(e) => setWallThickness(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Экв. дюйм
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${calculateEquivalentDiaInch(diameterMm, wallThickness)}" · K=${getEpcWallThicknessFactor(wallThickness)}`}
                    title="Эквивалентный дюйм-диаметр по отраслевой шкале с учётом толщины стенки"
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-md text-xs font-mono font-semibold text-[#1e3799]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 3. Дата сварки и автоматическая температура воздуха */}
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enableWeldingDate}
                onChange={(e) => setEnableWeldingDate(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
              />
              <span className="text-sm font-bold text-slate-900">
                Установить дату сварки и температуру окружающей среды
              </span>
            </label>

            {enableWeldingDate && (
              <div className="space-y-2 pt-1 pl-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Дата сварки (ДД.ММ.ГГ:{' '}
                      <span className="font-mono font-bold text-[#1e3799]">
                        {formatDateDDMMYY(weldingDate)}
                      </span>
                      )
                    </label>
                    <input
                      type="date"
                      value={weldingDate}
                      onChange={(e) => setWeldingDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Температура среды, °C
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={ambientTemp}
                        onChange={(e) => setAmbientTemp(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
                      />
                      <button
                        type="button"
                        onClick={handleAutoWeather}
                        disabled={loadingWeather}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-md bg-[#1e3799] text-white text-xs font-medium hover:bg-[#15276e] whitespace-nowrap shrink-0"
                      >
                        <CloudSun className="w-3.5 h-3.5" />
                        <span>{loadingWeather ? '...' : 'Авто-метео'}</span>
                      </button>
                    </div>
                  </div>
                </div>
                {weatherSource && (
                  <div className="text-[11px] text-[#1e3799] font-medium">
                    Получено: {weatherSource}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4. Тип стыка и параметры технологии сварки */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableJointType}
                  onChange={(e) => setEnableJointType(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1e3799]"
                />
                <span className="text-xs font-bold text-slate-900">Изменить тип стыка</span>
              </label>
              {enableJointType && (
                <select
                  value={jointType}
                  onChange={(e) => setJointType(e.target.value as JointType)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-xs"
                >
                  <option value="Монтажный">Монтажный</option>
                  <option value="Цеховой">Цеховой</option>
                </select>
              )}
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableWeldingSpecs}
                  onChange={(e) => setEnableWeldingSpecs(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1e3799]"
                />
                <span className="text-xs font-bold text-slate-900">
                  Вид сварки, ГОСТ 16037-80, Положение НАКС и ТК
                </span>
              </label>
              {enableWeldingSpecs && (
                <div className="space-y-2">
                  <select
                    value={weldingType}
                    onChange={(e) => setWeldingType(e.target.value)}
                    aria-label="Вид сварки (массовое ред.)"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  >
                    <option value="РАД+РД">РАД+РД (комбинированная)</option>
                    <option value="РАД">РАД (аргонодуговая)</option>
                    <option value="РД">РД (ручная дуговая)</option>
                    <option value="МП">МП (механизированная)</option>
                  </select>
                  <select
                    value={gostJointType}
                    onChange={(e) => setGostJointType(e.target.value)}
                    aria-label="Тип сварного соединения по ГОСТ 16037-80 (массовое ред.)"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                  >
                    {GOST_16037_JOINT_TYPES.map((g) => (
                      <option key={g.code} value={g.code}>
                        {g.description}
                      </option>
                    ))}
                  </select>
                  <select
                    value={weldingPosition}
                    onChange={(e) => setWeldingPosition(e.target.value)}
                    aria-label="Положение по НАКС (массовое ред.)"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                  >
                    {NAKS_WELDING_POSITIONS.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.description}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={techCardNumber}
                    onChange={(e) => setTechCardNumber(e.target.value)}
                    placeholder="№ тех. карты"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  />
                </div>
              )}
            </div>
          </div>
          </fieldset>

          {/* 5. Массовое проставление результатов ВИК и НК */}
          <fieldset
            disabled={!rbac.canEditNdtFields}
            className={
              !rbac.canEditNdtFields
                ? 'opacity-70 pointer-events-none select-none'
                : ''
            }
          >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableVik}
                  onChange={(e) => setEnableVik(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1e3799]"
                />
                <span className="text-xs font-bold text-slate-900">Проставить контроль ВИК</span>
              </label>
              {enableVik && (
                <div className="space-y-2">
                  <select
                    value={vikResult}
                    onChange={(e) => setVikResult(e.target.value as ControlResult)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                  >
                    <option value="Годен">Годен</option>
                    <option value="Ремонт">Ремонт</option>
                    <option value="Вырезать">Вырезать</option>
                    <option value="В работе">В работе</option>
                  </select>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Дата ВИК:</span>
                    <span className="font-mono font-semibold text-[#1e3799]">
                      {formatDateDDMMYY(vikDate)}
                    </span>
                  </div>
                  <input
                    type="date"
                    value={vikDate}
                    onChange={(e) => setVikDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                  />
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableNdt}
                  onChange={(e) => setEnableNdt(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1e3799]"
                />
                <span className="text-xs font-bold text-slate-900">Проставить контроль НК</span>
              </label>
              {enableNdt && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={ndtType}
                      onChange={(e) => setNdtType(e.target.value as NdtMethod)}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    >
                      <option value="РК">РК</option>
                      <option value="УЗК">УЗК</option>
                      <option value="РК+УЗК">РК+УЗК</option>
                      <option value="ПВК">ПВК</option>
                    </select>
                    <select
                      value={ndtResult}
                      onChange={(e) => setNdtResult(e.target.value as ControlResult)}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    >
                      <option value="Годен">Годен</option>
                      <option value="Ремонт">Ремонт</option>
                      <option value="Вырезать">Вырезать</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Дата НК:</span>
                    <span className="font-mono font-semibold text-[#1e3799]">
                      {formatDateDDMMYY(ndtDate)}
                    </span>
                  </div>
                  <input
                    type="date"
                    value={ndtDate}
                    onChange={(e) => setNdtDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                  />
                </div>
              )}
            </div>
          </div>
          </fieldset>

          {/* 6. Привязка к испытательному контуру (ПТО / СК / Суперадмин) */}
          <fieldset
            disabled={!rbac.canManageTestCircuits}
            className={
              !rbac.canManageTestCircuits
                ? 'opacity-70 pointer-events-none select-none'
                : ''
            }
          >
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableTestCircuit}
                  onChange={(e) => setEnableTestCircuit(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
                />
                <Gauge className="w-4 h-4 text-[#1e3799]" />
                <span className="text-sm font-bold text-slate-900">
                  Назначить испытательный контур
                </span>
              </label>

              {enableTestCircuit && (
                <div className="pl-6 space-y-2">
                  <select
                    value={selectedTestCircuitId}
                    onChange={(e) => setSelectedTestCircuitId(e.target.value)}
                    aria-label="Выбор испытательного контура"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
                  >
                    <option value="">Выберите испытательный контур…</option>
                    <option value="__CLEAR__">Отвязать от контура</option>
                    {availableCircuitsForSelection.map((circuit) => (
                      <option key={circuit.id} value={circuit.id}>
                        {circuit.name}
                        {circuit.sriName ? ` · СРИ: ${circuit.sriName}` : ''}
                        {selectedObjectNames.length > 1 && circuit.objectName
                          ? ` · ${circuit.objectName}`
                          : ''}
                      </option>
                    ))}
                  </select>
                  {availableCircuitsForSelection.length === 0 && (
                    <div className="text-[11px] text-slate-500">
                      Для выбранного объекта испытательные контуры ещё не созданы. Создайте контур в разделе «Испытания».
                    </div>
                  )}
                  {selectedObjectNames.length > 1 && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                      Выбраны стыки разных объектов. Контур может быть назначен только стыкам своего объекта.
                    </div>
                  )}
                </div>
              )}
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={handleRequestClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={!canSaveAnyBulk}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#1e3799] text-white text-xs font-semibold hover:bg-[#15276e] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Check className="w-4 h-4" />
              <span>
                {canSaveAnyBulk
                  ? isSingleJointMode
                    ? 'Применить изменения'
                    : `Применить ко всем · ${selectedJoints.length} ст.`
                  : 'Редактирование недоступно для вашей роли'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
