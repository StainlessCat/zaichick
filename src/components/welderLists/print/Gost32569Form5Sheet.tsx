import React from 'react';
import type { GostForm5Row, WelderListHeaderContext } from '../welderListBuilder';

export interface Gost32569Form5SheetProps {
  header: WelderListHeaderContext;
  rows: GostForm5Row[];
  weldingLeadName: string;
  mountingLeadName: string;
}

/**
 * Печатная форма «Форма 5» по ГОСТ 32569-2013
 * «СПИСОК сварщиков, операторов-термистов, дефектоскопистов».
 * Формат: A4 портрет, левое поле 20 мм (≥ 18 мм), шрифт Times New Roman.
 */
export const Gost32569Form5Sheet: React.FC<Gost32569Form5SheetProps> = ({
  header,
  rows,
  weldingLeadName,
  mountingLeadName,
}) => {
  const locationLines = [
    header.projectName,
    header.objectFullName,
    header.subObjectName,
    header.rdTitle ? `«${header.rdTitle}».` : '',
    `Шифр: ${header.rdCodeWithRevision}. Линия ${header.lineNumber}.`,
    header.regionAndAddress,
  ].filter(Boolean);

  return (
    <div
      data-print-sheet="true"
      className="wl-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[12mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[9.5pt] leading-[1.2] font-normal text-black shadow-lg"
    >
      {/* Правый верхний угол: ГОСТ 32569-2013 / Форма 5 (без даты на бланке) */}
      <div className="flex flex-col items-end text-[9.5pt] leading-[1.2]">
        <span>{'ГОСТ\u00A032569-2013'}</span>
        <span className="font-bold">{'Форма\u00A05'}</span>
      </div>

      {/* Заголовок */}
      <div className="mt-[6pt] text-center">
        <div className="text-[11.5pt] font-bold tracking-[0.04em]">СПИСОК</div>
        <div className="text-[10.5pt] font-bold mt-[1pt]">
          сварщиков, операторов-термистов, дефектоскопистов
        </div>
      </div>

      {/* Месторасположение объекта */}
      <div className="mt-[8pt] text-center">
        <div className="border-b border-black pb-[2pt] text-[9.5pt] leading-[1.25] space-y-[1pt]">
          {locationLines.map((line, idx) => (
            <div key={idx}>{line}</div>
          ))}
        </div>
        <div className="text-[7.5pt] italic pt-[1.5pt]">
          (месторасположение объекта, отделение, корпус)
        </div>
      </div>

      {/* Наименование монтажной организации */}
      <div className="mt-[6pt] text-center">
        <div className="border-b border-black pb-[2pt] text-[9.5pt] font-semibold">
          {header.smu || '\u00A0'}
        </div>
        <div className="text-[7.5pt] italic pt-[1.5pt]">
          (наименование монтажной организации)
        </div>
      </div>

      {/* Основная таблица (8 граф) */}
      <table className="w-full table-fixed border-collapse mt-[10pt] text-[8.5pt] leading-[1.15]">
        <colgroup>
          <col className="w-[6%]" />
          <col className="w-[21%]" />
          <col className="w-[16%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
          <col className="w-[15%]" />
          <col className="w-[12%]" />
        </colgroup>
        <thead>
          <tr>
            <th className="border border-black px-1 py-1 text-center font-normal">№ п/п</th>
            <th className="border border-black px-1 py-1 text-center font-normal">
              Фамилия, инициалы
            </th>
            <th className="border border-black px-1 py-1 text-center font-normal">
              Специальность
            </th>
            <th className="border border-black px-1 py-1 text-center font-normal">Разряд</th>
            <th className="border border-black px-1 py-1 text-center font-normal">
              Личное клеймо
            </th>
            <th className="border border-black px-1 py-1 text-center font-normal">
              Номер клейма
            </th>
            <th className="border border-black px-1 py-1 text-center font-normal">
              № журнала учета и проверки качества контрольных сварных соединений
            </th>
            <th className="border border-black px-1 py-1 text-center font-normal">
              Образец подписи
            </th>
          </tr>
          <tr>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <th
                key={n}
                className="border border-black px-1 py-0.5 text-center font-normal text-[8pt]"
              >
                {n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={8}
                className="border border-black px-2 py-4 text-center italic text-[8.5pt]"
              >
                На выбранной линии нет стыков с указанными клеймами сварщиков
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={`${row.rowNum}-${row.shortName}-${row.specialty}`} className="break-inside-avoid">
                <td className="border border-black px-1 py-1 text-center tabular-nums">
                  {row.rowNum}
                </td>
                <td className="border border-black px-1.5 py-1 text-left">{row.shortName}</td>
                <td className="border border-black px-1 py-1 text-center">{row.specialty}</td>
                <td className="border border-black px-1 py-1 text-center">
                  {row.gradeOrLevel || '-'}
                </td>
                <td className="border border-black px-1 py-1 text-center font-normal">
                  {row.personalStamp}
                </td>
                <td className="border border-black px-1 py-1 text-center font-normal">
                  {row.stampNumber}
                </td>
                <td className="border border-black px-1 py-1 text-center">{row.kssJournal}</td>
                <td className="border border-black px-1 py-1 text-center">{'\u00A0'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Блок подписей */}
      <div className="mt-[18pt] space-y-[14pt] text-[9.5pt] break-inside-avoid">
        <div className="flex items-end gap-3">
          <div className="w-[46%] leading-[1.2]">Руководитель работ по сварке</div>
          <div className="w-[54%]">
            <div className="border-b border-black pb-[1pt] text-right pr-2">
              {weldingLeadName || '\u00A0'}
            </div>
            <div className="text-center text-[7.5pt] italic pt-[1pt]">(подпись, Ф.И.О.)</div>
          </div>
        </div>

        <div className="flex items-end gap-3">
          <div className="w-[46%] leading-[1.2]">
            <div>Руководитель монтажных работ</div>
            {header.smu ? <div>{header.smu}</div> : null}
          </div>
          <div className="w-[54%]">
            <div className="border-b border-black pb-[1pt] text-right pr-2">
              {mountingLeadName || '\u00A0'}
            </div>
            <div className="text-center text-[7.5pt] italic pt-[1pt]">(подпись, Ф.И.О.)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
