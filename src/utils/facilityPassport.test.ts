import { describe, expect, it } from 'vitest';
import type { FacilityObject } from '../types/welding';
import {
  formatOrganizationRequisitesText,
  formatRuPhoneNumber,
  hasOrganizationRequisitesData,
  joinObjectAndSubobject,
  joinProjectAndObjectTitle,
  normalizeFacilityOrganizations,
  resolveFacilityDocumentNaming,
} from './facilityPassport';
import { canEditFacilityPassport } from './rbac';

function makeFacility(overrides?: Partial<FacilityObject>): FacilityObject {
  return {
    id: 'fac-1',
    name: 'КС-9 Дальнереченская',
    shortName: 'КС-9',
    projectName: 'Магистральный газопровод «Сахалин – Хабаровск – Владивосток»',
    objectFullName:
      'Этап 12.1. КС-9 «Дальнереченская». Два технологических модуля мощностью ГПА 16 МВт каждый',
    subObjectName: 'Общеплощадочные инженерные сети',
    region: 'Приморский край',
    latitude: 45.93,
    longitude: 133.75,
    rdCodes: [
      {
        code: '0092-ТХ-01',
        title: 'Внутриплощадочные сети технологического газа',
        actualRevision: 'Изм. 1',
        subObjectName: 'Внутриплощадочные сети технологического газа',
        contours: ['К-1'],
      },
      {
        code: '0092-КЖ-02',
        title: 'Фундаменты под оборудование',
        actualRevision: '0',
        subObjectName: '',
        contours: [],
      },
    ],
    organizations: normalizeFacilityOrganizations({
      customer: {
        fullName: 'ООО «Газпром трансгаз Томск»',
        shortName: 'ООО «ГТТ»',
        inn: '7017005289',
      },
      contractor: {
        fullName: 'АО «СтройТрансНефтеГаз»',
        shortName: '',
        inn: '7701234567',
      },
      designer: {
        fullName: 'АО «Гипрогазцентр»',
        shortName: 'АО «ГГЦ»',
      },
      customerSk: {
        fullName: 'ООО «Газпром газнадзор»',
        shortName: 'ООО «ГГН»',
      },
    }),
    ...overrides,
  };
}

