import React from 'react';
import {
  LrvElementCategory,
  LRVItem,
  WeldJoint,
} from '../../types/welding';
import {
  detectLrvConnectionType,
  filterLrvByDiameter,
  filterLrvCatalogByRd,
  getAvailableSizesFromLrv,
  mmToInchDiameter,
  resolveLrvItemCategory,
  searchLrvCatalogItems,
} from '../../utils/weldingLogic';
import {
  clearElementFields,
  copyBothElementsFromJoint,
  findUniqueAutoSelectableLrv,
} from '../../utils/passportSmartInput';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';

export interface UsePassportElementHandlersParams {
  form: WeldJoint;
  setForm: React.Dispatch<React.SetStateAction<WeldJoint>>;
  allJoints: WeldJoint[];
  lrvCatalog: LRVItem[];
  elem1Diam: number;
  elem2Diam: number;
  availableLrvItems: LRVItem[];
  baseLrvOptionsForElem2: LRVItem[];
  copyableLineJoints: WeldJoint[];
  resolveFiltersFromJoint: (joint: WeldJoint) => {
    type1: LrvElementCategory;
    size1: string;
    type2: LrvElementCategory;
    size2: string;
  };
  elem1TypeFilter: LrvElementCategory;
  setElem1TypeFilter: React.Dispatch<React.SetStateAction<LrvElementCategory>>;
  elem1SizeFilter: string;
  setElem1SizeFilter: React.Dispatch<React.SetStateAction<string>>;
  elem1SearchQuery: string;
  setElem1SearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setElem1AutoSelectedCode: React.Dispatch<React.SetStateAction<string | null>>;
  elem2TypeFilter: LrvElementCategory;
  setElem2TypeFilter: React.Dispatch<React.SetStateAction<LrvElementCategory>>;
  elem2SizeFilter: string;
  setElem2SizeFilter: React.Dispatch<React.SetStateAction<string>>;
  elem2SearchQuery: string;
  setElem2SearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setElem2AutoSelectedCode: React.Dispatch<React.SetStateAction<string | null>>;
  allowCrossRdLrv: boolean;
  setAllowCrossRdLrv: React.Dispatch<React.SetStateAction<boolean>>;
  filterLrvBySameDiameter: boolean;
  setFilterLrvBySameDiameter: React.Dispatch<React.SetStateAction<boolean>>;
}

