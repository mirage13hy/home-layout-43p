export const FLOORPLAN = {
  src: 'assets/floorplan.jpg?v=2',
  width: 624,
  height: 652,
  // Calibrated from blueprint dimension bars: 11,700mm (3,000+4,500+4,200) = 491.4px => 42.0 px/m
  defaultPxPerMeter: 42.0,
  // 201동 142.7㎡: balcony faces NW (311° azimuth), so True North is +49° clockwise from floorplan UP
  northAngleDeg: 49,
};

export const COLOR_PALETTE = [
  { id: 'indigo', hex: '#4F749B', name: '슬레이트 블루' },
  { id: 'sage', hex: '#3F8369', name: '세이지 그린' },
  { id: 'cyan', hex: '#2F7B90', name: '스틸 블루' },
  { id: 'terracotta', hex: '#C46E3B', name: '테라코타' },
  { id: 'oak', hex: '#B5843A', name: '웜 오크' },
  { id: 'plum', hex: '#86628A', name: '뮤트 플럼' },
  { id: 'slate', hex: '#5D666E', name: '차콜 그레이' },
];

// Single concise catalog: one representative standard size per furniture category, clean short names (no parentheses)
export const PRIMARY_PRESETS = [
  {
    id: 'bed',
    name: '침대',
    w: 1600,
    h: 2100,
    shape: 'rect',
    kind: 'bed',
    color: '#4F749B',
  },
  {
    id: 'desk',
    name: '책상',
    w: 1200,
    h: 600,
    shape: 'rect',
    kind: 'desk',
    color: '#3F8369',
  },
  {
    id: 'l-desk',
    name: 'ㄱ자 책상',
    label: '책상',
    w: 1500,
    h: 1200,
    armH: 600,
    armW: 320,
    shape: 'l-shape',
    kind: 'l-desk',
    color: '#3F8369',
    rotation: 0,
    flipX: false,
  },
  {
    id: 'bookshelf',
    name: '책장',
    w: 800,
    h: 300,
    shape: 'rect',
    kind: 'shelf',
    color: '#3F8369',
  },
  {
    id: 'dining',
    name: '식탁',
    w: 1800,
    h: 850,
    shape: 'rect',
    kind: 'dining',
    color: '#C46E3B',
  },
  {
    id: 'sofa',
    name: '소파',
    w: 2800,
    h: 1000,
    shape: 'rect',
    kind: 'sofa',
    color: '#C46E3B',
  },
  {
    id: 'tv',
    name: 'TV다이',
    w: 2000,
    h: 420,
    shape: 'rect',
    kind: 'tv',
    color: '#B5843A',
  },
  {
    id: 'fridge',
    name: '냉장고',
    w: 915,
    h: 700,
    shape: 'rect',
    kind: 'fridge',
    color: '#2F7B90',
  },
  {
    id: 'kimchi-fridge',
    name: '김치냉장고',
    w: 950,
    h: 680,
    shape: 'rect',
    kind: 'kimchi-fridge',
    color: '#2F7B90',
  },
  {
    id: 'wardrobe',
    name: '옷장',
    w: 1200,
    h: 600,
    shape: 'rect',
    kind: 'wardrobe',
    color: '#86628A',
  },
  {
    id: 'drawer',
    name: '서랍장',
    w: 800,
    h: 450,
    shape: 'rect',
    kind: 'drawer',
    color: '#86628A',
  },
  {
    id: 'washer',
    name: '세탁기',
    w: 600,
    h: 650,
    shape: 'rect',
    kind: 'washer',
    color: '#5D666E',
  },
];

export const EXTRA_PRESETS = [];

let uidCounter = 1;
export function nextId(prefix = 'f') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function createItemFromPreset(preset, x, y) {
  return {
    id: nextId(),
    name: preset.label || preset.name,
    w: preset.w,
    h: preset.h,
    armW: preset.armW || 320,
    armH: preset.armH || 600,
    shape: preset.shape || 'rect',
    kind: preset.kind || 'custom',
    color: preset.color || '#4F749B',
    x,
    y,
    rotation: preset.rotation || 0,
    flipX: Boolean(preset.flipX),
    locked: false,
  };
}

/**
 * Starter layout placed accurately inside the cropped interior-only 624x652 floor plan.
 */
export function createStarterItems() {
  const byId = Object.fromEntries(PRIMARY_PRESETS.map((p) => [p.id, p]));
  return [
    // 안방 (우상단) - 침대
    { ...createItemFromPreset(byId['bed'], 478, 212), rotation: 90 },
    // 좌상단 방 - 침대 (싱글 크기)
    { ...createItemFromPreset(byId['bed'], 82, 188), w: 1150, h: 2100, rotation: 0 },
    // 우하단 방 - 일체형 책상
    { ...createItemFromPreset(byId['l-desk'], 470, 406), rotation: 0 },
    // 좌하단 방 - 책상
    { ...createItemFromPreset(byId['desk'], 98, 440), rotation: 0 },
    // 거실 - TV다이
    { ...createItemFromPreset(byId['tv'], 340, 233), rotation: 270 },
    // 다이닝 - 식탁
    { ...createItemFromPreset(byId['dining'], 298, 400), rotation: 0 },
    // 주방 - 냉장고 2대
    { ...createItemFromPreset(byId['fridge'], 193, 508), rotation: 0 },
    { ...createItemFromPreset(byId['fridge'], 233, 508), rotation: 0 },
    // 주방 옆 발코니 - 김치냉장고
    { ...createItemFromPreset(byId['kimchi-fridge'], 408, 524), rotation: 0 },
  ];
}
