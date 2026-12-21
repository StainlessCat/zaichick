import { triggerBlobDownload } from '../../../utils/excel/commonExcel';
import {
  buildZipStore,
  columnIndexToLetters,
  escapeXml,
} from '../../../utils/xlsxBuilder';
import {
  formatDatePartsSp392,
  sanitizeExportFileNamePart,
} from '../../incomingControl/print/printFormatters';
import type {
  GostForm5Row,
  VsnForm23Row,
  WelderListFormType,
  WelderListHeaderContext,
} from '../welderListBuilder';

/**
 * Стили OOXML для Списков сварщиков (Times New Roman, А4 портрет, левое поле 20 мм).
 * Индексы cellXfs:
 * 0 — обычный текст (9pt, лево, низ, перенос)
 * 1 — заголовок (11pt жирный, центр)
 * 2 — подзаголовок (10pt жирный, центр)
 * 3 — правый край (9pt, право, низ)
 * 4 — подчёркнутое поле центр (9pt, центр, низ, нижняя граница)
 * 5 — подчёркнутое поле лево (9pt, лево, низ, нижняя граница)
 * 6 — подстрочник (7.5pt курсив, центр, верх)
 * 7 — заголовок таблицы (8pt, центр, центр, все границы, перенос)
 * 8 — ячейка таблицы центр (8pt, центр, центр, все границы, перенос)
 * 9 — ячейка таблицы лево (8pt, лево, центр, все границы, перенос)
 * 10 — подчёркнутое поле право (9pt, право, низ, нижняя граница)
 */
const WELDER_LIST_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="9"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="10"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="7.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><sz val="8"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left/><right/><top/>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF000000"/></left>
      <right style="thin"><color rgb="FF000000"/></right>
      <top style="thin"><color rgb="FF000000"/></top>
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
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="right" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="top" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="bottom" wrapText="1"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
</styleSheet>`;

interface CellSpec {
  colStart: number;
  colEnd: number;
  rowEndOffset?: number;
  text: string;
  style: number;
}

interface RowSpec {
  height: number;
  cells: CellSpec[];
}

function estimateLines(text: string, charsPerLine: number): number {
  const clean = String(text || '');
  if (!clean) return 1;
  return clean
    .split('\n')
    .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / Math.max(6, charsPerLine))), 0);
}

function buildXlsxFromRows(
  rows: RowSpec[],
  colWidths: number[],
  sheetTitle: string,
  fitToOnePage: boolean
): Uint8Array {
  const merges: string[] = [];
  const occupied = new Set<string>();
  const rowCellMap = new Map<number, Map<number, { text?: string; style: number }>>();

  const ensureRow = (r: number) => {
    let m = rowCellMap.get(r);
    if (!m) {
      m = new Map();
      rowCellMap.set(r, m);
    }
    return m;
  };

  rows.forEach((row, rIdx) => {
    const excelRow = rIdx + 1;
    for (const cell of row.cells) {
      const rEnd = excelRow + (cell.rowEndOffset ?? 0);
      for (let r = excelRow; r <= rEnd; r++) {
        const rm = ensureRow(r);
        for (let c = cell.colStart; c <= cell.colEnd; c++) {
          const key = `${r}:${c}`;
          if (occupied.has(key)) continue;
          occupied.add(key);
          if (r === excelRow && c === cell.colStart) {
            rm.set(c, { text: cell.text, style: cell.style });
          } else {
            rm.set(c, { style: cell.style });
          }
        }
      }
      if (cell.colEnd > cell.colStart || rEnd > excelRow) {
        merges.push(
          `${columnIndexToLetters(cell.colStart)}${excelRow}:${columnIndexToLetters(cell.colEnd)}${rEnd}`
        );
      }
    }
  });

  const rowXmlParts: string[] = [];
  rows.forEach((row, rIdx) => {
    const excelRow = rIdx + 1;
    const rm = rowCellMap.get(excelRow);
    const colsSorted = rm ? Array.from(rm.keys()).sort((a, b) => a - b) : [];
    const cellXmls = colsSorted.map((c) => {
      const item = rm!.get(c)!;
      const ref = `${columnIndexToLetters(c)}${excelRow}`;
      if (item.text !== undefined) {
        return `<c r="${ref}" s="${item.style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(item.text)}</t></is></c>`;
      }
      return `<c r="${ref}" s="${item.style}"/>`;
    });
    rowXmlParts.push(
      `<row r="${excelRow}" ht="${row.height}" customHeight="1">${cellXmls.join('')}</row>`
    );
  });

  const colsXml = `<cols>${colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('')}</cols>`;
  const mergeCellsXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
      : '';

  // Левое поле 0.79 in ≈ 20 мм (>= 18 мм), А4 портрет (paperSize="9")
  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  ${colsXml}
  <sheetData>${rowXmlParts.join('')}</sheetData>
  ${mergeCellsXml}
  <pageMargins left="0.79" right="0.39" top="0.47" bottom="0.47" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="${fitToOnePage ? '1' : '0'}"/>
