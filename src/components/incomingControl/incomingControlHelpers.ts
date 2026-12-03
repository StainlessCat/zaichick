import type {
  IncomingControlActItem,
  IncomingControlInspectionMode,
} from '../../types/incomingControl';
import type { LRVItem } from '../../types/welding';

/** Format geometry string from LRV item dimensions (e.g. Ø219×18 or Ø219×18 / Ø159×12). */
export function formatLrvGeometry(
  lrv: Partial<
    Pick<
      LRVItem,
      'diameterMm' | 'wallThickness' | 'diameterMm2' | 'wallThickness2' | 'dn1' | 'dn2'
    >
  >
): string {
  const parts: string[] = [];
  if (lrv.diameterMm && lrv.diameterMm > 0) {
    parts.push(
      lrv.wallThickness && lrv.wallThickness > 0
        ? `Ø${lrv.diameterMm}×${lrv.wallThickness}`
        : `Ø${lrv.diameterMm}`
    );
  }
  if (lrv.diameterMm2 && lrv.diameterMm2 > 0) {
    parts.push(
      lrv.wallThickness2 && lrv.wallThickness2 > 0
        ? `Ø${lrv.diameterMm2}×${lrv.wallThickness2}`
        : `Ø${lrv.diameterMm2}`
    );
  }
  if (parts.length > 0) return parts.join(' / ');
  if (lrv.dn1 && lrv.dn1 > 0) {
    return lrv.dn2 && lrv.dn2 > 0 ? `DN${lrv.dn1} / DN${lrv.dn2}` : `DN${lrv.dn1}`;
  }
  return '';
}

/** Coerce legacy or arbitrary inspectionType values into the 2 allowed v2 choices. */
export function normalizeInspectionMode(raw?: string | null): IncomingControlInspectionMode {
  return raw === 'Выборочный' ? 'Выборочный' : 'Сплошной';
}

/** Combine primary and optional second manufacturing NTD into display string. */
export function formatCombinedNtd(item: Pick<IncomingControlActItem, 'manufacturingNtd' | 'manufacturingNtd2'>): string {
  return [item.manufacturingNtd, item.manufacturingNtd2]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join('; ');
}

/** Format bundle/batch label for tables & print. */
export function formatBatchAndBundle(
  item: Pick<IncomingControlActItem, 'batchNumber' | 'bundleNumber'>
): string {
  return [item.batchNumber, item.bundleNumber]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' / ');
}

/** Convert ISO date YYYY-MM-DD to Russian DD.MM.YYYY. */
export function formatDateRu(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}
