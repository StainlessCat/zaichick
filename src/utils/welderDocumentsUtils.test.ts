import { describe, expect, it } from 'vitest';
import { WelderProfile } from '../types/welding';
import {
  formatFileSizeBytes,
  getWelderDocumentsForAdmissionSheet,
  getWelderDocumentsForNaksCert,
  isWelderPersistedUuid,
  MAX_SCAN_FILE_SIZE_BYTES,
  validateScanFileClient,
} from './welderDocumentsUtils';

const SAMPLE_WELDER: WelderProfile = {
  id: '11111111-2222-3333-4444-555555555555',
  stamp: 'EXN6',
  fullName: 'Хазратов Нашван Исроил Угли',
  certNumber: 'ТОР-5АЦ-I-12934',
  allowedMethods: ['РД'],
  crewForeman: 'Фадеев А.И.',
  documents: [
    {
      id: 'doc-1',
      welderId: '11111111-2222-3333-4444-555555555555',
      docType: 'NAKS_CERT',
      documentRef: 'ТОР-5АЦ-I-12934',
      originalFilename: 'naks_12934.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 512_000,
      sha256Hash: 'abc',
    },
    {
      id: 'doc-2',
      welderId: '11111111-2222-3333-4444-555555555555',
      docType: 'ADMISSION_SHEET',
      documentRef: 'А-11',
      originalFilename: 'dl_a11.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1_250_000,
      sha256Hash: 'def',
    },
  ],
};

describe('welderDocumentsUtils', () => {
  it('validates allowed scan formats and rejects unsupported or oversized files', () => {
    expect(
      validateScanFileClient({
        name: 'cert.pdf',
        size: 1024 * 500,
        type: 'application/pdf',
      })
    ).toBeNull();
    expect(
      validateScanFileClient({
        name: 'scan.JPG',
        size: 1024 * 200,
        type: 'image/jpeg',
      })
    ).toBeNull();

    // Reject SVG / HTML / empty / >15MB
    expect(
      validateScanFileClient({
        name: 'xss.svg',
        size: 200,
        type: 'image/svg+xml',
      })
    ).toContain('PDF');
    expect(
      validateScanFileClient({
        name: 'page.html',
        size: 200,
        type: 'text/html',
      })
    ).toContain('PDF');
    expect(
      validateScanFileClient({
        name: 'empty.pdf',
        size: 0,
        type: 'application/pdf',
      })
    ).toContain('пуст');
    expect(
      validateScanFileClient({
        name: 'huge.pdf',
        size: MAX_SCAN_FILE_SIZE_BYTES + 1,
        type: 'application/pdf',
      })
    ).toContain('15 МБ');
  });

  it('matches attached scans to specific NAKS certificates and admission sheets', () => {
    const naksDocs = getWelderDocumentsForNaksCert(
      SAMPLE_WELDER,
      ' тор-5ац-i-12934 '
    );
    expect(naksDocs).toHaveLength(1);
    expect(naksDocs[0].id).toBe('doc-1');

    const sheetDocs = getWelderDocumentsForAdmissionSheet(SAMPLE_WELDER, {
      id: 'dl-1',
      number: 'А-11',
    });
    expect(sheetDocs).toHaveLength(1);
    expect(sheetDocs[0].id).toBe('doc-2');
  });

  it('formats sizes and detects persisted UUIDs', () => {
    expect(formatFileSizeBytes(840)).toBe('840 Б');
    expect(formatFileSizeBytes(2048)).toBe('2,0 КБ');
    expect(formatFileSizeBytes(1_572_864)).toBe('1,50 МБ');
    expect(isWelderPersistedUuid('11111111-2222-3333-4444-555555555555')).toBe(
      true
    );
    expect(isWelderPersistedUuid('w-1700000000')).toBe(false);
  });
});
