import {
  AdmissionSheetKssControl,
  WelderAdmissionSheet,
  WelderProfile,
} from '../types/welding';
import { formatDateDDMMYYYY } from './naksScopeUtils';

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

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCommaNumber(
  value?: number | null,
  minDecimals = 0
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  const fixed =
    minDecimals > 0 && Number.isInteger(value)
      ? value.toFixed(minDecimals)
      : String(value);
  return fixed.replace('.', ',');
}

export function extractBirthYear(birthDate?: string | null): string {
  const raw = String(birthDate || '').trim();
  if (!raw) return '';
  const match = raw.match(/(19|20)\d{2}/);
  return match ? match[0] : raw;
}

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
  const day = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const yearFull = match[3];
  return {
    day,
    monthGenitive: RUSSIAN_MONTHS_GENITIVE[monthIdx] || match[2],
    yearFull,
    formatted,
  };
}

export function resolveAdmissionSheetNaksCert(
  welder: WelderProfile,
  sheet: WelderAdmissionSheet
): { certNumber: string; expiryDate: string } {
  const targetNum = String(sheet.naksCertNumber || '')
    .trim()
    .toUpperCase();
  const certs = welder.naksCerts || [];

  if (targetNum) {
    const exact = certs.find(
      (c) => String(c.certNumber || '').trim().toUpperCase() === targetNum
    );
    if (exact) {
      return {
        certNumber: exact.certNumber,
        expiryDate: exact.expiryDate || welder.certExpiryDate || '',
      };
    }
  }

  const byMethod = certs.find((c) => c.weldingType === sheet.weldingType);
  if (byMethod) {
    return {
      certNumber: sheet.naksCertNumber || byMethod.certNumber,
      expiryDate: byMethod.expiryDate || welder.certExpiryDate || '',
    };
  }

  return {
    certNumber: sheet.naksCertNumber || welder.certNumber || '',
    expiryDate: welder.certExpiryDate || '',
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

function buildKssControlTableHtml(
  controlResults: AdmissionSheetKssControl[]
): string {
  const columns: AdmissionSheetKssControl[] =
    controlResults.length > 0
      ? controlResults
      : [{ kssStamp: '-', vikResult: '-', rkResult: '-', uzkResult: '-' }];

  const colCount = columns.length;
  const stampCells = columns
    .map((col) => `<th>${escapeHtml(col.kssStamp || '-')}</th>`)
    .join('');

  const vikCells = columns
    .map((col) => `<td>${escapeHtml(col.vikResult || '-')}</td>`)
    .join('');

  const rkCells = columns
    .map((col) => `<td>${escapeHtml(col.rkResult || '-')}</td>`)
    .join('');

  const uzkCells = columns
    .map((col) => `<td>${escapeHtml(col.uzkResult || '-')}</td>`)
    .join('');

  return `
    <table class="grid-table control-table">
      <thead>
        <tr>
          <th class="col-label">Вид контроля</th>
          <th colspan="${colCount}">Результат и номер Заключения</th>
        </tr>
        <tr>
          <th class="col-label">Клеймо КСС</th>
          ${stampCells}
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="cell-left">Визуальный и измерительный</td>
          ${vikCells}
        </tr>
        <tr>
          <td class="cell-left">Радиографический</td>
          ${rkCells}
        </tr>
        <tr>
          <td class="cell-left">Ультразвуковой</td>
          ${uzkCells}
        </tr>
      </tbody>
    </table>
  `;
}

function buildSignatureRowHtml(
  roleLabel: string,
  title?: string,
  dateFormatted?: string,
  personName?: string
): string {
  return `
    <div class="sig-block">
      <div class="sig-role">${escapeHtml(roleLabel)}</div>
      <table class="sig-table">
        <tr>
          <td class="sig-col-org">
            <div class="sig-value">${escapeHtml(title || '')}&nbsp;</div>
            <div class="sig-caption">(организация, должность)</div>
          </td>
          <td class="sig-col-sign">
            <div class="sig-value">${escapeHtml(dateFormatted || '')}&nbsp;</div>
            <div class="sig-caption">(подпись, дата)</div>
          </td>
          <td class="sig-col-name">
            <div class="sig-value">${escapeHtml(personName || '')}&nbsp;</div>
            <div class="sig-caption">(Ф.И.О.)</div>
          </td>
        </tr>
      </table>
    </div>
  `;
}

/**
 * Генерирует самодостаточный HTML-документ 2-страничного Допускного листа (А4, портрет)
 * в соответствии с формой СТО Газпром.
 */
export function buildAdmissionSheetPrintHtml(
  welder: WelderProfile,
  sheet: WelderAdmissionSheet
): string {
  const dateParts = parseDateParts(sheet.date);
  const { certNumber, expiryDate } = resolveAdmissionSheetNaksCert(welder, sheet);
  const expiryFormatted = expiryDate ? formatDateDDMMYYYY(expiryDate) : '';
  const birthYear = extractBirthYear(welder.birthDate);
  const docTitle = `Допускной лист № ${sheet.number || 'б/н'} — ${welder.stamp} ${welder.fullName}`;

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

  const maxRatioFormatted = formatCommaNumber(
    sheet.maxWallThicknessRatio ?? 2.0,
    1
  );
  const requireBackweldDn1000 = sheet.requireInnerRootBackweldDn1000 !== false;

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
    [
      '4.6 Сварочные материалы',
      kssMaterialsCombined || '-',
      scopeMaterialsDisplay,
    ],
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

  const section2Html = section2Rows
    .map(
      ([label, val]) => `
        <tr>
          <td class="kss-label">${escapeHtml(label)}</td>
          <td class="kss-val">${escapeHtml(val)}</td>
        </tr>
      `
    )
    .join('');

  const section4Html = section4Rows
    .map(
      ([param, cond, scope]) => `
        <tr>
          <td class="cell-left">${escapeHtml(param)}</td>
          <td>${escapeHtml(cond)}</td>
          <td>${escapeHtml(scope)}</td>
        </tr>
      `
    )
    .join('');

  const sigDateText = dateParts.formatted.includes('___') ? '' : dateParts.formatted;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 12mm 10mm 15mm;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 9.5pt;
      line-height: 1.22;
      color: #000;
      background: #e2e8f0;
    }

    .sheet-page {
      width: 210mm;
      min-height: 297mm;
      margin: 14px auto;
      padding: 10mm 12mm 10mm 15mm;
      background: #fff;
      box-shadow: 0 4px 20px rgba(15, 23, 42, 0.16);
    }

    .page-break {
      page-break-before: always;
      break-before: page;
    }

    @media print {
      body {
        background: #fff;
      }
      .sheet-page {
        width: auto;
        min-height: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }

    .approval-wrap {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 6px;
    }

    .approval-box {
      width: 52%;
      font-size: 9pt;
      line-height: 1.22;
    }

    .approval-heading {
      font-weight: 700;
      text-transform: uppercase;
      margin-bottom: 2px;
    }

    .approval-title {
      margin-bottom: 8px;
    }

    .approval-sign-row {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      margin-bottom: 4px;
    }

    .approval-sign-line {
      flex: 0 0 44%;
      text-align: center;
    }

    .approval-sign-line .line {
      border-bottom: 1px solid #000;
      height: 12px;
    }

    .approval-sign-line .sub {
      font-size: 7.5pt;
      margin-top: 1px;
    }

    .approval-name {
      flex: 1;
      font-weight: 400;
      padding-bottom: 11px;
    }

    .approval-date-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-top: 2px;
    }

    .mp-mark {
      font-size: 8.5pt;
      margin-right: 18px;
    }

    .doc-title {
      text-align: center;
      font-size: 11pt;
      font-weight: 700;
      margin: 8px 0 6px;
    }

    .doc-title .u {
      display: inline-block;
      border-bottom: 1px solid #000;
      padding: 0 10px;
      min-width: 52px;
    }

    .object-line {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin-bottom: 8px;
      font-size: 9.5pt;
    }

    .object-line .lbl {
      font-weight: 700;
      white-space: nowrap;
    }

    .object-line .val {
      flex: 1;
      border-bottom: 1px solid #000;
      text-align: center;
      padding: 0 4px 1px;
    }

    .section-heading {
      font-size: 9.8pt;
      font-weight: 700;
      margin: 7px 0 4px;
    }

    .info-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 4px;
    }

    .info-table td {
      padding: 2px 4px;
      vertical-align: bottom;
    }

    .info-table .info-label {
      width: 48%;
      padding-left: 0;
    }

    .info-table .info-val {
      width: 52%;
      border-bottom: 1px solid #000;
      text-align: center;
      font-weight: 400;
    }

    .info-table .info-val-stack {
      width: 52%;
      padding: 0;
    }

    .info-val-line {
      border-bottom: 1px solid #000;
      text-align: center;
      padding: 2px 4px;
    }

    .kss-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 9pt;
    }

    .kss-table td {
      padding: 2px 5px;
      vertical-align: middle;
    }

    .kss-table .kss-label {
      width: 48%;
      padding-left: 0;
      border: none;
    }

    .kss-table .kss-val {
      width: 52%;
      border: 1px solid #000;
      text-align: center;
    }

    .control-ntd-row {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin: 3px 0 5px;
      font-size: 9pt;
    }

    .control-ntd-row .val {
      flex: 1;
      border-bottom: 1px solid #000;
      text-align: center;
      padding: 0 4px 1px;
    }

    .sub-heading {
      font-size: 9.2pt;
      margin: 4px 0 4px;
    }

    .grid-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9pt;
    }

    .grid-table th,
    .grid-table td {
      border: 1px solid #000;
      padding: 3px 5px;
      text-align: center;
      vertical-align: middle;
    }

    .grid-table th {
      font-weight: 700;
    }

    .grid-table .cell-left {
      text-align: left;
    }

    .control-table .col-label {
      width: 34%;
    }

    .scope-table th:nth-child(1),
    .scope-table td:nth-child(1) {
      width: 28%;
    }

    .scope-table th:nth-child(2),
    .scope-table td:nth-child(2) {
      width: 28%;
    }

    .scope-table th:nth-child(3),
    .scope-table td:nth-child(3) {
      width: 44%;
    }

    .footnotes {
      margin-top: 8px;
      font-size: 8.5pt;
      line-height: 1.28;
    }

    .footnotes p {
      margin: 0 0 4px;
    }

    .signatures {
      margin-top: 18px;
    }

    .sig-block {
      margin-bottom: 16px;
    }

    .sig-role {
      font-weight: 700;
      font-size: 9.2pt;
      margin-bottom: 6px;
    }

    .sig-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }

    .sig-table td {
      vertical-align: bottom;
      padding: 0 6px;
    }

    .sig-table td:first-child {
      padding-left: 0;
    }

    .sig-table td:last-child {
      padding-right: 0;
    }

    .sig-col-org {
      width: 50%;
    }

    .sig-col-sign {
      width: 24%;
    }

    .sig-col-name {
      width: 26%;
    }

    .sig-value {
      border-bottom: 1px solid #000;
      text-align: center;
      min-height: 16px;
      font-size: 8.8pt;
      padding: 1px 2px;
    }

    .sig-caption {
      text-align: center;
      font-size: 7.5pt;
      margin-top: 1px;
    }
  </style>
