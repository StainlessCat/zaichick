import React, { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { WelderAdmissionSheet, WeldingType } from '../../types/welding';
import {
  ADMISSION_SHEET_ELEMENT_COMBINATIONS,
  ADMISSION_SHEET_WELD_LAYERS,
  NAKS_CERT_WELDING_POSITIONS,
  NAKS_ELECTRODE_COATINGS,
  NAKS_JOINT_ROOT_TYPES,
  NAKS_SEAM_TYPES,
  suggestAdmissionSheetScopeFromKss,
} from '../../utils/weldingLogic';

export interface AdmissionSheetScopeSectionProps {
  form: WelderAdmissionSheet;
  allWeldingMethods: WeldingType[];
  onChange: (patch: Partial<WelderAdmissionSheet>) => void;
  materialsSuggestions?: string[];
  equipmentSuggestions?: string[];
}

const QUICK_SCOPE_STEEL_GROUPS = [
  '1(М01)',
  '2(М03)',
  '1(М01)+2(М03)',
  'М01',
  'М03',
  'М03+М01',
  'М11',
];

function parseNumOrUndefined(val: string): number | undefined {
  if (!val.trim()) return undefined;
  const parsed = parseFloat(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export const AdmissionSheetScopeSection: React.FC<
  AdmissionSheetScopeSectionProps
> = ({
  form,
  allWeldingMethods,
  onChange,
  materialsSuggestions = [],
  equipmentSuggestions = [],
}) => {
  const [customSteel, setCustomSteel] = useState('');

  const toggleArr = (
    field:
      | 'scopeElementCombinations'
      | 'scopeSeamTypes'
      | 'scopeWeldLayers'
      | 'scopeSteelGroups'
      | 'scopeElectrodeCoatings'
      | 'scopePositions'
      | 'scopeJointRootTypes',
    code: string
  ) => {
    const current = form[field] || [];
    const next = current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code];
    onChange({ [field]: next });
  };

  const handleAddCustomSteel = () => {
    const clean = customSteel.trim();
    if (!clean) return;
    const current = form.scopeSteelGroups || [];
    if (!current.includes(clean)) {
      onChange({ scopeSteelGroups: [...current, clean] });
    }
    setCustomSteel('');
  };

  const handleAutoSuggest = () => {
    const suggested = suggestAdmissionSheetScopeFromKss(form);
    onChange(suggested);
  };

  const scopeSteels = Array.from(
    new Set([...QUICK_SCOPE_STEEL_GROUPS, ...(form.scopeSteelGroups || [])])
  );

  return (
    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div>
          <h4 className="text-xs font-bold text-[#1e3799]">
            4. Область распространения КСС
          </h4>
          <p className="text-[11px] text-slate-500">
            Определяет фактические границы допуска сварщика на объекте. Пустое поле «до» означает «и выше».
          </p>
        </div>
        <button
          type="button"
          onClick={handleAutoSuggest}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Рассчитать по параметрам КСС</span>
        </button>
      </div>

      {/* Способ сварки, Ø и S */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <div>
          <label className="block text-[10px] text-slate-600 mb-0.5">
            Способ сварки
          </label>
          <select
            value={form.scopeWeldingType || form.weldingType || ''}
            onChange={(e) =>
              onChange({ scopeWeldingType: (e.target.value || undefined) as WeldingType | undefined })
            }
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          >
            <option value="">— Выберите —</option>
            {allWeldingMethods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] text-slate-600 mb-0.5">
            Ø от, мм
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={form.scopeMinDiameterMm ?? ''}
            onChange={(e) =>
              onChange({ scopeMinDiameterMm: parseNumOrUndefined(e.target.value) })
            }
            placeholder="510"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-600 mb-0.5">
            Ø до, мм
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={form.scopeMaxDiameterMm ?? ''}
            onChange={(e) =>
              onChange({ scopeMaxDiameterMm: parseNumOrUndefined(e.target.value) })
            }
            placeholder="и выше"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-600 mb-0.5">
            S от, мм
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={form.scopeMinWallThicknessMm ?? ''}
            onChange={(e) =>
              onChange({
                scopeMinWallThicknessMm: parseNumOrUndefined(e.target.value),
              })
            }
            placeholder="10.0"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-600 mb-0.5">
            S до, мм
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={form.scopeMaxWallThicknessMm ?? ''}
            onChange={(e) =>
              onChange({
                scopeMaxWallThicknessMm: parseNumOrUndefined(e.target.value),
              })
            }
            placeholder="и выше"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
      </div>

      {/* Сочетания деталей, типы швов, слои шва */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <div className="text-[10px] font-semibold text-slate-600 mb-1">
            Вид деталей
          </div>
          <div className="flex flex-wrap gap-1">
            {ADMISSION_SHEET_ELEMENT_COMBINATIONS.map((item) => {
              const active = (form.scopeElementCombinations || []).includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  title={item.label}
                  onClick={() => toggleArr('scopeElementCombinations', item.code)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#1e3799] text-white border-[#1e3799]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  {item.code}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold text-slate-600 mb-1">
            Типы швов
          </div>
          <div className="flex flex-wrap gap-1">
            {NAKS_SEAM_TYPES.map((item) => {
              const active = (form.scopeSeamTypes || []).includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  title={item.label}
                  onClick={() => toggleArr('scopeSeamTypes', item.code)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#1e3799] text-white border-[#1e3799]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  {item.code}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold text-slate-600 mb-1">
            Слои шва
          </div>
          <div className="flex flex-wrap gap-1">
            {ADMISSION_SHEET_WELD_LAYERS.map((item) => {
              const active = (form.scopeWeldLayers || []).includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  title={item.label}
                  onClick={() => toggleArr('scopeWeldLayers', item.code)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#1e3799] text-white border-[#1e3799]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  {item.code}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Группы сталей */}
      <div>
        <div className="text-[10px] font-semibold text-slate-600 mb-1">
          Группы свариваемого материала
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {scopeSteels.map((sg) => {
            const active = (form.scopeSteelGroups || []).includes(sg);
            return (
              <button
                key={sg}
                type="button"
                onClick={() => toggleArr('scopeSteelGroups', sg)}
                className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                  active
                    ? 'bg-[#1e3799] text-white border-[#1e3799]'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                }`}
              >
                {sg}
              </button>
            );
          })}
          <div className="inline-flex items-center gap-1">
            <input
              type="text"
              value={customSteel}
              onChange={(e) => setCustomSteel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomSteel();
                }
              }}
              placeholder="Своя"
              className="w-20 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={handleAddCustomSteel}
              className="p-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="Добавить группу стали"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Положения и вид соединения */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <div className="text-[10px] font-semibold text-slate-600 mb-1">
            Положения при сварке
          </div>
          <div className="flex flex-wrap gap-1">
            {NAKS_CERT_WELDING_POSITIONS.map((item) => {
              const active = (form.scopePositions || []).includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  title={item.label}
                  onClick={() => toggleArr('scopePositions', item.code)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#1e3799] text-white border-[#1e3799]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  {item.code}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold text-slate-600 mb-1">
            Вид соединения и корень шва
          </div>
          <div className="flex flex-wrap gap-1">
            {NAKS_JOINT_ROOT_TYPES.map((item) => {
              const active = (form.scopeJointRootTypes || []).includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  title={item.label}
                  onClick={() => toggleArr('scopeJointRootTypes', item.code)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#1e3799] text-white border-[#1e3799]'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  {item.code}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Покрытия электродов, СМ и оборудование */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <div className="text-[10px] font-semibold text-slate-600 mb-1">
            Типы покрытий электродов
          </div>
          <div className="flex flex-wrap gap-1 mb-1.5">
            {NAKS_ELECTRODE_COATINGS.map((item) => {
              const active = (form.scopeElectrodeCoatings || []).includes(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  title={item.label}
                  onClick={() => toggleArr('scopeElectrodeCoatings', item.code)}
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                    active
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  {item.code}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            list={materialsSuggestions.length > 0 ? 'as-scope-materials-list' : undefined}
            value={form.scopeMaterialsText || ''}
            onChange={(e) => onChange({ scopeMaterialsText: e.target.value })}
            placeholder="Сварочные материалы и аналоги из реестра ПАО «Газпром»"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-[11px]"
          />
          {materialsSuggestions.length > 0 && (
            <datalist id="as-scope-materials-list">
              {materialsSuggestions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          )}
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-slate-600 mb-1">
            Сварочное оборудование в области распространения
          </label>
          <input
            type="text"
            list={equipmentSuggestions.length > 0 ? 'as-scope-equipment-list' : undefined}
            value={form.scopeEquipmentText || ''}
            onChange={(e) => onChange({ scopeEquipmentText: e.target.value })}
            placeholder="Напр.: СТИЛАРК EVOTIG 350 P DC и аналоги из реестра ПАО «Газпром»"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-[11px]"
          />
          {equipmentSuggestions.length > 0 && (
            <datalist id="as-scope-equipment-list">
              {equipmentSuggestions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700">
              <span>Разнотолщинность до</span>
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={form.maxWallThicknessRatio ?? ''}
                onChange={(e) =>
                  onChange({
                    maxWallThicknessRatio: parseNumOrUndefined(e.target.value),
                  })
                }
                placeholder="2.0"
                className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(form.requireInnerRootBackweldDn1000)}
                onChange={(e) =>
                  onChange({ requireInnerRootBackweldDn1000: e.target.checked })
                }
                className="rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
              />
              <span>Подварка корня для DN ≥ 1000</span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
