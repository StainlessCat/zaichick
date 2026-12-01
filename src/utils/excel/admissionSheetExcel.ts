import {
  AdmissionSheetKssControl,
  WelderAdmissionSheet,
  WelderProfile,
} from '../../types/welding';
import {
  extractBirthYear,
  formatCommaNumber,
  resolveAdmissionSheetNaksCert,
} from '../admissionSheetPrintHtml';
import {
  formatAdmissionSheetScopeSummary,
  formatDateDDMMYY,
  formatDateDDMMYYYY,
} from '../weldingLogic';
import {
  buildXlsxBinary,
  buildZipStore,
  columnIndexToLetters,
  escapeXml,
} from '../xlsxBuilder';
import { triggerBlobDownload } from './commonExcel';

const RUSSIAN_MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

function parseDateParts(isoOrDate?: string | null): {
  day: string;
  monthGenitive: string;
  yearFull: string;
  formatted: string;
} {
  const formatted = formatDateDDMMYYYY(isoOrDate || '');
  const match = formatted.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) {
    return {
      day: '___',
      monthGenitive: '____________',
      yearFull: '20__',
      formatted: formatted || '«___» ________ 20__ г.',
    };
  }
  const monthIdx = parseInt(match[2], 10) - 1;
  return {
    day: match[1],
    monthGenitive: RUSSIAN_MONTHS_GENITIVE[monthIdx] || match[2],
    yearFull: match[3],
    formatted,
  };
}

function formatScopeThicknessRange(sheet: WelderAdmissionSheet): string {
  const minVal = sheet.scopeMinWallThicknessMm;
  const maxVal = sheet.scopeMaxWallThicknessMm;
  if (minVal !== undefined && maxVal !== undefined) {
    return `от ${formatCommaNumber(minVal, 1)} до ${formatCommaNumber(maxVal, 1)}*`;
  }
  if (minVal !== undefined) {
    return `от ${formatCommaNumber(minVal, 1)} и выше*`;
  }
  if (maxVal !== undefined) {
    return `до ${formatCommaNumber(maxVal, 1)}*`;
  }
  return '-';
}

function formatScopeDiameterRange(sheet: WelderAdmissionSheet): string {
  const minVal = sheet.scopeMinDiameterMm;
  const maxVal = sheet.scopeMaxDiameterMm;
  if (minVal !== undefined && maxVal !== undefined) {
    return `от ${formatCommaNumber(minVal, 0)} до ${formatCommaNumber(maxVal, 0)}`;
  }
  if (minVal !== undefined) {
    return `от ${formatCommaNumber(minVal, 0)} и выше`;
  }
  if (maxVal !== undefined) {
    return `до ${formatCommaNumber(maxVal, 0)}`;
  }
  return '-';
}

function extractRootCondition(kssJointType?: string): string {
  const raw = String(kssJointType || '').trim();
  if (!raw) return '-';
  const parts = raw
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const rootPart = parts.find((p) => /(ос|дс)\s*\(/i.test(p));
  return rootPart || raw;
}

function formatScopeJointRootTypes(sheet: WelderAdmissionSheet): string {
  const roots = sheet.scopeJointRootTypes || [];
  if (roots.length === 0) return '-';
  const requireBackweld = sheet.requireInnerRootBackweldDn1000 !== false;
  return roots
    .map((item) => {
      const normalized = item.trim();
      const lower = normalized.toLowerCase().replace(/\s+/g, '');
      if (lower === 'ос(бп)' && !normalized.includes('**')) {
        return `${normalized}**`;
      }
      if (requireBackweld && lower === 'дс(зк)' && !normalized.includes('***')) {
        return `${normalized}***`;
      }
      return normalized;
    })
    .join(', ');
}

/**
 * Стили для форматированного бланка Допускного листа (Times New Roman, A4).
 * Индексы cellXfs:
 * 0 — обычный (лево, перенос)
 * 1 — заголовок документа (12pt жирный центр)
 * 2 — заголовок раздела (10pt жирный лево)
 * 3 — подчёркнутое значение по центру (нижняя граница)
 * 4 — ячейка таблицы по центру с полной рамкой
 * 5 — ячейка таблицы слева с полной рамкой
 * 6 — шапка таблицы (жирный центр, светлая заливка, полная рамка)
 * 7 — мелкая подпись под строкой подписи (8pt центр)
 * 8 — сноски/примечания (8.5pt лево, перенос)
 * 9 — жирный лево (УТВЕРЖДАЮ, Объект, роли подписантов)
 */
const BLANK_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="10"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="12"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="10"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><sz val="8"/><name val="Times New Roman"/><color rgb="FF334155"/></font>
    <font><sz val="8.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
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
  <cellXfs count="10">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="top" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;

interface RowCellSpec {
  colStart: number; // 0-based
  colEnd: number; // 0-based inclusive
  text: string;
  style: number;
}

interface BlankRowSpec {
  height?: number;
  cells: RowCellSpec[];
}

function estimateWrappedHeight(text: string, charsPerLine: number, minHeight = 18): number {
  const clean = String(text || '');
  if (!clean) return minHeight;
  const lines = clean
    .split('\n')
    .reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / Math.max(12, charsPerLine))), 0);
  return Math.max(minHeight, lines * 14 + 4);
}

