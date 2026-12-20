import {
  IC_DOC_TYPE_LABELS,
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
import { normalizeInspectionMode } from '../incomingControlHelpers';
import {
  buildActExportBaseName,
  cleanCommaFragments,
  cleanPunctuationEdges,
  collectUniqueNtdList,
  formatDateLongRu,
  formatDateShortRu,
  formatFioNonBreaking,
  formatItemIdentParts,
  formatNoValue,
  formatRdCodeWithSvokRevision,
  formatVsn012ExtraRoleTitle,
  mapCommissionToVsn012Slots,
  normalizeNoSignSpaces,
  normalizeRdCodeForPrint,
  resolveSvokRdTitleForAct,
  splitTextToRuledLines,
  summarizeActQuantities,
} from './printFormatters';

const DEFAULT_CONCLUSION_TEXT =
  'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.';

/**
 * Стили для печатной Формы № 3.3 (ВСН 012-88 ч. II), Times New Roman, А4 портрет.
 * Индексы cellXfs:
 * 0 — обычный текст (9.5pt, лево, перенос)
 * 1 — заголовок акта (11pt жирный, центр)
 * 2 — подзаголовок акта (10pt жирный, центр)
 * 3 — заполняемое поле слева с нижней границей (9.5pt курсив, низ)
 * 4 — заполняемое поле по центру с нижней границей (9.5pt курсив, низ)
 * 5 — подстрочное пояснение (7pt, центр, верх)
 * 6 — жирный текст (9.5pt жирный, центр)
 * 7 — обычное значение по центру без границы (9.5pt, центр)
 * 8 — заполняемое поле справа с нижней границей (9.5pt курсив, право, низ)
 * 9 — роль подписанта внизу (9.5pt, лево, низ, перенос)
 */
const FORM33_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="9.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="10"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="9.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><sz val="7"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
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
  <cellXfs count="10">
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
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="center" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="bottom" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">
      <alignment horizontal="left" vertical="bottom" wrapText="1"/>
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
  const charsPerLine = Math.max(10, Math.round(spanCols * 7.4));
  const lines = clean
    .split('\n')
    .reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / charsPerLine)), 0);
  return Math.max(minHeight, lines * lineHeight + 3);
}

/**
 * Генерирует .xlsx-файл печатной Формы № 3.3 (ВСН 012-88, часть II),
 * настроенный на печать строго на 1 лист А4 книжной ориентации.
 */