export function usePassportElementHandlers({
  form,
  setForm,
  allJoints,
  lrvCatalog,
  elem1Diam,
  elem2Diam,
  availableLrvItems,
  baseLrvOptionsForElem2,
  copyableLineJoints,
  resolveFiltersFromJoint,
  elem1TypeFilter,
  setElem1TypeFilter,
  elem1SizeFilter,
  setElem1SizeFilter,
  elem1SearchQuery,
  setElem1SearchQuery,
  setElem1AutoSelectedCode,
  elem2TypeFilter,
  setElem2TypeFilter,
  elem2SizeFilter,
  setElem2SizeFilter,
  elem2SearchQuery,
  setElem2SearchQuery,
  setElem2AutoSelectedCode,
  allowCrossRdLrv,
  setAllowCrossRdLrv,
  filterLrvBySameDiameter,
  setFilterLrvBySameDiameter,
}: UsePassportElementHandlersParams) {
  const handleSelectLrv1 = (code: string, isAuto = false) => {
    if (!code) {
      setElem1AutoSelectedCode(null);
      setElem1SearchQuery('');
      setForm((prev) => ({
        ...prev,
        lrv1Code: '',
        elem1Name: '',
        elem1Material: '',
        elem1Ntd: '',
        elem1Manufacturer: '',
        elem1DiameterMm: 0,
        elem1WallThickness: 0,
        diameterMm: 0,
        diameterInch: '',
        wallThickness: 0,
      }));
      return;
    }
    const item = lrvCatalog.find((i) => i.lrvCode === code);
    setElem1AutoSelectedCode(isAuto && item ? item.lrvCode : null);
    if (!item) {
      setForm((prev) => ({ ...prev, lrv1Code: code }));
      return;
    }
    const eff1 = resolveEffectiveLrvFields(item).effective;
    // Синхронизируем тип элемента и типоразмер по коду ЛРВ
    setElem1TypeFilter(resolveLrvItemCategory(item));
    setElem1SizeFilter(
      eff1.diameterMm > 0 && eff1.wallThickness > 0
        ? `${eff1.diameterMm}x${eff1.wallThickness}`
        : 'all'
    );
    setElem1SearchQuery('');
    setForm((prev) => ({
      ...prev,
      lrv1Code: item.lrvCode,
      elem1Name: eff1.shortName,
      elem1Material: eff1.material,
      elem1Ntd: eff1.ntd,
      elem1Manufacturer: eff1.manufacturer || '',
      elem1DiameterMm: eff1.diameterMm,
      elem1WallThickness: eff1.wallThickness,
      diameterMm: eff1.diameterMm,
      diameterInch: mmToInchDiameter(eff1.diameterMm),
      wallThickness: eff1.wallThickness,
    }));
  };

  const handleSelectLrv2 = (code: string, isAuto = false) => {
    if (!code) {
      setElem2AutoSelectedCode(null);
      setElem2SearchQuery('');
      setForm((prev) => ({
        ...prev,
        lrv2Code: '',
        elem2Name: '',
        elem2Material: '',
        elem2Ntd: '',
        elem2Manufacturer: '',
        elem2DiameterMm: 0,
        elem2WallThickness: 0,
      }));
      return;
    }
    const item = lrvCatalog.find((i) => i.lrvCode === code);
    setElem2AutoSelectedCode(isAuto && item ? item.lrvCode : null);
    if (!item) {
      setForm((prev) => ({ ...prev, lrv2Code: code }));
      return;
    }
    const eff2 = resolveEffectiveLrvFields(item).effective;
    const useSecondEnd =
      item.diameterMm2 !== undefined && eff2.diameterMm !== elem1Diam && item.diameterMm2 === elem1Diam;
    const chosenDiam = useSecondEnd ? item.diameterMm2! : eff2.diameterMm;
    const chosenWall = useSecondEnd ? item.wallThickness2 ?? eff2.wallThickness : eff2.wallThickness;

    // Синхронизируем тип элемента и типоразмер по коду ЛРВ
    setElem2TypeFilter(resolveLrvItemCategory(item));
    setElem2SizeFilter(
      chosenDiam > 0 && chosenWall > 0 ? `${chosenDiam}x${chosenWall}` : 'all'
    );
    setElem2SearchQuery('');
    setForm((prev) => ({
      ...prev,
      lrv2Code: item.lrvCode,
      elem2Name: eff2.shortName,
      elem2Material: eff2.material,
      elem2Ntd: eff2.ntd,
      elem2Manufacturer: eff2.manufacturer || '',
      elem2DiameterMm: chosenDiam,
      elem2WallThickness: chosenWall,
    }));
  };

  const handleClearElem1 = () => {
    setForm((prev) => clearElementFields(prev, 1));
    setElem1SearchQuery('');
    setElem1TypeFilter('Все типы');
    setElem1SizeFilter('all');
    setElem1AutoSelectedCode(null);
  };

  const handleClearElem2 = () => {
    setForm((prev) => clearElementFields(prev, 2));
    setElem2SearchQuery('');
    setElem2TypeFilter('Все типы');
    setElem2SizeFilter('all');
    setElem2AutoSelectedCode(null);
  };

  const tryAutoSelectElem1 = (
    itemsPool: LRVItem[],
    query: string,
    typeFilter: LrvElementCategory,
    sizeFilter: string
  ) => {
    // На заполненной карточке не перезаписываем существующий материал автоматически
    if (form.lrv1Code || form.elem1Name || elem1Diam > 0) {
      return;
    }
    const hasCriteria =
      typeFilter !== 'Все типы' || sizeFilter !== 'all' || query.trim().length > 0;
    if (!hasCriteria) {
      setElem1AutoSelectedCode(null);
      return;
    }
    const strictMatches = searchLrvCatalogItems(
      itemsPool,
      query,
      typeFilter,
      sizeFilter
    );
    const unique = findUniqueAutoSelectableLrv(strictMatches, form.lrv1Code);
    if (unique) {
      handleSelectLrv1(unique.lrvCode, true);
    } else if (strictMatches.length !== 1) {
      setElem1AutoSelectedCode(null);
    }
  };

  const tryAutoSelectElem2 = (
    itemsPool: LRVItem[],
    query: string,
    typeFilter: LrvElementCategory,
    sizeFilter: string
  ) => {
    // На заполненной карточке не перезаписываем существующий материал автоматически
    if (form.lrv2Code || form.elem2Name || elem2Diam > 0) {
      return;
    }
    const hasCriteria =
      typeFilter !== 'Все типы' || sizeFilter !== 'all' || query.trim().length > 0;
    if (!hasCriteria) {
      setElem2AutoSelectedCode(null);
      return;
    }
    const strictMatches = searchLrvCatalogItems(
      itemsPool,
      query,
      typeFilter,
      sizeFilter
    );
    const unique = findUniqueAutoSelectableLrv(strictMatches, form.lrv2Code);
    if (unique) {
      handleSelectLrv2(unique.lrvCode, true);
    } else if (strictMatches.length !== 1) {
      setElem2AutoSelectedCode(null);
    }
  };

  const handleElem1TypeFilterChange = (nextType: LrvElementCategory) => {
    setElem1TypeFilter(nextType);
    // Сохраняем текущий размер (подсветится красным при несоответствии) и не затираем заполненные данные
    const nextSizes = getAvailableSizesFromLrv(availableLrvItems, nextType);
    const effectiveSize =
      elem1SizeFilter !== 'all' && nextSizes.some((s) => s.key === elem1SizeFilter)
        ? elem1SizeFilter
        : 'all';
    tryAutoSelectElem1(availableLrvItems, elem1SearchQuery, nextType, effectiveSize);
  };

  const handleElem1SizeFilterChange = (nextSize: string) => {
    setElem1SizeFilter(nextSize);
    tryAutoSelectElem1(availableLrvItems, elem1SearchQuery, elem1TypeFilter, nextSize);
  };

  const handleElem1SearchQueryChange = (nextQuery: string) => {
    setElem1SearchQuery(nextQuery);
  };

  const handleElem2TypeFilterChange = (nextType: LrvElementCategory) => {
    setElem2TypeFilter(nextType);
    // Сохраняем текущий размер (подсветится красным при несоответствии) и не затираем заполненные данные
    const nextSizes = getAvailableSizesFromLrv(baseLrvOptionsForElem2, nextType);
    const effectiveSize =
      elem2SizeFilter !== 'all' && nextSizes.some((s) => s.key === elem2SizeFilter)
        ? elem2SizeFilter
        : 'all';
    tryAutoSelectElem2(baseLrvOptionsForElem2, elem2SearchQuery, nextType, effectiveSize);
  };

  const handleElem2SizeFilterChange = (nextSize: string) => {
    setElem2SizeFilter(nextSize);
    tryAutoSelectElem2(baseLrvOptionsForElem2, elem2SearchQuery, elem2TypeFilter, nextSize);
  };

  const handleElem2SearchQueryChange = (nextQuery: string) => {
    setElem2SearchQuery(nextQuery);
  };

  const handleToggleAllowCrossRdLrv = (nextVal: boolean) => {
    setAllowCrossRdLrv(nextVal);
    const nextAvailable = filterLrvCatalogByRd(lrvCatalog, form.rdCode, nextVal);
    tryAutoSelectElem1(nextAvailable, elem1SearchQuery, elem1TypeFilter, elem1SizeFilter);
    const nextBase2 =
      filterLrvBySameDiameter && elem1Diam
        ? (() => {
            const byDiam = filterLrvByDiameter(nextAvailable, elem1Diam);
            return byDiam.length > 0 ? byDiam : nextAvailable;
          })()
        : nextAvailable;
    tryAutoSelectElem2(nextBase2, elem2SearchQuery, elem2TypeFilter, elem2SizeFilter);
  };

  const handleToggleFilterLrvBySameDiameter = (nextVal: boolean) => {
    setFilterLrvBySameDiameter(nextVal);
    const nextBase2 =
      nextVal && elem1Diam
        ? (() => {
            const byDiam = filterLrvByDiameter(availableLrvItems, elem1Diam);
            return byDiam.length > 0 ? byDiam : availableLrvItems;
          })()
        : availableLrvItems;
    tryAutoSelectElem2(nextBase2, elem2SearchQuery, elem2TypeFilter, elem2SizeFilter);
  };

  const handleCopyElementsFromJoint = (donorJointId: string): WeldJoint | null => {
    const donor = copyableLineJoints.find((j) => j.id === donorJointId);
    if (!donor) return null;
    const nextJoint = copyBothElementsFromJoint(form, donor);
    setForm(nextJoint);
    const synced = resolveFiltersFromJoint(nextJoint);
    setElem1SearchQuery('');
    setElem1TypeFilter(synced.type1);
    setElem1SizeFilter(synced.size1);
    setElem2SearchQuery('');
    setElem2TypeFilter(synced.type2);
    setElem2SizeFilter(synced.size2);
    setElem1AutoSelectedCode(null);
    setElem2AutoSelectedCode(null);
    return donor;
  };

  const handleCopyElem1ToElem2 = () => {
    setElem2AutoSelectedCode(null);
    setElem2SearchQuery('');
    setElem2TypeFilter(elem1TypeFilter);
    setElem2SizeFilter(elem1SizeFilter);
    setForm((prev) => ({
      ...prev,
      lrv2Code: prev.lrv1Code,
      elem2Name: prev.elem1Name,
      elem2Material: prev.elem1Material,
      elem2Ntd: prev.elem1Ntd,
      elem2Manufacturer: prev.elem1Manufacturer,
      elem2DiameterMm: prev.elem1DiameterMm ?? prev.diameterMm,
      elem2WallThickness: prev.elem1WallThickness ?? prev.wallThickness,
      elem2FactoryNumber: prev.elem1FactoryNumber ? `${prev.elem1FactoryNumber}-К` : '',
      elem2Length: prev.elem1Length || '',
      elem2CertNumber: prev.elem1CertNumber || '',
      elem2HeatNumber: prev.elem1HeatNumber || '',
      elem2BatchNumber: prev.elem1BatchNumber || '',
    }));
  };

  const handleSwapElements = () => {
    setElem1AutoSelectedCode(null);
    setElem2AutoSelectedCode(null);
    setElem1SearchQuery('');
    setElem2SearchQuery('');
    const prevType1 = elem1TypeFilter;
    const prevSize1 = elem1SizeFilter;
    setElem1TypeFilter(elem2TypeFilter);
    setElem1SizeFilter(elem2SizeFilter);
    setElem2TypeFilter(prevType1);
    setElem2SizeFilter(prevSize1);
    setForm((prev) => ({
      ...prev,
      lrv1Code: prev.lrv2Code,
      elem1Name: prev.elem2Name,
      elem1Material: prev.elem2Material,
      elem1Ntd: prev.elem2Ntd,
      elem1Manufacturer: prev.elem2Manufacturer,
      elem1DiameterMm: prev.elem2DiameterMm ?? prev.diameterMm,
      elem1WallThickness: prev.elem2WallThickness ?? prev.wallThickness,
      elem1FactoryNumber: prev.elem2FactoryNumber,
      elem1Length: prev.elem2Length,
      elem1CertNumber: prev.elem2CertNumber,
      elem1HeatNumber: prev.elem2HeatNumber,
      elem1BatchNumber: prev.elem2BatchNumber,
      lrv2Code: prev.lrv1Code,
      elem2Name: prev.elem1Name,
      elem2Material: prev.elem1Material,
      elem2Ntd: prev.elem1Ntd,
      elem2Manufacturer: prev.elem1Manufacturer,
      elem2DiameterMm: prev.elem1DiameterMm ?? prev.diameterMm,
      elem2WallThickness: prev.elem1WallThickness ?? prev.wallThickness,
      elem2FactoryNumber: prev.elem1FactoryNumber,
      elem2Length: prev.elem1Length,
      elem2CertNumber: prev.elem1CertNumber,
      elem2HeatNumber: prev.elem1HeatNumber,
      elem2BatchNumber: prev.elem1BatchNumber,
    }));
  };


  return {
    handleSelectLrv1,
    handleSelectLrv2,
    handleClearElem1,
    handleClearElem2,
    handleElem1TypeFilterChange,
    handleElem1SizeFilterChange,
    handleElem1SearchQueryChange,
    handleElem2TypeFilterChange,
    handleElem2SizeFilterChange,
    handleElem2SearchQueryChange,
    handleToggleAllowCrossRdLrv,
    handleToggleFilterLrvBySameDiameter,
    handleCopyElementsFromJoint,
    handleCopyElem1ToElem2,
    handleSwapElements,
  };
}
