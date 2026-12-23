import { triggerBlobDownload } from '../../../utils/excel/commonExcel';
import {
  buildZipStore,
  columnIndexToLetters,
  escapeXml,
} from '../../../utils/xlsxBuilder';
import { sanitizeExportFileNamePart } from '../../incomingControl/print/printFormatters';
import type { AosrDraft } from '../aosrTypes';
import { formatAosrDateParts, formatAosrWorkPoint1Text } from '../aosrBuilder';

const AOSR_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="10"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="10"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><i/><sz val="7.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
    <font><sz val="8.5"/><name val="Times New Roman"/><color rgb="FF000000"/></font>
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
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="bottom" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="bottom" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

interface RowDef {
  cells: Array<{ col: number; text: string; style: number }>;
  merges?: Array<[number, number]>;
  heightPt: number;
}

export function buildAosrXlsxBinary(draft: AosrDraft): Uint8Array {
  const actDate = formatAosrDateParts(draft.actDate);
  const startDate = formatAosrDateParts(draft.startDate);
  const endDate = formatAosrDateParts(draft.endDate);

  const rowDefs: RowDef[] = [];

  const pushFull = (text: string, style: number, heightPt?: number) => {
    const estLines = Math.max(1, Math.ceil((text.length || 1) / 92));
    rowDefs.push({
      cells: [
        { col: 0, text, style },
        { col: 1, text: '', style },
        { col: 2, text: '', style },
        { col: 3, text: '', style },
      ],
      merges: [[0, 3]],
      heightPt: heightPt ?? estLines * 14 + 4,
    });
  };

  const pushField = (label: string, values: string[], caption?: string) => {
    if (label) pushFull(label, 2);
    const list = values.length > 0 ? values : [''];
    for (const val of list) {
      pushFull(val, 4);
    }
    if (caption) pushFull(`(${caption})`, 5, 13);
  };

  pushFull(
    'Приложение № 3 к составу исполнительной документации, утверждённому приказом Минстроя России от 16.05.2023 № 344/пр',
    3,
    26
  );

  const objectLines = [draft.objectTitle, draft.subObjectTitle, draft.objectAddress].filter(
    (s) => Boolean(s && s.trim())
  );
  pushField(
    'Объект капитального строительства',
    objectLines,
    'наименование объекта капитального строительства в соответствии с проектной документацией, адрес'
  );
  pushField(
    'Застройщик, технический заказчик, лицо, ответственное за эксплуатацию здания, сооружения, или региональный оператор',
    [draft.customerOrgText],
    'наименование, ОГРН, ИНН, адрес, телефон, СРО'
  );
  pushField(
    'Лицо, осуществляющее строительство, реконструкцию, капитальный ремонт',
    [draft.contractorOrgText],
    'наименование, ОГРН, ИНН, адрес, телефон, СРО'
  );
  pushField(
    'Лицо, осуществляющее подготовку проектной документации',
    [draft.designerOrgText],
    'наименование, ОГРН, ИНН, адрес, телефон, СРО'
  );

  pushFull('АКТ', 1, 20);
  pushFull('освидетельствования скрытых работ', 1, 18);

  rowDefs.push({
    cells: [
      { col: 0, text: `№ ${draft.actNumber || ''}`, style: 4 },
      { col: 1, text: '', style: 4 },
      { col: 2, text: actDate.fullRu || '«___» ____________ 20__ г.', style: 4 },
      { col: 3, text: '', style: 4 },
    ],
    merges: [
      [0, 1],
      [2, 3],
    ],
    heightPt: 18,
  });

  pushField(
    'Представитель застройщика, технического заказчика по вопросам строительного контроля',
    [draft.customerSkRep.details],
    'должность, ФИО, № НРС, приказ, реквизиты организации'
  );
  pushField(
    'Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт',
    [draft.contractorRep.details],
    'должность, ФИО, приказ/доверенность'
  );
  pushField(
    'Представитель лица, осуществляющего строительство, по вопросам строительного контроля',
    [draft.contractorSkRep.details],
    'должность, ФИО, № НРС, приказ'
  );
  pushField(
    'Представитель лица, осуществляющего подготовку проектной документации',
    [draft.designerRep.details],
    'должность, ФИО, приказ, реквизиты организации'
  );
  if (draft.workMode === 'subcontractor') {
    pushField(
      'Представитель лица, выполнившего работы, подлежащие освидетельствованию',
      [draft.subcontractorRep.details],
      'должность, ФИО, приказ, реквизиты организации'
    );
  }
  const otherDetails = draft.otherReps.map((r) => r.details.trim()).filter(Boolean);
  if (otherDetails.length > 0) {
    pushField(
      'а также иные представители лиц, участвующих в освидетельствовании',
      otherDetails,
      'должность, организация, ФИО, приказ'
    );
  }

  pushField('произвели осмотр работ, выполненных', [draft.executorOrgName]);
  pushFull('и составили настоящий акт о нижеследующем:', 2, 16);

  pushField(
    '1. К освидетельствованию предъявлены следующие работы:',
    [formatAosrWorkPoint1Text(draft)],
    'наименование скрытых работ'
  );

  const rdPoint2 = [
    draft.rdDocText,
    draft.rdSheets?.trim() ? `л. ${draft.rdSheets.trim()}` : '',
    draft.gipName?.trim() ? `ГИП ${draft.gipName.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  pushField('2. Работы выполнены по проектной документации', [rdPoint2]);

  const materialsWithRegistry = [
    ...draft.materialsLines.filter((l) => l.trim()),
    ...(draft.registry1Title.trim() ? [draft.registry1Title.trim()] : []),
  ];
  pushField('3. При выполнении работ применены', materialsWithRegistry);

  pushField(
    '4. Предъявлены документы, подтверждающие соответствие работ предъявляемым к ним требованиям',
    [draft.registry2Title]
  );

  pushFull(
    `5. Даты: начала работ ${startDate.fullRu || '«___» ________ 20__ г.'}; окончания работ ${endDate.fullRu || '«___» ________ 20__ г.'}`,
    4,
    18
  );
  pushField('6. Работы выполнены в соответствии с', [draft.complianceText]);
  pushField('7. Разрешается производство последующих работ', [draft.nextWorksText]);
  pushField(
    'Дополнительные сведения',
    draft.additionalLetters.filter((l) => l.trim()).length > 0
      ? draft.additionalLetters.filter((l) => l.trim())
      : ['н/п']
  );
  pushFull(
    `Акт составлен в ${draft.copiesCount || 3} экземплярах (в случае заполнения акта на бумажном носителе).`,
    2,
    18
  );
  pushField('Приложения', draft.attachmentsLines.filter((l) => l.trim()));

  const sigs: Array<{ role: string; name: string }> = [
    { role: 'Представитель застройщика (СК)', name: draft.customerSkRep.shortName },
    { role: 'Представитель лица, осуществляющего строительство', name: draft.contractorRep.shortName },
    { role: 'Представитель лица, осуществляющего строительство (СК)', name: draft.contractorSkRep.shortName },
    { role: 'Представитель лица, осуществляющего подготовку ПД', name: draft.designerRep.shortName },
  ];
  if (draft.workMode === 'subcontractor') {
    sigs.push({ role: 'Представитель лица, выполнившего работы', name: draft.subcontractorRep.shortName });
  }
  for (const o of draft.otherReps) {
    if (o.details.trim() || o.shortName.trim()) {
      sigs.push({ role: 'Представители иных лиц', name: o.shortName });
    }
  }
  for (const s of sigs) {
    pushFull(s.role, 2, 16);
    rowDefs.push({
      cells: [
        { col: 0, text: s.name || '', style: 4 },
        { col: 1, text: '', style: 4 },
        { col: 2, text: '', style: 4 },
        { col: 3, text: '', style: 4 },
      ],
      merges: [
        [0, 1],
        [2, 3],
      ],
      heightPt: 18,
    });
  }

  const mergeRefs: string[] = [];
  const rowsXml = rowDefs
    .map((rd, idx) => {
      const rNum = idx + 1;
      if (rd.merges) {
        for (const [c1, c2] of rd.merges) {
          mergeRefs.push(
            `<mergeCell ref="${columnIndexToLetters(c1)}${rNum}:${columnIndexToLetters(c2)}${rNum}"/>`
          );
        }
      }
      const cellsXml = rd.cells
        .map((c) => {
          const ref = `${columnIndexToLetters(c.col)}${rNum}`;
          return `<c r="${ref}" t="inlineStr" s="${c.style}"><is><t xml:space="preserve">${escapeXml(c.text)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}" ht="${rd.heightPt}" customHeight="1">${cellsXml}</row>`;
    })
    .join('');

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>
    <col min="1" max="1" width="26" customWidth="1"/>
    <col min="2" max="2" width="26" customWidth="1"/>
    <col min="3" max="3" width="22" customWidth="1"/>
    <col min="4" max="4" width="22" customWidth="1"/>
  </cols>
  <sheetData>${rowsXml}</sheetData>
  ${mergeRefs.length > 0 ? `<mergeCells count="${mergeRefs.length}">${mergeRefs.join('')}</mergeCells>` : ''}
  <pageMargins left="0.79" right="0.39" top="0.47" bottom="0.47" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="АОСР" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const enc = new TextEncoder();
  return buildZipStore([
    { name: '[Content_Types].xml', data: enc.encode(contentTypesXml) },
    { name: '_rels/.rels', data: enc.encode(relsXml) },
    { name: 'xl/workbook.xml', data: enc.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: enc.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: enc.encode(AOSR_STYLES_XML) },
    { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheetXml) },
  ]);
}

export function downloadAosrXlsx(draft: AosrDraft): void {
  const bytes = buildAosrXlsxBinary(draft);
  const dStr = formatAosrDateParts(draft.actDate).dotted;
  const numPart = sanitizeExportFileNamePart(draft.actNumber || 'б_н');
  const filename = `АОСР № ${numPart}${dStr ? `, ${dStr}` : ''}.xlsx`;
  const blob = new Blob([bytes as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, filename);
}
