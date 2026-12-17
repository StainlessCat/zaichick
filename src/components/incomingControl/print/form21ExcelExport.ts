import {
  IC_DOC_TYPE_LABELS,
  type CommissionMember,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import type { FacilityObject } from '../../../types/welding';
import type { SvokRdEntry } from '../../../utils/svokValidation';
import { triggerBlobDownload } from '../../../utils/excel/commonExcel';
import {
  buildZipStore,
  columnIndexToLetters,
  escapeXml,
} from '../../../utils/xlsxBuilder';
import {
  normalizeInspectionMode,
  parseActRdCodes,
} from '../incomingControlHelpers';
import {
  buildActExportBaseName,
  cleanCommaFragments,
  cleanPunctuationEdges,
  collectForm21Block2Documents,
  collectUniqueNtdList,
  formatDatePartsSp392,
  formatDateShortRu,
  formatFioNonBreaking,
  formatItemIdentParts,
  formatSp392SignatureMember,
  mapCommissionToSp392Slots,
  resolveSvokRdTitleForAct,
  splitTextToRuledLines,
} from './printFormatters';

const DEFAULT_LEGACY_CONCLUSION =
  'Предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению.';

/**
 * Валидные OOXML-стили для Формы № 2.1 (СП 392.1325800.2018), Times New Roman, А4 портрет.
 * Ни одной верхней границы, заливки нет (patternType="none").
 * Индексы cellXfs:
 * 0  — обычный прямой текст (9.5pt, лево, низ, перенос)
 * 1  — заголовок акта (11pt жирный, центр)
 * 2  — подзаголовок акта / «Форма № 2.1» (10.5pt жирный, центр)
 * 3  — заполняемое поле слева с нижней границей (9.5pt курсив, низ)
 * 4  — заполняемое поле по центру с нижней границей (9.5pt курсив, низ)
 * 5  — подстрочное пояснение (7pt курсив, центр, верх)
 * 6  — верхний правый колонтитул «СП 392.1325800.2018» (9.5pt прямой, право)
 * 7  — прямой текст по центру без границы (9.5pt, центр, низ)
 * 8  — прямой текст справа без границы («М.П.», «АКТ №») (9.5pt, право, низ)
 * 9  — должность в преамбуле без границы (9.5pt курсив, лево, низ, перенос)
 * 10 — ФИО справа с нижней границей в преамбуле (9.5pt курсив, право, низ)
 */
const FORM21_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="9.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="10.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="9.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="7"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left/><right/><top/>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="11">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="top" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="right" vertical="bottom"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="bottom" wrapText="0"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
</styleSheet>`;

interface RowCellSpec {
  colStart: number; // 0..11
  colEnd: number; // 0..11
  text: string;
  style: number;
}

interface FormRowSpec {
  height: number;
  cells: RowCellSpec[];
}

function estimateRowHeight(
  text: string,
  spanCols: number,
  minHeight = 15,
  lineHeight = 13
): number {
  const clean = String(text || '');
  if (!clean) return minHeight;
  const charsPerLine = Math.max(12, Math.round(spanCols * 8.4));
  const lines = clean
    .split('\n')
    .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / charsPerLine)), 0);
  return Math.max(minHeight, lines * lineHeight + 3);
}

/**
 * Генерирует валидный OOXML .xlsx-файл Формы № 2.1 (СП 392.1325800.2018),
 * гарантированно открывающийся в Excel 2021 без предупреждений о восстановлении.
 */
export function buildForm21XlsxBinary(
  act: IncomingControlAct,
  facilities: FacilityObject[] = [],
  svokEntries?: SvokRdEntry[]
): Uint8Array {
  const firstItem = act.items[0];
  const rdCodesJoined = parseActRdCodes(act.rdCode || firstItem?.rdCode || '').join(', ');
  const svokRdTitle = resolveSvokRdTitleForAct(rdCodesJoined, act, facilities, svokEntries);
  const siteSectionText = cleanPunctuationEdges(svokRdTitle || act.pipelineBinding || '');

  const productDisplay = Array.from(
    new Set(
      (act.items || [])
        .map((item) => cleanPunctuationEdges(item.productName))
        .filter(Boolean)
    )
  ).join('; ');

  const inspectionLabel =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочный'
      : 'сплошной';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');
  const ntdSummary = collectUniqueNtdList(act.items);

  // Строительная организация строго из поля «СУ, СМУ, ПМК, КТП»
  const constructionOrgLine = cleanPunctuationEdges(act.orgSmu);
  const constructionObjectText = cleanPunctuationEdges(
    act.constructionObject || act.objectName || ''
  );
  const constructionLine = cleanCommaFragments([act.constructionProject, constructionObjectText]);

  const rawSlots = mapCommissionToSp392Slots(act.commissionMembers || []);
  const slotByKey = new Map(rawSlots.map((s) => [s.roleKey, s]));
  const orderedSlots = [
    slotByKey.get('subcontractor'),
    slotByKey.get('contractor_sk'),
    slotByKey.get('developer_sk'),
    slotByKey.get('developer'),
  ].filter((s): s is NonNullable<typeof s> => Boolean(s));

  const actNoClean = (act.actNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
  const dateParts = formatDatePartsSp392(act.actDate);
  const docsDisplay = collectForm21Block2Documents(act, IC_DOC_TYPE_LABELS).join(', ');

  const itemsWithSerials = (act.items || [])
    .map((item) => {
      const ident = formatItemIdentParts(item);
      return [cleanPunctuationEdges(item.productName), ident].filter(Boolean).join(', ');
    })
    .filter(Boolean)
    .join('; ');

  const controlledParams = Array.from(
    new Set(
      (act.items || [])
        .map((item) => cleanPunctuationEdges(item.geometry))
        .filter(Boolean)
    )
  ).join('; ');

  const techCharacteristics = docsDisplay ? 'по данным сопроводительной документации' : '';
  const registryRecordDisplay = cleanPunctuationEdges(act.rdSpecRef);

  const cleanedConclusion = cleanPunctuationEdges(act.conclusionText);
  const customConclusion =
    cleanedConclusion && cleanedConclusion !== DEFAULT_LEGACY_CONCLUSION
      ? cleanedConclusion
      : '';
  const extraNotesDisplay = cleanCommaFragments([customConclusion, act.notes]);

  const rows: FormRowSpec[] = [];

  const pushFullWidthField = (value: string, caption: string, centered = true) => {
    const lines = splitTextToRuledLines(value, 96, 96);
    for (const line of lines) {
      rows.push({
        height: 16,
        cells: [{ colStart: 0, colEnd: 11, text: line, style: centered ? 4 : 3 }],
      });
    }
    rows.push({
      height: 11,
      cells: [{ colStart: 0, colEnd: 11, text: caption, style: 5 }],
    });
  };

  const pushLabeledField = (
    label: string,
    labelCols: number,
    value: string,
    caption: string,
    trailingText?: string,
    trailingCols = 0
  ) => {
    const firstValCols = Math.max(2, 12 - labelCols - (trailingText ? trailingCols : 0));
    const lines = splitTextToRuledLines(
      value,
      Math.round(firstValCols * 8.4),
      96
    );
    const hasExtra = lines.length > 1;
    const firstEnd = hasExtra ? 11 : 11 - (trailingText ? trailingCols : 0);

    const firstRowCells: RowCellSpec[] = [
      { colStart: 0, colEnd: labelCols - 1, text: label, style: 0 },
      { colStart: labelCols, colEnd: firstEnd, text: lines[0] || '', style: 3 },
    ];
    if (!hasExtra && trailingText && trailingCols > 0) {
      firstRowCells.push({
        colStart: firstEnd + 1,
        colEnd: 11,
        text: trailingText,
        style: 0,
      });
    }
    rows.push({
      height: Math.max(16, estimateRowHeight(label, labelCols, 16)),
      cells: firstRowCells,
    });

    if (!hasExtra) {
      rows.push({
        height: 11,
        cells: [{ colStart: labelCols, colEnd: firstEnd, text: caption, style: 5 }],
      });
      return;
    }

    for (let i = 1; i < lines.length; i++) {
      const isLast = i === lines.length - 1;
      const lineEnd = isLast && trailingText ? 11 - trailingCols : 11;
      const extraCells: RowCellSpec[] = [
        { colStart: 0, colEnd: lineEnd, text: lines[i] || '', style: 3 },
      ];
      if (isLast && trailingText && trailingCols > 0) {
        extraCells.push({
          colStart: lineEnd + 1,
          colEnd: 11,
          text: trailingText,
          style: 0,
        });
      }
      rows.push({ height: 16, cells: extraCells });
      if (isLast) {
        rows.push({
          height: 11,
          cells: [{ colStart: 0, colEnd: lineEnd, text: caption, style: 5 }],
        });
      }
    }
  };

  /**
   * 3-шаговый блок представителя в преамбуле:
   * 1) Роль (без подчёркивания)
   * 2) Должность (курсив, без подчёркивания, слева, max 2/3 ширины = cols 0..7)
   * 3) Полная подчёркнутая строка: слева организация (cols 0..8), справа ФИО (cols 9..11)
   * 4) Подстрочник (должность, организация, ФИО)
   */
  const pushPreambleRepresentative = (roleLabel: string, member: CommissionMember | null) => {
    const position = cleanPunctuationEdges(member?.position);
    const organization = cleanPunctuationEdges(member?.organization);
    const fioNbsp = formatFioNonBreaking(member?.fullName);

    rows.push({
      height: 15,
      cells: [{ colStart: 0, colEnd: 11, text: roleLabel, style: 0 }],
    });
    rows.push({
      height: Math.max(15, estimateRowHeight(position, 8, 15)),
      cells: [{ colStart: 0, colEnd: 7, text: position, style: 9 }],
    });
    rows.push({
      height: 16,
      cells: [
        { colStart: 0, colEnd: 8, text: organization, style: 3 },
        { colStart: 9, colEnd: 11, text: fioNbsp, style: 10 },
      ],
    });
    rows.push({
      height: 11,
      cells: [{ colStart: 0, colEnd: 11, text: '(должность, организация, ФИО)', style: 5 }],
    });
  };

  // 1. Правый верхний угол: только СП 392.1325800.2018
  rows.push({
    height: 15,
    cells: [{ colStart: 8, colEnd: 11, text: 'СП 392.1325800.2018', style: 6 }],
  });

  // 2. По центру: Форма № 2.1
  rows.push({
    height: 16,
    cells: [{ colStart: 0, colEnd: 11, text: 'Форма № 2.1', style: 2 }],
  });

  // 3. Строительная организация и объект
  pushFullWidthField(constructionOrgLine, '(наименование строительной организации)', true);
  pushFullWidthField(constructionLine, '(наименование объекта)', true);

  // 4. Заголовок АКТ № ...
  rows.push({
    height: 18,
    cells: [
      { colStart: 0, colEnd: 5, text: 'АКТ №', style: 8 },
      { colStart: 6, colEnd: 7, text: actNoClean, style: 4 },
    ],
  });
  rows.push({
    height: 16,
    cells: [
      {
        colStart: 0,
        colEnd: 11,
        text: 'результатов входного контроля МТР и оборудования',
        style: 2,
      },
    ],
  });

  // 5. Наименование МТР
  pushFullWidthField(productDisplay, '(наименование МТР)', true);

  // 6. Дата по центру: от «ДД» месяц 20ГГ г.
  rows.push({
    height: 16,
    cells: [
      { colStart: 0, colEnd: 3, text: 'от «', style: 8 },
      { colStart: 4, colEnd: 4, text: dateParts.day, style: 4 },
      { colStart: 5, colEnd: 5, text: '»', style: 7 },
      { colStart: 6, colEnd: 7, text: dateParts.month, style: 4 },
      { colStart: 8, colEnd: 8, text: '20', style: 8 },
      { colStart: 9, colEnd: 9, text: dateParts.year2, style: 4 },
      { colStart: 10, colEnd: 11, text: 'г.', style: 0 },
    ],
  });

  // 7. Преамбула (новый 3-шаговый алгоритм для 4 представителей)
  rows.push({
    height: 16,
    cells: [{ colStart: 0, colEnd: 11, text: 'Составлен представителями:', style: 0 }],
  });

  pushPreambleRepresentative(
    'субподрядной организации',
    slotByKey.get('subcontractor')?.member ?? null
  );
  pushPreambleRepresentative(
    'строительного контроля подрядчика',
    slotByKey.get('contractor_sk')?.member ?? null
  );
  pushPreambleRepresentative(
    'строительного контроля застройщика или технического заказчика',
    slotByKey.get('developer_sk')?.member ?? null
  );
  pushPreambleRepresentative(
    'застройщика или технического заказчика',
    slotByKey.get('developer')?.member ?? null
  );

  // в том, что произведен ___ осмотр МТР и оборудования ___
  rows.push({
    height: 16,
    cells: [
      { colStart: 0, colEnd: 2, text: 'в том, что произведен', style: 0 },
      { colStart: 3, colEnd: 4, text: inspectionLabel, style: 4 },
      { colStart: 5, colEnd: 7, text: 'осмотр МТР и оборудования', style: 7 },
      { colStart: 8, colEnd: 11, text: productDisplay, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [
      { colStart: 3, colEnd: 4, text: '(сплошной, выборочный)', style: 5 },
      { colStart: 8, colEnd: 11, text: '(наименование)', style: 5 },
    ],
  });

  // предназначенных проектной документацией ___
  pushLabeledField(
    'предназначенных проектной документацией',
    5,
    rdCodesJoined,
    '(шифр проектной, рабочей документации)'
  );

  // для строительства на участке ___
  pushLabeledField(
    'для строительства на участке',
    4,
    siteSectionText,
    '(участок линейной части (км/ПК), подобъект НПС/ЛПДС)'
  );

  // 8. Констатирующая часть (строго 5 пунктов)
  pushLabeledField(
    '1 Осмотром геометрических размеров, маркировки МТР и оборудования',
    7,
    itemsWithSerials,
    '(наименование, заводской номер)'
  );
  pushLabeledField(
    'сопроводительной документации',
    4,
    docsDisplay,
    '(паспорта, сертификаты)'
  );
  pushLabeledField(
    'установлено, что данный МТР и оборудование по своим техническим параметрам',
    8,
    controlledParams,
    '(контролируемые параметры)'
  );
  pushLabeledField(
    'номеру технических условий',
    4,
    ntdSummary,
    '(номер технических условий)'
  );
  pushLabeledField(
    'техническим характеристикам',
    4,
    techCharacteristics,
    '(по данным сопроводительной документации, результатам испытаний)'
  );
  rows.push({
    height: 16,
    cells: [
      {
        colStart: 0,
        colEnd: 8,
        text: hasRejected ? 'не соответствует' : 'соответствует',
        style: 4,
      },
      { colStart: 9, colEnd: 11, text: 'проектной документации.', style: 0 },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 0, colEnd: 8, text: '(соответствует/не соответствует)', style: 5 }],
  });

  // Пункт 2
  pushLabeledField(
    '2 Сопроводительная документация на МТР и оборудование',
    6,
    docsDisplay,
    '(паспорта, сертификаты)',
    'имеются в полном комплекте.',
    3
  );

  // Пункт 3
  rows.push({
    height: 16,
    cells: [
      { colStart: 0, colEnd: 2, text: '3 МТР и оборудование', style: 0 },
      { colStart: 3, colEnd: 6, text: 'находится', style: 4 },
      {
        colStart: 7,
        colEnd: 11,
        text: 'в Перечне основных видов МТР и оборудования.',
        style: 0,
      },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 3, colEnd: 6, text: '(находится/не находится)', style: 5 }],
  });

  // Пункт 4 (подстановка значения из поля rdSpecRef)
  pushLabeledField(
    '4 Техническая документация на МТР и оборудование',
    6,
    registryRecordDisplay,
    '(номер учетной записи в Реестре/отсутствует в Реестре)'
  );

  // Пункт 5
  pushLabeledField(
    '5 Дополнительно отмечено следующее',
    5,
    extraNotesDisplay,
    '(заполняется при необходимости)'
  );

  // Отбивка перед подписями
  rows.push({ height: 8, cells: [] });

  // 9. Блок подписей (4 роли, принудительный перенос после организации + неразрывное ФИО)
  for (const slot of orderedSlots) {
    const m = slot.member;
    const orgFioMultiline = formatSp392SignatureMember(m);
    const sigDate = m ? formatDateShortRu(act.actDate) : '';
    rows.push({
      height: Math.max(
        28,
        estimateRowHeight(slot.roleTitle, 4, 28),
        estimateRowHeight(orgFioMultiline, 4, 28)
      ),
      cells: [
        { colStart: 0, colEnd: 3, text: slot.roleTitle, style: 0 },
        { colStart: 4, colEnd: 7, text: orgFioMultiline, style: 3 },
        { colStart: 8, colEnd: 9, text: '', style: 4 },
        { colStart: 10, colEnd: 10, text: sigDate, style: 4 },
        { colStart: 11, colEnd: 11, text: 'М.П.', style: 8 },
      ],
    });
    rows.push({
      height: 11,
      cells: [
        { colStart: 4, colEnd: 7, text: '(организация, ФИО)', style: 5 },
        { colStart: 8, colEnd: 9, text: '(подпись)', style: 5 },
        { colStart: 10, colEnd: 10, text: '(дата)', style: 5 },
      ],
    });
  }

  // Сборка валидного XML листа
  const merges: string[] = [];
  const rowXmlParts: string[] = [];
  rows.forEach((row, rIdx) => {
    const excelRow = rIdx + 1;
    const cellXmls: string[] = [];
    for (const cell of row.cells) {
      for (let c = cell.colStart; c <= cell.colEnd; c++) {
        const ref = `${columnIndexToLetters(c)}${excelRow}`;
        if (c === cell.colStart) {
          cellXmls.push(
            `<c r="${ref}" s="${cell.style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.text)}</t></is></c>`
          );
        } else {
          cellXmls.push(`<c r="${ref}" s="${cell.style}"/>`);
        }
      }
      if (cell.colEnd > cell.colStart) {
        merges.push(
          `${columnIndexToLetters(cell.colStart)}${excelRow}:${columnIndexToLetters(cell.colEnd)}${excelRow}`
        );
      }
    }
    rowXmlParts.push(
      `<row r="${excelRow}" ht="${row.height}" customHeight="1">${cellXmls.join('')}</row>`
    );
  });

  const colWidths = [8, 8, 8, 8, 8, 8, 8, 8, 7, 7, 10, 6];
  const colsXml = `<cols>${colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('')}</cols>`;
  const mergeCellsXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
      : '';

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  ${colsXml}
  <sheetData>${rowXmlParts.join('')}</sheetData>
  ${mergeCellsXml}
  <pageMargins left="0.78" right="0.39" top="0.51" bottom="0.47" header="0.25" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
  <headerFooter differentFirst="1">
    <oddHeader>&amp;L&amp;&quot;Times New Roman,Regular&quot;&amp;9СП 392.1325800.2018</oddHeader>
    <firstHeader/>
  </headerFooter>
</worksheet>`;

  const sheetTitle =
    `Акт ${actNoClean || 'ВК'}`
      .replace(/[\\/*?:[\]]/g, '_')
      .trim()
      .slice(0, 31) || 'Форма 2.1';

  const encoder = new TextEncoder();
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(sheetTitle)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZipStore([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(FORM21_STYLES_XML) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(worksheetXml) },
  ]);
}

export function exportForm21ToXlsx(
  act: IncomingControlAct,
  facilities: FacilityObject[] = [],
  svokEntries?: SvokRdEntry[]
): void {
  const bytes = buildForm21XlsxBinary(act, facilities, svokEntries);
  const blob = new Blob([bytes.slice()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `${buildActExportBaseName(act)}.xlsx`);
}
