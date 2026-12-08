import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Eye,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  LabDocumentMeta,
  LabSketchData,
  LabSketchMarker,
} from '../../../types/laboratory';
import type { UploadLabDocParams } from '../hooks/useLabDocumentsState';

interface JointUnwrapSketchSvgProps {
  sketchData: LabSketchData;
  diameterMm: number;
  jointNumber: string;
  interactive?: boolean;
  compact?: boolean;
  onTrackClick?: (hourPos: number, lengthMm: number) => void;
}

const MARKER_COLORS: Record<LabSketchMarker['kind'], { fill: string; stroke: string; label: string }> = {
  defect: { fill: '#DC2626', stroke: '#991B1B', label: 'Дефект' },
  repair: { fill: '#D97706', stroke: '#92400E', label: 'Ремонт +100 мм' },
  cutout: { fill: '#0F172A', stroke: '#0F172A', label: 'Вырезка' },
};

export function hourToFraction(hourPos: number, zeroMarkMode: '12h' | '3h'): number {
  const normalized = ((hourPos % 12) + 12) % 12;
  const zeroStart = zeroMarkMode === '3h' ? 3 : 0;
  const shifted = ((normalized - zeroStart) + 12) % 12;
  return shifted / 12;
}

export function fractionToHour(fraction: number, zeroMarkMode: '12h' | '3h'): number {
  const clamped = Math.max(0, Math.min(1, fraction));
  const zeroStart = zeroMarkMode === '3h' ? 3 : 0;
  const raw = (zeroStart + clamped * 12) % 12;
  return Number((Math.round(raw * 2) / 2).toFixed(1));
}

