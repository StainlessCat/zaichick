import React from 'react';
import type { LineSpecificationItemRecord } from '../../../api/lineSpecificationsApi';

export interface Gost32569Form1SheetProps {
  lineDesignation: string;
  smuName: string;
  mountingLeadName: string;
  items: LineSpecificationItemRecord[];
}

/**
 * Печатная форма «Форма 1» по ГОСТ 32569-2013 (приложение к исполнительному чертежу):
 * «СПЕЦИФИКАЦИЯ изделий, примененных при монтаже участка трубопровода».
 * 3 блока: 1. Трубопроводы, 2. Фасонные детали/фланцы/арматура, 3. Крепёж/прокладки/опоры.
 * Формат: A4 портрет, левое поле 20 мм (>= 18 мм), Times New Roman.
 */
export const Gost32569Form1Sheet: React.FC<Gost32569Form1SheetProps> = ({
  lineDesignation,
  smuName,
  mountingLeadName,
  items,
}) => {
  const sec1 = items.filter((i) => i.sectionNo === 1);
  const sec2 = items.filter((i) => i.sectionNo === 2);
  const sec3 = items.filter((i) => i.sectionNo === 3);

  return (
    <div
      data-print-sheet="true"
      className="spec-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[12mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[9.5pt] leading-[1.2] font-normal text-black shadow-lg"
    >
      {/* Шапка ГОСТ 32569-2013 / Форма 1 */}
      <div className="text-[9.5pt] leading-[1.2]">
        <div>{'ГОСТ\u00A032569-2013'}</div>
        <div className="font-bold">{'Форма\u00A01'}</div>
        <div className="text-[8.5pt] italic">(приложение к исполнительному чертежу)</div>
      </div>

      {/* Заголовок */}
      <div className="mt-[8pt] text-center">
        <div className="text-[11.5pt] font-bold tracking-[0.04em]">СПЕЦИФИКАЦИЯ</div>
        <div className="text-[10pt] font-bold mt-[1pt]">
          изделий, примененных при монтаже участка трубопровода
        </div>
        <div className="mt-[4pt] border-b border-black pb-[1.5pt] text-[9.5pt]">
          {lineDesignation || '\u00A0'}
        </div>
        <div className="text-[7.5pt] italic pt-[1pt]">
          (буквенно-цифровое обозначение, указанное на исполнительном чертеже)
        </div>
      </div>

      {/* БЛОК 1: СВЕДЕНИЯ О ТРУБОПРОВОДАХ */}
      <div className="mt-[10pt]">
        <div className="text-[9.5pt] font-bold mb-[3pt]">1. СВЕДЕНИЯ О ТРУБОПРОВОДАХ</div>
        <table className="w-full table-fixed border-collapse text-[8.5pt] leading-[1.15]">
          <colgroup>
            <col className="w-[12%]" />
            <col className="w-[34%]" />
            <col className="w-[12%]" />
            <col className="w-[28%]" />
            <col className="w-[14%]" />
          </colgroup>
          <thead>
            <tr>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Номер позиции по исполнительной схеме
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Наименование
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">D×S, мм</th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Материал, НД
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">Количество</th>
            </tr>
            <tr>
              {[1, 2, 3, 4, 5].map((n) => (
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
            {sec1.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-black px-2 py-2 text-center italic">
                  —
                </td>
              </tr>
            ) : (
              sec1.map((row) => (
                <tr key={row.id} className="break-inside-avoid">
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.positionNumber}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">{row.name}</td>
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.sizeText}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">{row.materialNtd}</td>
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.quantityText}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* БЛОК 2: СВЕДЕНИЯ О ФАСОННЫХ ДЕТАЛЯХ, ФЛАНЦАХ, АРМАТУРЕ */}
      <div className="mt-[10pt]">
        <div className="text-[9.5pt] font-bold mb-[3pt]">
          2. СВЕДЕНИЯ О ФАСОННЫХ ДЕТАЛЯХ, ФЛАНЦАХ, АРМАТУРЕ И ДРУГИХ СОЕДИНЕНИЙ
        </div>
        <table className="w-full table-fixed border-collapse text-[8.5pt] leading-[1.15]">
          <colgroup>
            <col className="w-[10%]" />
            <col className="w-[33%]" />
            <col className="w-[9%]" />
            <col className="w-[12%]" />
            <col className="w-[26%]" />
            <col className="w-[10%]" />
          </colgroup>
          <thead>
            <tr>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Номер позиции по исполнительной схеме
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Наименование
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">DN, мм</th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                PN, МПа (кгс/см²)
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Материал, НД (для арматуры — материал корпуса)
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">Количество</th>
            </tr>
            <tr>
              {[1, 2, 3, 4, 5, 6].map((n) => (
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
            {sec2.length === 0 ? (
              <tr>
                <td colSpan={6} className="border border-black px-2 py-2 text-center italic">
                  —
                </td>
              </tr>
            ) : (
              sec2.map((row) => (
                <tr key={row.id} className="break-inside-avoid">
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.positionNumber}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">{row.name}</td>
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.sizeText}
                  </td>
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.pnText}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">{row.materialNtd}</td>
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.quantityText}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* БЛОК 3: СВЕДЕНИЯ О КРЕПЁЖНЫХ ДЕТАЛЯХ И ПРОКЛАДКАХ */}
      <div className="mt-[10pt]">
        <div className="text-[9.5pt] font-bold mb-[3pt]">
          3. СВЕДЕНИЯ О КРЕПЁЖНЫХ ДЕТАЛЯХ И ПРОКЛАДКАХ
        </div>
        <table className="w-full table-fixed border-collapse text-[8.5pt] leading-[1.15]">
          <colgroup>
            <col className="w-[12%]" />
            <col className="w-[44%]" />
            <col className="w-[32%]" />
            <col className="w-[12%]" />
          </colgroup>
          <thead>
            <tr>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Номер позиции по исполнительной схеме
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Наименование
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">
                Материал, НД
              </th>
              <th className="border border-black px-1 py-1 text-center font-normal">Кол-во</th>
            </tr>
            <tr>
              {[1, 2, 3, 4].map((n) => (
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
            {sec3.length === 0 ? (
              <tr>
                <td colSpan={4} className="border border-black px-2 py-2 text-center italic">
                  —
                </td>
              </tr>
            ) : (
              sec3.map((row) => (
                <tr key={row.id} className="break-inside-avoid">
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.positionNumber}
                  </td>
                  <td className="border border-black px-1.5 py-1 text-left">{row.name}</td>
                  <td className="border border-black px-1.5 py-1 text-left">{row.materialNtd}</td>
                  <td className="border border-black px-1 py-1 text-center tabular-nums">
                    {row.quantityText}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Подпись */}
      <div className="mt-[18pt] text-[9.5pt] break-inside-avoid">
        <div className="flex items-end gap-3">
          <div className="w-[52%] leading-[1.2]">
            Руководитель монтажных работ{smuName ? ` ${smuName}` : ''}
          </div>
          <div className="w-[48%]">
            <div className="border-b border-black pb-[1pt] text-right pr-2">
              {mountingLeadName || '\u00A0'}
            </div>
            <div className="text-center text-[7.5pt] italic pt-[1pt]">(подпись, ф.и.о.)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
