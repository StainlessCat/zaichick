/**
 * ZAYCHICK — Перевод технических ошибок HTTP/FastAPI/Pydantic в понятные
 * пользовательские сообщения на русском языке.
 */

const FIELD_LABELS: Record<string, string> = {
  facility_id: 'объект строительства',
  object_name: 'наименование объекта',
  act_id: 'акт входного контроля',
  act_number: 'номер акта',
  act_date: 'дата акта',
  form_type: 'форма акта',
  inspection_type: 'вид контроля',
  rd_code: 'шифр РД',
  lrv_item_id: 'позиция ЛРВ',
  lrv_code: 'код ЛРВ',
  product_name: 'наименование изделия',
  geometry: 'геометрия / типоразмер',
  quantity: 'количество',
  unit: 'единица измерения',
  certificate_number: 'номер сертификата',
  certificate_date: 'дата сертификата',
  manufacturing_ntd: 'НТД изготовления',
  manufacturer: 'завод-изготовитель',
  heat_number: 'номер плавки',
  batch_number: 'номер партии',
  bundle_number: 'номер пакета',
  serial_numbers: 'заводские номера',
  verdict: 'решение по качеству',
  rejection_reason: 'причина браковки',
  items: 'позиции сертификатов',
  document_ids: 'прикреплённые документы',
  supporting_docs: 'сопроводительная документация',
  commission_members: 'состав комиссии',
  doc_type: 'тип документа',
  doc_number: 'номер документа',
  doc_date: 'дата документа',
  issuer: 'организация',
  title: 'наименование',
  scope: 'область хранения',
  file: 'файл документа',
  organization: 'организация',
  position: 'должность',
  full_name: 'ФИО',
  role_label: 'роль в комиссии',
  org_ministry: 'министерство',
  org_trust: 'объединение, трест',
  org_smu: 'СМУ / СУ / ПМК',
  org_site: 'участок',
  construction_project: 'строительство',
  construction_object: 'объект',
  pipeline_binding: 'привязка, км / ПК',
  version: 'версия записи',
  record_status: 'статус записи',
  reason: 'причина',
  code: 'шифр РД',
  actual_revision: 'актуальная ревизия',
};

const LOCATION_NOISE = new Set(['query', 'body', 'path', 'header', 'cookie']);

function extractFieldLabel(loc: unknown): string | null {
  if (!Array.isArray(loc)) return null;
  for (let i = loc.length - 1; i >= 0; i -= 1) {
    const seg = String(loc[i] ?? '').trim();
    if (!seg || /^\d+$/.test(seg) || LOCATION_NOISE.has(seg)) continue;
    if (FIELD_LABELS[seg]) return FIELD_LABELS[seg];
    if (FIELD_LABELS[seg.toLowerCase()]) return FIELD_LABELS[seg.toLowerCase()];
  }
  return null;
}

function hasCyrillic(text: string): boolean {
  return /[а-яёА-ЯЁ]/.test(text);
}

function looksTechnicalOrHtml(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('<!doctype') ||
    lower.includes('<html') ||
    lower.includes('input should be') ||
    lower.includes('field required') ||
    lower.includes('string should have') ||
    lower.includes('value is not a valid') ||
    lower.includes('valid uuid') ||
    lower.includes('query.') ||
    lower.includes('body.') ||
    lower.includes('path.') ||
    lower.includes('traceback') ||
    lower.includes('sqlalchemy') ||
    lower.includes('pydantic') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('unexpected token') ||
    lower.includes('json.parse') ||
    lower.includes('bad gateway') ||
    lower.includes('gateway time-out') ||
    lower.includes('internal server error')
  );
}

