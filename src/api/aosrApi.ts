import { apiRequest } from './client';
import type { AosrDraft, AosrWorkMode } from '../components/aosr/aosrTypes';

export interface AosrActRecord {
  id: string;
  lineId: string;
  actNumber: string;
  actDate: string;
  workMode: AosrWorkMode;
  payload: AosrDraft;
  version: number;
  updatedAt?: string | null;
}

interface AosrActDto {
  id: string;
  line_id: string;
  act_number: string;
  act_date: string;
  work_mode: string;
  payload_json: Record<string, unknown>;
  version: number;
  updated_at?: string | null;
}

function fromDto(dto: AosrActDto): AosrActRecord {
  const mode: AosrWorkMode =
    dto.work_mode === 'contractor' ? 'contractor' : 'subcontractor';
  return {
    id: String(dto.id),
    lineId: String(dto.line_id),
    actNumber: dto.act_number || '',
    actDate: dto.act_date || '',
    workMode: mode,
    payload: (dto.payload_json || {}) as unknown as AosrDraft,
    version: Number(dto.version ?? 1),
    updatedAt: dto.updated_at ?? null,
  };
}

export async function getAosrByLine(lineId: string): Promise<AosrActRecord | null> {
  const dto = await apiRequest<AosrActDto | null>(
    `/api/aosr/${encodeURIComponent(lineId)}`
  );
  return dto ? fromDto(dto) : null;
}

export async function saveAosrByLine(
  lineId: string,
  draft: AosrDraft,
  version?: number | null
): Promise<AosrActRecord> {
  const dto = await apiRequest<AosrActDto>(
    `/api/aosr/${encodeURIComponent(lineId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        act_number: draft.actNumber,
        act_date: draft.actDate,
        work_mode: draft.workMode,
        payload_json: draft,
        version: version ?? null,
      }),
    }
  );
  return fromDto(dto);
}
