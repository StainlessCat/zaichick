import React, { useEffect, useState } from 'react';
import { ClipboardList, FileCheck2, FolderKanban, Users } from 'lucide-react';
import { LineSpecificationView } from '../specification/LineSpecificationView';
import { WelderListView } from '../welderLists/WelderListView';
import { AosrView } from '../aosr/AosrView';

export type IdPackageTab = 'specification' | 'welder_lists' | 'aosr';

interface IdPackageViewProps {
  initialTab?: IdPackageTab;
}

const STORAGE_TAB_KEY = 'ligatura_id_package_active_tab';

export const IdPackageView: React.FC<IdPackageViewProps> = ({ initialTab }) => {
  const [activeTab, setActiveTab] = useState<IdPackageTab>(() => {
    if (initialTab) return initialTab;
    try {
      const saved = window.localStorage.getItem(STORAGE_TAB_KEY);
      if (saved === 'specification' || saved === 'welder_lists' || saved === 'aosr') return saved;
    } catch {
      // ignore
    }
    return 'specification';
  });

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleSelectTab = (tab: IdPackageTab) => {
    setActiveTab(tab);
    try {
      window.localStorage.setItem(STORAGE_TAB_KEY, tab);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Панель вкладок «Комплект ИД» (задел под будущие Реестры и АОСР) */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FolderKanban className="w-4 h-4 text-[#1e3799]" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Комплект ИД
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => handleSelectTab('specification')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'specification'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Спецификация</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('welder_lists')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'welder_lists'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Список сварщиков</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('aosr')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'aosr'
                ? 'bg-[#1e3799] text-white shadow-2xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>АОСР</span>
          </button>
        </div>
      </div>

      {activeTab === 'specification' ? (
        <LineSpecificationView />
      ) : activeTab === 'welder_lists' ? (
        <WelderListView />
      ) : (
        <AosrView />
      )}
    </div>
  );
};
