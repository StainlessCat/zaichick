import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { WelderAdmissionSheet } from '../../types/welding';
import type { AdmissionSheetFieldSuggestions } from '../../utils/welderSuggestions';

interface AdmissionSheetSignatoriesSectionProps {
  form: WelderAdmissionSheet;
  suggestions: AdmissionSheetFieldSuggestions;
  showSignatories: boolean;
  onToggleShow: () => void;
  onChangeForm: (patch: Partial<WelderAdmissionSheet>) => void;
}

export const AdmissionSheetSignatoriesSection: React.FC<AdmissionSheetSignatoriesSectionProps> = ({
  form,
  suggestions,
  showSignatories,
  onToggleShow,
  onChangeForm,
}) => {
  return (
          <div className="rounded-lg bg-white border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={onToggleShow}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                {showSignatories ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                )}
                <span>Утверждение и подписанты бланка</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Главный сварщик, Подрядчик, ПИЛ, СК заказчика
              </span>
            </button>

            {showSignatories && (
              <div className="p-3.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Утверждающий — должность и организация
                  </label>
                  <input
                    type="text"
                    list={suggestions.approverTitles.length > 0 ? 'as-approver-title-list' : undefined}
                    value={form.approverTitle || ''}
                    onChange={(e) => onChangeForm({ approverTitle: e.target.value })}
                    placeholder="Заместитель начальника УТС, главный сварщик АО «Ленгазспецстрой»"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.approverTitles.length > 0 && (
                    <datalist id="as-approver-title-list">
                      {suggestions.approverTitles.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Утверждающий — ФИО
                  </label>
                  <input
                    type="text"
                    list={suggestions.approverNames.length > 0 ? 'as-approver-name-list' : undefined}
                    value={form.approverName || ''}
                    onChange={(e) => onChangeForm({ approverName: e.target.value })}
                    placeholder="Б.И. Небогатов"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.approverNames.length > 0 && (
                    <datalist id="as-approver-name-list">
                      {suggestions.approverNames.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Представитель подрядчика — должность
                  </label>
                  <input
                    type="text"
                    list={suggestions.contractorRepTitles.length > 0 ? 'as-contractor-title-list' : undefined}
                    value={form.contractorRepTitle || ''}
                    onChange={(e) =>
                      onChangeForm({ contractorRepTitle: e.target.value })
                    }
                    placeholder="Ведущий инженер-технолог ППС-21"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.contractorRepTitles.length > 0 && (
                    <datalist id="as-contractor-title-list">
                      {suggestions.contractorRepTitles.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Представитель подрядчика — ФИО
                  </label>
                  <input
                    type="text"
                    list={suggestions.contractorRepNames.length > 0 ? 'as-contractor-name-list' : undefined}
                    value={form.contractorRepName || ''}
                    onChange={(e) =>
                      onChangeForm({ contractorRepName: e.target.value })
                    }
                    placeholder="Фадеев А.И."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.contractorRepNames.length > 0 && (
                    <datalist id="as-contractor-name-list">
                      {suggestions.contractorRepNames.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Представитель службы контроля качества — должность
                  </label>
                  <input
                    type="text"
                    list={suggestions.pilRepTitles.length > 0 ? 'as-pil-title-list' : undefined}
                    value={form.pilRepTitle || ''}
                    onChange={(e) => onChangeForm({ pilRepTitle: e.target.value })}
                    placeholder="Прораб ПИЛ"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.pilRepTitles.length > 0 && (
                    <datalist id="as-pil-title-list">
                      {suggestions.pilRepTitles.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Представитель службы контроля качества — ФИО
                  </label>
                  <input
                    type="text"
                    list={suggestions.pilRepNames.length > 0 ? 'as-pil-name-list' : undefined}
                    value={form.pilRepName || ''}
                    onChange={(e) => onChangeForm({ pilRepName: e.target.value })}
                    placeholder="Курочкин М.В."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.pilRepNames.length > 0 && (
                    <datalist id="as-pil-name-list">
                      {suggestions.pilRepNames.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Представитель СК заказчика — должность
                  </label>
                  <input
                    type="text"
                    list={suggestions.customerSkRepTitles.length > 0 ? 'as-sk-title-list' : undefined}
                    value={form.customerSkRepTitle || ''}
                    onChange={(e) =>
                      onChangeForm({ customerSkRepTitle: e.target.value })
                    }
                    placeholder="Инженер 2 категории УСР ОСКОС ССК «Газпром трансгаз Томск»"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.customerSkRepTitles.length > 0 && (
                    <datalist id="as-sk-title-list">
                      {suggestions.customerSkRepTitles.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">
                    Представитель СК заказчика — ФИО
                  </label>
                  <input
                    type="text"
                    list={suggestions.customerSkRepNames.length > 0 ? 'as-sk-name-list' : undefined}
                    value={form.customerSkRepName || ''}
                    onChange={(e) =>
                      onChangeForm({ customerSkRepName: e.target.value })
                    }
                    placeholder="Владимиров Е.А."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-[11px]"
                  />
                  {suggestions.customerSkRepNames.length > 0 && (
                    <datalist id="as-sk-name-list">
                      {suggestions.customerSkRepNames.map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                  )}
                </div>
              </div>
            )}
          </div>
  );
};