/**
 * Генерирует форматированный .xlsx-бланк Допускного листа (А4 портрет, с объединёнными ячейками и границами)
 * в соответствии со структурой СТО Газпром.
 */
export function buildAdmissionSheetXlsxBinary(
  welder: WelderProfile,
  sheet: WelderAdmissionSheet
): Uint8Array {
  const dateParts = parseDateParts(sheet.date);
  const { certNumber, expiryDate } = resolveAdmissionSheetNaksCert(welder, sheet);
  const expiryFormatted = expiryDate ? formatDateDDMMYYYY(expiryDate) : '';
  const birthYear = extractBirthYear(welder.birthDate);
  const sigDateText = dateParts.formatted.includes('___') ? '' : dateParts.formatted;

  const kssMaterialsCombined = [
    sheet.kssElectrodes,
    sheet.kssFillerWire,
    sheet.kssShieldingGas,
  ]
    .map((v) => String(v || '').trim())
    .filter((v) => v && v !== '-' && v !== '—')
    .join('; ');

  const scopeMaterialsDisplay =
    String(sheet.scopeMaterialsText || '').trim() ||
    (sheet.scopeElectrodeCoatings && sheet.scopeElectrodeCoatings.length > 0
      ? sheet.scopeElectrodeCoatings.join(', ')
      : '-');

  const maxRatioFormatted = formatCommaNumber(sheet.maxWallThicknessRatio ?? 2.0, 1);
  const requireBackweldDn1000 = sheet.requireInnerRootBackweldDn1000 !== false;

  const controlCols: AdmissionSheetKssControl[] =
    sheet.controlResults && sheet.controlResults.length > 0
      ? sheet.controlResults
      : [{ kssStamp: '-', vikResult: '-', rkResult: '-', uzkResult: '-' }];

  // 6-колоночная сетка A..F (если КСС больше 4, объединяем в 4 колонки или расширяем)
  const totalCols = Math.max(6, 2 + controlCols.length);
  const lastColIdx = totalCols - 1;
  const midColIdx = Math.floor(totalCols / 2); // 3 для 6 колонок

  const rows: BlankRowSpec[] = [];

  // Блок УТВЕРЖДАЮ (правая половина)
  rows.push({
    height: 18,
    cells: [{ colStart: midColIdx, colEnd: lastColIdx, text: 'УТВЕРЖДАЮ', style: 9 }],
  });
  const approverTitle = sheet.approverTitle || 'Главный сварщик';
  rows.push({
    height: estimateWrappedHeight(approverTitle, 44, 20),
    cells: [{ colStart: midColIdx, colEnd: lastColIdx, text: approverTitle, style: 0 }],
  });
  rows.push({
    height: 18,
    cells: [
      { colStart: midColIdx, colEnd: midColIdx, text: '', style: 3 },
      { colStart: midColIdx + 1, colEnd: lastColIdx, text: sheet.approverName || '', style: 0 },
    ],
  });
  rows.push({
    height: 13,
    cells: [{ colStart: midColIdx, colEnd: midColIdx, text: '(подпись)', style: 7 }],
  });
  rows.push({
    height: 18,
    cells: [
      {
        colStart: midColIdx,
        colEnd: lastColIdx - 1,
        text: `«${dateParts.day}» ${dateParts.monthGenitive} ${dateParts.yearFull} г.`,
        style: 0,
      },
      { colStart: lastColIdx, colEnd: lastColIdx, text: '(М.П.)', style: 7 },
    ],
  });

  // Заголовок бланка
  rows.push({ height: 8, cells: [] });
  rows.push({
    height: 24,
    cells: [
      {
        colStart: 0,
        colEnd: lastColIdx,
        text: `ДОПУСКНОЙ ЛИСТ № ${sheet.number || '___'} от ${dateParts.formatted}`,
        style: 1,
      },
    ],
  });

  // Объект
  rows.push({
    height: estimateWrappedHeight(sheet.objectName || '', 72, 20),
    cells: [
      { colStart: 0, colEnd: 0, text: 'Объект:', style: 9 },
      { colStart: 1, colEnd: lastColIdx, text: sheet.objectName || '', style: 3 },
    ],
  });

  // Раздел 1
  rows.push({ height: 8, cells: [] });
  rows.push({
    height: 20,
    cells: [
      {
        colStart: 0,
        colEnd: lastColIdx,
        text: '1 Общие сведения о сварщике (операторе)',
        style: 2,
      },
    ],
  });

  const section1Rows: Array<[string, string]> = [
    ['1.1 Фамилия, Имя, Отчество', welder.fullName || ''],
    ['1.2 Год рождения', birthYear],
    ['1.3 Стаж работы по сварке', welder.weldingExperience || ''],
    [
      '1.4 Квалификационный разряд (уровень профессиональной квалификации)',
      welder.qualificationGrade || '',
    ],
    ['1.5 Клеймо', welder.stamp || ''],
    [
      '1.6 Номер аттестационного удостоверения, срок действия',
      [
        certNumber ? `№ ${certNumber}` : '',
        expiryFormatted ? `до ${expiryFormatted} г.` : '',
      ]
        .filter(Boolean)
        .join(', '),
    ],
  ];

  for (const [label, val] of section1Rows) {
    rows.push({
      height: Math.max(
        estimateWrappedHeight(label, 42, 18),
        estimateWrappedHeight(val, 44, 18)
      ),
      cells: [
        { colStart: 0, colEnd: midColIdx - 1, text: label, style: 0 },
        { colStart: midColIdx, colEnd: lastColIdx, text: val, style: 3 },
      ],
    });
  }

  // Раздел 2
  rows.push({ height: 8, cells: [] });
  rows.push({
    height: 20,
    cells: [
      {
        colStart: 0,
        colEnd: lastColIdx,
        text: '2 Данные о сварке (наплавке) КСС',
        style: 2,
      },
    ],
  });

  const section2Rows: Array<[string, string]> = [
    ['2.1 Вид (способ) сварки (наплавки)', sheet.weldingType || '-'],
    [
      '2.2 Шифр НД по сварке, технологической карты аттестованной технологии сварки',
      sheet.ntdAndTechCards || '-',
    ],
    ['2.3 Клеймо КСС', sheet.kssStamps || '-'],
    [
      '2.4 Группа и класс прочности (марка) свариваемого материала',
      sheet.kssMaterialGrade || '-',
    ],
    ['2.5 Вид свариваемых деталей', sheet.kssDetailType || '-'],
    ['2.6 Тип шва', sheet.kssSeamType || '-'],
    ['2.7 Слой шва', sheet.kssWeldLayers || '-'],
    [
      '2.8 Диаметр, мм',
      sheet.kssDiameterMm !== undefined
        ? formatCommaNumber(sheet.kssDiameterMm, 0)
        : '-',
    ],
    [
      '2.9 Толщина, мм',
      sheet.kssWallThicknessMm !== undefined
        ? formatCommaNumber(sheet.kssWallThicknessMm, 0)
        : '-',
    ],
    ['2.10 Тип и вид соединения', sheet.kssJointType || '-'],
    ['2.11 Положение при сварке', sheet.kssPosition || '-'],
    ['2.12 Сварочное оборудование', sheet.kssEquipment || '-'],
    ['2.13 Вид покрытия и марка электродов', sheet.kssElectrodes || '-'],
    ['2.14 Марка присадочной проволоки', sheet.kssFillerWire || '-'],
    ['2.15 Марка защитного газа, флюса и др.', sheet.kssShieldingGas || '-'],
    ['2.16 Дополнительная информация о КСС', sheet.kssNotes || '-'],
  ];

  for (const [label, val] of section2Rows) {
    rows.push({
      height: Math.max(
        estimateWrappedHeight(label, 42, 18),
        estimateWrappedHeight(val, 44, 18)
      ),
      cells: [
        { colStart: 0, colEnd: midColIdx - 1, text: label, style: 0 },
        { colStart: midColIdx, colEnd: lastColIdx, text: val, style: 4 },
      ],
    });
  }

  // Раздел 3
  rows.push({ height: 8, cells: [] });
  rows.push({
    height: 20,
    cells: [
      { colStart: 0, colEnd: lastColIdx, text: '3 Контроль качества КСС', style: 2 },
    ],
  });
  rows.push({
    height: estimateWrappedHeight(sheet.controlNtd || '-', 46, 18),
    cells: [
      { colStart: 0, colEnd: midColIdx - 1, text: '3.1 Нормативный документ по контролю', style: 0 },
      { colStart: midColIdx, colEnd: lastColIdx, text: sheet.controlNtd || '-', style: 3 },
    ],
  });
  rows.push({
    height: 18,
    cells: [
      { colStart: 0, colEnd: lastColIdx, text: '3.2 Результаты контроля качества КСС:', style: 0 },
    ],
  });

  // Распределяем колонки таблицы контроля КСС от col 2 до lastColIdx
  const kssSpanCols = totalCols - 2;
  const kssColRanges: Array<[number, number]> = [];
  const baseWidth = Math.floor(kssSpanCols / controlCols.length);
  const remainder = kssSpanCols % controlCols.length;
  let cursor = 2;
  for (let i = 0; i < controlCols.length; i++) {
    const span = Math.max(1, baseWidth + (i < remainder ? 1 : 0));
    kssColRanges.push([cursor, cursor + span - 1]);
    cursor += span;
  }

  rows.push({
    height: 20,
    cells: [
      { colStart: 0, colEnd: 1, text: 'Вид контроля', style: 6 },
      { colStart: 2, colEnd: lastColIdx, text: 'Результат и номер Заключения', style: 6 },
    ],
  });
  rows.push({
    height: 20,
    cells: [
      { colStart: 0, colEnd: 1, text: 'Клеймо КСС', style: 6 },
      ...controlCols.map((c, i) => ({
        colStart: kssColRanges[i][0],
        colEnd: kssColRanges[i][1],
        text: c.kssStamp || '-',
        style: 6,
      })),
    ],
  });

  const controlRowsDef: Array<[string, (c: AdmissionSheetKssControl) => string]> = [
    ['Визуальный и измерительный', (c) => c.vikResult || '-'],
    ['Радиографический', (c) => c.rkResult || '-'],
    ['Ультразвуковой', (c) => c.uzkResult || '-'],
  ];

  for (const [label, getter] of controlRowsDef) {
    const maxValHeight = Math.max(
      20,
      ...controlCols.map((c) => estimateWrappedHeight(getter(c), 24, 20))
    );
    rows.push({
      height: maxValHeight,
      cells: [
        { colStart: 0, colEnd: 1, text: label, style: 5 },
        ...controlCols.map((c, i) => ({
          colStart: kssColRanges[i][0],
          colEnd: kssColRanges[i][1],
          text: getter(c),
          style: 4,
        })),
      ],
    });
  }

  // Раздел 4
  rows.push({ height: 10, cells: [] });
  rows.push({
    height: 20,
    cells: [
      { colStart: 0, colEnd: lastColIdx, text: '4 Область распространения КСС', style: 2 },
    ],
  });

  // Делим 6+ колонок на 3 логические колонки таблицы 4: [0..1], [2..3], [4..lastColIdx]
  rows.push({
    height: 24,
    cells: [
      { colStart: 0, colEnd: 1, text: 'Параметры сварки', style: 6 },
      { colStart: 2, colEnd: 3, text: 'Обозначение условий сварки', style: 6 },
      { colStart: 4, colEnd: lastColIdx, text: 'Область распространения', style: 6 },
    ],
  });

  const section4Rows: Array<[string, string, string]> = [
    [
      '4.1 Способ сварки',
      sheet.weldingType || '-',
      sheet.scopeWeldingType || sheet.weldingType || '-',
    ],
    [
      '4.2 Вид деталей',
      sheet.kssDetailType || '-',
      sheet.scopeElementCombinations && sheet.scopeElementCombinations.length > 0
        ? sheet.scopeElementCombinations.join('; ')
        : '-',
    ],
    [
      '4.3 Типы швов',
      sheet.kssSeamType || '-',
      sheet.scopeSeamTypes && sheet.scopeSeamTypes.length > 0
        ? sheet.scopeSeamTypes.join('; ')
        : '-',
    ],
    [
      '4.4 Слой шва',
      sheet.kssWeldLayers || '-',
      sheet.scopeWeldLayers && sheet.scopeWeldLayers.length > 0
        ? sheet.scopeWeldLayers.join(', ')
        : '-',
    ],
    [
      '4.5 Группа свариваемого материала',
      sheet.kssMaterialGrade || '-',
      sheet.scopeSteelGroups && sheet.scopeSteelGroups.length > 0
        ? sheet.scopeSteelGroups.join('; ')
        : '-',
    ],
    ['4.6 Сварочные материалы', kssMaterialsCombined || '-', scopeMaterialsDisplay],
    [
      '4.7 Толщина деталей, мм',
      sheet.kssWallThicknessMm !== undefined
        ? formatCommaNumber(sheet.kssWallThicknessMm, 1)
        : '-',
      formatScopeThicknessRange(sheet),
    ],
    [
      '4.8 Наружный диаметр, мм',
      sheet.kssDiameterMm !== undefined
        ? formatCommaNumber(sheet.kssDiameterMm, 1)
        : '-',
      formatScopeDiameterRange(sheet),
    ],
    [
      '4.9 Положения при сварке',
      sheet.kssPosition || '-',
      sheet.scopePositions && sheet.scopePositions.length > 0
        ? sheet.scopePositions.join(', ')
        : '-',
    ],
    [
      '4.10 Вид соединения',
      extractRootCondition(sheet.kssJointType),
      formatScopeJointRootTypes(sheet),
    ],
    [
      '4.11 Сварочное оборудование',
      sheet.kssEquipment || '-',
      sheet.scopeEquipmentText || sheet.kssEquipment || '-',
    ],
  ];

  for (const [param, cond, scope] of section4Rows) {
    rows.push({
      height: Math.max(
        estimateWrappedHeight(param, 26, 20),
        estimateWrappedHeight(cond, 26, 20),
        estimateWrappedHeight(scope, 38, 20)
      ),
      cells: [
        { colStart: 0, colEnd: 1, text: param, style: 5 },
        { colStart: 2, colEnd: 3, text: cond, style: 4 },
        { colStart: 4, colEnd: lastColIdx, text: scope, style: 4 },
      ],
    });
  }

  // Сноски
  rows.push({ height: 6, cells: [] });
  const footnotes = [
    `* В том числе разнотолщинные соединения. Диапазон параметров по толщине тонкостенного элемента, допускается разнотолщинность не более ${maxRatioFormatted}`,
    '** Подварка выполняется в местах видимых изнутри поверхностных дефектов корневого слоя шва (непроваров, несплавлений, подрезов), а так же участков со смещениями кромок более 2,0 мм.',
  ];
  if (requireBackweldDn1000) {
    footnotes.push(
      '*** Разнотолщинные сварные соединения труб DN 1000 и более должны быть подварены изнутри по всему периметру сварного соединения. Допускается при необходимости выполнять подварку корневого слоя шва сварных соединений диаметром менее 1000 при технической возможности.'
    );
  }
  for (const note of footnotes) {
    rows.push({
      height: estimateWrappedHeight(note, 94, 18),
      cells: [{ colStart: 0, colEnd: lastColIdx, text: note, style: 8 }],
    });
  }

  // Подписи
  const sigBlocks: Array<[string, string | undefined, string | undefined]> = [
    ['Представитель подрядной организации', sheet.contractorRepTitle, sheet.contractorRepName],
    ['Представитель службы контроля качества', sheet.pilRepTitle, sheet.pilRepName],
    ['Представитель организации СК заказчика', sheet.customerSkRepTitle, sheet.customerSkRepName],
  ];

  for (const [role, title, person] of sigBlocks) {
    rows.push({ height: 8, cells: [] });
    rows.push({
      height: 18,
      cells: [{ colStart: 0, colEnd: lastColIdx, text: role, style: 9 }],
    });
    rows.push({
      height: Math.max(20, estimateWrappedHeight(title || '', 44, 20)),
      cells: [
        { colStart: 0, colEnd: 2, text: title || '', style: 3 },
        { colStart: 3, colEnd: 3, text: sigDateText, style: 3 },
        { colStart: 4, colEnd: lastColIdx, text: person || '', style: 3 },
      ],
    });
    rows.push({
      height: 13,
      cells: [
        { colStart: 0, colEnd: 2, text: '(организация, должность)', style: 7 },
        { colStart: 3, colEnd: 3, text: '(подпись, дата)', style: 7 },
        { colStart: 4, colEnd: lastColIdx, text: '(Ф.И.О.)', style: 7 },
      ],
    });
  }

  // Сборка XML листа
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
          // Стилизованные пустые ячейки в объединённом диапазоне для корректных границ в Excel
          cellXmls.push(`<c r="${ref}" s="${cell.style}"/>`);
        }
      }
      if (cell.colEnd > cell.colStart) {
        merges.push(
          `${columnIndexToLetters(cell.colStart)}${excelRow}:${columnIndexToLetters(cell.colEnd)}${excelRow}`
        );
      }
    }
    const htAttr = row.height ? ` ht="${row.height}" customHeight="1"` : '';
    rowXmlParts.push(`<row r="${excelRow}"${htAttr}>${cellXmls.join('')}</row>`);
  });

  const colWidths =
    totalCols === 6
      ? [16, 16, 16, 18, 18, 18]
      : [16, 16, ...Array.from({ length: totalCols - 2 }, () => 18)];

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
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>${rowXmlParts.join('')}</sheetData>
  ${mergeCellsXml}
  <pageMargins left="0.55" right="0.45" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;

  const sheetName = `ДЛ ${sheet.number || 'бн'}`
    .replace(/[\\/*?:[\]]/g, ' ')
    .trim()
    .slice(0, 31) || 'Допускной лист';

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
    <sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/>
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
    { name: 'xl/styles.xml', data: encoder.encode(BLANK_STYLES_XML) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(worksheetXml) },
  ]);
}

/**
 * Выгружает форматированный Допускной лист в файл Excel (.xlsx).
 */
export function downloadAdmissionSheetXlsx(
  welder: WelderProfile,
  sheet: WelderAdmissionSheet
): void {
  const bytes = buildAdmissionSheetXlsxBinary(welder, sheet);
  const safeNum = String(sheet.number || 'bn').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
  const safeStamp = String(welder.stamp || 'welder').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `Допускной_лист_${safeNum}_${safeStamp}.xlsx`);
}

/**
 * Выгружает реестр допускных листов в таблицу Excel (.xlsx).
 */
export function exportAdmissionSheetsRegistryToXlsx(
  items: Array<{ welder: WelderProfile; sheet: WelderAdmissionSheet }>
): void {
  const headers = [
    '№ ДЛ',
    'Дата оформления',
    'Клеймо',
    'ФИО сварщика',
    '№ удостоверения НАКС',
    'Объект строительства',
    'Способ сварки КСС',
    'Клейма КСС',
    'Группа и марка стали КСС',
    'Диаметр КСС, мм',
    'Толщина КСС, мм',
    'Положение КСС',
    'Сварочное оборудование',
    'Электроды / СМ',
    'НД по сварке и ТК',
    'Область распространения',
    'Контроль КСС',
  ];

  const rows = items.map(({ welder, sheet }) => [
    sheet.number || '',
    formatDateDDMMYY(sheet.date) || '',
    welder.stamp || '',
    welder.fullName || '',
    sheet.naksCertNumber || welder.certNumber || '',
    sheet.objectName || '',
    sheet.weldingType || '',
    sheet.kssStamps || '',
    sheet.kssMaterialGrade || '',
    sheet.kssDiameterMm ?? '',
    sheet.kssWallThicknessMm ?? '',
    sheet.kssPosition || '',
    sheet.kssEquipment || '',
    sheet.kssElectrodes || '',
    sheet.ntdAndTechCards || '',
    formatAdmissionSheetScopeSummary(sheet) || '',
    (sheet.controlResults || [])
      .map((r) =>
        [
          r.kssStamp,
          r.vikResult ? `ВИК: ${r.vikResult}` : '',
          r.rkResult ? `РК: ${r.rkResult}` : '',
          r.uzkResult ? `УЗК: ${r.uzkResult}` : '',
        ]
          .filter(Boolean)
          .join('; ')
      )
      .join(' | '),
  ]);

  const bytes = buildXlsxBinary([
    {
      name: 'Допускные листы КСС',
      headers,
      rows,
      columnWidths: [14, 14, 12, 26, 20, 30, 14, 16, 20, 14, 14, 14, 24, 24, 28, 36, 36],
    },
  ]);
  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `ZAYCHICK_Dopusknye_Listy_${dateStamp}.xlsx`);
}
