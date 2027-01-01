// Lightweight starter trace/proportion guides (preview of the future Reference & Pose Hub)
export const STARTER_GUIDES = [
  {
    id: 'none',
    label: 'No Guide',
    svg: null,
  },
  {
    id: 'character-front',
    label: 'Character Proportions (Front)',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" fill="none" stroke="#8c7b69" stroke-width="2.5" stroke-dasharray="6 5">
      <line x1="400" y1="50" x2="400" y2="750" stroke-dasharray="3 6" />
      <circle cx="400" cy="145" r="56" />
      <line x1="400" y1="201" x2="400" y2="230" />
      <path d="M 305 240 L 495 240 L 465 415 L 335 415 Z" />
      <path d="M 335 415 L 465 415 L 478 485 L 322 485 Z" />
      <line x1="305" y1="248" x2="255" y2="395" />
      <line x1="255" y1="395" x2="245" y2="520" />
      <circle cx="255" cy="395" r="10" />
      <line x1="495" y1="248" x2="545" y2="395" />
      <line x1="545" y1="395" x2="555" y2="520" />
      <circle cx="545" cy="395" r="10" />
      <line x1="358" y1="485" x2="348" y2="615" />
      <line x1="348" y1="615" x2="344" y2="735" />
      <circle cx="348" cy="615" r="11" />
      <line x1="442" y1="485" x2="452" y2="615" />
      <line x1="452" y1="615" x2="456" y2="735" />
      <circle cx="452" cy="615" r="11" />
    </svg>`,
  },
  {
    id: 'action-skeleton',
    label: 'Action Pose Skeleton (Jump)',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" fill="none" stroke="#8c7b69" stroke-width="3" stroke-dasharray="6 5">
      <circle cx="425" cy="180" r="46" />
      <path d="M 415 226 Q 385 315 390 405" />
      <line x1="345" y1="265" x2="470" y2="250" />
      <line x1="345" y1="265" x2="255" y2="215" />
      <line x1="255" y1="215" x2="205" y2="140" />
      <line x1="470" y1="250" x2="555" y2="320" />
      <line x1="555" y1="320" x2="625" y2="290" />
      <line x1="340" y1="415" x2="445" y2="400" />
      <line x1="340" y1="415" x2="275" y2="535" />
      <line x1="275" y1="535" x2="215" y2="635" />
      <line x1="445" y1="400" x2="530" y2="485" />
      <line x1="530" y1="485" x2="465" y2="585" />
      <circle cx="255" cy="215" r="9" />
      <circle cx="555" cy="320" r="9" />
      <circle cx="275" cy="535" r="10" />
      <circle cx="530" cy="485" r="10" />
    </svg>`,
  },
  {
    id: 'iso-cube',
    label: 'Isometric Prop Box',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" fill="none" stroke="#8c7b69" stroke-width="2.5" stroke-dasharray="6 5">
      <polygon points="400,140 640,275 400,410 160,275" />
      <polygon points="160,275 400,410 400,660 160,525" />
      <polygon points="640,275 400,410 400,660 640,525" />
      <line x1="400" y1="140" x2="400" y2="660" stroke-opacity="0.35" />
    </svg>`,
  },
  {
    id: 'weapon-axis',
    label: 'Weapon / Prop Symmetry Grid',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" fill="none" stroke="#8c7b69" stroke-width="2" stroke-dasharray="5 5">
      <line x1="400" y1="40" x2="400" y2="760" />
      <line x1="120" y1="400" x2="680" y2="400" />
      <line x1="220" y1="540" x2="580" y2="540" />
      <circle cx="400" cy="400" r="160" stroke-opacity="0.5" />
      <rect x="330" y="90" width="140" height="620" rx="10" stroke-opacity="0.4" />
    </svg>`,
  },
];
