import React, { useEffect, useState } from 'react';
import { Building2, CloudSun, X } from 'lucide-react';
import { useModalDismiss } from '../hooks/useModalDismiss';
import type { SaveFacilityPassportPayload } from '../hooks/directories/useFacilityPassportActions';
import type {
  CustomWeatherStation,
  FacilityLocationPreset,
  FacilityObject,
  UserAccount,
  WeldJoint,
} from '../types/welding';
import { canEditFacilityPassport } from '../utils/rbac';
import { FacilityPassportTab } from './location/FacilityPassportTab';
import { FacilityWeatherTab } from './location/FacilityWeatherTab';

export type FacilityLocationModalTab = 'passport' | 'weather';

interface FacilityLocationModalProps {
  isOpen: boolean;
  initialTab?: FacilityLocationModalTab;
  facility: FacilityObject | null;
  facilities: FacilityObject[];
  presets: FacilityLocationPreset[];
  joints?: WeldJoint[];
  customStations?: CustomWeatherStation[];
  currentUser?: UserAccount | null;
  onSavePassport?: (
    facilityIdOrName: string,
    payload: SaveFacilityPassportPayload
  ) => Promise<{ ok: boolean; error?: string; facility?: FacilityObject }>;
  onSelectFacilityInModal?: (facilityName: string) => void;
  onSaveLocation: (
    objectName: string,
    location: {
      region: string;
      weatherStation: string;
      weatherStationId?: string;
      weatherStationDistanceKm?: number;
      weatherStationSource?: string;
      weatherLastCheckStatus?: string;
      weatherLastCheckedAt?: string;
      weatherLastErrorMessage?: string;
      latitude: number;
      longitude: number;
      weatherArchive?: Record<string, string>;
      weatherObservations?: Record<string, any>;
      customWeatherStations?: CustomWeatherStation[];
    }
  ) => void;
  onBulkUpdateJoints?: (
    facilityName: string,
    confirm: boolean
  ) => { updatedCount: number; message: string };
  onClose: () => void;
}

export const FacilityLocationModal: React.FC<FacilityLocationModalProps> = ({
  isOpen,
  initialTab = 'passport',
  facility,
  facilities,
  joints = [],
  currentUser,
  onSavePassport,
  onSelectFacilityInModal,
  onSaveLocation,
  onBulkUpdateJoints,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<FacilityLocationModalTab>(initialTab);
  const [modalFacilityName, setModalFacilityName] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setModalFacilityName(facility?.name || facilities[0]?.name || '');
  }, [isOpen, initialTab, facility?.name]);

  const activeFacility =
    facilities.find((f) => f.name === modalFacilityName) ||
    facility ||
    facilities[0] ||
    null;

  const canEditPassport = canEditFacilityPassport(currentUser);

  const { handleRequestClose } = useModalDismiss({
    isOpen,
    isDirty: false,
    onClose,
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Паспорт объекта строительства"
    >
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] zaychick-drawer-backdrop"
        onClick={handleRequestClose}
      />

      <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 zaychick-drawer-panel">
        {/* Шапка и вкладки */}
        <div className="bg-gradient-to-r from-[#1e3799] to-[#2a4dbd] text-white shadow-sm shrink-0">
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                {activeTab === 'passport' ? (
                  <Building2 className="w-5 h-5 text-sky-200" />
                ) : (
                  <CloudSun className="w-5 h-5 text-sky-200" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  Паспорт объекта строительства
                </h2>
                <p className="text-[11px] text-sky-100 truncate">
                  {activeFacility?.name || 'Настройка объекта, участников и метеопункта'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Закрыть окно"
              className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="px-5 flex items-center gap-1 border-t border-white/15 bg-[#172b7a]/50"
            role="tablist"
            aria-label="Разделы паспорта объекта"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'passport'}
              onClick={() => setActiveTab('passport')}
              className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'passport'
                  ? 'border-white text-white'
                  : 'border-transparent text-sky-100/75 hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Общие сведения и участники</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'weather'}
              onClick={() => setActiveTab('weather')}
              className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'weather'
                  ? 'border-white text-white'
                  : 'border-transparent text-sky-100/75 hover:text-white'
              }`}
            >
              <CloudSun className="w-3.5 h-3.5" />
              <span>Геопозиция и метеостанция</span>
            </button>
          </div>
        </div>

        {activeTab === 'passport' ? (
          <FacilityPassportTab
            facility={activeFacility}
            facilities={facilities}
            canEditPassport={canEditPassport}
            onSelectFacility={(nextName) => {
              setModalFacilityName(nextName);
              onSelectFacilityInModal?.(nextName);
            }}
            onSavePassport={onSavePassport}
            onClose={onClose}
          />
        ) : (
          <FacilityWeatherTab
            isOpen={isOpen}
            facility={activeFacility}
            facilities={facilities}
            joints={joints}
            onSaveLocation={onSaveLocation}
            onBulkUpdateJoints={onBulkUpdateJoints}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
};
