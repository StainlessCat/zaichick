import { useMemo } from 'react';
import {
  FacilityObject,
  NdtLabControlStage,
  NdtLabRequest,
  NdtLabRequestStatus,
  ProjectLineItem,
  WeldJoint,
} from '../../../types/welding';
import { buildJointLabMarking } from '../../../utils/labMarking';
import {
  calculateLaboratoryDeficitStatement,
  getRequestMethodsList,
  isJointConclusionCompletedForRequest,
} from '../../../utils/laboratoryLogic';

export function useLabWorkspaceFilters(params: {
  joints: WeldJoint[];
  lineList: ProjectLineItem[];
  facilities: FacilityObject[];
  selectedObjectName: string;
  selectedRdCode: string;
  labRequests: NdtLabRequest[];
  searchQuery: string;
  onlyDeficitLines: boolean;
  requestStatusFilter: 'ALL' | NdtLabRequestStatus;
  activeRequestIdForConclusions: string;
  conclusionLineFilter: string;
  conclusionStateFilter: 'ALL' | 'PENDING' | 'COMPLETED';
  batchStage: NdtLabControlStage;
}) {
  const {
    joints,
    lineList,
    facilities,
    selectedObjectName,
    selectedRdCode,
    labRequests,
    searchQuery,
    onlyDeficitLines,
    requestStatusFilter,
    activeRequestIdForConclusions,
    conclusionLineFilter,
    conclusionStateFilter,
    batchStage,
  } = params;

  const deficitStatement = useMemo(
    () =>
      calculateLaboratoryDeficitStatement(
        joints,
        lineList,
        selectedObjectName,
        selectedRdCode,
        labRequests
      ),
    [joints, lineList, selectedObjectName, selectedRdCode, labRequests]
  );

  const jointsById = useMemo(() => {
    const m = new Map<string, WeldJoint>();
    for (const j of joints) m.set(j.id, j);
    return m;
  }, [joints]);

  const filteredRdGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deficitStatement.rdGroups
      .map((group) => {
        const filteredLines = group.lines.filter((line) => {
          if (onlyDeficitLines && !line.hasDeficit) return false;
          if (!q) return true;
          return (
            line.rdCode.toLowerCase().includes(q) ||
            line.lineNumber.toLowerCase().includes(q) ||
            line.uniqueLineId.toLowerCase().includes(q) ||
            line.contour.toLowerCase().includes(q) ||
            line.lineName.toLowerCase().includes(q) ||
            line.allWeldedJoints.some(
              (j) =>
                j.jointNumber.toLowerCase().includes(q) ||
                buildJointLabMarking(j).marking.toLowerCase().includes(q)
            )
          );
        });
        return {
          ...group,
          lines: filteredLines,
          totalLines: filteredLines.length,
          deficitLinesCount: filteredLines.filter((l) => l.hasDeficit).length,
          totalJoints: filteredLines.reduce((acc, l) => acc + l.totalJoints, 0),
          weldedCount: filteredLines.reduce((acc, l) => acc + l.weldedCount, 0),
          vikRequired: filteredLines.reduce((acc, l) => acc + l.vikRequired, 0),
          vikCompleted: filteredLines.reduce((acc, l) => acc + l.vikCompleted, 0),
          vikDeficit: filteredLines.reduce((acc, l) => acc + l.vikDeficit, 0),
          rkRequired: filteredLines.reduce((acc, l) => acc + l.rkRequired, 0),
          rkCompleted: filteredLines.reduce((acc, l) => acc + l.rkCompleted, 0),
          rkDeficit: filteredLines.reduce((acc, l) => acc + l.rkDeficit, 0),
          uzkRequired: filteredLines.reduce((acc, l) => acc + l.uzkRequired, 0),
          uzkCompleted: filteredLines.reduce((acc, l) => acc + l.uzkCompleted, 0),
          uzkDeficit: filteredLines.reduce((acc, l) => acc + l.uzkDeficit, 0),
          pvkRequired: filteredLines.reduce((acc, l) => acc + l.pvkRequired, 0),
          pvkCompleted: filteredLines.reduce((acc, l) => acc + l.pvkCompleted, 0),
          pvkDeficit: filteredLines.reduce((acc, l) => acc + l.pvkDeficit, 0),
          totalPhysicalDeficit: filteredLines.reduce(
            (acc, l) => acc + l.totalPhysicalDeficit,
            0
          ),
        };
      })
      .filter((g) => g.lines.length > 0);
  }, [deficitStatement.rdGroups, onlyDeficitLines, searchQuery]);

  const scopedRequests = useMemo(
    () =>
      labRequests.filter((r) => {
        if (selectedObjectName !== 'ALL' && r.objectName !== selectedObjectName) {
          return false;
        }
        if (selectedRdCode !== 'ALL' && r.rdCode !== selectedRdCode) {
          return false;
        }
        return true;
      }),
    [labRequests, selectedObjectName, selectedRdCode]
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedRequests.filter((req) => {
      if (requestStatusFilter !== 'ALL' && req.status !== requestStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        req.requestNumber.toLowerCase().includes(q) ||
        req.rdCode.toLowerCase().includes(q) ||
        req.lineNumber.toLowerCase().includes(q) ||
        req.uniqueLineId.toLowerCase().includes(q) ||
        req.createdBy.toLowerCase().includes(q) ||
        (req.acceptedBy || '').toLowerCase().includes(q) ||
        req.jointIds.some((id) => {
          const j = jointsById.get(id);
          if (!j) return false;
          if (j.jointNumber.toLowerCase().includes(q)) return true;
          if (buildJointLabMarking(j).marking.toLowerCase().includes(q)) return true;
          return Object.values(j.labConclusions || {}).some((c) =>
            (c?.reportNumber || '').toLowerCase().includes(q)
          );
        })
      );
    });
  }, [scopedRequests, requestStatusFilter, searchQuery, jointsById]);

  const requestCounts = useMemo(
    () => ({
      total: scopedRequests.length,
      submitted: scopedRequests.filter((r) => r.status === 'Подана ПТО').length,
      inWork: scopedRequests.filter((r) => r.status === 'В работе ЛНК').length,
      completed: scopedRequests.filter((r) => r.status === 'Выполнена').length,
    }),
    [scopedRequests]
  );

  const activeRequestObj = useMemo(
    () =>
      activeRequestIdForConclusions === 'ALL'
        ? null
        : scopedRequests.find((r) => r.id === activeRequestIdForConclusions) || null,
    [activeRequestIdForConclusions, scopedRequests]
  );

  const effectiveConclusionStage: NdtLabControlStage =
    activeRequestObj?.controlStage || batchStage;

  const conclusionTargetJoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    let baseList: WeldJoint[];
    if (activeRequestObj) {
      const idSet = new Set(activeRequestObj.jointIds);
      baseList = joints.filter((j) => idSet.has(j.id));
    } else {
      baseList = joints.filter((j) => {
        if (!j.weldingDate || !j.weldingDate.trim()) return false;
        if (selectedObjectName !== 'ALL' && j.objectName !== selectedObjectName) {
          return false;
        }
        if (selectedRdCode !== 'ALL' && j.rdCode !== selectedRdCode) {
          return false;
        }
        if (
          conclusionLineFilter !== 'ALL' &&
          j.uniqueLineId !== conclusionLineFilter
        ) {
          return false;
        }
        return true;
      });
    }

    const reqMethods = activeRequestObj ? getRequestMethodsList(activeRequestObj) : undefined;
    return baseList.filter((j) => {
      const isCompleted = isJointConclusionCompletedForRequest(
        j,
        effectiveConclusionStage,
        reqMethods
      );
      if (conclusionStateFilter === 'PENDING' && isCompleted) return false;
      if (conclusionStateFilter === 'COMPLETED' && !isCompleted) return false;
      if (!q) return true;
      const marking = buildJointLabMarking(j).marking.toLowerCase();
      const hasConclusionMatch = Object.values(j.labConclusions || {}).some((c) =>
        (c?.reportNumber || '').toLowerCase().includes(q)
      );
      return (
        j.jointNumber.toLowerCase().includes(q) ||
        j.lineNumber.toLowerCase().includes(q) ||
        j.rdCode.toLowerCase().includes(q) ||
        j.welderStamp.toLowerCase().includes(q) ||
        marking.includes(q) ||
        hasConclusionMatch ||
        (j.ndtReportNumber || '').toLowerCase().includes(q) ||
        (j.vikReportNumber || '').toLowerCase().includes(q)
      );
    });
  }, [
    activeRequestObj,
    conclusionLineFilter,
    conclusionStateFilter,
    effectiveConclusionStage,
    joints,
    searchQuery,
    selectedObjectName,
    selectedRdCode,
  ]);

  const currentFacility = facilities.find((f) => f.name === selectedObjectName);
  const availableRdCodes = useMemo(() => {
    if (selectedObjectName !== 'ALL' && currentFacility) {
      return currentFacility.rdCodes;
    }
    const seen = new Set<string>();
    const list: { code: string; title: string; contours: string[] }[] = [];
    for (const fac of facilities) {
      for (const rd of fac.rdCodes) {
        if (!seen.has(rd.code)) {
          seen.add(rd.code);
          list.push(rd);
        }
      }
    }
    return list;
  }, [currentFacility, facilities, selectedObjectName]);

  return {
    deficitStatement,
    jointsById,
    filteredRdGroups,
    scopedRequests,
    filteredRequests,
    requestCounts,
    activeRequestObj,
    effectiveConclusionStage,
    conclusionTargetJoints,
    availableRdCodes,
  };
}
