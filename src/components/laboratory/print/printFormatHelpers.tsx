import React from 'react';
import type { LabDefectEntry, LabDetailedConclusion, LabSketchData } from '../../../types/laboratory';
import type { WeldJoint } from '../../../types/welding';
import { buildJointLabMarking } from '../../../utils/labMarking';

function fmtCommaNumber(val?: number | string | null): string {
  if (val === null || val === undefined || val === '') return '';
  const num = typeof val === 'number' ? val : Number(String(val).replace(',', '.'));
  if (!Number.isFinite(num)) return String(val).trim();
  const fixed = Number.isInteger(num) ? `${num},0` : String(num).replace('.', ',');
  return fixed;
}

export function resolveJointDisplayCode(
  joint: WeldJoint,
  conclusion: LabDetailedConclusion
): string {
  const override = String(conclusion.methodParams?.jointWeldJournalLabel ?? '').trim();
  if (override) return override;
  const { marking } = buildJointLabMarking(joint);
  return marking && !marking.includes('?') ? marking : joint.jointNumber;
}

export function resolveJointSizeDisplay(
  joint: WeldJoint,
  conclusion: LabDetailedConclusion,
  isRadiographic = false
): string {
  const override = String(conclusion.methodParams?.pipeSizeDisplay ?? '').trim();
  if (override) return override;

  const dStr = Number.isInteger(joint.diameterMm)
    ? String(joint.diameterMm)
    : String(joint.diameterMm).replace('.', ',');

  const w1 = joint.elem1WallThickness || joint.wallThickness;
  const w2 = joint.elem2WallThickness || joint.wallThickness;
  const w1Str = fmtCommaNumber(w1);
  const w2Str = fmtCommaNumber(w2);

  const radWallRaw = String(conclusion.methodParams?.radiationWallThicknessMm ?? '').trim();
  if (isRadiographic) {
    const radSuffix = radWallRaw ? `(${fmtCommaNumber(radWallRaw)})` : '';
    if (w1Str && w2Str) {
      return `${dStr}×${w1Str}/${w2Str}${radSuffix}`;
    }
    return `${dStr}×${fmtCommaNumber(joint.wallThickness)}${radSuffix}`;
  }

  if (w1Str && w2Str && w1Str !== w2Str) {
    return `${dStr}×${w1Str}×${w2Str}`;
  }
  if (w1Str && w2Str && joint.elem1WallThickness && joint.elem2WallThickness) {
    return `${dStr}×${w1Str}×${w2Str}`;
  }
  return `${dStr}×${fmtCommaNumber(joint.wallThickness)}`;
}

export function formatRuVerdictLower(verdict?: string | null): string {
  const clean = String(verdict ?? '').trim().toLowerCase();
  if (clean === 'годен' || clean === 'ремонт' || clean === 'вырезать' || clean === 'в работе') {
    return clean;
  }
  return clean || 'годен';
}

export function formatDefectCoordinates(d: LabDefectEntry): string {
  const parts = [d.coordinatesMm, d.clockPos].map((x) => String(x || '').trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(' / ') : '-';
}

export function formatDefectDescription(d: LabDefectEntry): string {
  const parts: string[] = [];
  if (d.defectCode?.trim()) parts.push(d.defectCode.trim());
  if (d.defectName?.trim()) parts.push(d.defectName.trim());
  if (d.dimensionsMm?.trim()) parts.push(d.dimensionsMm.trim());
  return parts.length > 0 ? parts.join(' ') : 'Дефекты не обнаружены';
}

interface JointCrosshairSchemeSvgProps {
  sketchData: LabSketchData;
}

/**
 * Компактная круговая схема проконтролированного сварного соединения
 * для графы «Схема проконтролированного сварного соединения» в формах Г.1, Г.3, Г.4, Г.5.
 */
export const JointCrosshairSchemeSvg: React.FC<JointCrosshairSchemeSvgProps> = ({ sketchData }) => {
  const size = 54;
  const cx = size / 2;
  const cy = size / 2 + 2;
  const r = 15;
  const zeroMode = sketchData?.zeroMarkMode === '3h' ? '3h' : '12h';
  const flowLeft = sketchData?.flowDirection === 'left';

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto block"
      role="img"
      aria-label="Схема проконтролированного сварного соединения"
    >
      {/* Осевые перекрестия */}
      <line x1={cx - r - 6} y1={cy} x2={cx + r + 6} y2={cy} stroke="#000000" strokeWidth="0.9" />
      <line x1={cx} y1={cy - r - 6} x2={cx} y2={cy + r + 6} stroke="#000000" strokeWidth="0.9" />

      {/* Окружность стыка */}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#000000" strokeWidth="1.2" />

      {/* Метка начала отсчёта 0 */}
      {zeroMode === '3h' ? (
        <text x={cx + r + 2} y={cy - 2} fontSize="7" fontWeight="700" fill="#000000">
          0
        </text>
      ) : (
        <text x={cx - 5.5} y={cy - r - 2} fontSize="7" fontWeight="700" fill="#000000">
          0
        </text>
      )}

      {/* Стрелка направления потока */}
      {flowLeft ? (
        <g>
          <line x1={cx + 12} y1={7} x2={cx - 10} y2={7} stroke="#000000" strokeWidth="0.9" />
          <polygon points={`${cx - 10},7 ${cx - 6},4.8 ${cx - 6},9.2`} fill="#000000" />
        </g>
      ) : (
        <g>
          <line x1={cx - 10} y1={7} x2={cx + 12} y2={7} stroke="#000000" strokeWidth="0.9" />
          <polygon points={`${cx + 12},7 ${cx + 8},4.8 ${cx + 8},9.2`} fill="#000000" />
        </g>
      )}

      {/* Отметки дефектов по циферблату при наличии */}
      {(sketchData?.markers || []).map((m) => {
        const angleRad = ((m.hourPos % 12) / 12) * Math.PI * 2 - Math.PI / 2;
        const mx = cx + Math.cos(angleRad) * r;
        const my = cy + Math.sin(angleRad) * r;
        const color = m.kind === 'cutout' ? '#000000' : m.kind === 'repair' ? '#B45309' : '#DC2626';
        return <circle key={m.id} cx={mx} cy={my} r={2.3} fill={color} />;
      })}
    </svg>
  );
};
