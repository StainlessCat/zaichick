import { describe, expect, it } from 'vitest';
import { WelderAdmissionSheet, WelderProfile } from '../types/welding';
import {
  buildAdmissionSheetPrintHtml,
  escapeHtml,
  extractBirthYear,
  formatCommaNumber,
  resolveAdmissionSheetNaksCert,
} from './admissionSheetPrintHtml';

const REAL_WELDER: WelderProfile = {
  stamp: 'EXN6',
  fullName: 'Хазратов Нашван Исроил Угли',
  birthDate: '1993-04-12',
  weldingExperience: '18 месяцев',
  qualificationGrade: '6 разряд',
  certNumber: 'ТОР-5АЦ-I-12934',
  certExpiryDate: '2027-01-24',
  allowedMethods: ['РД'],
  crewForeman: 'Фадеев А.И.',
  naksCerts: [
    {
      weldingType: 'РД',
      certNumber: 'ТОР-5АЦ-I-12934',
      expiryDate: '2027-01-24',
    },
  ],
};

const REAL_SHEET: WelderAdmissionSheet = {
  id: 'dl-a11',
  number: 'А-11',
  date: '2026-08-30',
  objectName:
    'МГ «Сахалин-Хабаровск-Владивосток» КС-9 «Дальнереченская» Этап 12.1. Этап 12.2',
  naksCertNumber: 'ТОР-5АЦ-I-12934',
  weldingType: 'РД',
  ntdAndTechCards: 'СТО Газпром 15-1.1-002-2023 изм. 1; ЛГСС-РД-9373',
  kssStamps: 'ДС-13; ДС-14',
  kssMaterialGrade: '2 (М03), К60',
  kssDetailType: 'Т',
  kssSeamType: 'СШ',
  kssWeldLayers: 'К, Зп, О',
  kssDiameterMm: 1020,
  kssWallThicknessMm: 21,
  kssJointType: 'С; ос(бп)',
  kssPosition: 'В1',
  kssEquipment: 'СТИЛАРК EVOTIG 350 P DC',
  kssElectrodes: '(Б) Ligans SG 52 TP, Nittetsu L-60LT',
  kssFillerWire: '-',
  kssShieldingGas: '-',
  kssNotes: '-',
  controlNtd: 'СТО Газпром 15-1.3-004-2023 изм. 1',
  controlResults: [
    {
      kssStamp: 'ДС-13',
      vikResult: 'удовлетворительно, № ДС-13 от 28.08.2026',
      rkResult: 'удовлетворительно, № ДС-13 от 28.08.2026',
      uzkResult: 'удовлетворительно, № ДС-13 от 28.08.2026',
    },
    {
      kssStamp: 'ДС-14',
      vikResult: 'удовлетворительно, № ДС-14 от 28.08.2026',
      rkResult: 'удовлетворительно, № ДС-14 от 28.08.2026',
      uzkResult: 'удовлетворительно, № ДС-14 от 28.08.2026',
    },
  ],
  scopeWeldingType: 'РД',
  scopeElementCombinations: ['Т+Т', 'Т+СДТ', 'СДТ+СДТ', 'Т+ЗРА', 'СДТ+ЗРА'],
  scopeSeamTypes: ['СШ', 'УШ'],
  scopeWeldLayers: ['К', 'П', 'Зп', 'О'],
  scopeSteelGroups: ['1(М01)', '2(М03)', '1(М01)+2(М03)'],
  scopeMaterialsText: 'В соответствии с Реестром ПАО «Газпром» (покрытие Б)',
  scopeElectrodeCoatings: ['Б'],
  scopeMinWallThicknessMm: 10,
  scopeMinDiameterMm: 510,
  scopePositions: ['В1', 'Н1', 'Г', 'П1', 'Н45'],
  scopeJointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (зк)'],
  scopeEquipmentText: 'В соответствии с НД по сварке',
  maxWallThicknessRatio: 2.0,
  requireInnerRootBackweldDn1000: true,
  approverTitle:
    'Заместитель начальника УТС, главный сварщик АО "Ленгазспецстрой"',
  approverName: 'Б.И. Небойков',
  contractorRepTitle: 'Ведущий инженер-технолог ППС-21',
  contractorRepName: 'Фадеев А.И.',
  pilRepTitle: 'Прораб ПИЛ',
  pilRepName: 'Курочкин М.В.',
  customerSkRepTitle: 'Инженер 2 категории УСР ОСКОС ССК «Газпром трансгаз Томск»',
  customerSkRepName: 'Владимиров Е.А.',
};

