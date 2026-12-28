export const FLOORPLAN = {
  src: 'assets/floorplan.jpg',
  width: 923,
  height: 676,
  // Calibrated from top 14,500mm dimension bar: x=157..766 => 609px / 14.5m = 42.0 px/m
  defaultPxPerMeter: 42.0,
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

export const PRIMARY_PRESETS = [
  {
    id: 'queen-bed',
    name: '퀸 침대',
    w: 1600,
    h: 2100,
    shape: 'rect',
    kind: 'bed',
    color: '#4F749B',
  },
  {
    id: 'ss-bed',
    name: '슈퍼싱글 침대',
    w: 1150,
    h: 2100,
    shape: 'rect',
    kind: 'bed',
    color: '#4F749B',
  },
  {
    id: 'kids-desk',
    name: '초중등 자녀 책상',
    w: 1200,
    h: 600,
    shape: 'rect',
    kind: 'desk',
    color: '#3F8369',
  },
  {
    id: 'l-desk-g',
    name: 'ㄱ자 책상-책장',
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
    id: 'l-desk-n',
    name: 'ㄴ자 책상-책장',
    w: 1500,
    h: 1200,
    armH: 600,
    armW: 320,
    shape: 'l-shape',
    kind: 'l-desk',
    color: '#3F8369',
    rotation: 180,
    flipX: false,
  },
  {
    id: 'fridge-fit',
    name: '냉장고 (키친핏)',
    w: 915,
    h: 700,
    shape: 'rect',
    kind: 'fridge',
    color: '#2F7B90',
  },
  {
    id: 'fridge-std',
    name: '냉장고 (일반 4도어)',
    w: 915,
    h: 900,
    shape: 'rect',
    kind: 'fridge',
    color: '#2F7B90',
  },
  {
    id: 'kimchi-fridge',
    name: '가로형 김치냉장고',
    w: 950,
    h: 680,
    shape: 'rect',
    kind: 'kimchi-fridge',
    color: '#2F7B90',
  },
  {
    id: 'dining-6',
    name: '식탁 (6인)',
    w: 1800,
    h: 850,
    shape: 'rect',
    kind: 'dining',
    color: '#C46E3B',
  },
  {
    id: 'dining-4',
    name: '식탁 (4인)',
    w: 1400,
    h: 800,
    shape: 'rect',
    kind: 'dining',
    color: '#C46E3B',
  },
  {
    id: 'tv-stand',
    name: 'TV 다이',
    w: 2000,
    h: 420,
    shape: 'rect',
    kind: 'tv',
    color: '#B5843A',
  },
];

export const EXTRA_PRESETS = [
  {
    id: 'king-bed',
    name: '킹 침대',
    w: 1800,
    h: 2100,
    shape: 'rect',
    kind: 'bed',
    color: '#4F749B',
  },
  {
    id: 'sofa-4',
    name: '4인 소파',
    w: 2800,
    h: 1000,
    shape: 'rect',
    kind: 'sofa',
    color: '#C46E3B',
  },
  {
    id: 'sofa-couch',
    name: '카우치 소파 (L)',
    w: 3000,
    h: 1700,
    armH: 950,
    armW: 1000,
    shape: 'l-shape',
    kind: 'l-sofa',
    color: '#C46E3B',
  },
  {
    id: 'bookshelf',
    name: '5단 책장',
    w: 800,
    h: 300,
    shape: 'rect',
    kind: 'shelf',
    color: '#3F8369',
  },
  {
    id: 'wardrobe',
    name: '옷장 / 장롱',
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
    id: 'vanity',
    name: '화장대',
    w: 1000,
    h: 450,
    shape: 'rect',
    kind: 'desk',
    color: '#86628A',
  },
  {
    id: 'coffee-table',
    name: '소파 테이블',
    w: 1200,
    h: 600,
    shape: 'rect',
    kind: 'table',
    color: '#B5843A',
  },
  {
    id: 'washer',
    name: '세탁기/건조기',
    w: 600,
    h: 650,
    shape: 'rect',
    kind: 'washer',
    color: '#5D666E',
  },
  {
    id: 'ac-stand',
    name: '스탠드 에어컨',
    w: 400,
    h: 400,
    shape: 'rect',
    kind: 'ac',
    color: '#5D666E',
  },
];

let uidCounter = 1;
export function nextId(prefix = 'f') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}`;
}

export function createItemFromPreset(preset, x, y) {
  return {
    id: nextId(),
    name: preset.name,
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
 * Starter layout containing all user-requested items pre-placed sensibly across the 43-pyeong plan.
 */
export function createStarterItems() {
  const byId = Object.fromEntries(PRIMARY_PRESETS.map((p) => [p.id, p]));
  return [
    // 안방 (우상단) - 퀸 침대
    { ...createItemFromPreset(byId['queen-bed'], 710, 224), rotation: 90 },
    // 좌상단 아이방 - 슈퍼싱글 침대
    { ...createItemFromPreset(byId['ss-bed'], 314, 200), rotation: 0 },
    // 우하단 방 - ㄱ자 책상-책장 일체형
    { ...createItemFromPreset(byId['l-desk-g'], 702, 418), rotation: 0 },
    // 좌하단 방 - 초중등 자녀 책상
    { ...createItemFromPreset(byId['kids-desk'], 330, 452), rotation: 0 },
    // 거실 - TV 다이 (우측 벽면)
    { ...createItemFromPreset(byId['tv-stand'], 572, 245), rotation: 270 },
    // 다이닝 - 6인 식탁
    { ...createItemFromPreset(byId['dining-6'], 530, 412), rotation: 0 },
    // 주방 - 냉장고 2대
    { ...createItemFromPreset(byId['fridge-fit'], 425, 520), name: '냉장고 1', rotation: 0 },
    { ...createItemFromPreset(byId['fridge-fit'], 465, 520), name: '냉장고 2', rotation: 0 },
    // 주방 옆 발코니 - 가로형 김치냉장고 1대
    { ...createItemFromPreset(byId['kimchi-fridge'], 640, 536), rotation: 0 },
  ];
}