export function translateValidationItem(item: unknown): string {
  if (!item || typeof item !== 'object') {
    const raw = String(item ?? '').trim();
    return raw && hasCyrillic(raw) && !looksTechnicalOrHtml(raw)
      ? raw
      : 'Некорректные данные в запросе.';
  }

  const rec = item as Record<string, unknown>;
  const rawMsg = String(rec.msg || '').trim();
  const rawType = String(rec.type || '').toLowerCase();
  const rawLoc = rec.loc;
  const locArray = Array.isArray(rawLoc) ? rawLoc.map(String) : [];
  const lastNamedKey = [...locArray]
    .reverse()
    .find((s) => s && !/^\d+$/.test(s) && !LOCATION_NOISE.has(s));
  const fieldLabel = extractFieldLabel(rawLoc);
  const lowerMsg = rawMsg.toLowerCase();

  // ValueError с готовым русским текстом из @field_validator
  if (rawMsg) {
    const stripped = rawMsg.replace(/^value error,\s*/i, '').trim();
    if (hasCyrillic(stripped) && !looksTechnicalOrHtml(stripped)) {
      return stripped;
    }
  }

  if (rawType.includes('uuid') || lowerMsg.includes('valid uuid')) {
    if (lastNamedKey === 'facility_id') {
      return 'Не удалось определить выбранный объект строительства. Выберите объект в верхнем меню повторно или обновите страницу.';
    }
    if (lastNamedKey === 'lrv_item_id') {
      return 'Неверный идентификатор позиции ЛРВ. Выберите позицию из каталога заново.';
    }
    return fieldLabel
      ? `Некорректный идентификатор в поле «${fieldLabel}». Обновите страницу и повторите попытку.`
      : 'Передан некорректный идентификатор записи. Обновите страницу и повторите попытку.';
  }

  if (
    rawType === 'missing' ||
    lowerMsg.includes('field required') ||
    rawType === 'string_too_short' ||
    lowerMsg.includes('at least 1 character')
  ) {
    return fieldLabel
      ? `Заполните обязательное поле «${fieldLabel}».`
      : 'Заполните все обязательные поля.';
  }

  if (rawType === 'too_short' || lowerMsg.includes('at least 1 item')) {
    return fieldLabel
      ? `Добавьте хотя бы одну строку в раздел «${fieldLabel}».`
      : 'Добавьте хотя бы одну позицию перед сохранением.';
  }

  if (
    rawType.includes('date') ||
    lowerMsg.includes('valid date') ||
    lowerMsg.includes('datestring')
  ) {
    return fieldLabel
      ? `Укажите корректную дату в поле «${fieldLabel}».`
      : 'Указана некорректная дата.';
  }

  if (rawType === 'greater_than' || lowerMsg.includes('greater than')) {
    return fieldLabel
      ? `Значение поля «${fieldLabel}» должно быть больше нуля.`
      : 'Числовое значение должно быть больше нуля.';
  }

  if (
    rawType.includes('int_') ||
    rawType.includes('float_') ||
    rawType.includes('decimal') ||
    lowerMsg.includes('valid number') ||
    lowerMsg.includes('valid integer')
  ) {
    return fieldLabel
      ? `Укажите корректное число в поле «${fieldLabel}».`
      : 'Указано некорректное числовое значение.';
  }

  if (rawType === 'enum' || rawType === 'literal_error' || lowerMsg.includes('input should be')) {
    return fieldLabel
      ? `Выбрано недопустимое значение для поля «${fieldLabel}».`
      : 'Выбрано недопустимое значение параметра.';
  }

  if (rawType.includes('json')) {
    return 'Сервер не смог распознать переданные данные. Повторите попытку.';
  }

  return fieldLabel
    ? `Проверьте правильность заполнения поля «${fieldLabel}».`
    : 'Проверьте правильность заполнения формы и повторите попытку.';
}

export function translateHttpStatusMessage(status?: number): string {
  switch (status) {
    case 400:
      return 'Некорректный запрос. Проверьте введённые данные.';
    case 401:
      return 'Требуется вход в систему. Авторизуйтесь и повторите попытку.';
    case 403:
      return 'Недостаточно прав для выполнения этого действия.';
    case 404:
      return 'Запрошенные данные не найдены. Возможно, запись была удалена.';
    case 409:
      return 'Конфликт данных: запись уже существует или была изменена другим пользователем. Обновите страницу.';
    case 413:
      return 'Размер загружаемого файла превышает допустимый предел.';
    case 422:
      return 'Проверьте правильность заполнения полей формы.';
    case 429:
      return 'Слишком много запросов подряд. Подождите несколько секунд и повторите.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'Сервер временно недоступен. Повторите попытку чуть позже.';
    default:
      return 'Не удалось выполнить операцию на сервере.';
  }
}

export function translateRawErrorText(
  rawText: string,
  status?: number,
  fallback?: string
): string {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return status ? translateHttpStatusMessage(status) : fallback || 'Произошла ошибка.';
  }

  const lower = cleaned.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('econnrefused') ||
    lower.includes('err_connection')
  ) {
    return 'Нет связи с сервером. Проверьте подключение или работу службы сервера.';
  }

  if (lower.includes('aborterror') || lower.includes('timed out') || lower.includes('timeout')) {
    return 'Превышено время ожидания ответа от сервера. Повторите попытку.';
  }

  if (lower.includes('<!doctype') || lower.includes('<html') || lower.includes('bad gateway')) {
    return 'Сервер временно недоступен. Повторите попытку чуть позже.';
  }

  if (/^ошибка сервера http \d+$/i.test(cleaned)) {
    return status ? translateHttpStatusMessage(status) : cleaned;
  }

  // Если текст уже на русском и не содержит технических Pydantic/SQL-фрагментов — показываем как есть
  if (hasCyrillic(cleaned) && !looksTechnicalOrHtml(cleaned)) {
    return cleaned;
  }

  // Пробуем интерпретировать как JSON или англоязычный Pydantic-текст
  if (
    lower.includes('valid uuid') ||
    lower.includes('query.facility_id') ||
    lower.includes('facility_id:')
  ) {
    return 'Не удалось определить выбранный объект строительства. Выберите объект повторно или обновите страницу.';
  }

  if (looksTechnicalOrHtml(cleaned)) {
    return status
      ? translateHttpStatusMessage(status)
      : fallback || 'Проверьте введённые данные и повторите попытку.';
  }

  if (status) {
    return translateHttpStatusMessage(status);
  }

  return fallback || 'Не удалось выполнить операцию. Повторите попытку.';
}

export function formatApiErrorForUser(
  err: unknown,
  fallback = 'Не удалось выполнить операцию.'
): string {
  if (!err) return fallback;

  if (typeof err === 'object' && err !== null) {
    const rec = err as Record<string, unknown>;
    const status = typeof rec.status === 'number' ? rec.status : undefined;
    const detail = rec.detail;

    if (Array.isArray(detail) && detail.length > 0) {
      const translated = Array.from(new Set(detail.map(translateValidationItem)));
      return translated.join(' ');
    }

    if (typeof rec.message === 'string') {
      return translateRawErrorText(rec.message, status, fallback);
    }
  }

  if (typeof err === 'string') {
    return translateRawErrorText(err, undefined, fallback);
  }

  return fallback;
}
