import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type {
  LineSpecSectionNo,
  LineSpecificationItemRecord,
} from '../../api/lineSpecificationsApi';

interface SpecificationSectionTableProps {
  sectionNo: LineSpecSectionNo;
  title: string;
  subtitle: string;
  items: LineSpecificationItemRecord[];
  onChangeItem: (id: string, patch: Partial<LineSpecificationItemRecord>) => void;
  onMoveSection: (id: string, targetSection: LineSpecSectionNo) => void;
  onDeleteItem: (id: string) => void;
  onAddManualRow: (sectionNo: LineSpecSectionNo) => void;
  onOpenLrvPicker: (sectionNo: LineSpecSectionNo) => void;
}

export const SpecificationSectionTable: React.FC<SpecificationSectionTableProps> = ({
  sectionNo,
  title,
  subtitle,
  items,
  onChangeItem,
  onMoveSection,
  onDeleteItem,
  onAddManualRow,
  onOpenLrvPicker,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900">{title}</div>
          <div className="text-[11px] text-slate-500">{subtitle}</div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenLrvPicker(sectionNo)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Из базы материалов</span>
          </button>
          <button
            type="button"
            onClick={() => onAddManualRow(sectionNo)}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Строка вручную</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-[#1e3799] text-white text-[11px]">
              <th className="px-2 py-2 text-center w-20">№ поз.</th>
              <th className="px-2.5 py-2 text-left">Наименование</th>
              {sectionNo === 1 && <th className="px-2 py-2 text-center w-28">D×S, мм</th>}
              {sectionNo === 2 && (
                <>
                  <th className="px-2 py-2 text-center w-24">DN, мм</th>
                  <th className="px-2 py-2 text-center w-32">PN, МПа (кгс/см²)</th>
                </>
              )}
              <th className="px-2.5 py-2 text-left w-64">Материал, НД</th>
              <th className="px-2 py-2 text-center w-32">Количество</th>
              <th className="px-2 py-2 text-center w-20">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={sectionNo === 2 ? 7 : sectionNo === 1 ? 6 : 5}
                  className="px-4 py-5 text-center text-slate-500 text-xs"
                >
                  Позиций в этом блоке нет. Добавьте из базы материалов или строкой вручную.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.positionNumber}
                      onChange={(e) =>
                        onChangeItem(item.id, { positionNumber: e.target.value })
                      }
                      aria-label="Номер позиции по исполнительной схеме"
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-center font-mono text-xs focus:border-[#1e3799] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => onChangeItem(item.id, { name: e.target.value })}
                      placeholder="Наименование изделия"
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
                    />
                  </td>
                  {sectionNo === 1 && (
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={item.sizeText}
                        onChange={(e) => onChangeItem(item.id, { sizeText: e.target.value })}
                        placeholder="57×6"
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-center font-mono text-xs focus:border-[#1e3799] focus:outline-none"
                      />
                    </td>
                  )}
                  {sectionNo === 2 && (
                    <>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={item.sizeText}
                          onChange={(e) => onChangeItem(item.id, { sizeText: e.target.value })}
                          placeholder="50"
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-center font-mono text-xs focus:border-[#1e3799] focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={item.pnText}
                          onChange={(e) => onChangeItem(item.id, { pnText: e.target.value })}
                          placeholder="12,5 (125)"
                          className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-center font-mono text-xs focus:border-[#1e3799] focus:outline-none"
                        />
                      </td>
                    </>
                  )}
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.materialNtd}
                      onChange={(e) => onChangeItem(item.id, { materialNtd: e.target.value })}
                      placeholder="09Г2С, ТУ / ГОСТ"
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs focus:border-[#1e3799] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={item.quantityText}
                      onChange={(e) => onChangeItem(item.id, { quantityText: e.target.value })}
                      placeholder={sectionNo === 1 ? '21,675 м' : '1 шт'}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-center font-mono text-xs focus:border-[#1e3799] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center justify-center gap-1">
                      {sectionNo === 2 && (
                        <button
                          type="button"
                          onClick={() => onMoveSection(item.id, 3)}
                          title="Перенести в Блок 3 (крепёж, опоры, прокладки)"
                          className="p-1.5 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {sectionNo === 3 && (
                        <button
                          type="button"
                          onClick={() => onMoveSection(item.id, 2)}
                          title="Перенести в Блок 2 (детали, фланцы, арматура)"
                          className="p-1.5 rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        title="Удалить позицию"
                        className="p-1.5 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
