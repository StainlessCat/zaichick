import type { LineSpecificationItemRecord } from '../../../api/lineSpecificationsApi';
import { triggerBlobDownload } from '../../../utils/excel/commonExcel';
import {
  buildZipStore,
  columnIndexToLetters,
  escapeXml,
} from '../../../utils/xlsxBuilder';
import { sanitizeExportFileNamePart } from '../../incomingControl/print/printFormatters';

const SPEC_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="6">
    <font><sz val="9"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="9.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="7.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><sz val="8.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="8.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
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
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="top" wrapText="1"/>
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
    <xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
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
  text: string;
  style: number;
}

interface RowSpec {
  height: number;
  cells: CellSpec[];
}

function estimateRowHeight(texts: Array<[string, number]>, minH = 18): number {
  let maxLines = 1;
  for (const [text, charsPerLine] of texts) {
    const clean = String(text || '');
    if (!clean) continue;
    const lines = clean
      .split('\n')
      .reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / Math.max(8, charsPerLine))), 0);
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minH, maxLines * 13 + 4);
}

/**
 * Генерирует валидный OOXML .xlsx для Формы 1 по ГОСТ 32569-2013
 * (А4 портрет, левое поле 20 мм, 6-колоночная сетка для точного совмещения 3 блоков).
 */
