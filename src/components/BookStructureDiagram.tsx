import React from 'react';

export type BookStructureKind =
  | 'traveler-cord'
  | 'extra-flap'
  | 'trifold-wrap'
  | 'top-flap'
  | 'wide-strap'
  | 'double-cord'
  | 'tab-buckle'
  | 'riveted-eyelets'
  | 'obj-shelf'
  | 'obj-pen'
  | 'obj-laced-pen'
  | 'obj-grimoire';

interface BookStructureDiagramProps {
  kind: BookStructureKind;
  selected?: boolean;
}

/**
 * Architectural flat-pattern blueprint SVG showing book structure & ornamentation
 * (panels, dashed fold lines, flaps, straps, eyelets, rivets, tabs, and pens)
 * completely independent of leather color or texture.
 */
export const BookStructureDiagram: React.FC<BookStructureDiagramProps> = ({
  kind,
  selected = false,
}) => {
  const fill = selected ? '#6B5C5A' : '#6A6968';
  const fillAlt = selected ? '#7D6A68' : '#7A7978';
  const stroke = selected ? '#FDF8F4' : '#E5E2DD';
  const stitch = selected ? '#F9CBD0' : '#A9CBE8';
  const hardware = selected ? '#F4D58D' : '#D9D3C7';

  return (
    <svg
      viewBox="0 0 88 58"
      className="h-full w-full"
      fill="none"
      aria-hidden="true"
    >
      {kind === 'traveler-cord' && (
        <g>
          {/* Single wrap cover: back + spine + front */}
          <rect x="14" y="10" width="60" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          {/* Spine fold dashed lines */}
          <line x1="40" y1="11" x2="40" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="48" y1="11" x2="48" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Horizontal elastic cord */}
          <line x1="12" y1="29" x2="76" y2="29" stroke={hardware} strokeWidth="1.4" />
          {/* Spine eyelets (4 pairs) */}
          <circle cx="42.5" cy="16" r="1.2" fill={hardware} />
          <circle cx="45.5" cy="16" r="1.2" fill={hardware} />
          <circle cx="42.5" cy="42" r="1.2" fill={hardware} />
          <circle cx="45.5" cy="42" r="1.2" fill={hardware} />
        </g>
      )}

      {kind === 'extra-flap' && (
        <g>
          {/* Back + spine + front + extra side flap */}
          <rect x="8" y="10" width="54" height="38" rx="2.5" fill={fill} stroke={stroke} strokeWidth="0.85" strokeOpacity="0.6" />
          <path d="M62 10 H76 Q80 10 80 14 V44 Q80 48 76 48 H62 Z" fill={fillAlt} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.7" />
          {/* Spine & flap fold lines */}
          <line x1="31" y1="11" x2="31" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="38" y1="11" x2="38" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="62" y1="11" x2="62" y2="47" stroke={stitch} strokeWidth="1.1" strokeDasharray="2 1.6" />
          {/* Perimeter stitch hint */}
          <rect x="10.5" y="12.5" width="67" height="33" rx="2" stroke={stitch} strokeWidth="0.6" strokeDasharray="1.6 1.8" opacity="0.65" />
        </g>
      )}

      {kind === 'trifold-wrap' && (
        <g>
          {/* Full trifold 3-panel layout */}
          <rect x="6" y="10" width="76" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          {/* Left fold */}
          <line x1="28" y1="11" x2="28" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Spine double fold */}
          <line x1="50" y1="11" x2="50" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="58" y1="11" x2="58" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Elastic wrap cord */}
          <line x1="5" y1="29" x2="83" y2="29" stroke={hardware} strokeWidth="1.3" opacity="0.85" />
        </g>
      )}

      {kind === 'top-flap' && (
        <g>
          {/* Top fold-over envelope flap */}
          <path d="M18 22 V10 Q18 6 23 6 H65 Q70 6 70 10 V22 Z" fill={fillAlt} stroke={stroke} strokeWidth="0.85" strokeOpacity="0.68" />
          <rect x="16" y="20" width="56" height="31" rx="2.5" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          {/* Spine & top hinge fold */}
          <line x1="41" y1="21" x2="41" y2="50" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="47" y1="21" x2="47" y2="50" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="18" y1="20" x2="70" y2="20" stroke={stitch} strokeWidth="1.1" strokeDasharray="2 1.6" />
          {/* Flap curved stitch */}
          <path d="M21 19 V11 Q21 8.5 24 8.5 H64 Q67 8.5 67 11 V19" stroke={stitch} strokeWidth="0.65" strokeDasharray="1.5 1.8" opacity="0.7" />
        </g>
      )}

      {kind === 'wide-strap' && (
        <g>
          <rect x="14" y="10" width="58" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          <line x1="40" y1="11" x2="40" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="46" y1="11" x2="46" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Wide leather wrap strap */}
          <rect x="11" y="24" width="66" height="10" rx="1.8" fill={fillAlt} stroke={hardware} strokeWidth="1" />
          <line x1="12" y1="26" x2="76" y2="26" stroke={stitch} strokeWidth="0.6" strokeDasharray="1.6 1.6" opacity="0.8" />
          <line x1="12" y1="32" x2="76" y2="32" stroke={stitch} strokeWidth="0.6" strokeDasharray="1.6 1.6" opacity="0.8" />
        </g>
      )}

      {kind === 'double-cord' && (
        <g>
          <rect x="14" y="10" width="60" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          {/* Hand-stitched border */}
          <rect x="17" y="13" width="54" height="32" rx="2" stroke={stitch} strokeWidth="0.75" strokeDasharray="1.6 1.6" opacity="0.8" />
          {/* Spine stitch lines */}
          <line x1="41" y1="11" x2="41" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="47" y1="11" x2="47" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Double cord tie */}
          <line x1="12" y1="26" x2="76" y2="26" stroke={hardware} strokeWidth="1.3" />
          <line x1="12" y1="32" x2="76" y2="32" stroke={hardware} strokeWidth="1.3" />
        </g>
      )}

      {kind === 'tab-buckle' && (
        <g>
          {/* Main body + rounded closure tongue tab */}
          <rect x="10" y="10" width="56" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          <path d="M66 21 H75 A8 8 0 0 1 75 37 H66 Z" fill={fillAlt} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.7" />
          {/* Deckle/organic edge dash */}
          <line x1="36" y1="11" x2="36" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="42" y1="11" x2="42" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Perimeter stitch + tongue stitch */}
          <path d="M13 13 H63 V23 H74 A6 6 0 0 1 74 35 H63 V45 H13 Z" stroke={stitch} strokeWidth="0.65" strokeDasharray="1.6 1.8" opacity="0.75" />
          {/* Metal buckle ring */}
          <rect x="65" y="25" width="7" height="8" rx="1.2" stroke={hardware} strokeWidth="1.25" />
        </g>
      )}

      {kind === 'riveted-eyelets' && (
        <g>
          <rect x="14" y="10" width="60" height="38" rx="2.5" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          <line x1="40" y1="11" x2="40" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="48" y1="11" x2="48" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* 4 corner rivets */}
          <circle cx="19" cy="15" r="1.7" fill={hardware} />
          <circle cx="69" cy="15" r="1.7" fill={hardware} />
          <circle cx="19" cy="43" r="1.7" fill={hardware} />
          <circle cx="69" cy="43" r="1.7" fill={hardware} />
          {/* 6 spine eyelet pairs */}
          <circle cx="42.5" cy="14" r="1" fill={hardware} />
          <circle cx="45.5" cy="14" r="1" fill={hardware} />
          <circle cx="42.5" cy="21" r="1" fill={hardware} />
          <circle cx="45.5" cy="21" r="1" fill={hardware} />
          <circle cx="42.5" cy="37" r="1" fill={hardware} />
          <circle cx="45.5" cy="37" r="1" fill={hardware} />
          <circle cx="42.5" cy="44" r="1" fill={hardware} />
          <circle cx="45.5" cy="44" r="1" fill={hardware} />
          {/* Cord */}
          <line x1="12" y1="29" x2="76" y2="29" stroke={hardware} strokeWidth="1.2" opacity="0.7" />
        </g>
      )}

      {kind === 'obj-shelf' && (
        <g>
          {/* 3D isometric shelf book silhouette */}
          <path d="M24 12 L58 8 L64 13 L64 46 L30 50 L24 45 Z" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.68" />
          <path d="M24 12 L30 17 L30 50 L24 45 Z" fill={fillAlt} stroke={stroke} strokeWidth="0.8" strokeOpacity="0.6" />
          <line x1="30" y1="17" x2="64" y2="13" stroke={stitch} strokeWidth="0.9" strokeDasharray="1.8 1.6" />
          {/* Page edge lines */}
          <line x1="33" y1="47.5" x2="61" y2="44.2" stroke={hardware} strokeWidth="0.85" opacity="0.8" />
        </g>
      )}

      {kind === 'obj-pen' && (
        <g>
          {/* Trifold cover + pen loop */}
          <rect x="14" y="10" width="52" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          <line x1="36" y1="11" x2="36" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          <line x1="42" y1="11" x2="42" y2="47" stroke={stitch} strokeWidth="1" strokeDasharray="2 1.8" />
          {/* Pen loop & pen shaft */}
          <rect x="66" y="25" width="7" height="8" rx="1.2" fill={fillAlt} stroke={stroke} strokeWidth="0.8" />
          <rect x="68.5" y="11" width="4" height="36" rx="2" fill={hardware} opacity="0.9" />
          <path d="M68.5 45 L70.5 50 L72.5 45 Z" fill={hardware} />
        </g>
      )}

      {kind === 'obj-laced-pen' && (
        <g>
          {/* Laced flap + pen */}
          <rect x="12" y="10" width="54" height="38" rx="3" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.65" />
          {/* Crossed lacing on spine */}
          <path d="M35 15 L41 21 M41 15 L35 21 M35 26 L41 32 M41 26 L35 32 M35 37 L41 43 M41 37 L35 43" stroke={stitch} strokeWidth="0.95" strokeLinecap="round" />
          {/* Pen */}
          <rect x="69" y="12" width="4" height="35" rx="2" fill={hardware} opacity="0.9" />
          <path d="M69 44 L71 49 L73 44 Z" fill={hardware} />
        </g>
      )}

      {kind === 'obj-grimoire' && (
        <g>
          {/* Thick antique grimoire with wide strap & deckle edge */}
          <rect x="13" y="9" width="58" height="40" rx="2.5" fill={fill} stroke={stroke} strokeWidth="0.9" strokeOpacity="0.68" />
          {/* Raised spine bands */}
          <line x1="36" y1="16" x2="46" y2="16" stroke={hardware} strokeWidth="1.6" opacity="0.7" />
          <line x1="36" y1="29" x2="46" y2="29" stroke={hardware} strokeWidth="1.6" opacity="0.7" />
          <line x1="36" y1="42" x2="46" y2="42" stroke={hardware} strokeWidth="1.6" opacity="0.7" />
          {/* Deckle right edge wave */}
          <path d="M71 12 Q73.5 16 71 20 Q73.5 24 71 29 Q73.5 34 71 38 Q73.5 42 71 46" stroke={hardware} strokeWidth="1" fill="none" opacity="0.8" />
          {/* Wide clasp strap */}
          <rect x="56" y="24" width="18" height="10" rx="1.8" fill={fillAlt} stroke={hardware} strokeWidth="1" />
        </g>
      )}
    </svg>
  );
};
