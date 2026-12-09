import {
  IC_FORM_SHORT_LABELS,
  type IncomingControlAct,
} from '../../types/incomingControl';
import { formatDateDDMMYY } from '../../utils/weldingLogic';
import { buildXlsxBinary } from '../../utils/xlsxBuilder';
import { triggerBlobDownload } from '../../utils/excel/commonExcel';
import {
  formatBatchAndBundle,
  formatCombinedNtd,
  getIncomingControlActMissingFields,
  normalizeInspectionMode,
} from './incomingControlHelpers';

const STATUS_RU: Record<string, string> = {
  DRAFT: 'Черновик',
  VERIFIED: 'Проведён',
  LOCKED: 'Закрыт',
};

export function exportIncomingControlJournalToXlsx(acts: IncomingControlAct[]): void {
  const journalHeaders = [
    '№ п/п',
    'Акт ВК №',
    'Дата акта',
    'Осмотр',
    'Форма бланка',
    'Шифр РД',
    'Код ЛРВ',
    'Наименование',
    'Геометрия',
    '№ Паспорта/Сертификата',
    'Дата сертификата / паспорта',
    'Ед. изм.',
    'Количество',
    'Доп. мера',
    'НТД изготовления',
    'Завод-изготовитель',
    'Заводские номера',
    'Партия/пакет',
    'Плавка',
    'Решение комиссии',
    'Статус акта',
    'Сопроводительные документы',
    'Сканов приложено',
  ];

  const journalRows: Array<Array<string | number>> = [];
  let rowIndex = 1;
  for (const act of acts) {
    const supportingSummary = (act.supportingDocs || [])
      .map((d) =>
        [d.title, d.number ? `№ ${d.number}` : '', d.date ? `от ${formatDateDDMMYY(d.date)}` : '']
          .filter(Boolean)
          .join(' ')
      )
      .filter(Boolean)
      .join('; ');

    for (const item of act.items) {
      journalRows.push([
        rowIndex++,
        act.actNumber,
        act.actDate ? formatDateDDMMYY(act.actDate) : '',
        normalizeInspectionMode(act.inspectionType),
        IC_FORM_SHORT_LABELS[act.formType] || act.formType,
        act.rdCode || item.rdCode || '',
        item.lrvCode,
        item.productName,
        item.geometry || '',
        item.certificateNumber || '',
        item.certificateDate ? formatDateDDMMYY(item.certificateDate) : '',
        item.unit,
        Number(item.quantity || 0),
        item.secondaryQtyNote || '',
        formatCombinedNtd(item),
        item.manufacturer || '',
        (item.serialNumbers || []).join(', '),
        formatBatchAndBundle(item),
        item.heatNumber || '',
        item.verdict === 'rejected' ? 'Не соответствует' : 'Соответствует',
        STATUS_RU[act.recordStatus] || act.recordStatus,
        supportingSummary,
        act.documents.length,
      ]);
    }
  }

  const actsSummaryHeaders = [
    'Акт ВК №',
    'Дата акта',
    'Осмотр',
    'Форма бланка',
    'Шифр РД',
    'Поставщик',
    'ТТН / накладная',
    'Министерство',
    'Объединение, трест',
    'СМУ, СУ, ПМК, КТП',
    'Участок',
    'Строительство',
    'Объект',
    'Привязка, км / ПК',
    'Сертификатов',
    'Документов и сканов',
    'Статус',
    'Полнота данных',
    'Оформил',
  ];

  const actsSummaryRows: Array<Array<string | number>> = acts.map((act) => {
    const missing = getIncomingControlActMissingFields(act);
    return [
      act.actNumber,
      act.actDate ? formatDateDDMMYY(act.actDate) : '',
      normalizeInspectionMode(act.inspectionType),
      IC_FORM_SHORT_LABELS[act.formType] || act.formType,
      act.rdCode || act.items[0]?.rdCode || '',
      act.supplierName || '',
      act.contractOrWaybill || '',
      act.orgMinistry || '',
      act.orgTrust || '',
      act.orgSmu || '',
      act.orgSite || '',
      act.constructionProject || '',
      act.constructionObject || act.objectName,
      act.pipelineBinding || '',
      act.items.length,
      act.documents.length + (act.supportingDocs?.length || 0),
      STATUS_RU[act.recordStatus] || act.recordStatus,
      missing.length > 0 ? `Не заполнены: ${missing.join(', ')}` : 'Заполнен',
      act.createdByName || '',
    ];
  });

  const bytes = buildXlsxBinary([
    {
      name: 'Журнал ВК',
      headers: journalHeaders,
      rows: journalRows,
      columnWidths: [
        8, 12, 12, 14, 14, 22, 16, 38, 16, 20, 14, 10, 12, 16, 26, 24, 24, 18, 16, 18, 14, 30, 14,
      ],
    },
    {
      name: 'Реестр актов ВК',
      headers: actsSummaryHeaders,
      rows: actsSummaryRows,
      columnWidths: [12, 12, 14, 14, 22, 24, 22, 24, 24, 24, 20, 26, 28, 22, 12, 16, 14, 28, 22],
    },
  ]);

  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `ZAYCHICK_Vhodnoy_Kontrol_${dateStamp}.xlsx`);
}
