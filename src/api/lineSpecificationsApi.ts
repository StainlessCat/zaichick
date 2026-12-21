import { apiRequest } from './client';

export type LineSpecSectionNo = 1 | 2 | 3;

export interface LineSpecificationItemRecord {
  id: string;
  sectionNo: LineSpecSectionNo;
  positionNumber: string;
  lrvCode?: string;
  name: string;
  sizeText: string;
  pnText: string;
  materialNtd: string;
  quantityText: string;
  sortOrder: number;
}

export interface LineSpecificationRecord {
  id?: string;
  lineId: string;
  mountingLeadName: string;
  version: number;
  items: LineSpecificationItemRecord[];
  updatedAt?: string | null;
}

interface LineSpecItemDto {
  id: string;
  specification_id?: string;
  section_no: LineSpecSectionNo;
  position_number: string;
  lrv_code?: string | null;
  name: string;
  size_text: string;
  pn_text: string;
  material_ntd: string;
  quantity_text: string;
  sort_order: number;
}

interface LineSpecDto {
  id: string;
  line_id: string;
  mounting_lead_name: string;
  version: number;
  updated_at?: string | null;
  items: LineSpecItemDto[];
}

function mapFromDto(dto: LineSpecDto): LineSpecificationRecord {
  return {
    id: dto.id,
    lineId: dto.line_id,
    mountingLeadName: dto.mounting_lead_name || '',
    version: dto.version ?? 1,
    updatedAt: dto.updated_at ?? null,
    items: (dto.items || []).map((it) => ({
      id: it.id,
      sectionNo: it.section_no,
      positionNumber: it.position_number || '',
      lrvCode: it.lrv_code || undefined,
      name: it.name || '',
      sizeText: it.size_text || '',
      pnText: it.pn_text || '',
      materialNtd: it.material_ntd || '',
      quantityText: it.quantity_text || '',
      sortOrder: it.sort_order ?? 0,
    })),
  };
}

export async function getLineSpecificationApi(
  lineId: string
): Promise<LineSpecificationRecord | null> {
  const dto = await apiRequest<LineSpecDto | null>(
    `/api/line-specifications/${encodeURIComponent(lineId)}`,
    { method: 'GET' }
  );
  return dto ? mapFromDto(dto) : null;
}

export async function upsertLineSpecificationApi(
  lineId: string,
  payload: {
    version?: number;
    mountingLeadName: string;
    items: LineSpecificationItemRecord[];
  }
): Promise<LineSpecificationRecord> {
  const dto = await apiRequest<LineSpecDto>(
    `/api/line-specifications/${encodeURIComponent(lineId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        version: payload.version,
        mounting_lead_name: payload.mountingLeadName,
        items: payload.items.map((it, idx) => ({
          section_no: it.sectionNo,
          position_number: it.positionNumber,
          lrv_code: it.lrvCode || null,
          name: it.name,
          size_text: it.sizeText,
          pn_text: it.pnText,
          material_ntd: it.materialNtd,
          quantity_text: it.quantityText,
          sort_order: idx,
        })),
      }),
    }
  );
  return mapFromDto(dto);
}
