import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import type {
  FacilityOrganizationRequisites,
  FacilityOrganizationRoleKey,
} from '../../types/welding';
import {
  FACILITY_ORG_ROLE_META,
  formatOrganizationRequisitesText,
  formatRuPhoneNumber,
} from '../../utils/facilityPassport';

export interface FacilityOrganizationCardProps {
  roleKey: FacilityOrganizationRoleKey;
  value: FacilityOrganizationRequisites;
  canEdit: boolean;
  onChange: (next: FacilityOrganizationRequisites) => void;
}

const INPUT_BASE =
  'w-full h-8 px-2.5 rounded-lg border text-xs transition-colors focus:outline-none';
const INPUT_EDITABLE =
  'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15';
const INPUT_READONLY =
  'bg-slate-50 border-slate-200 text-slate-700 cursor-default';
const LABEL_CLS = 'block text-[11px] font-semibold text-slate-600 mb-1 truncate';

export const FacilityOrganizationCard: React.FC<FacilityOrganizationCardProps> = ({
  roleKey,
  value,
  canEdit,
  onChange,
}) => {
  const meta = FACILITY_ORG_ROLE_META[roleKey];
  const [copied, setCopied] = useState(false);
  const [showBankDetails, setShowBankDetails] = useState(() =>
    Boolean(value.bankName || value.bik || value.settlementAccount || value.corrAccount)
  );

  const patchField = (
    field: keyof FacilityOrganizationRequisites,
    fieldVal: string
  ) => {
    if (!canEdit) return;
    onChange({
      ...value,
      [field]: fieldVal,
    });
  };

  const handleCopyRequisites = async () => {
    const text = formatOrganizationRequisitesText(meta.label, value);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const inputClass = (extra = '') =>
    `${INPUT_BASE} ${canEdit ? INPUT_EDITABLE : INPUT_READONLY} ${extra}`.trim();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-bold text-slate-900">
            {meta.label}
          </h4>
          <p className="text-[11px] text-slate-500">{meta.description}</p>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyRequisites()}
          className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-emerald-700">Скопировано</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#1e3799]" />
              <span>Копировать реквизиты</span>
            </>
          )}
        </button>
      </div>

      {/* 1. Наименование и коды */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Наименование и регистрационные коды
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-7">
            <label className={LABEL_CLS}>Полное наименование организации</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.fullName}
              onChange={(e) => patchField('fullName', e.target.value)}
              placeholder="Например: Общество с ограниченной ответственностью «...»"
              className={inputClass()}
            />
          </div>
          <div className="md:col-span-5">
            <label className={LABEL_CLS}>Краткое наименование</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.shortName}
              onChange={(e) => patchField('shortName', e.target.value)}
              placeholder="Например: ООО «СтройГазМонтаж»"
              className={inputClass('font-semibold')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className={LABEL_CLS}>ИНН</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.inn}
              onChange={(e) => patchField('inn', e.target.value)}
              placeholder="10 или 12 цифр"
              className={inputClass('font-mono tabular-nums')}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>КПП</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.kpp}
              onChange={(e) => patchField('kpp', e.target.value)}
              placeholder="9 цифр"
              className={inputClass('font-mono tabular-nums')}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ОГРН</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.ogrn}
              onChange={(e) => patchField('ogrn', e.target.value)}
              placeholder="13 или 15 цифр"
              className={inputClass('font-mono tabular-nums')}
            />
          </div>
        </div>
      </div>

      {/* 2. Адреса и контакты */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Адреса и контакты
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div>
            <label className={LABEL_CLS}>Юридический адрес</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.legalAddress}
              onChange={(e) => patchField('legalAddress', e.target.value)}
              placeholder="Индекс, город, улица, дом"
              className={inputClass()}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Фактический адрес</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.actualAddress}
              onChange={(e) => patchField('actualAddress', e.target.value)}
              placeholder="Почтовый или фактический адрес"
              className={inputClass()}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className={LABEL_CLS}>Телефон</label>
            <input
              type="tel"
              inputMode="tel"
              readOnly={!canEdit}
              value={value.phone}
              onChange={(e) => patchField('phone', formatRuPhoneNumber(e.target.value))}
              onBlur={(e) => {
                const formatted = formatRuPhoneNumber(e.target.value);
                if (formatted && formatted !== e.target.value) {
                  patchField('phone', formatted);
                }
              }}
              placeholder="+7(___)___-__-__"
              className={inputClass('font-mono tabular-nums')}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Электронная почта</label>
            <input
              type="email"
              readOnly={!canEdit}
              value={value.email}
              onChange={(e) => patchField('email', e.target.value)}
              placeholder="info@company.ru"
              className={inputClass()}
            />
          </div>
        </div>
      </div>

      {/* 3. Руководитель и уполномоченный представитель */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Руководитель и представитель на объекте
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className={LABEL_CLS}>Должность руководителя</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.directorPosition}
              onChange={(e) => patchField('directorPosition', e.target.value)}
              placeholder="Генеральный директор"
              className={inputClass()}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ФИО руководителя</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.directorName}
              onChange={(e) => patchField('directorName', e.target.value)}
              placeholder="Иванов И.И."
              className={inputClass()}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Основание полномочий</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.authorityBasis}
              onChange={(e) => patchField('authorityBasis', e.target.value)}
              placeholder="Устав или доверенность"
              className={inputClass()}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className={LABEL_CLS}>Должность представителя</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.representativePosition}
              onChange={(e) => patchField('representativePosition', e.target.value)}
              placeholder="Главный инженер / Инженер СК"
              className={inputClass()}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>ФИО представителя</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.representativeName}
              onChange={(e) => patchField('representativeName', e.target.value)}
              placeholder="Петров П.П."
              className={inputClass()}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Приказ или доверенность</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.representativeOrder}
              onChange={(e) => patchField('representativeOrder', e.target.value)}
              placeholder="Приказ № ... от ..."
              className={inputClass()}
            />
          </div>
        </div>
      </div>

      {/* 4. СРО */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Сведения о СРО
        </div>
        <div className="space-y-2.5">
          <div>
            <label className={LABEL_CLS}>Наименование СРО</label>
            <input
              type="text"
              readOnly={!canEdit}
              value={value.sroName}
              onChange={(e) => patchField('sroName', e.target.value)}
              placeholder="Ассоциация СРО ..."
              className={inputClass()}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className={LABEL_CLS}>ИНН СРО</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.sroInn}
                onChange={(e) => patchField('sroInn', e.target.value)}
                placeholder="10 цифр"
                className={inputClass('font-mono tabular-nums')}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ОГРН СРО</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.sroOgrn}
                onChange={(e) => patchField('sroOgrn', e.target.value)}
                placeholder="ОГРН СРО"
                className={inputClass('font-mono tabular-nums')}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Номер выписки СРО</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.sroRegNumber}
                onChange={(e) => patchField('sroRegNumber', e.target.value)}
                placeholder="№ выписки / дата"
                className={inputClass('font-mono')}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5. Банковские реквизиты */}
      <div className="pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setShowBankDetails((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 hover:text-[#1e3799] cursor-pointer"
        >
          {showBankDetails ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
          <span>Банковские реквизиты</span>
        </button>

        {showBankDetails && (
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={LABEL_CLS}>Наименование банка</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.bankName}
                onChange={(e) => patchField('bankName', e.target.value)}
                placeholder="Банк ГПБ / ПАО Сбербанк"
                className={inputClass()}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>БИК</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.bik}
                onChange={(e) => patchField('bik', e.target.value)}
                placeholder="9 цифр"
                className={inputClass('font-mono tabular-nums')}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Расчётный счёт</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.settlementAccount}
                onChange={(e) => patchField('settlementAccount', e.target.value)}
                placeholder="20 цифр"
                className={inputClass('font-mono tabular-nums')}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Корреспондентский счёт</label>
              <input
                type="text"
                readOnly={!canEdit}
                value={value.corrAccount}
                onChange={(e) => patchField('corrAccount', e.target.value)}
                placeholder="20 цифр"
                className={inputClass('font-mono tabular-nums')}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