describe('admissionSheetPrintHtml', () => {
  it('formats helper primitives correctly', () => {
    expect(formatCommaNumber(21, 1)).toBe('21,0');
    expect(formatCommaNumber(1020, 0)).toBe('1020');
    expect(formatCommaNumber(2.5, 1)).toBe('2,5');
    expect(extractBirthYear('1993-04-12')).toBe('1993');
    expect(extractBirthYear('12.04.1993')).toBe('1993');
    expect(escapeHtml('<script>"alert&1"</script>')).toBe(
      '&lt;script&gt;&quot;alert&amp;1&quot;&lt;/script&gt;'
    );
  });

  it('resolves NAKS certificate expiry from matching naksCerts entry', () => {
    const res = resolveAdmissionSheetNaksCert(REAL_WELDER, REAL_SHEET);
    expect(res.certNumber).toBe('ТОР-5АЦ-I-12934');
    expect(res.expiryDate).toBe('2027-01-24');
  });

  it('renders complete 2-page Gazprom Admission Sheet HTML for real EXN6 / А-11 record', () => {
    const html = buildAdmissionSheetPrintHtml(REAL_WELDER, REAL_SHEET);

    // Header & title
    expect(html).toContain('УТВЕРЖДАЮ');
    expect(html).toContain('Б.И. Небойков');
    expect(html).toContain('«30» августа 2026 г.');
    expect(html).toContain('ДОПУСКНОЙ ЛИСТ №');
    expect(html).toContain('А-11');
    expect(html).toContain('30.08.2026');

    // Section 1
    expect(html).toContain('1 Общие сведения о сварщике (операторе)');
    expect(html).toContain('Хазратов Нашван Исроил Угли');
    expect(html).toContain('1993');
    expect(html).toContain('18 месяцев');
    expect(html).toContain('6 разряд');
    expect(html).toContain('EXN6');
    expect(html).toContain('№ ТОР-5АЦ-I-12934');
    expect(html).toContain('до 24.01.2027 г.');

    // Section 2
    expect(html).toContain('2 Данные о сварке (наплавке) КСС');
    expect(html).toContain('2.1 Вид (способ) сварки (наплавки)');
    expect(html).toContain('2.16 Дополнительная информация о КСС');
    expect(html).toContain('ДС-13; ДС-14');
    expect(html).toContain('СТИЛАРК EVOTIG 350 P DC');

    // Section 3 (both KSS columns)
    expect(html).toContain('3 Контроль качества КСС');
    expect(html).toContain('СТО Газпром 15-1.3-004-2023 изм. 1');
    expect(html).toContain('<th>ДС-13</th>');
    expect(html).toContain('<th>ДС-14</th>');
    expect(html).toContain('Визуальный и измерительный');
    expect(html).toContain('Радиографический');
    expect(html).toContain('Ультразвуковой');

    // Page break & Section 4
    expect(html).toContain('page-break');
    expect(html).toContain('4 Область распространения КСС');
    expect(html).toContain('от 10,0 и выше*');
    expect(html).toContain('от 510 и выше');
    expect(html).toContain('Т+Т; Т+СДТ; СДТ+СДТ; Т+ЗРА; СДТ+ЗРА');
    expect(html).toContain('ос (бп)**, ос (сп), дс (зк)***');

    // Footnotes
    expect(html).toContain('допускается разнотолщинность не более 2,0');
    expect(html).toContain('** Подварка выполняется в местах видимых изнутри');
    expect(html).toContain('*** разнотолщинные сварные соединения труб DN 1000 и более');

    // Signatures
    expect(html).toContain('Представитель подрядной организации');
    expect(html).toContain('Фадеев А.И.');
    expect(html).toContain('Представитель службы контроля качества');
    expect(html).toContain('Курочкин М.В.');
    expect(html).toContain('Представитель организации СК заказчика');
    expect(html).toContain('Владимиров Е.А.');
  });

  it('omits *** footnote and marker when requireInnerRootBackweldDn1000 is false', () => {
    const html = buildAdmissionSheetPrintHtml(REAL_WELDER, {
      ...REAL_SHEET,
      requireInnerRootBackweldDn1000: false,
    });
    expect(html).not.toContain('*** разнотолщинные сварные соединения');
    expect(html).not.toContain('дс (зк)***');
    expect(html).toContain('дс (зк)');
  });

  it('strictly escapes HTML/script payloads in user fields', () => {
    const html = buildAdmissionSheetPrintHtml(
      { ...REAL_WELDER, fullName: '<img src=x onerror=alert(1)>' },
      { ...REAL_SHEET, objectName: '<script>evil()</script>', kssNotes: 'a & b' }
    );
    expect(html).not.toContain('<script>evil()</script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('a &amp; b');
  });
});