</worksheet>`;

  const safeSheetTitle =
    sheetTitle.replace(/[\\/*?:[\]]/g, '_').trim().slice(0, 31) || 'Список сварщиков';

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
    <sheet name="${escapeXml(safeSheetTitle)}" sheetId="1" r:id="rId1"/>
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
    { name: 'xl/styles.xml', data: encoder.encode(WELDER_LIST_STYLES_XML) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(worksheetXml) },
  ]);
}

export function buildGostForm5XlsxBinary(params: {
  header: WelderListHeaderContext;
  rows: GostForm5Row[];
  weldingLeadName: string;
  mountingLeadName: string;
  fitToOnePage?: boolean;
}): Uint8Array {
  const { header, rows, weldingLeadName, mountingLeadName, fitToOnePage = false } = params;
  const excelRows: RowSpec[] = [];

  excelRows.push({
    height: 15,
    cells: [{ colStart: 5, colEnd: 7, text: 'ГОСТ 32569-2013', style: 3 }],
  });
  excelRows.push({
    height: 15,
    cells: [{ colStart: 5, colEnd: 7, text: 'Форма 5', style: 3 }],
  });
  excelRows.push({
    height: 18,
    cells: [{ colStart: 0, colEnd: 7, text: 'СПИСОК', style: 1 }],
  });
  excelRows.push({
    height: 16,
    cells: [
      {
        colStart: 0,
        colEnd: 7,
        text: 'сварщиков, операторов-термистов, дефектоскопистов',
        style: 2,
      },
    ],
  });

  const locationText = [
    header.projectName,
    header.objectFullName,
    header.subObjectName,
    header.rdTitle ? `«${header.rdTitle}».` : '',
    `Шифр: ${header.rdCodeWithRevision}. Линия ${header.lineNumber}.`,
    header.regionAndAddress,
  ]
    .filter(Boolean)
    .join('\n');

  excelRows.push({
    height: Math.max(24, estimateLines(locationText, 85) * 14 + 4),
    cells: [{ colStart: 0, colEnd: 7, text: locationText, style: 4 }],
  });
  excelRows.push({
    height: 12,
    cells: [
      {
        colStart: 0,
        colEnd: 7,
        text: '(месторасположение объекта, отделение, корпус)',
        style: 6,
      },
    ],
  });
  excelRows.push({
    height: 18,
    cells: [{ colStart: 0, colEnd: 7, text: header.smu, style: 4 }],
  });
  excelRows.push({
    height: 12,
    cells: [{ colStart: 0, colEnd: 7, text: '(наименование монтажной организации)', style: 6 }],
  });
  excelRows.push({ height: 8, cells: [] });

  // Шапка таблицы (8 колонок)
  excelRows.push({
    height: 44,
    cells: [
      { colStart: 0, colEnd: 0, text: '№ п/п', style: 7 },
      { colStart: 1, colEnd: 1, text: 'Фамилия, инициалы', style: 7 },
      { colStart: 2, colEnd: 2, text: 'Специальность', style: 7 },
      { colStart: 3, colEnd: 3, text: 'Разряд', style: 7 },
      { colStart: 4, colEnd: 4, text: 'Личное клеймо', style: 7 },
      { colStart: 5, colEnd: 5, text: 'Номер клейма', style: 7 },
      {
        colStart: 6,
        colEnd: 6,
        text: '№ журнала учета и проверки качества контрольных сварных соединений',
        style: 7,
      },
      { colStart: 7, colEnd: 7, text: 'Образец подписи', style: 7 },
    ],
  });
  excelRows.push({
    height: 14,
    cells: [1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => ({
      colStart: i,
      colEnd: i,
      text: String(n),
      style: 7,
    })),
  });

  for (const r of rows) {
    excelRows.push({
      height: 18,
      cells: [
        { colStart: 0, colEnd: 0, text: String(r.rowNum), style: 8 },
        { colStart: 1, colEnd: 1, text: r.shortName, style: 9 },
        { colStart: 2, colEnd: 2, text: r.specialty, style: 8 },
        { colStart: 3, colEnd: 3, text: r.gradeOrLevel || '-', style: 8 },
        { colStart: 4, colEnd: 4, text: r.personalStamp, style: 8 },
        { colStart: 5, colEnd: 5, text: r.stampNumber, style: 8 },
        { colStart: 6, colEnd: 6, text: r.kssJournal, style: 8 },
        { colStart: 7, colEnd: 7, text: '', style: 8 },
      ],
    });
  }

  excelRows.push({ height: 14, cells: [] });
  excelRows.push({
    height: 18,
    cells: [
      { colStart: 0, colEnd: 2, text: 'Руководитель работ по сварке', style: 0 },
      { colStart: 3, colEnd: 7, text: weldingLeadName, style: 10 },
    ],
  });
  excelRows.push({
    height: 12,
    cells: [{ colStart: 3, colEnd: 7, text: '(подпись, Ф.И.О.)', style: 6 }],
  });
  excelRows.push({ height: 8, cells: [] });
  excelRows.push({
    height: 22,
    cells: [
      {
        colStart: 0,
        colEnd: 2,
        text: ['Руководитель монтажных работ', header.smu].filter(Boolean).join('\n'),
        style: 0,
      },
      { colStart: 3, colEnd: 7, text: mountingLeadName, style: 10 },
    ],
  });
  excelRows.push({
    height: 12,
    cells: [{ colStart: 3, colEnd: 7, text: '(подпись, Ф.И.О.)', style: 6 }],
  });

  const colWidths = [6, 22, 16, 11, 10, 10, 16, 12];
  return buildXlsxFromRows(excelRows, colWidths, `ГОСТ Ф.5 ${header.lineNumber}`, fitToOnePage);
}

export function buildVsnForm23XlsxBinary(params: {
  header: WelderListHeaderContext;
  rows: VsnForm23Row[];
  documentDate: string;
  weldingLeadName: string;
  mountingLeadName: string;
  fitToOnePage?: boolean;
}): Uint8Array {
  const {
    header,
    rows,
    documentDate,
    weldingLeadName,
    mountingLeadName,
    fitToOnePage = false,
  } = params;
  const dateParts = formatDatePartsSp392(documentDate);
  const dateLabel = `от «${dateParts.day || '___'}» ${dateParts.month || '__________'} 20${dateParts.year2 || '__'} г.`;
  const constructionText = [header.projectName, header.subObjectName].filter(Boolean).join('. ');
  const objectLineText = [
    header.objectFullName,
    header.rdTitle ? `${header.rdTitle}.` : '',
    `Линия ${header.lineNumber}`,
  ]
    .filter(Boolean)
    .join(' ');

  const excelRows: RowSpec[] = [];

  // Шапка 2-колоночная (9 столбцов: 0..3 слева, 4..8 справа)
  excelRows.push({
    height: 16,
    cells: [
      { colStart: 0, colEnd: 1, text: 'Министерство', style: 0 },
      { colStart: 2, colEnd: 3, text: header.ministry, style: 5 },
      { colStart: 4, colEnd: 8, text: 'Форма № 2.3', style: 3 },
    ],
  });
  excelRows.push({
    height: 22,
    cells: [
      { colStart: 0, colEnd: 1, text: 'Объединение, трест', style: 0 },
      { colStart: 2, colEnd: 3, text: header.trust, style: 5 },
      { colStart: 4, colEnd: 8, text: 'Основание: ВСН 012-88 (Часть II)\nМиннефтегазстрой', style: 3 },
    ],
  });
  excelRows.push({
    height: Math.max(20, estimateLines(constructionText, 38) * 13 + 4),
    cells: [
      { colStart: 0, colEnd: 1, text: 'СМУ, СУ, ПМК, КТП', style: 0 },
      { colStart: 2, colEnd: 3, text: header.smu, style: 5 },
      { colStart: 4, colEnd: 5, text: 'Строительство', style: 0 },
      { colStart: 6, colEnd: 8, text: constructionText, style: 5 },
    ],
  });
  excelRows.push({
    height: Math.max(24, estimateLines(objectLineText, 38) * 13 + 4),
    cells: [
      { colStart: 0, colEnd: 1, text: 'Участок', style: 0 },
      { colStart: 2, colEnd: 3, text: header.site, style: 5 },
      { colStart: 4, colEnd: 5, text: 'Объект', style: 0 },
      { colStart: 6, colEnd: 8, text: objectLineText, style: 5 },
    ],
  });

  excelRows.push({ height: 8, cells: [] });
  excelRows.push({
    height: 18,
    cells: [{ colStart: 0, colEnd: 8, text: 'СПИСОК СВАРЩИКОВ', style: 1 }],
  });
  excelRows.push({
    height: 15,
    cells: [{ colStart: 0, colEnd: 8, text: dateLabel, style: 2 }],
  });
  excelRows.push({ height: 6, cells: [] });

  // 2-уровневая шапка таблицы (9 колонок)
  excelRows.push({
    height: 18,
    cells: [
      { colStart: 0, colEnd: 0, rowEndOffset: 1, text: '№ п/п', style: 7 },
      { colStart: 1, colEnd: 1, rowEndOffset: 1, text: 'Фамилия, имя, отчество', style: 7 },
      {
        colStart: 2,
        colEnd: 2,
        rowEndOffset: 1,
        text: '№ удостоверения, когда и кем выдано, вид работ',
        style: 7,
      },
      {
        colStart: 3,
        colEnd: 3,
        rowEndOffset: 1,
        text: 'Присвоенный шифр, № приказа, дата',
        style: 7,
      },
      { colStart: 4, colEnd: 4, rowEndOffset: 1, text: 'Разряд', style: 7 },
      { colStart: 5, colEnd: 8, text: 'Допуск', style: 7 },
    ],
  });
  excelRows.push({
    height: 36,
    cells: [
      { colStart: 5, colEnd: 5, text: 'Вид (РЭД, п/а и т.д.)', style: 7 },
      { colStart: 6, colEnd: 6, text: 'Где получен', style: 7 },
      { colStart: 7, colEnd: 7, text: 'Дата получения', style: 7 },
      { colStart: 8, colEnd: 8, text: '№ Протокола аттестационной комиссии', style: 7 },
    ],
  });
  excelRows.push({
    height: 14,
    cells: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => ({
      colStart: i,
      colEnd: i,
      text: String(n),
      style: 7,
    })),
  });

  for (const r of rows) {
    const h = Math.max(
      24,
      estimateLines(r.certDetails, 24) * 12 + 4,
      estimateLines(r.admissionPlace, 14) * 12 + 4,
      estimateLines(r.fullName, 18) * 12 + 4
    );
    excelRows.push({
      height: h,
      cells: [
        { colStart: 0, colEnd: 0, text: String(r.rowNum), style: 8 },
        { colStart: 1, colEnd: 1, text: r.fullName, style: 9 },
        { colStart: 2, colEnd: 2, text: r.certDetails, style: 9 },
        { colStart: 3, colEnd: 3, text: r.stampAndOrder, style: 8 },
        { colStart: 4, colEnd: 4, text: r.grade || '-', style: 8 },
        { colStart: 5, colEnd: 5, text: r.admissionMethod, style: 8 },
        { colStart: 6, colEnd: 6, text: r.admissionPlace, style: 8 },
        { colStart: 7, colEnd: 7, text: r.admissionDate, style: 8 },
        { colStart: 8, colEnd: 8, text: r.protocolNumber, style: 8 },
      ],
    });
  }

  excelRows.push({ height: 14, cells: [] });
  excelRows.push({
    height: 18,
    cells: [
      { colStart: 0, colEnd: 2, text: 'Руководитель работ по сварке', style: 0 },
      { colStart: 3, colEnd: 6, text: weldingLeadName, style: 10 },
      { colStart: 7, colEnd: 8, text: '', style: 4 },
    ],
  });
  excelRows.push({
    height: 12,
    cells: [
      { colStart: 3, colEnd: 6, text: '(подпись, Ф.И.О.)', style: 6 },
      { colStart: 7, colEnd: 8, text: '(дата)', style: 6 },
    ],
  });
  excelRows.push({ height: 8, cells: [] });
  excelRows.push({
    height: 18,
    cells: [
      { colStart: 0, colEnd: 2, text: 'Руководитель монтажных работ', style: 0 },
      { colStart: 3, colEnd: 6, text: mountingLeadName, style: 10 },
      { colStart: 7, colEnd: 8, text: '', style: 4 },
    ],
  });
  excelRows.push({
    height: 12,
    cells: [
      { colStart: 3, colEnd: 6, text: '(подпись, Ф.И.О.)', style: 6 },
      { colStart: 7, colEnd: 8, text: '(дата)', style: 6 },
    ],
  });

  const colWidths = [5, 18, 25, 16, 6, 7, 15, 10, 13];
  return buildXlsxFromRows(excelRows, colWidths, `ВСН Ф.2.3 ${header.lineNumber}`, fitToOnePage);
}

export function buildWelderListExportBaseName(
  formType: WelderListFormType,
  lineNumber: string
): string {
  const formTag =
    formType === 'GOST_32569_FORM_5'
      ? 'Список сварщиков ГОСТ 32569-2013'
      : 'Список сварщиков ВСН 012-88';
  const safeLine = sanitizeExportFileNamePart(lineNumber);
  return safeLine ? `${formTag}, Линия ${safeLine}` : formTag;
}

export function exportWelderListToXlsx(params: {
  formType: WelderListFormType;
  header: WelderListHeaderContext;
  gostRows: GostForm5Row[];
  vsnRows: VsnForm23Row[];
  documentDate: string;
  weldingLeadName: string;
  mountingLeadName: string;
  fitToOnePage?: boolean;
}): void {
  const bytes =
    params.formType === 'GOST_32569_FORM_5'
      ? buildGostForm5XlsxBinary({
          header: params.header,
          rows: params.gostRows,
          weldingLeadName: params.weldingLeadName,
          mountingLeadName: params.mountingLeadName,
          fitToOnePage: params.fitToOnePage,
        })
      : buildVsnForm23XlsxBinary({
          header: params.header,
          rows: params.vsnRows,
          documentDate: params.documentDate,
          weldingLeadName: params.weldingLeadName,
          mountingLeadName: params.mountingLeadName,
          fitToOnePage: params.fitToOnePage,
        });
  const blob = new Blob([bytes.slice()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(
    blob,
    `${buildWelderListExportBaseName(params.formType, params.header.lineNumber)}.xlsx`
  );
}