export function buildLineSpecificationXlsxBinary(params: {
  lineNumber: string;
  lineDesignation: string;
  smuName: string;
  mountingLeadName: string;
  items: LineSpecificationItemRecord[];
  fitToOnePage?: boolean;
}): Uint8Array {
  const {
    lineNumber,
    lineDesignation,
    smuName,
    mountingLeadName,
    items,
    fitToOnePage = false,
  } = params;

  const sec1 = items.filter((i) => i.sectionNo === 1);
  const sec2 = items.filter((i) => i.sectionNo === 2);
  const sec3 = items.filter((i) => i.sectionNo === 3);

  const rows: RowSpec[] = [];

  // Шапка
  rows.push({ height: 15, cells: [{ colStart: 0, colEnd: 5, text: 'ГОСТ 32569-2013', style: 0 }] });
  rows.push({ height: 15, cells: [{ colStart: 0, colEnd: 5, text: 'Форма 1', style: 3 }] });
  rows.push({
    height: 14,
    cells: [{ colStart: 0, colEnd: 5, text: '(приложение к исполнительному чертежу)', style: 9 }],
  });
  rows.push({ height: 8, cells: [] });
  rows.push({ height: 18, cells: [{ colStart: 0, colEnd: 5, text: 'СПЕЦИФИКАЦИЯ', style: 1 }] });
  rows.push({
    height: 16,
    cells: [
      {
        colStart: 0,
        colEnd: 5,
        text: 'изделий, примененных при монтаже участка трубопровода',
        style: 2,
      },
    ],
  });
  rows.push({
    height: estimateRowHeight([[lineDesignation, 85]], 18),
    cells: [{ colStart: 0, colEnd: 5, text: lineDesignation, style: 4 }],
  });
  rows.push({
    height: 12,
    cells: [
      {
        colStart: 0,
        colEnd: 5,
        text: '(буквенно-цифровое обозначение, указанное на исполнительном чертеже)',
        style: 5,
      },
    ],
  });
  rows.push({ height: 8, cells: [] });

  // БЛОК 1 (5 граф на 6 столбцах: col 0=№, 1=Наименование, 2=DxS, 3..4=Материал/НД, 5=Кол-во)
  rows.push({
    height: 16,
    cells: [{ colStart: 0, colEnd: 5, text: '1. СВЕДЕНИЯ О ТРУБОПРОВОДАХ', style: 3 }],
  });
  rows.push({
    height: 36,
    cells: [
      { colStart: 0, colEnd: 0, text: 'Номер позиции по исполнительной схеме', style: 6 },
      { colStart: 1, colEnd: 1, text: 'Наименование', style: 6 },
      { colStart: 2, colEnd: 2, text: 'D×S, мм', style: 6 },
      { colStart: 3, colEnd: 4, text: 'Материал, НД', style: 6 },
      { colStart: 5, colEnd: 5, text: 'Количество', style: 6 },
    ],
  });
  rows.push({
    height: 14,
    cells: [
      { colStart: 0, colEnd: 0, text: '1', style: 6 },
      { colStart: 1, colEnd: 1, text: '2', style: 6 },
      { colStart: 2, colEnd: 2, text: '3', style: 6 },
      { colStart: 3, colEnd: 4, text: '4', style: 6 },
      { colStart: 5, colEnd: 5, text: '5', style: 6 },
    ],
  });
  if (sec1.length === 0) {
    rows.push({ height: 18, cells: [{ colStart: 0, colEnd: 5, text: '—', style: 6 }] });
  } else {
    for (const r of sec1) {
      rows.push({
        height: estimateRowHeight([[r.name, 34], [r.materialNtd, 32]], 18),
        cells: [
          { colStart: 0, colEnd: 0, text: r.positionNumber, style: 6 },
          { colStart: 1, colEnd: 1, text: r.name, style: 7 },
          { colStart: 2, colEnd: 2, text: r.sizeText, style: 6 },
          { colStart: 3, colEnd: 4, text: r.materialNtd, style: 7 },
          { colStart: 5, colEnd: 5, text: r.quantityText, style: 6 },
        ],
      });
    }
  }

  rows.push({ height: 8, cells: [] });

  // БЛОК 2 (6 граф: 0..5)
  rows.push({
    height: 18,
    cells: [
      {
        colStart: 0,
        colEnd: 5,
        text: '2. СВЕДЕНИЯ О ФАСОННЫХ ДЕТАЛЯХ, ФЛАНЦАХ, АРМАТУРЕ И ДРУГИХ СОЕДИНЕНИЙ',
        style: 3,
      },
    ],
  });
  rows.push({
    height: 40,
    cells: [
      { colStart: 0, colEnd: 0, text: 'Номер позиции по исполнительной схеме', style: 6 },
      { colStart: 1, colEnd: 1, text: 'Наименование', style: 6 },
      { colStart: 2, colEnd: 2, text: 'DN, мм', style: 6 },
      { colStart: 3, colEnd: 3, text: 'PN, МПа (кгс/см²)', style: 6 },
      {
        colStart: 4,
        colEnd: 4,
        text: 'Материал, НД (для арматуры — материал корпуса)',
        style: 6,
      },
      { colStart: 5, colEnd: 5, text: 'Количество', style: 6 },
    ],
  });
  rows.push({
    height: 14,
    cells: [1, 2, 3, 4, 5, 6].map((n, i) => ({
      colStart: i,
      colEnd: i,
      text: String(n),
      style: 6,
    })),
  });
  if (sec2.length === 0) {
    rows.push({ height: 18, cells: [{ colStart: 0, colEnd: 5, text: '—', style: 6 }] });
  } else {
    for (const r of sec2) {
      rows.push({
        height: estimateRowHeight([[r.name, 34], [r.materialNtd, 26]], 20),
        cells: [
          { colStart: 0, colEnd: 0, text: r.positionNumber, style: 6 },
          { colStart: 1, colEnd: 1, text: r.name, style: 7 },
          { colStart: 2, colEnd: 2, text: r.sizeText, style: 6 },
          { colStart: 3, colEnd: 3, text: r.pnText, style: 6 },
          { colStart: 4, colEnd: 4, text: r.materialNtd, style: 7 },
          { colStart: 5, colEnd: 5, text: r.quantityText, style: 6 },
        ],
      });
    }
  }

  rows.push({ height: 8, cells: [] });

  // БЛОК 3 (4 графы на 6 столбцах: 0=№, 1..2=Наименование, 3..4=Материал/НД, 5=Кол-во)
  rows.push({
    height: 16,
    cells: [
      { colStart: 0, colEnd: 5, text: '3. СВЕДЕНИЯ О КРЕПЁЖНЫХ ДЕТАЛЯХ И ПРОКЛАДКАХ', style: 3 },
    ],
  });
  rows.push({
    height: 36,
    cells: [
      { colStart: 0, colEnd: 0, text: 'Номер позиции по исполнительной схеме', style: 6 },
      { colStart: 1, colEnd: 2, text: 'Наименование', style: 6 },
      { colStart: 3, colEnd: 4, text: 'Материал, НД', style: 6 },
      { colStart: 5, colEnd: 5, text: 'Кол-во', style: 6 },
    ],
  });
  rows.push({
    height: 14,
    cells: [
      { colStart: 0, colEnd: 0, text: '1', style: 6 },
      { colStart: 1, colEnd: 2, text: '2', style: 6 },
      { colStart: 3, colEnd: 4, text: '3', style: 6 },
      { colStart: 5, colEnd: 5, text: '4', style: 6 },
    ],
  });
  if (sec3.length === 0) {
    rows.push({ height: 18, cells: [{ colStart: 0, colEnd: 5, text: '—', style: 6 }] });
  } else {
    for (const r of sec3) {
      rows.push({
        height: estimateRowHeight([[r.name, 44], [r.materialNtd, 32]], 18),
        cells: [
          { colStart: 0, colEnd: 0, text: r.positionNumber, style: 6 },
          { colStart: 1, colEnd: 2, text: r.name, style: 7 },
          { colStart: 3, colEnd: 4, text: r.materialNtd, style: 7 },
          { colStart: 5, colEnd: 5, text: r.quantityText, style: 6 },
        ],
      });
    }
  }

  // Подпись
  rows.push({ height: 16, cells: [] });
  rows.push({
    height: 18,
    cells: [
      {
        colStart: 0,
        colEnd: 2,
        text: `Руководитель монтажных работ${smuName ? ` ${smuName}` : ''}`,
        style: 0,
      },
      { colStart: 3, colEnd: 5, text: mountingLeadName, style: 8 },
    ],
  });
  rows.push({
    height: 12,
    cells: [{ colStart: 3, colEnd: 5, text: '(подпись, ф.и.о.)', style: 5 }],
  });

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

  const colWidths = [11, 34, 10, 13, 26, 12];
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
  <pageMargins left="0.79" right="0.39" top="0.47" bottom="0.47" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="${fitToOnePage ? '1' : '0'}"/>
</worksheet>`;

  const safeSheetTitle =
    `Спецификация ${lineNumber}`
      .replace(/[\\/*?:[\]]/g, '_')
      .trim()
      .slice(0, 31) || 'Спецификация';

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
    { name: 'xl/styles.xml', data: encoder.encode(SPEC_STYLES_XML) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(worksheetXml) },
  ]);
}

export function exportLineSpecificationToXlsx(params: {
  lineNumber: string;
  lineDesignation: string;
  smuName: string;
  mountingLeadName: string;
  items: LineSpecificationItemRecord[];
  fitToOnePage?: boolean;
}): void {
  const bytes = buildLineSpecificationXlsxBinary(params);
  const blob = new Blob([bytes.slice()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeLine = sanitizeExportFileNamePart(params.lineNumber);
  triggerBlobDownload(
    blob,
    safeLine ? `Спецификация ГОСТ 32569-2013, Линия ${safeLine}.xlsx` : 'Спецификация ГОСТ 32569-2013.xlsx'
  );
}