export const JointUnwrapSketchSvg: React.FC<JointUnwrapSketchSvgProps> = ({
  sketchData,
  diameterMm,
  jointNumber,
  interactive = false,
  compact = false,
  onTrackClick,
}) => {
  const perimeter = Math.max(100, Math.round(sketchData?.perimeterMm || Math.PI * (diameterMm || 159)));
  const zeroMode = sketchData?.zeroMarkMode === '3h' ? '3h' : '12h';
  const markers = Array.isArray(sketchData?.markers) ? sketchData.markers : [];
  const tickHours = zeroMode === '3h' ? [3, 6, 9, 12, 3] : [12, 3, 6, 9, 12];

  const width = 760;
  const height = compact ? 155 : 175;
  const leftPad = 48;
  const rightPad = 48;
  const trackW = width - leftPad - rightPad;
  const bandY = 58;
  const bandH = 38;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onTrackClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = width / rect.width;
    const clickX = (e.clientX - rect.left) * scaleX;
    const frac = Math.max(0, Math.min(1, (clickX - leftPad) / trackW));
    const hourPos = fractionToHour(frac, zeroMode);
    const lengthMm = Math.round(frac * perimeter);
    onTrackClick(hourPos, lengthMm);
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      onClick={handleSvgClick}
      className={`w-full h-auto select-none ${interactive ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label={`Развёртка стыка № ${jointNumber}`}
    >
      {/* Фон */}
      <rect x={0} y={0} width={width} height={height} fill="#FFFFFF" />

      {/* Заголовок и направление потока */}
      <text x={leftPad} y={20} fontSize="11" fontWeight="700" fill="#0F172A">
        Развёртка окружности стыка № {jointNumber} · Периметр {perimeter} мм · Начало {zeroMode === '3h' ? '3 ч' : '12 ч'}
      </text>

      <g transform={`translate(${width - rightPad - 130}, 10)`}>
        <text x={0} y={10} fontSize="10" fill="#334155" fontWeight="600">
          Поток среды:
        </text>
        {sketchData?.flowDirection === 'left' ? (
          <>
            <line x1={120} y1={7} x2={78} y2={7} stroke="#1E3799" strokeWidth="2" />
            <polygon points="78,7 86,3 86,11" fill="#1E3799" />
          </>
        ) : (
          <>
            <line x1={78} y1={7} x2={120} y2={7} stroke="#1E3799" strokeWidth="2" />
            <polygon points="120,7 112,3 112,11" fill="#1E3799" />
          </>
        )}
      </g>

      {/* Полоса развертки сварного шва */}
      <rect
        x={leftPad}
        y={bandY}
        width={trackW}
        height={bandH}
        fill="#F8FAFC"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      <line
        x1={leftPad}
        y1={bandY + bandH / 2}
        x2={leftPad + trackW}
        y2={bandY + bandH / 2}
        stroke="#94A3B8"
        strokeWidth="1"
        strokeDasharray="6 4"
      />

      {/* Деления по часовому циферблату */}
      {tickHours.map((hr, idx) => {
        const frac = idx / 4;
        const x = leftPad + frac * trackW;
        const mm = Math.round(frac * perimeter);
        return (
          <g key={`tick-${idx}`}>
            <line
              x1={x}
              y1={bandY - 6}
              x2={x}
              y2={bandY + bandH + 6}
              stroke="#475569"
              strokeWidth={idx === 0 || idx === 4 ? '1.5' : '1'}
            />
            <text
              x={x}
              y={bandY - 11}
              fontSize="11"
              fontWeight="700"
              textAnchor="middle"
              fill="#0F172A"
            >
              {hr} ч
            </text>
            <text
              x={x}
              y={bandY + bandH + 18}
              fontSize="9.5"
              textAnchor="middle"
              fill="#475569"
              fontFamily="monospace"
            >
              {mm} мм
            </text>
          </g>
        );
      })}

      {/* Маркеры дефектов / ремонта / вырезки */}
      {markers.map((marker, idx) => {
        const frac =
          perimeter > 0 && marker.lengthMm > 0 && marker.lengthMm <= perimeter
            ? marker.lengthMm / perimeter
            : hourToFraction(marker.hourPos, zeroMode);
        const cx = leftPad + Math.max(0, Math.min(1, frac)) * trackW;
        const style = MARKER_COLORS[marker.kind] || MARKER_COLORS.defect;
        const overlapPx =
          marker.kind === 'repair' && perimeter > 0
            ? ((marker.repairZoneExtraMm ?? 100) / perimeter) * trackW
            : 0;
        const labelY = idx % 2 === 0 ? bandY + bandH + 34 : bandY + bandH + 48;

        return (
          <g key={marker.id}>
            {overlapPx > 0 && (
              <rect
                x={Math.max(leftPad, cx - overlapPx)}
                y={bandY + 3}
                width={Math.min(
                  leftPad + trackW - Math.max(leftPad, cx - overlapPx),
                  overlapPx * 2
                )}
                height={bandH - 6}
                fill="#FEF3C7"
                stroke="#D97706"
                strokeWidth="1"
                strokeDasharray="3 2"
                opacity="0.75"
              />
            )}
            <circle
              cx={cx}
              cy={bandY + bandH / 2}
              r={6}
              fill={style.fill}
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            <line
              x1={cx}
              y1={bandY + bandH / 2 + 6}
              x2={cx}
              y2={labelY - 10}
              stroke={style.stroke}
              strokeWidth="1"
            />
            <text
              x={cx}
              y={labelY}
              fontSize="9.5"
              fontWeight="700"
              textAnchor="middle"
              fill={style.stroke}
            >
              {marker.label || style.label} · {marker.hourPos} ч
            </text>
          </g>
        );
      })}

      {/* Легенда снизу */}
      <g transform={`translate(${leftPad}, ${height - 14})`}>
        <circle cx={6} cy={-3} r={4} fill="#DC2626" />
        <text x={14} y={0} fontSize="9.5" fill="#334155">
          Дефект
        </text>
        <circle cx={72} cy={-3} r={4} fill="#D97706" />
        <text x={80} y={0} fontSize="9.5" fill="#334155">
          Зона ремонта +100 мм
        </text>
        <circle cx={210} cy={-3} r={4} fill="#0F172A" />
        <text x={218} y={0} fontSize="9.5" fill="#334155">
          Вырезка
        </text>
      </g>
    </svg>
  );
};

interface JointUnwrapSketchEditorProps {
  facilityId: string;
  conclusionId?: string;
  jointNumber: string;
  jointMarking: string;
  rdCode: string;
  diameterMm: number;
  method: string;
  reportNumber: string;
  reportDate: string;
  sketchData: LabSketchData;
  onChange: (next: LabSketchData) => void;
  libraryDocs: LabDocumentMeta[];
  canEdit: boolean;
  onUploadDoc: (params: UploadLabDocParams) => Promise<LabDocumentMeta>;
  onAttachUploadedDoc: (doc: LabDocumentMeta) => void;
  onPreviewDoc: (doc: LabDocumentMeta) => void;
  onError: (msg: string) => void;
  requireSketchHighlight?: boolean;
}

export const JointUnwrapSketchEditor: React.FC<JointUnwrapSketchEditorProps> = ({
  facilityId,
  conclusionId,
  jointNumber,
  jointMarking,
  rdCode,
  diameterMm,
  method,
  reportNumber,
  reportDate,
  sketchData,
  onChange,
  libraryDocs,
  canEdit,
  onUploadDoc,
  onAttachUploadedDoc,
  onPreviewDoc,
  onError,
  requireSketchHighlight = false,
}) => {
  const [newKind, setNewKind] = useState<LabSketchMarker['kind']>('defect');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const perimeterMm = Math.max(100, Math.round(sketchData.perimeterMm || Math.PI * (diameterMm || 159)));

  const handleTrackClick = (hourPos: number, lengthMm: number) => {
    if (!canEdit) return;
    const marker: LabSketchMarker = {
      id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      hourPos,
      lengthMm,
      kind: newKind,
      label: newKind === 'repair' ? 'Рем. участок' : newKind === 'cutout' ? 'Вырезка' : 'Дефект',
      repairZoneExtraMm: newKind === 'repair' ? 100 : undefined,
    };
    onChange({
      ...sketchData,
      perimeterMm,
      markers: [...sketchData.markers, marker],
    });
  };

  const handleAddManualMarker = () => {
    const defaultHr = sketchData.zeroMarkMode === '3h' ? 6 : 3;
    handleTrackClick(defaultHr, Math.round((hourToFraction(defaultHr, sketchData.zeroMarkMode) * perimeterMm)));
  };

  const handleUpdateMarker = (id: string, patch: Partial<LabSketchMarker>) => {
    onChange({
      ...sketchData,
      markers: sketchData.markers.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  const handleDeleteMarker = (id: string) => {
    onChange({
      ...sketchData,
      markers: sketchData.markers.filter((m) => m.id !== id),
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await onUploadDoc({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType: 'DEFECT_SKETCH',
        docNumber: reportNumber.trim() || undefined,
        docDate: reportDate || undefined,
        method,
        jointMarking,
        rdCode,
        title: `Эскиз дефектов стыка ${jointNumber} · ${method}`,
        conclusionId,
        linkRole: 'DEFECT_SKETCH',
      });
      onAttachUploadedDoc(uploaded);
      const nextPhotoIds = sketchData.photoDocIds.includes(uploaded.id)
        ? sketchData.photoDocIds
        : [...sketchData.photoDocIds, uploaded.id];
      onChange({ ...sketchData, photoDocIds: nextPhotoIds });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки фото эскиза');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const attachedPhotos = sketchData.photoDocIds
    .map((id) => libraryDocs.find((d) => d.id === id))
    .filter((d): d is LabDocumentMeta => Boolean(d));

  return (
    <section
      className={`rounded-xl border p-3.5 space-y-3 bg-white ${
        requireSketchHighlight ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-800">
            Эскиз стыка с развёрткой по часам и фото дефектных участков
          </h4>
          <p className="text-[11px] text-slate-500">
            Нажмите на полосу развёртки для постановки маркера. Для Дн ≥ 1000 мм начало отсчёта от 3 ч.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() =>
              onChange({
                ...sketchData,
                zeroMarkMode: sketchData.zeroMarkMode === '12h' ? '3h' : '12h',
              })
            }
            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-mono font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Начало: {sketchData.zeroMarkMode === '3h' ? '3 ч' : '12 ч'}
          </button>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() =>
              onChange({
                ...sketchData,
                flowDirection: sketchData.flowDirection === 'right' ? 'left' : 'right',
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <span>Поток</span>
            {sketchData.flowDirection === 'left' ? (
              <ArrowLeft className="w-3.5 h-3.5 text-[#1e3799]" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5 text-[#1e3799]" />
            )}
          </button>

          {canEdit && (
            <>
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as LabSketchMarker['kind'])}
                className="px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700"
              >
                <option value="defect">Маркер: Дефект</option>
                <option value="repair">Маркер: Ремонт +100 мм</option>
                <option value="cutout">Маркер: Вырезка</option>
              </select>

              <button
                type="button"
                onClick={handleAddManualMarker}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-[#1e3799] font-semibold hover:bg-blue-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить точку</span>
              </button>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,.pdf"
                className="hidden"
                onChange={(e) => void handlePhotoUpload(e)}
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span>Загрузить фото эскиза</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white p-1.5">
        <JointUnwrapSketchSvg
          sketchData={{ ...sketchData, perimeterMm }}
          diameterMm={diameterMm}
          jointNumber={jointNumber}
          interactive={canEdit}
          onTrackClick={handleTrackClick}
        />
      </div>

      {sketchData.markers.length > 0 && (
        <div className="space-y-1.5">
          {sketchData.markers.map((m) => (
            <div
              key={m.id}
              className="grid grid-cols-12 gap-2 items-center text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
            >
              <select
                disabled={!canEdit}
                value={m.kind}
                onChange={(e) =>
                  handleUpdateMarker(m.id, {
                    kind: e.target.value as LabSketchMarker['kind'],
                    repairZoneExtraMm: e.target.value === 'repair' ? 100 : undefined,
                  })
                }
                className="col-span-3 px-2 py-1 rounded border border-slate-300 bg-white font-semibold"
              >
                <option value="defect">Дефект</option>
                <option value="repair">Ремонт +100 мм</option>
                <option value="cutout">Вырезка</option>
              </select>

              <div className="col-span-2 flex items-center gap-1">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={12}
                  disabled={!canEdit}
                  value={m.hourPos}
                  onChange={(e) => {
                    const hr = Number(e.target.value);
                    const len = Math.round(
                      hourToFraction(hr, sketchData.zeroMarkMode) * perimeterMm
                    );
                    handleUpdateMarker(m.id, { hourPos: hr, lengthMm: len });
                  }}
                  className="w-full px-2 py-1 rounded border border-slate-300 font-mono text-right"
                />
                <span className="text-slate-500">ч</span>
              </div>

              <div className="col-span-2 flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={perimeterMm}
                  disabled={!canEdit}
                  value={m.lengthMm}
                  onChange={(e) => handleUpdateMarker(m.id, { lengthMm: Number(e.target.value) })}
                  className="w-full px-2 py-1 rounded border border-slate-300 font-mono text-right"
                />
                <span className="text-slate-500">мм</span>
              </div>

              <input
                type="text"
                disabled={!canEdit}
                value={m.label}
                onChange={(e) => handleUpdateMarker(m.id, { label: e.target.value })}
                placeholder="Обозначение или шифр дефекта"
                className="col-span-4 px-2 py-1 rounded border border-slate-300 bg-white"
              />

              <div className="col-span-1 flex justify-end">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleDeleteMarker(m.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Удалить точку"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {attachedPhotos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachedPhotos.map((doc) => (
            <div
              key={doc.id}
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px]"
            >
              <Camera className="w-3.5 h-3.5 text-[#1e3799]" />
              <span className="font-medium text-slate-700 truncate max-w-[200px]">
                {doc.title || doc.originalFilename}
              </span>
              <button
                type="button"
                onClick={() => onPreviewDoc(doc)}
                className="text-[#1e3799] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>Открыть</span>
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...sketchData,
                      photoDocIds: sketchData.photoDocIds.filter((id) => id !== doc.id),
                    })
                  }
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
