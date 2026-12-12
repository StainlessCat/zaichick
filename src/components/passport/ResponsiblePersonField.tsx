import React, { useContext, useMemo } from 'react';
import { AppContext } from '../../context/AppContext';
import type { ResponsibleForeman } from '../../types/welding';
import { formatDateDDMMYY } from '../../utils/weldingLogic';
import { SmartAutocompleteInput, type SmartAutocompleteOption } from './SmartAutocompleteInput';

export interface ResponsiblePersonFieldProps {
  value: string;
  onChange: (nextVal: string) => void;
}

export const ResponsiblePersonField: React.FC<ResponsiblePersonFieldProps> = ({
  value,
  onChange,
}) => {
  const appCtx = useContext(AppContext);
  const foremen: ResponsibleForeman[] = appCtx?.responsibleForemen ?? [];

  const options = useMemo<SmartAutocompleteOption[]>(() => {
    const q = value.trim().toLowerCase();
    return foremen
      .filter((f) => {
        if (!q) return true;
        return (
          f.fullName.toLowerCase().includes(q) ||
          (f.position || '').toLowerCase().includes(q) ||
          (f.naksLevel || '').toLowerCase().includes(q) ||
          (f.certNumber || '').toLowerCase().includes(q) ||
          (f.opoGroups || []).some((g) => g.group.toLowerCase().includes(q))
        );
      })
      .map((f) => {
        const metaParts: string[] = [];
        if (f.position) metaParts.push(f.position);
        if (f.certNumber) {
          metaParts.push(
            `Уд. № ${f.certNumber}${f.naksExpiryDate ? ` до ${formatDateDDMMYY(f.naksExpiryDate)}` : f.certDate ? ` от ${formatDateDDMMYY(f.certDate)}` : ''}`
          );
        }
        const opoCodes = (f.opoGroups || [])
          .filter((g) => g.group)
          .map((g) => (g.points?.length ? `${g.group} п. ${g.points.join(', ')}` : g.group));
        if (opoCodes.length > 0) metaParts.push(opoCodes.join('; '));

        return {
          key: f.id,
          value: f.fullName,
          label: f.fullName,
          accentLabel: f.naksLevel || undefined,
          meta: metaParts.length > 0 ? metaParts.join(' · ') : undefined,
        };
      });
  }, [foremen, value]);

  return (
    <SmartAutocompleteInput
      value={value}
      onChangeText={onChange}
      onSelectOption={(opt) => onChange(opt.value)}
      options={options}
      placeholder="Выберите из реестра или введите ФИО"
      ariaLabel="Ответственное лицо"
      showChevron
      emptyText="Нет записей в реестре ответственных лиц"
      inputClassName="h-9 px-3 bg-white border border-slate-300 rounded-md text-xs font-medium"
    />
  );
};
