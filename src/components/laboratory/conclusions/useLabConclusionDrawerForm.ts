import { useEffect, useMemo, useState } from 'react';
import type { SaveLabConclusionInput } from '../../../api/laboratoryApi';
import type {
  LabDefectEntry,
  LabDetailedConclusion,
  LabDocLinkRole,
  LabDocumentMeta,
  LabEquipmentItem,
  LabEquipmentSnapshot,
  LabOtkCard,
  LabPersonnelMember,
  LabSketchData,
} from '../../../types/laboratory';
import type {
  ControlResult,
  InspectorProfile,
  LabConclusionMethodKey,
  ProjectLineItem,
  WeldJoint,
} from '../../../types/welding';
import { evaluateJointSiteNdtProfile } from '../../../utils/laboratoryLogic';

export function useLabConclusionDrawerForm(params: {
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
  onSaveConclusion: (
    input: SaveLabConclusionInput,
    attachedDocsMeta: LabDocumentMeta[]
  ) => Promise<LabDetailedConclusion>;
  onOpenPrintFormG: (conclusion: LabDetailedConclusion) => void;
}) {
  const {
    isOpen,
    facilityId,
    joint,
    lineItem,
    method,
    existingConclusion,
    requestId,
    personnel,
    inspectors,
    equipment,
    otkCards,
    onSaveConclusion,
    onOpenPrintFormG,
  } = params;

  const [stage, setStage] = useState<'primary' | 'repair' | 'duplicate'>('primary');
  const [repairSeq, setRepairSeq] = useState(0);
  const [reportNumber, setReportNumber] = useState('');
  const [reportDate, setReportDate] = useState('');
  const [result, setResult] = useState<ControlResult>('Годен');
  const [isDno, setIsDno] = useState(false);
  const [qualityLevel, setQualityLevel] = useState('А');
  const [controlVolumePct, setControlVolumePct] = useState(100);
  const [otkCardId, setOtkCardId] = useState('');
  const [otkCode, setOtkCode] = useState('');
  const [priorVikNumber, setPriorVikNumber] = useState('');
  const [priorVikDate, setPriorVikDate] = useState('');
  const [conductedById, setConductedById] = useState('');
  const [conductedByName, setConductedByName] = useState('');
  const [conductedByLevel, setConductedByLevel] = useState('II');
  const [conductedByCert, setConductedByCert] = useState('');
  const [issuedById, setIssuedById] = useState('');
  const [issuedByName, setIssuedByName] = useState('');
  const [issuedByLevel, setIssuedByLevel] = useState('II');
  const [issuedByCert, setIssuedByCert] = useState('');
  const [equipmentSnapshot, setEquipmentSnapshot] = useState<LabEquipmentSnapshot>({});
  const [methodParams, setMethodParams] = useState<Record<string, string | number | boolean>>({});
  const [defects, setDefects] = useState<LabDefectEntry[]>([]);
  const [sketchData, setSketchData] = useState<LabSketchData>({
    zeroMarkMode: '12h',
    flowDirection: 'right',
    perimeterMm: 500,
    markers: [],
    photoDocIds: [],
  });
  const [notes, setNotes] = useState('');
  const [attachedDocs, setAttachedDocs] = useState<
    Array<{ doc: LabDocumentMeta; role: LabDocLinkRole }>
  >([]);
  const [bypassVikCheck, setBypassVikCheck] = useState(false);
  const [bypassColdHold, setBypassColdHold] = useState(false);
  const [showSketchAlways, setShowSketchAlways] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !joint) return;
    const today = new Date().toISOString().slice(0, 10);
    const siteProfile = evaluateJointSiteNdtProfile(joint, lineItem, today);
    const legacyEntry = joint.labConclusions?.[method];

    setErrorMsg(null);
    setSavedNotice(null);
    setBypassVikCheck(false);
    setBypassColdHold(false);

    if (existingConclusion) {
      setStage(existingConclusion.stage);
      setRepairSeq(existingConclusion.repairSeq || 0);
      setReportNumber(existingConclusion.reportNumber || '');
      setReportDate(existingConclusion.reportDate || today);
      setResult(existingConclusion.result);
      setIsDno(existingConclusion.isDno);
      setQualityLevel(existingConclusion.qualityLevel || siteProfile.qualityLevel);
      setControlVolumePct(existingConclusion.controlVolumePct || 100);
      setOtkCardId(existingConclusion.otkCardId || '');
      setOtkCode(existingConclusion.otkCode || '');
      setPriorVikNumber(existingConclusion.priorVikNumber || joint.vikReportNumber || '');
      setPriorVikDate(existingConclusion.priorVikDate || joint.vikDate || '');
      setConductedById(existingConclusion.conductedById || '');
      setConductedByName(existingConclusion.conductedByName || '');
      setConductedByLevel(existingConclusion.conductedByLevel || 'II');
      setConductedByCert(existingConclusion.conductedByCert || '');
      setIssuedById(existingConclusion.issuedById || '');
      setIssuedByName(existingConclusion.issuedByName || '');
      setIssuedByLevel(existingConclusion.issuedByLevel || 'II');
      setIssuedByCert(existingConclusion.issuedByCert || '');
      setEquipmentSnapshot(existingConclusion.equipmentSnapshot || {});
      setMethodParams(existingConclusion.methodParams || {});
      setDefects(existingConclusion.defects || []);
      setSketchData(
        existingConclusion.sketchData || {
          zeroMarkMode: siteProfile.recommendedZeroMark,
          flowDirection: 'right',
          perimeterMm: siteProfile.perimeterMm,
          markers: [],
          photoDocIds: [],
        }
      );
      setNotes(existingConclusion.notes || '');
      const links: Array<{ doc: LabDocumentMeta; role: LabDocLinkRole }> = [];
      for (const link of existingConclusion.docLinks || []) {
        const doc =
          link.document || existingConclusion.documents?.find((d) => d.id === link.documentId);
        if (doc) links.push({ doc, role: link.role });
      }
      setAttachedDocs(links);
      setShowSketchAlways(existingConclusion.result !== 'Годен');
    } else {
      const defaultInsp = legacyEntry?.inspector || inspectors[0]?.fullName || '';
      setStage((joint.repairCount ?? 0) > 0 ? 'repair' : 'primary');
      setRepairSeq(joint.repairCount ?? 0);
      setReportNumber(
        legacyEntry?.reportNumber || (method === 'ВИК' ? joint.vikReportNumber || '' : '')
      );
      setReportDate(legacyEntry?.date || (method === 'ВИК' ? joint.vikDate || today : today));
      setResult(
        legacyEntry?.result ||
          (method === 'ВИК' && joint.vikResult && joint.vikResult !== 'Не проводился'
            ? joint.vikResult
            : 'Годен')
      );
      setIsDno(false);
      setQualityLevel(siteProfile.qualityLevel);
      setControlVolumePct(100);
      setOtkCardId('');
      setOtkCode('');
      setPriorVikNumber(joint.labConclusions?.['ВИК']?.reportNumber || joint.vikReportNumber || '');
      setPriorVikDate(joint.labConclusions?.['ВИК']?.date || joint.vikDate || '');
      setConductedById('');
      setConductedByName(defaultInsp);
      setConductedByLevel('II');
      setConductedByCert('');
      setIssuedById('');
      setIssuedByName(defaultInsp);
      setIssuedByLevel('II');
      setIssuedByCert('');
      setEquipmentSnapshot({ ambientTempC: joint.ambientTemp || undefined });
      setMethodParams({});
      setDefects([]);
      setSketchData({
        zeroMarkMode: siteProfile.recommendedZeroMark,
        flowDirection: 'right',
        perimeterMm: siteProfile.perimeterMm,
        markers: [],
        photoDocIds: [],
      });
      setNotes('');
      setAttachedDocs([]);
      setShowSketchAlways(false);
    }
  }, [existingConclusion, inspectors, isOpen, joint, lineItem, method]);

  const siteProfile = useMemo(
    () => (joint ? evaluateJointSiteNdtProfile(joint, lineItem, reportDate) : null),
    [joint, lineItem, reportDate]
  );

  const methodOtkCards = useMemo(
    () => otkCards.filter((c) => c.method === method),
    [method, otkCards]
  );

  const methodEquipment = useMemo(
    () => equipment.filter((e) => e.isActive && e.method === method),
    [equipment, method]
  );

  const conductCandidates = useMemo(
    () =>
      personnel.filter(
        (p) => p.isActive && p.canConduct && p.allowedMethods.includes(method)
      ),
    [method, personnel]
  );

  const issueCandidates = useMemo(
    () =>
      personnel.filter(
        (p) => p.isActive && p.canIssueConclusion && p.allowedMethods.includes(method)
      ),
    [method, personnel]
  );

  const handleApplyOtkCard = (cardId: string) => {
    setOtkCardId(cardId);
    const card = otkCards.find((c) => c.id === cardId);
    if (!card) return;
    setOtkCode(card.otkCode);
    setQualityLevel(card.qualityLevel || qualityLevel);
    const snapPatch: Partial<LabEquipmentSnapshot> = {};
    if (card.sensitivitySpec) snapPatch.sensitivityLevel = card.sensitivitySpec;
    for (const eqId of card.defaultEquipmentIds) {
      const eq = equipment.find((e) => e.id === eqId);
      if (!eq) continue;
      if (eq.category === 'ОБРАЗЕЦ_НО') {
        snapPatch.calibrationBlock = `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`;
      } else if (eq.category === 'ПЭП') {
        snapPatch.probeSpec = `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`;
      } else if (eq.category === 'ИИИ_АППАРАТ') {
        snapPatch.radiationSource = `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`;
      } else {
        snapPatch.deviceName = eq.name;
        snapPatch.deviceSerial = eq.serialOrBatch;
      }
    }
    setEquipmentSnapshot((prev) => ({ ...prev, ...snapPatch }));
  };

  const handleSelectConductor = (persId: string) => {
    setConductedById(persId);
    const p = personnel.find((x) => x.id === persId);
    if (p) {
      setConductedByName(p.fullName);
      setConductedByLevel(p.certLevel);
      setConductedByCert(p.certNumber);
    }
  };

  const handleSelectIssuer = (persId: string) => {
    setIssuedById(persId);
    const p = personnel.find((x) => x.id === persId);
    if (p) {
      setIssuedByName(p.fullName);
      setIssuedByLevel(p.certLevel);
      setIssuedByCert(p.certNumber);
    }
  };

  const handleSave = async (openPrintAfter = false) => {
    if (!joint) return;
    setErrorMsg(null);
    setSavedNotice(null);

    const needsDefectAndSketch = result === 'Ремонт' || result === 'Вырезать';
    if (!reportNumber.trim()) {
      setErrorMsg('Укажите номер заключения.');
      return;
    }
    if (!reportDate) {
      setErrorMsg('Укажите дату заключения.');
      return;
    }
    if (!conductedByName.trim() || !issuedByName.trim()) {
      setErrorMsg('Укажите специалистов в полях «Контроль провёл» и «Заключение выдал».');
      return;
    }
    const hasMeaningfulDefects = defects.some(
      (d) =>
        Boolean(d.defectCode?.trim() || d.defectName?.trim() || d.dimensionsMm?.trim()) ||
        d.verdict !== 'Годен'
    );
    if (needsDefectAndSketch && !hasMeaningfulDefects) {
      setErrorMsg('Для решения «Ремонт» или «Вырезать» внесите хотя бы один дефект.');
      return;
    }
    if (
      needsDefectAndSketch &&
      sketchData.markers.length === 0 &&
      sketchData.photoDocIds.length === 0
    ) {
      setErrorMsg(
        'Для решения «Ремонт» или «Вырезать» отметьте координаты на развёртке стыка или загрузите фото эскиза.'
      );
      return;
    }

    const input: SaveLabConclusionInput = {
      facilityId,
      jointId: joint.id,
      requestId: requestId || existingConclusion?.requestId || null,
      method,
      stage,
      repairSeq: stage === 'repair' ? Math.max(1, repairSeq) : 0,
      reportNumber: reportNumber.trim(),
      reportDate,
      result,
      isDno,
      qualityLevel,
      controlVolumePct,
      otkCardId: otkCardId || null,
      otkCode: otkCode.trim() || null,
      priorVikNumber: priorVikNumber.trim() || null,
      priorVikDate: priorVikDate || null,
      conductedById: conductedById || null,
      conductedByName: conductedByName.trim(),
      conductedByLevel: conductedByLevel.trim(),
      conductedByCert: conductedByCert.trim(),
      issuedById: issuedById || null,
      issuedByName: issuedByName.trim(),
      issuedByLevel: issuedByLevel.trim(),
      issuedByCert: issuedByCert.trim(),
      equipmentSnapshot,
      methodParams,
      defects,
      sketchData,
      notes: notes.trim() || null,
      attachedDocs: attachedDocs.map((a) => ({ documentId: a.doc.id, role: a.role })),
      version: existingConclusion?.version,
      bypassVikCheck,
      bypassColdHold,
    };

    setSaving(true);
    try {
      const saved = await onSaveConclusion(
        input,
        attachedDocs.map((a) => a.doc)
      );
      setSavedNotice(`Заключение ${method} № ${saved.reportNumber} сохранено.`);
      if (openPrintAfter) {
        onOpenPrintFormG(saved);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка сохранения заключения ЛНК');
    } finally {
      setSaving(false);
    }
  };

  const buildPreviewConclusion = (): LabDetailedConclusion | null => {
    if (!joint) return null;
    return {
      id: existingConclusion?.id || `preview-${joint.id}-${method}`,
      facilityId,
      jointId: joint.id,
      requestId: requestId || existingConclusion?.requestId || null,
      method,
      stage,
      repairSeq: stage === 'repair' ? Math.max(1, repairSeq) : 0,
      reportNumber: reportNumber.trim() || `${method}-${joint.jointNumber}`,
      reportDate: reportDate || new Date().toISOString().slice(0, 10),
      result,
      isDno,
      qualityLevel,
      controlVolumePct,
      otkCardId: otkCardId || null,
      otkCode: otkCode.trim() || null,
      priorVikNumber: priorVikNumber.trim() || null,
      priorVikDate: priorVikDate || null,
      conductedById: conductedById || null,
      conductedByName: conductedByName.trim(),
      conductedByLevel: conductedByLevel.trim(),
      conductedByCert: conductedByCert.trim(),
      issuedById: issuedById || null,
      issuedByName: issuedByName.trim(),
      issuedByLevel: issuedByLevel.trim(),
      issuedByCert: issuedByCert.trim(),
      equipmentSnapshot,
      methodParams,
      defects,
      sketchData,
      notes: notes.trim() || null,
      recordStatus: existingConclusion?.recordStatus || 'DRAFT',
      version: existingConclusion?.version || 1,
      documents: attachedDocs.map((a) => a.doc),
      docLinks: attachedDocs.map((a, idx) => ({
        id: `preview-link-${idx}`,
        documentId: a.doc.id,
        role: a.role,
        sortOrder: idx,
        document: a.doc,
      })),
    };
  };

  return {
    stage,
    setStage,
    reportNumber,
    setReportNumber,
    reportDate,
    setReportDate,
    result,
    setResult,
    isDno,
    setIsDno,
    qualityLevel,
    setQualityLevel,
    controlVolumePct,
    setControlVolumePct,
    otkCardId,
    otkCode,
    setOtkCode,
    priorVikNumber,
    setPriorVikNumber,
    priorVikDate,
    setPriorVikDate,
    conductedById,
    conductedByName,
    setConductedByName,
    conductedByLevel,
    setConductedByLevel,
    conductedByCert,
    setConductedByCert,
    issuedById,
    issuedByName,
    setIssuedByName,
    issuedByLevel,
    setIssuedByLevel,
    issuedByCert,
    setIssuedByCert,
    equipmentSnapshot,
    setEquipmentSnapshot,
    methodParams,
    setMethodParams,
    defects,
    setDefects,
    sketchData,
    setSketchData,
    notes,
    setNotes,
    attachedDocs,
    setAttachedDocs,
    bypassVikCheck,
    setBypassVikCheck,
    bypassColdHold,
    setBypassColdHold,
    showSketchAlways,
    setShowSketchAlways,
    saving,
    errorMsg,
    setErrorMsg,
    savedNotice,
    siteProfile,
    methodOtkCards,
    methodEquipment,
    conductCandidates,
    issueCandidates,
    handleApplyOtkCard,
    handleSelectConductor,
    handleSelectIssuer,
    handleSave,
    buildPreviewConclusion,
  };
}