</head>
<body>
  <div class="sheet-page">
    <div class="approval-wrap">
      <div class="approval-box">
        <div class="approval-heading">УТВЕРЖДАЮ</div>
        <div class="approval-title">${escapeHtml(sheet.approverTitle || 'Главный сварщик')}</div>
        <div class="approval-sign-row">
          <div class="approval-sign-line">
            <div class="line"></div>
            <div class="sub">(подпись)</div>
          </div>
          <div class="approval-name">${escapeHtml(sheet.approverName || '')}</div>
        </div>
        <div class="approval-date-row">
          <span>«${escapeHtml(dateParts.day)}» ${escapeHtml(dateParts.monthGenitive)} ${escapeHtml(dateParts.yearFull)} г.</span>
          <span class="mp-mark">(М.П.)</span>
        </div>
      </div>
    </div>

    <div class="doc-title">
      ДОПУСКНОЙ ЛИСТ № <span class="u">${escapeHtml(sheet.number || '')}</span> от <span class="u">${escapeHtml(dateParts.formatted)}</span>
    </div>

    <div class="object-line">
      <span class="lbl">Объект:</span>
      <span class="val">${escapeHtml(sheet.objectName || '')}</span>
    </div>

    <div class="section-heading">1 Общие сведения о сварщике (операторе)</div>
    <table class="info-table">
      <tr>
        <td class="info-label">1.1 Фамилия, Имя, Отчество</td>
        <td class="info-val">${escapeHtml(welder.fullName || '')}</td>
      </tr>
      <tr>
        <td class="info-label">1.2 Год рождения</td>
        <td class="info-val">${escapeHtml(birthYear)}</td>
      </tr>
      <tr>
        <td class="info-label">1.3 Стаж работы по сварке</td>
        <td class="info-val">${escapeHtml(welder.weldingExperience || '')}</td>
      </tr>
      <tr>
        <td class="info-label">1.4 Квалификационный разряд (уровень профессиональной квалификации по профессиональному стандарту)</td>
        <td class="info-val">${escapeHtml(welder.qualificationGrade || '')}</td>
      </tr>
      <tr>
        <td class="info-label">1.5 Клеймо</td>
        <td class="info-val">${escapeHtml(welder.stamp || '')}</td>
      </tr>
      <tr>
        <td class="info-label">1.6 Номер аттестационного удостоверения, срок действия</td>
        <td class="info-val-stack">
          <div class="info-val-line">${certNumber ? `№ ${escapeHtml(certNumber)}` : '&nbsp;'}</div>
          <div class="info-val-line">${expiryFormatted ? `до ${escapeHtml(expiryFormatted)} г.` : '&nbsp;'}</div>
        </td>
      </tr>
    </table>

    <div class="section-heading">2 Данные о сварке (наплавке) КСС</div>
    <table class="kss-table">
      <tbody>
        ${section2Html}
      </tbody>
    </table>

    <div class="section-heading">3 Контроль качества КСС</div>
    <div class="control-ntd-row">
      <span>3.1 Нормативный документ по контролю</span>
      <span class="val">${escapeHtml(sheet.controlNtd || '-')}</span>
    </div>
    <div class="sub-heading">3.2 Результаты контроля качества КСС:</div>
    ${buildKssControlTableHtml(sheet.controlResults || [])}
  </div>

  <div class="sheet-page page-break">
    <div class="section-heading">4 Область распространения КСС</div>
    <table class="grid-table scope-table">
      <thead>
        <tr>
          <th>Параметры сварки</th>
          <th>Обозначение условий сварки</th>
          <th>Область распространения</th>
        </tr>
      </thead>
      <tbody>
        ${section4Html}
      </tbody>
    </table>

    <div class="footnotes">
      <p>* В том числе разнотолщинные соединения. Диапазон параметров по толщине тонкостенного элемента, допускается разнотолщинность не более ${escapeHtml(maxRatioFormatted)}</p>
      <p>** Подварка выполняется в местах видимых изнутри поверхностных дефектов корневого слоя шва (непроваров, несплавлений, подрезов), а так же участков со смещениями кромок более 2,0 мм.</p>
      ${
        requireBackweldDn1000
          ? '<p>*** разнотолщинные сварные соединения труб DN 1000 и более должны быть подварены изнутри по всему периметру сварного соединения. Допускается при необходимости выполнять подварку корневого слоя шва сварных соединений диаметром менее 1000 при технической возможности.</p>'
          : ''
      }
    </div>

    <div class="signatures">
      ${buildSignatureRowHtml(
        'Представитель подрядной организации',
        sheet.contractorRepTitle,
        sigDateText,
        sheet.contractorRepName
      )}
      ${buildSignatureRowHtml(
        'Представитель службы контроля качества',
        sheet.pilRepTitle,
        sigDateText,
        sheet.pilRepName
      )}
      ${buildSignatureRowHtml(
        'Представитель организации СК заказчика',
        sheet.customerSkRepTitle,
        sigDateText,
        sheet.customerSkRepName
      )}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Печать 2-страничного Допускного листа А4 через скрытый iframe (без window.open).
 */
export function printAdmissionSheetDocument(
  welder: WelderProfile,
  sheet: WelderAdmissionSheet
): void {
  if (typeof document === 'undefined') return;
  const html = buildAdmissionSheetPrintHtml(welder, sheet);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
    window.setTimeout(cleanup, 60_000);
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

/**
 * Скачивание самодостаточного HTML-файла печатной формы Допускного листа.
 */
export function downloadAdmissionSheetHtml(
  welder: WelderProfile,
  sheet: WelderAdmissionSheet
): void {
  if (typeof document === 'undefined') return;
  const html = buildAdmissionSheetPrintHtml(welder, sheet);
  const safeNum = String(sheet.number || 'bn').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
  const safeStamp = String(welder.stamp || 'welder').replace(/[^a-zA-Zа-яА-Я0-9_-]+/g, '_');
  const filename = `Допускной_лист_${safeNum}_${safeStamp}.html`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