export function buildForm33XlsxBinary(
  act: IncomingControlAct,
  facilities: FacilityObject[] = [],
  svokEntries?: SvokRdEntry[],
  options?: { fitToOnePage?: boolean }
): Uint8Array {
  const fitToOnePage = options?.fitToOnePage ?? true;
  const firstItem = act.items[0];
  const rdCode = normalizeRdCodeForPrint(act.rdCode || firstItem?.rdCode || '');
  const rdCodeWithRevision = formatRdCodeWithSvokRevision(
    rdCode,
    act,
    facilities,
    svokEntries
  );
  const productName = firstItem?.productName?.trim() || '';
  const constructionObjectText = (act.constructionObject || act.objectName || '').trim();
  const svokRdTitle = resolveSvokRdTitleForAct(rdCode, act, facilities, svokEntries);
  const siteSectionText =
    svokRdTitle ||
    cleanCommaFragments([act.orgSite, act.pipelineBinding]) ||
    constructionObjectText;

  const inspectionWord =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочный'
      : 'сплошной';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');
  const qtySummary = summarizeActQuantities(act.items);
  const ntdSummary = collectUniqueNtdList(act.items);
  const titleItemsSummary = [
    productName,
    qtySummary && qtySummary !== '—' ? `в кол-ве ${qtySummary}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const itemDescriptions = act.items
    .map((item) => {
      const ident = formatItemIdentParts(item);
      return [item.productName?.trim(), ident].filter(Boolean).join(', ');
    })
    .filter(Boolean)
    .join('; ');

  // Пункт 1 «по своим геометрическим размерам» — только поле «Геометрия»
  const geometrySummary = Array.from(
    new Set(
      act.items
        .map((item) => (item.geometry || '').trim())
        .filter(Boolean)
    )
  ).join('; ');

  const certEntries = act.items
    .map((item) => {
      const docTitle = normalizeNoSignSpaces(item.certificateTitle?.trim() || 'Паспорт');
      const noPart = formatNoValue(item.certificateNumber);
      const datePart = item.certificateDate ? `от ${formatDateShortRu(item.certificateDate)}` : '';
      if (!noPart && !datePart) return '';
      return [noPart ? `${docTitle} ${noPart}` : docTitle, datePart].filter(Boolean).join(' ');
    })
    .filter(Boolean);

  const supportingDocEntries = (act.supportingDocs || []).map((sd) => {
    const noPart = formatNoValue(sd.number);
    return [
      normalizeNoSignSpaces(sd.title || 'Сопроводительный документ'),
      noPart,
      sd.date ? `от ${formatDateShortRu(sd.date)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  const allDocsText = [...certEntries, ...supportingDocEntries].filter(Boolean).join(', ');

  const uploadedDocsText = (act.documents || [])
    .map((doc) => {
      const noPart = formatNoValue(doc.docNumber);
      return [
        IC_DOC_TYPE_LABELS[doc.docType] || doc.docType,
        noPart,
        doc.docDate ? `от ${formatDateShortRu(doc.docDate)}` : '',
        doc.issuer ? `— ${doc.issuer}` : '',
      ]
        .filter(Boolean)
        .join(' ');
    })
    .filter(Boolean);

  const customConclusion =
    act.conclusionText?.trim() &&
    act.conclusionText.trim() !== DEFAULT_CONCLUSION_TEXT
      ? act.conclusionText.trim()
      : '';

  const { slots: vsnSlots, extraMembers } = mapCommissionToVsn012Slots(
    act.commissionMembers || []
  );

  const actNoClean = (act.actNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
  const rows: FormRowSpec[] = [];

  // 1. Шапка бланка ВСН 012-88 (12 колонок: 0..11)
  rows.push({
    height: Math.max(16, estimateRowHeight(act.orgMinistry || '', 3, 16)),
    cells: [
      { colStart: 0, colEnd: 1, text: 'Министерство', style: 0 },
      { colStart: 2, colEnd: 4, text: (act.orgMinistry || '').trim(), style: 3 },
      { colStart: 5, colEnd: 11, text: 'Форма №\u00A03.3 (рекомендуемая)', style: 0 },
    ],
  });
  rows.push({
    height: Math.max(16, estimateRowHeight(act.orgTrust || '', 3, 16)),
    cells: [
      { colStart: 0, colEnd: 1, text: 'Объединение, трест', style: 0 },
      { colStart: 2, colEnd: 4, text: (act.orgTrust || '').trim(), style: 3 },
      { colStart: 5, colEnd: 6, text: 'Основание', style: 0 },
      { colStart: 7, colEnd: 11, text: 'ВСН 012-88 (часть II)', style: 4 },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 7, colEnd: 11, text: 'Миннефтегазстрой', style: 5 }],
  });
  rows.push({
    height: Math.max(
      16,
      estimateRowHeight(act.orgSmu || '', 2, 16),
      estimateRowHeight(act.constructionProject || '', 5, 16)
    ),
    cells: [
      { colStart: 0, colEnd: 2, text: 'СМУ, СУ, ПМК, КТП', style: 0 },
      { colStart: 3, colEnd: 4, text: (act.orgSmu || '').trim(), style: 3 },
      { colStart: 5, colEnd: 6, text: 'Строительство:', style: 0 },
      { colStart: 7, colEnd: 11, text: cleanPunctuationEdges(act.constructionProject), style: 3 },
    ],
  });
  rows.push({
    height: Math.max(
      16,
      estimateRowHeight(act.orgSite || '', 3, 16),
      estimateRowHeight(constructionObjectText, 5, 16)
    ),
    cells: [
      { colStart: 0, colEnd: 1, text: 'Участок', style: 0 },
      { colStart: 2, colEnd: 4, text: (act.orgSite || '').trim(), style: 3 },
      { colStart: 5, colEnd: 6, text: 'Объект:', style: 0 },
      { colStart: 7, colEnd: 11, text: constructionObjectText, style: 3 },
    ],
  });

  // 2. Заголовок акта (вертикальный интервал в 1 строку после шапки)
  rows.push({ height: 15, cells: [] });
  rows.push({
    height: 18,
    cells: [
      {
        colStart: 0,
        colEnd: 11,
        text: actNoClean ? `АКТ №\u00A0${actNoClean}` : 'АКТ №',
        style: 1,
      },
    ],
  });
  rows.push({
    height: 16,
    cells: [{ colStart: 0, colEnd: 11, text: 'о результатах проверки изделий', style: 2 }],
  });
  rows.push({
    height: estimateRowHeight(titleItemsSummary, 12, 16),
    cells: [{ colStart: 0, colEnd: 11, text: titleItemsSummary, style: 4 }],
  });
  rows.push({
    height: 11,
    cells: [
      {
        colStart: 0,
        colEnd: 11,
        text: '(вид изделий: трубы, детали, синтетические силовые пояса для балластирующих устройств, ...)',
        style: 5,
      },
    ],
  });
  rows.push({
    height: 14,
    cells: [{ colStart: 0, colEnd: 11, text: 'на соответствие техдокументации', style: 7 }],
  });
  rows.push({
    height: 15,
    cells: [
      {
        colStart: 0,
        colEnd: 11,
        text: `от ${formatDateLongRu(act.actDate)}`,
        style: 6,
      },
    ],
  });

  // 3. Составлен представителями
  rows.push({ height: 5, cells: [] });
  rows.push({
    height: 14,
    cells: [{ colStart: 0, colEnd: 11, text: 'Составлен представителями:', style: 0 }],
  });

  const pushRepresentativeRows = (
    roleTitle: string,
    position?: string,
    organization?: string,
    fullName?: string
  ) => {
    const leftText = [position, organization]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join('\n');
    const rightFio = formatFioNonBreaking(fullName);
    rows.push({
      height: 14,
      cells: [{ colStart: 0, colEnd: 11, text: roleTitle, style: 0 }],
    });
    rows.push({
      height: estimateRowHeight(leftText, 8, 24),
      cells: [
        { colStart: 0, colEnd: 7, text: leftText, style: 3 },
        { colStart: 8, colEnd: 11, text: rightFio, style: 8 },
      ],
    });
    rows.push({
      height: 11,
      cells: [
        {
          colStart: 0,
          colEnd: 11,
          text: '(должность, организация, фамилия, инициалы)',
          style: 5,
        },
      ],
    });
  };

  const STANDARD_PRESET_LABELS = new Set([
    'представитель субподрядчика',
    'ск подрядчика',
    'ск застройщика / тех. заказчика',
    'застройщик / тех. заказчик',
  ]);
  const resolvePreambleRole = (defaultRole: string, rawRoleLabel?: string | null) => {
    const custom = (rawRoleLabel || '').trim();
    if (custom && !STANDARD_PRESET_LABELS.has(custom.toLowerCase())) return custom;
    return defaultRole;
  };

  for (const slot of vsnSlots) {
    pushRepresentativeRows(
      resolvePreambleRole(slot.roleTitleInline, slot.member?.roleLabel),
      slot.member?.position,
      slot.member?.organization,
      slot.member?.fullName
    );
  }
  for (const extra of extraMembers) {
    pushRepresentativeRows(
      resolvePreambleRole(
        formatVsn012ExtraRoleTitle(extra, { inlineCase: true }),
        extra.roleLabel
      ),
      extra.position,
      extra.organization,
      extra.fullName
    );
  }

  // 4. Повествовательная часть и пункты 1–3
  rows.push({ height: 4, cells: [] });
  rows.push({
    height: 14,
    cells: [{ colStart: 0, colEnd: 11, text: 'в том, что', style: 0 }],
  });
  rows.push({
    height: estimateRowHeight(productName, 7, 16),
    cells: [
      { colStart: 0, colEnd: 1, text: 'произведен', style: 0 },
      { colStart: 2, colEnd: 3, text: inspectionWord, style: 4 },
      { colStart: 4, colEnd: 4, text: 'осмотр', style: 7 },
      { colStart: 5, colEnd: 11, text: productName, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [
      { colStart: 2, colEnd: 3, text: '(сплошной, выборочный)', style: 5 },
      { colStart: 5, colEnd: 11, text: '(наименование изделий)', style: 5 },
    ],
  });
  rows.push({
    height: estimateRowHeight(rdCodeWithRevision, 8, 16),
    cells: [
      { colStart: 0, colEnd: 3, text: 'предназначенных проектом', style: 0 },
      { colStart: 4, colEnd: 11, text: rdCodeWithRevision, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 4, colEnd: 11, text: '(номер проекта, чертежа, дата)', style: 5 }],
  });
  rows.push({
    height: estimateRowHeight(siteSectionText, 7, 16),
    cells: [
      { colStart: 0, colEnd: 4, text: 'для строительства на участке трубопровода', style: 0 },
      { colStart: 5, colEnd: 11, text: siteSectionText, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 5, colEnd: 11, text: '(привязка, км/ПК)', style: 5 }],
  });

  // Пункт 1
  const p1ItemsText = itemDescriptions || productName;
  rows.push({
    height: estimateRowHeight(p1ItemsText, 6, 16),
    cells: [
      {
        colStart: 0,
        colEnd: 5,
        text: '1. Осмотром геометрических размеров и маркировки',
        style: 0,
      },
      { colStart: 6, colEnd: 11, text: p1ItemsText, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 0, colEnd: 11, text: '(труб, деталей, силовых поясов и т.д.)', style: 5 }],
  });
  const pushFlowDocsBlock = (
    label: string,
    labelCols: number,
    text: string,
    caption: string
  ) => {
    const firstCols = Math.max(3, 12 - labelCols);
    const lines = splitTextToRuledLines(text, Math.round(firstCols * 8.2), 92);
    rows.push({
      height: 16,
      cells: [
        { colStart: 0, colEnd: labelCols - 1, text: label, style: 0 },
        { colStart: labelCols, colEnd: 11, text: lines[0] || '', style: 3 },
      ],
    });
    if (lines.length === 1) {
      rows.push({
        height: 11,
        cells: [{ colStart: labelCols, colEnd: 11, text: caption, style: 5 }],
      });
      return;
    }
    for (let i = 1; i < lines.length; i++) {
      rows.push({
        height: 16,
        cells: [{ colStart: 0, colEnd: 11, text: lines[i] || '', style: 3 }],
      });
      if (i === lines.length - 1) {
        rows.push({
          height: 11,
          cells: [{ colStart: 0, colEnd: 11, text: caption, style: 5 }],
        });
      }
    }
  };

  pushFlowDocsBlock(
    'совместно с проектом и сопроводительной документацией',
    6,
    allDocsText,
    '(сертификатами, паспортами)'
  );
  rows.push({
    height: estimateRowHeight(productName, 8, 16),
    cells: [
      { colStart: 0, colEnd: 3, text: 'на изделия установлено, что', style: 0 },
      { colStart: 4, colEnd: 11, text: productName, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 0, colEnd: 11, text: '(труб, деталей, силовых поясов и т.д.)', style: 5 }],
  });
  rows.push({
    height: estimateRowHeight(geometrySummary, 7, 16),
    cells: [
      { colStart: 0, colEnd: 4, text: 'по своим геометрическим размерам', style: 0 },
      { colStart: 5, colEnd: 11, text: geometrySummary, style: 3 },
    ],
  });
  rows.push({
    height: 11,
    cells: [
      {
        colStart: 0,
        colEnd: 11,
        text: '(для труб указать диаметр, толщину стенки, мм, для отводов — угол изгиба, град. и т.д.)',
        style: 5,
      },
    ],
  });
  rows.push({
    height: 16,
    cells: [
      {
        colStart: 0,
        colEnd: 5,
        text: 'и номеру технических условий, указанному на изделии,',
        style: 0,
      },
      {
        colStart: 6,
        colEnd: 8,
        text: hasRejected ? 'не соответствует' : 'соответствует',
        style: 4,
      },
      {
        colStart: 9,
        colEnd: 11,
        text: 'проекту, рабочим чертежам №',
        style: 0,
      },
    ],
  });
  rows.push({
    height: 11,
    cells: [{ colStart: 6, colEnd: 8, text: '(соответствует, не соответствует)', style: 5 }],
  });
  rows.push({
    height: estimateRowHeight(rdCodeWithRevision, 12, 16),
    cells: [{ colStart: 0, colEnd: 11, text: rdCodeWithRevision || '—', style: 3 }],
  });
  rows.push({
    height: estimateRowHeight(ntdSummary, 8, 16),
    cells: [
      { colStart: 0, colEnd: 3, text: 'и техническим условиям', style: 0 },
      { colStart: 4, colEnd: 11, text: ntdSummary, style: 3 },
    ],
  });

  // Пункт 2
  pushFlowDocsBlock(
    '2. Сопроводительная документация',
    4,
    allDocsText,
    '(перечислить паспорта, сертификаты, накладные и др.)'
  );
  rows.push({
    height: 14,
    cells: [
      {
        colStart: 0,
        colEnd: 11,
        text: hasRejected ? 'имеется с замечаниями.' : 'имеется в полном комплекте.',
        style: 0,
      },
    ],
  });

  // Пункт 3
  rows.push({
    height: 16,
    cells: [
      { colStart: 0, colEnd: 4, text: '3. Характеристики механических свойств', style: 0 },
      {
        colStart: 5,
        colEnd: 11,
        text: 'по данным сопроводительной документации',
        style: 3,
      },
    ],
  });
  rows.push({
    height: 11,
    cells: [
      {
        colStart: 5,
        colEnd: 11,
        text: '(по данным сопроводительной документации, при необходимости — результатам испытаний)',
        style: 5,
      },
    ],
  });
  rows.push({
    height: estimateRowHeight(rdCodeWithRevision, 7, 16),
    cells: [
      { colStart: 0, colEnd: 4, text: 'соответствуют требованиям проекта', style: 0 },
      { colStart: 5, colEnd: 11, text: rdCodeWithRevision, style: 3 },
    ],
  });
  rows.push({
    height: estimateRowHeight(ntdSummary, 8, 16),
    cells: [
      { colStart: 0, colEnd: 3, text: 'и техническим условиям', style: 0 },
      { colStart: 4, colEnd: 11, text: ntdSummary, style: 3 },
    ],
  });

  if (customConclusion) {
    const text = `Заключение комиссии: ${customConclusion}`;
    rows.push({
      height: estimateRowHeight(text, 12, 15),
      cells: [{ colStart: 0, colEnd: 11, text, style: 0 }],
    });
  }
  if (uploadedDocsText.length > 0) {
    const text = `Приложения: ${uploadedDocsText.join('; ')}`;
    rows.push({
      height: estimateRowHeight(text, 12, 15),
      cells: [{ colStart: 0, colEnd: 11, text, style: 0 }],
    });
  }

  // 5. Подписи внизу документа с единым фиксированным шагом строк
  rows.push({ height: 6, cells: [] });
  const pushBottomSigRow = (
    roleTitle: string,
    fullName?: string,
    hasMember?: boolean
  ) => {
    rows.push({
      height: 24,
      cells: [
        { colStart: 0, colEnd: 4, text: roleTitle, style: 9 },
        { colStart: 5, colEnd: 7, text: (fullName || '').trim(), style: 4 },
        { colStart: 8, colEnd: 9, text: '', style: 4 },
        {
          colStart: 10,
          colEnd: 11,
          text: hasMember ? formatDateShortRu(act.actDate) || '' : '',
          style: 4,
        },
      ],
    });
    rows.push({
      height: 11,
      cells: [
        { colStart: 5, colEnd: 7, text: '(Фамилия И.О.)', style: 5 },
        { colStart: 8, colEnd: 9, text: '(подпись)', style: 5 },
        { colStart: 10, colEnd: 11, text: '(дата)', style: 5 },
      ],
    });
  };

  for (const slot of vsnSlots) {
    pushBottomSigRow(
      slot.roleTitleSignature,
      slot.member?.fullName,
      Boolean(slot.member)
    );
  }
  for (const extra of extraMembers) {
    pushBottomSigRow(
      formatVsn012ExtraRoleTitle(extra),
      extra.fullName,
      true
    );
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

  const colWidths = [8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8];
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
  <pageMargins left="0.55" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="${fitToOnePage ? '1' : '0'}"/>
</worksheet>`;

  const sheetTitle = `Акт ${actNoClean || 'ВК'}`
    .replace(/[\\/*?:[\]]/g, '_')
    .trim()
    .slice(0, 31) || 'Форма 3.3';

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
    { name: 'xl/styles.xml', data: encoder.encode(FORM33_STYLES_XML) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(worksheetXml) },
  ]);
}

export function exportForm33ToXlsx(
  act: IncomingControlAct,
  facilities: FacilityObject[] = [],
  svokEntries?: SvokRdEntry[],
  options?: { fitToOnePage?: boolean }
): void {
  const bytes = buildForm33XlsxBinary(act, facilities, svokEntries, options);
  const blob = new Blob([bytes.slice()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `${buildActExportBaseName(act)}.xlsx`);
}
