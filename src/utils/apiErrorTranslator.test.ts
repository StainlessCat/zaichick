import { test, assert } from 'vitest';
import {
  formatApiErrorForUser,
  translateRawErrorText,
  translateValidationItem,
} from './apiErrorTranslator';

test('apiErrorTranslator: translates Pydantic UUID and field validation errors to Russian', () => {
  const uuidErr = translateValidationItem({
    type: 'uuid_parsing',
    loc: ['query', 'facility_id'],
    msg: 'Input should be a valid UUID, invalid character: found `o` at 1',
  });
  assert.equal(uuidErr.includes('объект строительства'), true);
  assert.equal(uuidErr.toLowerCase().includes('uuid'), false);
  assert.equal(uuidErr.includes('query.'), false);

  const qtyErr = translateValidationItem({
    type: 'greater_than',
    loc: ['body', 'items', 0, 'quantity'],
    msg: 'Input should be greater than 0',
  });
  assert.equal(qtyErr.includes('количество'), true);
  assert.equal(qtyErr.includes('больше нуля'), true);

  const reqErr = translateValidationItem({
    type: 'missing',
    loc: ['body', 'act_number'],
    msg: 'Field required',
  });
  assert.equal(reqErr.includes('номер акта'), true);
});

test('apiErrorTranslator: hides raw HTML, Pydantic strings, and English network errors', () => {
  const htmlRes = translateRawErrorText('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', 502);
  assert.equal(htmlRes.includes('<html'), false);
  assert.equal(htmlRes.includes('Сервер временно недоступен'), true);

  const fetchErr = formatApiErrorForUser(new Error('Failed to fetch'));
  assert.equal(fetchErr.includes('Failed to fetch'), false);
  assert.equal(fetchErr.includes('Нет связи с сервером'), true);

  const rawUuidMsg = formatApiErrorForUser(
    new Error('query.facility_id: Input should be a valid UUID, invalid length: expected 32')
  );
  assert.equal(rawUuidMsg.toLowerCase().includes('uuid'), false);
  assert.equal(rawUuidMsg.includes('объект строительства'), true);

  const ruMsg = formatApiErrorForUser(new Error('Акт с таким номером уже существует.'));
  assert.equal(ruMsg, 'Акт с таким номером уже существует.');
});