describe('Утилиты паспорта объекта и участников строительства', () => {
  it('объединяет объект и подобъект, проект и объект без дублирования знаков препинания и текста', () => {
    expect(
      joinObjectAndSubobject(
        'Этап 12.1. КС-9 «Дальнереченская»',
        'Внутриплощадочные сети технологического газа'
      )
    ).toBe(
      'Этап 12.1. КС-9 «Дальнереченская». Внутриплощадочные сети технологического газа'
    );

    expect(
      joinObjectAndSubobject(
        'Этап 12.1. КС-9 «Дальнереченская».',
        'Внутриплощадочные сети'
      )
    ).toBe('Этап 12.1. КС-9 «Дальнереченская». Внутриплощадочные сети');

    expect(
      joinObjectAndSubobject(
        'Этап 12.1. Внутриплощадочные сети технологического газа',
        'внутриплощадочные сети технологического газа'
      )
    ).toBe('Этап 12.1. Внутриплощадочные сети технологического газа');

    expect(joinObjectAndSubobject('', 'Подобъект А', 'Резерв')).toBe(
      'Резерв. Подобъект А'
    );

    expect(
      joinProjectAndObjectTitle(
        'Магистральный газопровод «Сахалин – Хабаровск – Владивосток»',
        'Этап 12.1. КС-9'
      )
    ).toBe(
      'Магистральный газопровод «Сахалин – Хабаровск – Владивосток», Этап 12.1. КС-9'
    );
  });

  it('реализует сценарий 2: подобъект из СВОК по шифру РД переопределяет подобъект объекта', () => {
    const facility = makeFacility();

    // Шифр РД с собственным подобъектом
    const byRd = resolveFacilityDocumentNaming(facility, ' 0092-тх-01 ');
    expect(byRd.subObjectSource).toBe('rd');
    expect(byRd.subObjectName).toBe('Внутриплощадочные сети технологического газа');
    expect(byRd.objectWithSubobject).toBe(
      'Этап 12.1. КС-9 «Дальнереченская». Два технологических модуля мощностью ГПА 16 МВт каждый. Внутриплощадочные сети технологического газа'
    );
    expect(byRd.fullProjectObjectTitle).toContain(facility.projectName!);
    expect(byRd.fullProjectObjectTitle).toContain(byRd.objectWithSubobject);

    // Шифр РД без собственного подобъекта -> берётся общий подобъект объекта
    const byFacilityFallback = resolveFacilityDocumentNaming(facility, '0092-КЖ-02');
    expect(byFacilityFallback.subObjectSource).toBe('facility');
    expect(byFacilityFallback.subObjectName).toBe('Общеплощадочные инженерные сети');
    expect(byFacilityFallback.objectWithSubobject).toContain('Общеплощадочные инженерные сети');

    // Без шифра РД и при отсутствии подобъектов -> фоллбэк на name/fullName
    const minimal = resolveFacilityDocumentNaming(
      makeFacility({
        projectName: '',
        objectFullName: '',
        subObjectName: '',
        fullName: 'Полное наименование вручную',
        rdCodes: [],
      })
    );
    expect(minimal.subObjectSource).toBe('none');
    expect(minimal.objectWithSubobject).toBe('Полное наименование вручную');
  });

  it('разрешает краткие и полные наименования всех 4 участников включая СК заказчика', () => {
    const resolved = resolveFacilityDocumentNaming(makeFacility());
    expect(resolved.customerName).toBe('ООО «ГТТ»');
    expect(resolved.contractorName).toBe('АО «СтройТрансНефтеГаз»');
    expect(resolved.designerName).toBe('АО «ГГЦ»');
    expect(resolved.customerSkName).toBe('ООО «ГГН»');

    const normalized = normalizeFacilityOrganizations({
      customerSk: { fullName: '  ООО «СК»  ', inn: ' 7700112233 ' },
    });
    expect(normalized.customerSk.fullName).toBe('ООО «СК»');
    expect(normalized.customerSk.inn).toBe('7700112233');
    expect(hasOrganizationRequisitesData(normalized.customerSk)).toBe(true);
    expect(hasOrganizationRequisitesData(normalized.designer)).toBe(false);

    const cardText = formatOrganizationRequisitesText('СК заказчика', normalized.customerSk);
    expect(cardText).toContain('СК заказчика');
    expect(cardText).toContain('ИНН 7700112233');
  });

  it('разрешает редактирование паспорта объекта исключительно суперадминистратору', () => {
    expect(
      canEditFacilityPassport({
        login: 'sa',
        systemRole: 'SUPERADMIN',
        departmentCode: 'ALL',
        isActive: true,
      })
    ).toBe(true);

    expect(
      canEditFacilityPassport({
        login: 'sa_inactive',
        systemRole: 'SUPERADMIN',
        departmentCode: 'ALL',
        isActive: false,
      })
    ).toBe(false);

    expect(
      canEditFacilityPassport({
        login: 'pto_admin',
        systemRole: 'DEPT_ADMIN',
        departmentCode: 'PTO',
        isActive: true,
      })
    ).toBe(false);

    expect(
      canEditFacilityPassport({
        login: 'pto_op',
        systemRole: 'OPERATOR',
        departmentCode: 'PTO',
        isActive: true,
      })
    ).toBe(false);

    expect(
      canEditFacilityPassport({
        login: 'viewer',
        systemRole: 'VIEWER',
        departmentCode: 'SK',
        isActive: true,
      })
    ).toBe(false);

    expect(canEditFacilityPassport(null)).toBe(false);
  });

  it('форматирует российский номер телефона в +7(XXX)XXX-XX-XX и хранит ИНН СРО', () => {
    expect(formatRuPhoneNumber('8129967889')).toBe('+7(812)996-78-89');
    expect(formatRuPhoneNumber('88129967889')).toBe('+7(812)996-78-89');
    expect(formatRuPhoneNumber('+7 812 996 78 89')).toBe('+7(812)996-78-89');
    expect(formatRuPhoneNumber('')).toBe('');

    const orgs = normalizeFacilityOrganizations({
      contractor: {
        sroName: 'Ассоциация СРО «Строитель»',
        sroInn: '7712345678',
      },
    });
    expect(orgs.contractor.sroInn).toBe('7712345678');
    const text = formatOrganizationRequisitesText('Подрядчик', orgs.contractor);
    expect(text).toContain('СРО: Ассоциация СРО «Строитель», ИНН 7712345678');
  });
});
