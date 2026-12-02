import {
  IC_FORM_SHORT_LABELS,
  type IncomingControlAct,
} from '../../types/incomingControl';
import { formatDateDDMMYY } from '../../utils/weldingLogic';
import { buildXlsxBinary } from '../../utils/xlsxBuilder';
import { triggerBlobDownload } from '../../utils/excel/commonExcel';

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
    'Форма бланка',
    'Объект строительства',
    'Шифр РД',
    'Код ЛРВ',
    'Наименование продукции по сертификату',
    'Количество',
    'Ед. изм.',
    'Доп. мера',
    '№ сертификата / паспорта',
    'Дата сертификата',
    'НТД изготовления',
    'Завод-изготовитель',
    'Плавка',
    'Партия / пакет',
    'Заводские номера',
    'Решение комиссии',
    'Поставщик',
    'ТТН / договор',
    'Статус акта',
    'Файлов приложено',
  ];

  const journalRows: Array<Array<string | number>> = [];
  let rowIndex = 1;
  for (const act of acts) {
    for (const item of act.items) {
      journalRows.push([
        rowIndex++,
        act.actNumber,
        act.actDate ? formatDateDDMMYY(act.actDate) : '',
        IC_FORM_SHORT_LABELS[act.formType] || act.formType,
        act.objectName,
        item.rdCode || '',
        item.lrvCode,
        item.productName,
        Number(item.quantity || 0),
        item.unit,
        item.secondaryQtyNote || '',
        item.certificateNumber || '',
        item.certificateDate ? formatDateDDMMYY(item.certificateDate) : '',
        item.manufacturingNtd || '',
        item.manufacturer || '',
        item.heatNumber || '',
        item.batchNumber || '',
        (item.serialNumbers || []).join(', '),
        item.verdict === 'rejected' ? 'Не соответствует' : 'Соответствует',
        act.supplierName || '',
        act.contractOrWaybill || '',
        STATUS_RU[act.recordStatus] || act.recordStatus,
        act.documents.length,
      ]);
    }
  }

  const actsSummaryHeaders = [
    'Акт ВК №',
    'Дата акта',
    'Форма бланка',
    'Объект строительства',
    'Вид контроля',
    'Поставщик',
    'ТТН / договор',
    'Коды ОТК',
    'Позиций',
    'Приложений',
    'Статус',
    'Оформил',
  ];

  const actsSummaryRows: Array<Array<string | number>> = acts.map((act) => [
    act.actNumber,
    act.actDate ? formatDateDDMMYY(act.actDate) : '',
    IC_FORM_SHORT_LABELS[act.formType] || act.formType,
    act.objectName,
    act.inspectionType,
    act.supplierName || '',
    act.contractOrWaybill || '',
    act.otkCodes || '',
    act.items.length,
    act.documents.length,
    STATUS_RU[act.recordStatus] || act.recordStatus,
    act.createdByName || '',
  ]);

  const bytes = buildXlsxBinary([
    {
      name: 'Журнал ВК',
      headers: journalHeaders,
      rows: journalRows,
      columnWidths: [
        8, 14, 12, 14, 28, 24, 16, 40, 12, 10, 18, 20, 14, 22, 22, 14, 16, 26, 18, 22, 22, 14, 14,
      ],
    },
    {
      name: 'Реестр актов ВК',
      headers: actsSummaryHeaders,
      rows: actsSummaryRows,
      columnWidths: [14, 12, 14, 28, 28, 24, 22, 24, 10, 12, 14, 22],
    },
  ]);

  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `ZAYCHICK_Vhodnoy_Kontrol_${dateStamp}.xlsx`);
}
