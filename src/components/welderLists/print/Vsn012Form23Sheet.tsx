import React from 'react';
import { formatDatePartsSp392 } from '../../incomingControl/print/printFormatters';
import type { VsnForm23Row, WelderListHeaderContext } from '../welderListBuilder';

export interface Vsn012Form23SheetProps {
  header: WelderListHeaderContext;
  rows: VsnForm23Row[];
  documentDate: string;
  weldingLeadName: string;
  mountingLeadName: string;
}

/**
 * Печатная форма «Форма № 2.3» по ВСН 012-88 (Часть II) «СПИСОК СВАРЩИКОВ».
 * Формат: A4 портрет, левое поле 20 мм (≥ 18 мм), шрифт Times New Roman.
 */
export const Vsn012Form23Sheet: React.FC<Vsn012Form23SheetProps> = ({
  header,
  rows,
  documentDate,
  weldingLeadName,
  mountingLeadName,
}) => {
  const dateParts = formatDatePartsSp392(documentDate);
  const constructionText = [header.projectName, header.subObjectName]
    .filter(Boolean)
    .join('. ');
  const objectLineText = [
    header.objectFullName,
    header.rdTitle ? `${header.rdTitle}.` : '',
    `Линия ${header.lineNumber}`,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      data-print-sheet="true"
      className="wl-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[12mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[8.5pt] leading-[1.18] font-normal text-black shadow-lg"
    >
      {/* Двухколоночная шапка по ВСН 012-88 ч. II */}
      <div className="grid grid-cols-2 gap-4 text-[8.5pt]">
        {/* Левая колонка: реквизиты организации */}
        <div className="space-y-[3pt]">
          <div className="flex items-end gap-1.5">
            <span className="shrink-0 w-[34mm]">Министерство</span>
            <span className="flex-1 border-b border-black px-1">{header.ministry || '\u00A0'}</span>
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0 w-[34mm]">Объединение, трест</span>
            <span className="flex-1 border-b border-black px-1">{header.trust || '\u00A0'}</span>
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0 w-[34mm]">СМУ, СУ, ПМК, КТП</span>
            <span className="flex-1 border-b border-black px-1">{header.smu || '\u00A0'}</span>
          </div>
          <div className="flex items-end gap-1.5">
            <span className="shrink-0 w-[34mm]">Участок</span>
            <span className="flex-1 border-b border-black px-1">{header.site || '\u00A0'}</span>
          </div>
        </div>

        {/* Правая колонка: Форма № 2.3 + Строительство + Объект */}
        <div className="space-y-[3pt]">
          <div className="text-right font-bold text-[9pt]">{'Форма №\u00A02.3'}</div>
          <div className="text-right text-[8pt] leading-[1.15]">
            <div>Основание: ВСН 012-88 (Часть II)</div>
            <div>Миннефтегазстрой</div>
          </div>
          <div className="flex items-start gap-1.5">
            <span className="shrink-0 font-normal">Строительство</span>
            <span className="flex-1 border-b border-black px-1 leading-[1.18]">
              {constructionText || '\u00A0'}
            </span>
          </div>
          <div className="flex items-start gap-1.5">
            <span className="shrink-0 font-normal">Объект</span>
            <span className="flex-1 border-b border-black px-1 leading-[1.18]">
              {objectLineText || '\u00A0'}
            </span>
          </div>
        </div>
      </div>

      {/* Заголовок + Дата */}
      <div className="mt-[10pt] text-center">
        <div className="text-[11pt] font-bold tracking-[0.03em]">СПИСОК СВАРЩИКОВ</div>
        <div className="mt-[3pt] text-[9pt]">
          <span>{'от «'}</span>
          <span className="inline-block min-w-[7mm] border-b border-black px-0.5 text-center">
            {dateParts.day || '\u00A0'}
          </span>
          <span>{'» '}</span>
          <span className="inline-block min-w-[26mm] border-b border-black px-1 text-center">
            {dateParts.month || '\u00A0'}
          </span>
          <span>{' 20'}</span>
          <span className="inline-block min-w-[6mm] border-b border-black px-0.5 text-center">
            {dateParts.year2 || '\u00A0'}
          </span>
          <span>{' г.'}</span>
        </div>
      </div>

      {/* Основная таблица (9 граф с групповым заголовком «Допуск» над 6–9) */}
      <table className="w-full table-fixed border-collapse mt-[8pt] text-[7.5pt] leading-[1.12]">
        <colgroup>
          <col className="w-[4.5%]" />
          <col className="w-[15.5%]" />
          <col className="w-[22%]" />
          <col className="w-[15%]" />
          <col className="w-[5.5%]" />
          <col className="w-[6.5%]" />
          <col className="w-[12.5%]" />
          <col className="w-[8%]" />
          <col className="w-[10.5%]" />
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} className="border border-black px-0.5 py-1 text-center font-normal">
              № п/п
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1 text-center font-normal">
              Фамилия, имя, отчество
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1 text-center font-normal">
              № удостоверения, когда и кем выдано, вид работ
            </th>
            <th rowSpan={2} className="border border-black px-1 py-1 text-center font-normal">
              Присвоенный шифр, № приказа, дата
            </th>
            <th rowSpan={2} className="border border-black px-0.5 py-1 text-center font-normal">
              Разряд
            </th>
            <th colSpan={4} className="border border-black px-1 py-0.5 text-center font-normal">
              Допуск
            </th>
          </tr>
          <tr>
            <th className="border border-black px-0.5 py-1 text-center font-normal">
              Вид (РЭД, п/а и т.д.)
            </th>
            <th className="border border-black px-0.5 py-1 text-center font-normal">
              Где получен
            </th>
            <th className="border border-black px-0.5 py-1 text-center font-normal">
              Дата получения
            </th>
            <th className="border border-black px-0.5 py-1 text-center font-normal">
              № Протокола аттестационной комиссии
            </th>
          </tr>
          <tr>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <th
                key={n}
                className="border border-black px-0.5 py-0.5 text-center font-normal text-[7pt]"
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
                colSpan={9}
                className="border border-black px-2 py-4 text-center italic text-[8pt]"
              >
                На выбранной линии нет стыков с указанными клеймами сварщиков
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={`${row.rowNum}-${row.fullName}-${row.protocolNumber}-${row.admissionMethod}`}
                className="break-inside-avoid"
              >
                <td className="border border-black px-0.5 py-1 text-center tabular-nums">
                  {row.rowNum}
                </td>
                <td className="border border-black px-1 py-1 text-left">{row.fullName}</td>
                <td className="border border-black px-1 py-1 text-left whitespace-pre-line">
                  {row.certDetails}
                </td>
                <td className="border border-black px-1 py-1 text-center">
                  {row.stampAndOrder}
                </td>
                <td className="border border-black px-0.5 py-1 text-center tabular-nums">
                  {row.grade || '-'}
                </td>
                <td className="border border-black px-0.5 py-1 text-center">
                  {row.admissionMethod}
                </td>
                <td className="border border-black px-0.5 py-1 text-center">
                  {row.admissionPlace}
                </td>
                <td className="border border-black px-0.5 py-1 text-center tabular-nums">
                  {row.admissionDate}
                </td>
                <td className="border border-black px-0.5 py-1 text-center break-all">
                  {row.protocolNumber}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* Подписи */}
      <div className="mt-[16pt] space-y-[12pt] text-[8.5pt] break-inside-avoid">
        <div className="flex items-end gap-3">
          <div className="w-[34%]">Руководитель работ по сварке</div>
          <div className="w-[46%]">
            <div className="border-b border-black pb-[1pt] text-right pr-2">
              {weldingLeadName || '\u00A0'}
            </div>
            <div className="text-center text-[7pt] italic pt-[1pt]">(подпись, Ф.И.О.)</div>
          </div>
          <div className="w-[20%]">
            <div className="border-b border-black pb-[1pt] text-center">{'\u00A0'}</div>
            <div className="text-center text-[7pt] italic pt-[1pt]">(дата)</div>
          </div>
        </div>

        <div className="flex items-end gap-3">
          <div className="w-[34%]">Руководитель монтажных работ</div>
          <div className="w-[46%]">
            <div className="border-b border-black pb-[1pt] text-right pr-2">
              {mountingLeadName || '\u00A0'}
            </div>
            <div className="text-center text-[7pt] italic pt-[1pt]">(подпись, Ф.И.О.)</div>
          </div>
          <div className="w-[20%]">
            <div className="border-b border-black pb-[1pt] text-center">{'\u00A0'}</div>
            <div className="text-center text-[7pt] italic pt-[1pt]">(дата)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
