import {
  FLOORPLAN,
  COLOR_PALETTE,
  PRIMARY_PRESETS,
  EXTRA_PRESETS,
  nextId,
  createItemFromPreset,
  createStarterItems,
} from './presets.js';
import {
  renderFurnitureLayer,
  renderRulerLayer,
  renderCompassLayer,
  buildPresetThumbnailSvg,
} from './renderer.js';
import {
  initFirebaseSync,
  signInWithGoogle,
  signOutGoogle,
  savePlanToCloud,
  deletePlanFromCloud,
  getCurrentUser,
} from './firebase-sync.js';

const STORAGE_KEY = 'home_layout_43p_v2';
const MIN_SCALE = 0.32;
const MAX_SCALE = 5.0;

// -------------------- State --------------------
const state = {
  plans: [],
  activePlanId: null,
  selectedId: null,
  freeRotateMode: false,
  mode: 'select', // 'select' | 'ruler'
  rulers: [],
  draftRuler: null,
  rulerTapStart: null,
  settings: {
    pxPerMeter: FLOORPLAN.defaultPxPerMeter,
    snapMm: 50,
    showLabels: true,
    planOpacity: 100,
    flipFloorplan: false,
  },
  view: { x: 0, y: 0, scale: 1 },
  nudgeStepMm: 20,
  history: [],
  historyIdx: -1,
  cloud: {
    user: null,
    status: 'idle', // 'idle' | 'synced' | 'saving' | 'unsynced' | 'error' | 'offline'
    didInitialUpload: false,
    hasLocalEdits: false,
  },
};

// -------------------- DOM Refs --------------------
const $ = (id) => document.getElementById(id);

const dom = {
  viewport: $('viewport'),
  svg: $('stage-svg'),
  worldLayer: $('world-layer'),
  floorplanLayer: $('floorplan-layer'),
  floorplanImg: $('floorplan-img'),
  compassLayer: $('compass-layer'),
  furnitureLayer: $('furniture-layer'),
  rulerLayer: $('ruler-layer'),

  planSelect: $('plan-select'),
  headerScaleBadge: $('header-scale-badge'),
  zoomPercentLabel: $('zoom-percent-label'),
  scaleInfoText: $('scale-info-text'),

  catalogPanel: $('catalog-panel'),
  inspectorPanel: $('inspector-panel'),
  backdrop: $('backdrop'),

  btnToggleSidebar: $('btn-toggle-sidebar'),
  btnPlanMenu: $('btn-plan-menu'),
  btnModeSelect: $('btn-mode-select'),
  btnModeRuler: $('btn-mode-ruler'),
  btnSnapToggle: $('btn-snap-toggle'),
  btnLabelsToggle: $('btn-labels-toggle'),
  btnUndo: $('btn-undo'),
  btnRedo: $('btn-redo'),
  btnCloudAuth: $('btn-cloud-auth'),
  cloudAuthLabel: $('cloud-auth-label'),
  btnShare: $('btn-share'),
  btnExportPng: $('btn-export-png'),
  btnSettings: $('btn-settings'),

  presetGridPrimary: $('preset-grid-primary'),
  placedList: $('placed-list'),
  placedCountBadge: $('placed-count-badge'),

  customForm: $('custom-furniture-form'),
  customName: $('custom-name'),
  customW: $('custom-w'),
  customH: $('custom-h'),
  customArmH: $('custom-arm-h'),
  customArmW: $('custom-arm-w'),
  customLFields: $('custom-l-fields'),
  customColorSwatches: $('custom-color-swatches'),

  inspName: $('insp-name'),
  inspW: $('insp-w'),
  inspH: $('insp-h'),
  inspArmH: $('insp-arm-h'),
  inspArmW: $('insp-arm-w'),
  inspLFields: $('insp-l-fields'),
  inspRotRange: $('insp-rot-range'),
  inspRotValue: $('insp-rot-value'),
  inspColorSwatches: $('insp-color-swatches'),
  inspLocked: $('insp-locked'),
  btnInspFreeRot: $('btn-insp-free-rot'),

  rulerBanner: $('ruler-banner'),
  btnClearRulers: $('btn-clear-rulers'),
  btnExitRuler: $('btn-exit-ruler'),

  mobileIdleDock: $('mobile-idle-dock'),
  mobileSelDock: $('mobile-selection-dock'),
  mobSelName: $('mob-sel-name'),
  mobSelDims: $('mob-sel-dims'),
  mobNudgePad: $('mob-nudge-pad'),
  btnMobNudge: $('btn-mob-nudge'),
  btnMobFreeRot: $('btn-mob-free-rot'),
  btnMobileRuler: $('btn-mobile-ruler'),

  modalSave: $('modal-save'),
  saveCurrentLabel: $('save-current-label'),
  saveAsNextHint: $('save-as-next-hint'),
  inputSaveAsName: $('input-save-as-name'),
  formSaveAs: $('form-save-as'),
  btnQuickSave: $('btn-quick-save'),
  modalPlan: $('modal-plan'),
  modalSettings: $('modal-settings'),

  cloudUserName: $('cloud-user-name'),
  cloudUserEmail: $('cloud-user-email'),
  btnModalGoogleSignIn: $('btn-modal-google-signin'),
  btnModalGoogleSignOut: $('btn-modal-google-signout'),
  cloudSignedInActions: $('cloud-signed-in-actions'),
  optPlanPublic: $('opt-plan-public'),
  btnModalPushAll: $('btn-modal-push-all'),
  authPopupFallback: $('auth-popup-fallback'),
  authPopupFallbackLink: $('auth-popup-fallback-link'),

  optPlanOpacity: $('opt-plan-opacity'),
  optPlanOpacityVal: $('opt-plan-opacity-val'),
  optSnapSize: $('opt-snap-size'),
  optShowLabels: $('opt-show-labels'),
  optFlipFloorplan: $('opt-flip-floorplan'),
  optScalePx: $('opt-scale-px'),

  toast: $('toast'),
};

// -------------------- Helpers --------------------
function isMobile() {
  return window.innerWidth < 900;
}

function getActivePlan() {
  return state.plans.find((p) => p.id === state.activePlanId) || state.plans[0];
}

function getSelectedItem() {
  const plan = getActivePlan();
  return plan ? plan.items.find((it) => it.id === state.selectedId) || null : null;
}

function cloneItems(items) {
  return items.map((it) => ({ ...it }));
}

let toastTimer = null;
function showToast(msg, duration = 2400) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), duration);
}

function screenToWorld(clientX, clientY) {
  const rect = dom.viewport.getBoundingClientRect();
  return {
    x: (clientX - rect.left - state.view.x) / state.view.scale,
    y: (clientY - rect.top - state.view.y) / state.view.scale,
  };
}

function getViewportWorldCenter() {
  const rect = dom.viewport.getBoundingClientRect();
  return {
    x: (rect.width / 2 - state.view.x) / state.view.scale,
    y: (rect.height / 2 - state.view.y) / state.view.scale,
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function snapCoord(pxVal) {
  const snapMm = state.settings.snapMm;
  if (!snapMm) return pxVal;
  const stepPx = (snapMm * state.settings.pxPerMeter) / 1000;
  return Math.round(pxVal / stepPx) * stepPx;
}

// -------------------- Persistence, Cloud Sync & History --------------------
function saveToStorage() {
  try {
    const payload = {
      plans: state.plans.map((p) => ({
        id: p.id,
        name: p.name,
        items: p.items,
        ownerId: p.ownerId || null,
        isPublic: p.isPublic !== false,
        isDefault: Boolean(p.isDefault),
        fromCloud: Boolean(p.fromCloud),
      })),
      activePlanId: state.activePlanId,
      settings: state.settings,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('localStorage save failed:', err);
  }
}

function updateCloudUI(statusOverride, labelOverride) {
  if (statusOverride) state.cloud.status = statusOverride;
  const u = state.cloud.user;
  const pill = dom.btnCloudAuth;
  pill.classList.remove('synced', 'saving', 'unsynced', 'error');

  if (u) {
    const st = state.cloud.status;
    if (st === 'saving') {
      pill.classList.add('saving');
      dom.cloudAuthLabel.textContent = labelOverride || '저장 중';
    } else if (st === 'error') {
      pill.classList.add('error');
      dom.cloudAuthLabel.textContent = labelOverride || '동기화 오류';
    } else {
      pill.classList.add('synced');
      dom.cloudAuthLabel.textContent = labelOverride || '동기화됨';
    }

    dom.cloudUserName.textContent = u.displayName || 'Google 계정';
    dom.cloudUserEmail.textContent = u.email || '로그인됨';
    dom.btnModalGoogleSignIn.classList.add('hidden');
    dom.btnModalGoogleSignOut.classList.remove('hidden');
    dom.cloudSignedInActions.classList.remove('hidden');
    dom.authPopupFallback.classList.add('hidden');

    const cur = getActivePlan();
    if (cur) dom.optPlanPublic.checked = cur.isPublic !== false;
  } else {
    if (state.cloud.hasLocalEdits) {
      pill.classList.add('unsynced');
      dom.cloudAuthLabel.textContent = '로그인·저장';
    } else {
      dom.cloudAuthLabel.textContent = '로그인';
    }
    dom.cloudUserName.textContent = '로그인되지 않음';
    dom.cloudUserEmail.textContent = 'Google 로그인 시 폰·PC 실시간 동기화';
    dom.btnModalGoogleSignIn.classList.remove('hidden');
    dom.btnModalGoogleSignOut.classList.add('hidden');
    dom.cloudSignedInActions.classList.add('hidden');
  }
}

let cloudSaveTimer = null;
function scheduleCloudSave(plan, immediate = false) {
  if (!plan) return;
  const user = getCurrentUser();
  if (!user) {
    state.cloud.hasLocalEdits = true;
    updateCloudUI();
    return;
  }

  // If editing another user's public plan, fork cleanly to own UID so writes never fail permissions
  if (plan.ownerId && plan.ownerId !== user.uid) {
    plan.id = nextId('plan');
    plan.ownerId = user.uid;
    plan.isPublic = true;
    state.activePlanId = plan.id;
    saveToStorage();
    renderPlanSelect();
  } else {
    plan.ownerId = user.uid;
  }

  const doSave = async () => {
    const ok = await savePlanToCloud(plan, state.settings);
    if (ok) {
      plan.fromCloud = true;
      state.cloud.hasLocalEdits = false;
      saveToStorage();
    }
  };

  clearTimeout(cloudSaveTimer);
  if (immediate) {
    doSave();
  } else {
    updateCloudUI('saving', '저장 중');
    cloudSaveTimer = setTimeout(doSave, 550);
  }
}

async function pushAllLocalPlansToCloud(silent = false) {
  const user = getCurrentUser();
  if (!user) return;
  let saved = 0;
  for (const plan of state.plans) {
    if (plan.ownerId && plan.ownerId !== user.uid) continue;
    plan.ownerId = user.uid;
    if (plan.isPublic === undefined) plan.isPublic = true;
    const ok = await savePlanToCloud(plan, state.settings);
    if (ok) {
      plan.fromCloud = true;
      saved += 1;
    }
  }
  state.cloud.hasLocalEdits = false;
  saveToStorage();
  updateCloudUI('synced', '동기화됨');
  if (!silent && saved > 0) {
    showToast(`배치안 ${saved}개를 클라우드 DB에 저장했습니다`);
  }
}

async function triggerGoogleSignIn() {
  try {
    const user = await signInWithGoogle();
    if (user) {
      showToast(`${user.displayName || 'Google'} 계정으로 연결되었습니다`);
    }
  } catch (err) {
    if (err?.code !== 'auth/popup-closed-by-user') {
      showToast('로그인 팝업을 확인해 주세요');
    }
  }
}

function handleCloudPlansChange({ plans: cloudPlans, ownedCount, publicReady, ownedReady, user }) {
  // First-time sign-in with an empty cloud DB: upload local plans (including recovered 1안!) immediately
  if (user && ownedReady && ownedCount === 0 && !state.cloud.didInitialUpload) {
    state.cloud.didInitialUpload = true;
    if (state.plans.length > 0) {
      pushAllLocalPlansToCloud(false);
    }
    return;
  }

  // If user just signed in on a device that had recovered v1/local-only unsynced plans alongside existing cloud plans, push local-only plans too
  if (user && ownedReady && ownedCount > 0 && !state.cloud.didInitialUpload) {
    state.cloud.didInitialUpload = true;
    const cloudIds = new Set(cloudPlans.map((p) => p.id));
    const cloudNames = new Set(cloudPlans.map((p) => p.name));
    const unsyncedLocals = state.plans.filter((p) => !p.fromCloud && !cloudIds.has(p.id) && p.name !== '기본 배치 A안' && !cloudNames.has(p.name));
    for (const lp of unsyncedLocals) {
      lp.ownerId = user.uid;
      lp.isPublic = true;
      savePlanToCloud(lp, state.settings);
    }
  }

  // Don't disrupt an active pointer drag
  if (typeof gesture !== 'undefined' && gesture !== null) return;
  if (!publicReady && !ownedReady) return;
  if (cloudPlans.length === 0) return;

  const cloudById = new Map(cloudPlans.map((p) => [p.id, p]));
  const hasOnlyFreshDefault = state.plans.length === 1
    && !state.plans[0].fromCloud
    && state.plans[0].name === '기본 배치 A안'
    && !state.cloud.hasLocalEdits;

  if (hasOnlyFreshDefault) {
    // New visitor or second device: immediately show the shared cloud plans, opening the default plan first!
    state.plans = cloudPlans.map((p) => ({ ...p, items: cloneItems(p.items) }));
    state.activePlanId = pickInitialPlanId(state.plans);
    const active = getActivePlan();
    if (active) {
      state.settings.pxPerMeter = active.pxPerMeter || state.settings.pxPerMeter;
      state.settings.flipFloorplan = Boolean(active.flipFloorplan);
    }
    resetHistoryForActivePlan();
    saveToStorage();
    renderAll();
    return;
  }

  // Merge cloud updates with any local-only unsynced plans
  const nextPlans = [];
  for (const cp of cloudPlans) {
    nextPlans.push({ ...cp, items: cloneItems(cp.items) });
  }
  for (const lp of state.plans) {
    if (!lp.fromCloud && !cloudById.has(lp.id)) {
      nextPlans.push(lp);
    }
  }

  state.plans = nextPlans;
  if (!state.plans.some((p) => p.id === state.activePlanId)) {
    state.activePlanId = pickInitialPlanId(state.plans);
  }
  const active = getActivePlan();
  if (active && active.fromCloud) {
    state.settings.pxPerMeter = active.pxPerMeter || state.settings.pxPerMeter;
    state.settings.flipFloorplan = Boolean(active.flipFloorplan);
  }
  if (!active || !active.items.some((i) => i.id === state.selectedId)) {
    state.selectedId = null;
  }
  resetHistoryForActivePlan();
  saveToStorage();
  renderAll();
}

function pickInitialPlanId(plans) {
  if (!Array.isArray(plans) || plans.length === 0) return null;
  const def = plans.find((p) => p.isDefault);
  return def ? def.id : plans[0].id;
}

function getNextNumberedPlanName() {
  let maxNum = 0;
  for (const p of state.plans) {
    const m = String(p.name || '').trim().match(/^(\d+)\s*안(?:\b|\s|$)/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${maxNum + 1}안`;
}

function openSaveModal() {
  const cur = getActivePlan();
  const nextName = getNextNumberedPlanName();
  if (cur) {
    dom.saveCurrentLabel.textContent = `현재 '${cur.name}'에 저장`;
  }
  dom.saveAsNextHint.textContent = `자동 추천: ${nextName}`;
  dom.inputSaveAsName.value = nextName;
  openModal(dom.modalSave);
}

async function saveAsDefaultPlan() {
  const cur = getActivePlan();
  if (!cur) return;
  const user = getCurrentUser();

  // Reuse existing default plan if owned by user (or local), otherwise create a dedicated default plan
  let defPlan = state.plans.find((p) => p.isDefault && (!p.ownerId || !user || p.ownerId === user.uid));
  const itemsCopy = cloneItems(cur.items).map((it) => ({ ...it, id: nextId() }));

  // Clear isDefault from all other plans
  const clearedCloudPlans = [];
  for (const p of state.plans) {
    if (p !== defPlan && p.isDefault) {
      p.isDefault = false;
      if (user && p.ownerId === user.uid) clearedCloudPlans.push(p);
    }
  }

  if (defPlan) {
    if (defPlan !== cur) {
      defPlan.items = itemsCopy;
    }
    defPlan.isDefault = true;
    defPlan.isPublic = true;
  } else {
    defPlan = {
      id: nextId('plan'),
      name: '기본 배치안',
      items: itemsCopy,
      ownerId: user ? user.uid : null,
      isPublic: true,
      isDefault: true,
    };
    state.plans.unshift(defPlan);
  }

  state.activePlanId = defPlan.id;
  state.selectedId = null;
  resetHistoryForActivePlan();
  saveToStorage();
  closeAllSheets();
  renderAll();

  if (user) {
    for (const oldDef of clearedCloudPlans) {
      await savePlanToCloud(oldDef, state.settings);
    }
    await savePlanToCloud(defPlan, state.settings);
    defPlan.fromCloud = true;
    saveToStorage();
    showToast('★ 기본배치안으로 클라우드 저장 완료! 이제 처음 접속 시 이 배치가 뜹니다');
  } else {
    state.cloud.hasLocalEdits = true;
    updateCloudUI();
    showToast('★ 기본배치안으로 저장됨 (모든 기기 반영은 상단 로그인을 눌러주세요)', 3200);
  }
}

function saveCurrentPlanNow() {
  const cur = getActivePlan();
  if (!cur) return;
  saveToStorage();
  closeAllSheets();
  const user = getCurrentUser();
  if (user) {
    scheduleCloudSave(cur, true);
    showToast(`'${cur.name}'을 클라우드에 저장했습니다`);
  } else {
    state.cloud.hasLocalEdits = true;
    updateCloudUI();
    showToast(`'${cur.name}' 저장됨 (클라우드 동기화는 상단 로그인을 눌러주세요)`, 3000);
  }
}

function saveAsNewPlan(rawName) {
  const cur = getActivePlan();
  if (!cur) return;
  const nextName = String(rawName || '').trim().slice(0, 60) || getNextNumberedPlanName();
  const user = getCurrentUser();
  const newPlan = {
    id: nextId('plan'),
    name: nextName,
    items: cloneItems(cur.items).map((it) => ({ ...it, id: nextId() })),
    ownerId: user ? user.uid : null,
    isPublic: true,
    isDefault: false,
  };
  state.plans.push(newPlan);
  state.activePlanId = newPlan.id;
  state.selectedId = null;
  resetHistoryForActivePlan();
  saveToStorage();
  closeAllSheets();
  renderAll();

  if (user) {
    scheduleCloudSave(newPlan, true);
    showToast(`'${newPlan.name}'으로 클라우드 저장했습니다`);
  } else {
    state.cloud.hasLocalEdits = true;
    updateCloudUI();
    showToast(`'${newPlan.name}'으로 저장됨 (클라우드 동기화는 상단 로그인을 눌러주세요)`, 3000);
  }
}

function pushHistory() {
  const plan = getActivePlan();
  if (!plan) return;
  const snap = JSON.stringify(plan.items);
  if (state.historyIdx >= 0 && state.history[state.historyIdx] === snap) return;
  state.history = state.history.slice(0, state.historyIdx + 1);
  state.history.push(snap);
  if (state.history.length > 60) state.history.shift();
  state.historyIdx = state.history.length - 1;
  updateHistoryButtons();
  saveToStorage();
  scheduleCloudSave(plan);
}

function resetHistoryForActivePlan() {
  const plan = getActivePlan();
  state.history = plan ? [JSON.stringify(plan.items)] : [];
  state.historyIdx = plan ? 0 : -1;
  updateHistoryButtons();
}

function updateHistoryButtons() {
  dom.btnUndo.disabled = state.historyIdx <= 0;
  dom.btnRedo.disabled = state.historyIdx >= state.history.length - 1;
}

function undo() {
  if (state.historyIdx <= 0) return;
  state.historyIdx -= 1;
  const plan = getActivePlan();
  plan.items = JSON.parse(state.history[state.historyIdx]);
  if (!plan.items.some((i) => i.id === state.selectedId)) state.selectedId = null;
  updateHistoryButtons();
  saveToStorage();
  scheduleCloudSave(plan);
  renderAll();
}

function redo() {
  if (state.historyIdx >= state.history.length - 1) return;
  state.historyIdx += 1;
  const plan = getActivePlan();
  plan.items = JSON.parse(state.history[state.historyIdx]);
  if (!plan.items.some((i) => i.id === state.selectedId)) state.selectedId = null;
  updateHistoryButtons();
  saveToStorage();
  scheduleCloudSave(plan);
  renderAll();
}

// -------------------- URL Hash Share --------------------
function encodePlanForHash(plan) {
  const compact = {
    n: plan.name,
    s: state.settings.pxPerMeter,
    f: state.settings.flipFloorplan ? 1 : 0,
    i: plan.items.map((it) => [
      it.name,
      it.w,
      it.h,
      Math.round(it.x * 10) / 10,
      Math.round(it.y * 10) / 10,
      Math.round(it.rotation),
      it.shape === 'l-shape' ? 1 : 0,
      it.kind,
      it.color,
      it.flipX ? 1 : 0,
      it.armW || 320,
      it.armH || 600,
      it.locked ? 1 : 0,
    ]),
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodePlanFromHash(token) {
  const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!data || !Array.isArray(data.i)) throw new Error('Invalid plan payload');
  return {
    name: String(data.n || '공유된 배치안'),
    pxPerMeter: Number(data.s) || FLOORPLAN.defaultPxPerMeter,
    flipFloorplan: Boolean(data.f),
    items: data.i.map((row) => ({
      id: nextId(),
      name: String(row[0] || '가구'),
      w: Number(row[1]) || 1000,
      h: Number(row[2]) || 600,
      x: Number(row[3]) || 460,
      y: Number(row[4]) || 340,
      rotation: Number(row[5]) || 0,
      shape: row[6] ? 'l-shape' : 'rect',
      kind: String(row[7] || 'custom'),
      color: String(row[8] || '#4F749B'),
      flipX: Boolean(row[9]),
      armW: Number(row[10]) || 320,
      armH: Number(row[11]) || 600,
      locked: Boolean(row[12]),
    })),
  };
}

async function copyShareUrl() {
  const plan = getActivePlan();
  if (!plan) return;
  try {
    const token = encodePlanForHash(plan);
    const url = `${window.location.origin}${window.location.pathname}#plan=${token}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast('공유 링크를 복사했습니다! 카톡·메모에 붙여넣기 하세요');
    } else {
      window.prompt('아래 공유 링크를 복사하세요:', url);
    }
  } catch (err) {
    console.error(err);
    showToast('공유 링크 생성에 실패했습니다');
  }
}

// -------------------- View Transform & Fit --------------------
function applyViewTransform() {
  const { x, y, scale } = state.view;
  dom.worldLayer.setAttribute('transform', `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})`);
  dom.zoomPercentLabel.textContent = `${Math.round(scale * 100)}%`;
}

function fitToViewport(animate = false) {
  const rect = dom.viewport.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const padX = isMobile() ? 16 : 44;
  const padTop = isMobile() ? 46 : 44;
  const padBottom = isMobile() ? 88 : 44;
  const availW = Math.max(120, rect.width - padX * 2);
  const availH = Math.max(120, rect.height - padTop - padBottom);
  const scale = clamp(Math.min(availW / FLOORPLAN.width, availH / FLOORPLAN.height), MIN_SCALE, 2.2);
  state.view.scale = scale;
  state.view.x = (rect.width - FLOORPLAN.width * scale) / 2;
  state.view.y = padTop + (availH - FLOORPLAN.height * scale) / 2;
  applyViewTransform();
  renderCanvasLayers();
}

function zoomAt(clientX, clientY, factor) {
  const rect = dom.viewport.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const wx = (sx - state.view.x) / state.view.scale;
  const wy = (sy - state.view.y) / state.view.scale;
  const nextScale = clamp(state.view.scale * factor, MIN_SCALE, MAX_SCALE);
  state.view.scale = nextScale;
  state.view.x = sx - wx * nextScale;
  state.view.y = sy - wy * nextScale;
  applyViewTransform();
  renderCanvasLayers();
}

// -------------------- Rendering --------------------
function applyFloorplanVisuals() {
  dom.floorplanImg.setAttribute('opacity', String(state.settings.planOpacity / 100));
  if (state.settings.flipFloorplan) {
    dom.floorplanLayer.setAttribute('transform', `translate(${FLOORPLAN.width}, 0) scale(-1, 1)`);
  } else {
    dom.floorplanLayer.removeAttribute('transform');
  }
  renderCompassLayer(dom.compassLayer, {
    northAngleDeg: FLOORPLAN.northAngleDeg,
    flipFloorplan: state.settings.flipFloorplan,
    floorplanWidth: FLOORPLAN.width,
  });
  const scaleDesc = `${Math.round((491.4 / state.settings.pxPerMeter) * 1000).toLocaleString('ko-KR')}mm 실측`;
  dom.headerScaleBadge.textContent = scaleDesc;
  dom.scaleInfoText.textContent = `실내 가로 ${scaleDesc} · 베란다 북서향`;
}

function renderCanvasLayers() {
  const plan = getActivePlan();
  if (!plan) return;
  renderFurnitureLayer(dom.furnitureLayer, plan.items, {
    pxPerMeter: state.settings.pxPerMeter,
    selectedId: state.selectedId,
    showLabels: state.settings.showLabels,
    viewScale: state.view.scale,
    showRotateHandle: state.freeRotateMode,
  });
  renderRulerLayer(dom.rulerLayer, state.rulers, state.draftRuler, {
    pxPerMeter: state.settings.pxPerMeter,
    viewScale: state.view.scale,
  });
}

function renderPlanSelect() {
  dom.planSelect.innerHTML = '';
  for (const plan of state.plans) {
    const opt = document.createElement('option');
    opt.value = plan.id;
    opt.textContent = plan.isDefault ? `★ ${plan.name}` : plan.name;
    if (plan.id === state.activePlanId) opt.selected = true;
    dom.planSelect.appendChild(opt);
  }
}

function renderPlacedList() {
  const plan = getActivePlan();
  const items = plan ? plan.items : [];
  dom.placedCountBadge.textContent = String(items.length);
  dom.placedList.innerHTML = '';

  if (items.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'helper-note';
    empty.style.padding = '12px 4px';
    empty.textContent = '배치된 가구가 없습니다. 기본/프리셋 탭에서 가구를 추가해 보세요.';
    dom.placedList.appendChild(empty);
    return;
  }

  for (const it of items) {
    const li = document.createElement('li');
    li.className = `placed-item${it.id === state.selectedId ? ' selected' : ''}`;
    li.innerHTML = `
      <div class="placed-item-left">
        <span class="placed-dot" style="background:${it.color}"></span>
        <div class="placed-meta">
          <strong>${escapeHtml(it.name)}${it.locked ? ' 🔒' : ''}</strong>
          <span>${it.w}×${it.h} mm · ${Math.round(it.rotation)}°</span>
        </div>
      </div>
      <button type="button" class="placed-del-btn" aria-label="${escapeHtml(it.name)} 삭제" title="삭제">✕</button>
    `;
    li.addEventListener('click', (e) => {
      if (e.target.closest('.placed-del-btn')) {
        deleteItem(it.id);
        return;
      }
      selectItem(it.id);
      if (isMobile()) closeAllSheets();
    });
    dom.placedList.appendChild(li);
  }
}

function renderInspectorAndMobileDock() {
  const item = getSelectedItem();

  if (!item) {
    state.freeRotateMode = false;
    dom.inspectorPanel.classList.add('hidden');
    dom.inspectorPanel.classList.remove('mobile-open');
    dom.mobileSelDock.classList.add('hidden');
    dom.mobNudgePad.classList.add('hidden');
    dom.btnMobNudge.classList.remove('active');
    dom.btnMobFreeRot.classList.remove('active');
    dom.btnInspFreeRot.classList.remove('active');
    dom.mobileIdleDock.classList.remove('hidden');
    return;
  }

  // Mobile floating selection dock
  dom.mobileIdleDock.classList.add('hidden');
  dom.mobileSelDock.classList.remove('hidden');
  dom.mobSelName.textContent = item.name + (item.locked ? ' 🔒' : '');
  dom.mobSelDims.textContent = `${item.w} × ${item.h} mm · ${Math.round(item.rotation)}°`;
  dom.btnMobFreeRot.classList.toggle('active', state.freeRotateMode && !item.locked);
  dom.btnInspFreeRot.classList.toggle('active', state.freeRotateMode && !item.locked);

  // Desktop right panel (auto open) / Mobile inspector stays closed until "편집" tapped
  if (!isMobile()) {
    dom.inspectorPanel.classList.remove('hidden');
  }

  dom.inspName.value = item.name;
  dom.inspW.value = item.w;
  dom.inspH.value = item.h;
  dom.inspRotRange.value = Math.round(((item.rotation % 360) + 360) % 360);
  dom.inspRotValue.textContent = `${Math.round(((item.rotation % 360) + 360) % 360)}°`;
  dom.inspLocked.checked = Boolean(item.locked);

  if (item.shape === 'l-shape') {
    dom.inspLFields.classList.remove('hidden');
    dom.inspArmH.value = item.armH || 600;
    dom.inspArmW.value = item.armW || 320;
  } else {
    dom.inspLFields.classList.add('hidden');
  }

  // Update active color swatch
  dom.inspColorSwatches.querySelectorAll('.color-swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color === item.color);
  });
}

function syncToolbarControls() {
  const isRuler = state.mode === 'ruler';
  dom.btnModeSelect.classList.toggle('active', !isRuler);
  dom.btnModeRuler.classList.toggle('active', isRuler);
  dom.btnMobileRuler.classList.toggle('active', isRuler);
  dom.viewport.classList.toggle('ruler-mode', isRuler);
  dom.rulerBanner.classList.toggle('hidden', !isRuler);

  dom.btnSnapToggle.classList.toggle('active', state.settings.snapMm > 0);
  dom.btnSnapToggle.querySelector('span').textContent = state.settings.snapMm > 0
    ? `스냅 ${state.settings.snapMm}mm`
    : '스냅 끄기';
  dom.btnLabelsToggle.classList.toggle('active', state.settings.showLabels);

  dom.optPlanOpacity.value = state.settings.planOpacity;
  dom.optPlanOpacityVal.textContent = `${state.settings.planOpacity}%`;
  dom.optSnapSize.value = String(state.settings.snapMm);
  dom.optShowLabels.checked = state.settings.showLabels;
  dom.optFlipFloorplan.checked = state.settings.flipFloorplan;
  dom.optScalePx.value = state.settings.pxPerMeter.toFixed(1);
}

function renderAll() {
  applyFloorplanVisuals();
  applyViewTransform();
  renderPlanSelect();
  renderCanvasLayers();
  renderPlacedList();
  renderInspectorAndMobileDock();
  syncToolbarControls();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// -------------------- Item Operations --------------------
function selectItem(id) {
  if (state.selectedId !== id) {
    state.freeRotateMode = false;
  }
  state.selectedId = id;
  renderCanvasLayers();
  renderPlacedList();
  renderInspectorAndMobileDock();
}

function toggleFreeRotate() {
  const item = getSelectedItem();
  if (!item) return;
  if (item.locked) {
    showToast('위치가 고정된 가구입니다. 잠금을 먼저 해제하세요');
    return;
  }
  state.freeRotateMode = !state.freeRotateMode;
  renderCanvasLayers();
  renderInspectorAndMobileDock();
  if (state.freeRotateMode) {
    showToast('자유회전 ON · 상단 원형 핸들을 드래그해 회전하세요', 2200);
  }
}

function addItemFromPreset(preset) {
  const plan = getActivePlan();
  if (!plan) return;
  const center = getViewportWorldCenter();
  // Slight offset if stacking multiple items at center
  const jitter = (plan.items.length % 5) * 6;
  const x = clamp(center.x + jitter, 60, FLOORPLAN.width - 60);
  const y = clamp(center.y + jitter, 60, FLOORPLAN.height - 60);
  const item = createItemFromPreset(preset, x, y);
  plan.items.push(item);
  state.selectedId = item.id;
  setMode('select');
  pushHistory();
  renderAll();
  if (isMobile()) closeAllSheets();
  showToast(`${item.name} (${item.w}×${item.h}mm) 추가됨`);
}

function rotateSelected(deltaDeg) {
  const item = getSelectedItem();
  if (!item || item.locked) return;
  item.rotation = (((item.rotation + deltaDeg) % 360) + 360) % 360;
  pushHistory();
  renderCanvasLayers();
  renderPlacedList();
  renderInspectorAndMobileDock();
}

function flipSelected() {
  const item = getSelectedItem();
  if (!item || item.locked) return;
  if (item.shape === 'l-shape') {
    item.flipX = !item.flipX;
    showToast(item.flipX ? '좌측 책장형으로 반전됨' : '우측 책장형으로 반전됨');
  } else {
    item.rotation = (item.rotation + 180) % 360;
    showToast('180° 방향 반전됨');
  }
  pushHistory();
  renderCanvasLayers();
  renderPlacedList();
  renderInspectorAndMobileDock();
}

function nudgeSelected(dxSign, dySign, stepMm) {
  const item = getSelectedItem();
  if (!item || item.locked) return;
  const stepPx = (stepMm * state.settings.pxPerMeter) / 1000;
  item.x += dxSign * stepPx;
  item.y += dySign * stepPx;
  pushHistory();
  renderCanvasLayers();
}

function duplicateSelected() {
  const plan = getActivePlan();
  const item = getSelectedItem();
  if (!plan || !item) return;
  const copy = {
    ...item,
    id: nextId(),
    x: item.x + 22,
    y: item.y + 22,
    locked: false,
  };
  plan.items.push(copy);
  state.selectedId = copy.id;
  pushHistory();
  renderAll();
  showToast(`${copy.name} 복제됨`);
}

function deleteItem(id) {
  const plan = getActivePlan();
  if (!plan) return;
  const idx = plan.items.findIndex((i) => i.id === id);
  if (idx === -1) return;
  const [removed] = plan.items.splice(idx, 1);
  if (state.selectedId === id) state.selectedId = null;
  pushHistory();
  renderAll();
  showToast(`${removed.name} 삭제됨`);
}

function setMode(mode) {
  state.mode = mode;
  state.draftRuler = null;
  state.rulerTapStart = null;
  if (mode === 'ruler') {
    state.selectedId = null;
  }
  syncToolbarControls();
  renderCanvasLayers();
  renderInspectorAndMobileDock();
}

// -------------------- Pointer & Touch Engine --------------------
const pointers = new Map();
let gesture = null;

function clearGestureHoldTimer(g) {
  if (g && g.holdTimer) {
    clearTimeout(g.holdTimer);
    g.holdTimer = null;
  }
}

function onPointerDown(e) {
  if (e.button === 2) return; // Ignore right click
  dom.svg.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  // 2-finger pinch zoom + pan
  if (pointers.size === 2) {
    clearGestureHoldTimer(gesture);
    // Cancel any accidental single-finger drag if 2nd finger arrived immediately
    if (gesture && gesture.type === 'drag-item' && Date.now() - gesture.startTime < 220) {
      gesture.item.x = gesture.origX;
      gesture.item.y = gesture.origY;
    }
    const pts = [...pointers.values()];
    const mx = (pts[0].x + pts[1].x) / 2;
    const my = (pts[0].y + pts[1].y) / 2;
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    const worldMid = screenToWorld(mx, my);
    gesture = {
      type: 'pinch',
      startDist: dist,
      startScale: state.view.scale,
      worldMid,
    };
    dom.viewport.classList.add('panning');
    renderCanvasLayers();
    return;
  }

  if (pointers.size > 2) return;

  const world = screenToWorld(e.clientX, e.clientY);

  // Ruler mode
  if (state.mode === 'ruler') {
    if (state.rulerTapStart) {
      // Second tap completes measurement
      const dist = Math.hypot(world.x - state.rulerTapStart.x, world.y - state.rulerTapStart.y);
      if (dist > 3) {
        state.rulers.push({ x1: state.rulerTapStart.x, y1: state.rulerTapStart.y, x2: world.x, y2: world.y });
      }
      state.rulerTapStart = null;
      state.draftRuler = null;
      renderCanvasLayers();
      return;
    }
    gesture = {
      type: 'ruler-drag',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startWorld: world,
      moved: false,
    };
    state.draftRuler = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
    renderCanvasLayers();
    return;
  }

  // Rotation handle hit test (strictly gated on explicit freeRotateMode)
  if (state.freeRotateMode) {
    const rotTarget = e.target.closest('[data-rotate-id]');
    if (rotTarget) {
      const id = rotTarget.getAttribute('data-rotate-id');
      const item = getActivePlan().items.find((it) => it.id === id);
      if (item && !item.locked) {
        gesture = {
          type: 'rotate-item',
          item,
          origRot: item.rotation,
          changed: false,
        };
        return;
      }
    }
  }

  // Furniture item hit test
  const itemTarget = e.target.closest('.furniture-group[data-id]');
  if (itemTarget) {
    const id = itemTarget.getAttribute('data-id');
    const item = getActivePlan().items.find((it) => it.id === id);
    if (item) {
      const isTouch = e.pointerType === 'touch';

      // On mobile/touch: if item is NOT already selected, distinguish canvas panning vs selecting!
      // Swiping immediately pans the floor plan; short tap selects it; holding 280ms grabs it to move.
      if (isTouch && state.selectedId !== id) {
        const pending = {
          type: 'touch-item-pending',
          item,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origViewX: state.view.x,
          origViewY: state.view.y,
          origX: item.x,
          origY: item.y,
          startTime: Date.now(),
          moved: false,
          holdTimer: null,
        };
        pending.holdTimer = setTimeout(() => {
          if (gesture !== pending || pending.type !== 'touch-item-pending') return;
          pending.holdTimer = null;
          selectItem(item.id);
          if (navigator.vibrate) navigator.vibrate(12);
          if (!item.locked) {
            pending.type = 'drag-item';
            pending.origX = item.x;
            pending.origY = item.y;
          }
        }, 280);
        gesture = pending;
        return;
      }

      // Desktop mouse OR already-selected touch item
      if (state.selectedId !== id) {
        selectItem(id);
      }
      if (!item.locked) {
        gesture = {
          type: 'drag-item',
          item,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origX: item.x,
          origY: item.y,
          startTime: Date.now(),
          moved: false,
        };
      }
      return;
    }
  }

  // Empty canvas pan
  gesture = {
    type: 'pan',
    startClientX: e.clientX,
    startClientY: e.clientY,
    origViewX: state.view.x,
    origViewY: state.view.y,
    moved: false,
  };
  dom.viewport.classList.add('panning');
}

function onPointerMove(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (!gesture) return;

  if (gesture.type === 'pinch' && pointers.size === 2) {
    const pts = [...pointers.values()];
    const mx = (pts[0].x + pts[1].x) / 2;
    const my = (pts[0].y + pts[1].y) / 2;
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    const rect = dom.viewport.getBoundingClientRect();
    const sx = mx - rect.left;
    const sy = my - rect.top;
    const nextScale = clamp(gesture.startScale * (dist / gesture.startDist), MIN_SCALE, MAX_SCALE);
    state.view.scale = nextScale;
    state.view.x = sx - gesture.worldMid.x * nextScale;
    state.view.y = sy - gesture.worldMid.y * nextScale;
    applyViewTransform();
    renderCanvasLayers();
    return;
  }

  // Touch on unselected furniture: immediate drag pans the floor plan instead of moving furniture!
  if (gesture.type === 'touch-item-pending') {
    const dx = e.clientX - gesture.startClientX;
    const dy = e.clientY - gesture.startClientY;
    if (Math.hypot(dx, dy) >= 8) {
      clearGestureHoldTimer(gesture);
      gesture.type = 'pan';
      gesture.moved = true;
      dom.viewport.classList.add('panning');
      state.view.x = gesture.origViewX + dx;
      state.view.y = gesture.origViewY + dy;
      applyViewTransform();
    }
    return;
  }

  if (gesture.type === 'pan') {
    const dx = e.clientX - gesture.startClientX;
    const dy = e.clientY - gesture.startClientY;
    if (Math.hypot(dx, dy) > 4) gesture.moved = true;
    state.view.x = gesture.origViewX + dx;
    state.view.y = gesture.origViewY + dy;
    applyViewTransform();
    return;
  }

  if (gesture.type === 'drag-item') {
    const dx = e.clientX - gesture.startClientX;
    const dy = e.clientY - gesture.startClientY;
    if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
    gesture.moved = true;
    const rawX = gesture.origX + dx / state.view.scale;
    const rawY = gesture.origY + dy / state.view.scale;
    gesture.item.x = snapCoord(rawX);
    gesture.item.y = snapCoord(rawY);
    renderCanvasLayers();
    return;
  }

  if (gesture.type === 'rotate-item') {
    const world = screenToWorld(e.clientX, e.clientY);
    let deg = (Math.atan2(world.y - gesture.item.y, world.x - gesture.item.x) * 180) / Math.PI + 90;
    deg = ((deg % 360) + 360) % 360;

    // Magnetic snap to 90° and 15° unless Shift is held
    if (!e.shiftKey) {
      const nearest90 = Math.round(deg / 90) * 90;
      if (Math.abs(deg - nearest90) <= 6) {
        deg = nearest90 % 360;
      } else {
        const nearest15 = Math.round(deg / 15) * 15;
        if (Math.abs(deg - nearest15) <= 3.5) {
          deg = nearest15 % 360;
        }
      }
    }

    gesture.item.rotation = Math.round(deg);
    gesture.changed = true;
    renderCanvasLayers();
    renderInspectorAndMobileDock();
    return;
  }

  if (gesture.type === 'ruler-drag') {
    const dx = e.clientX - gesture.startClientX;
    const dy = e.clientY - gesture.startClientY;
    if (Math.hypot(dx, dy) > 8) gesture.moved = true;
    const world = screenToWorld(e.clientX, e.clientY);
    state.draftRuler = {
      x1: gesture.startWorld.x,
      y1: gesture.startWorld.y,
      x2: world.x,
      y2: world.y,
    };
    renderCanvasLayers();
  }
}

function onPointerUp(e) {
  pointers.delete(e.pointerId);
  dom.viewport.classList.remove('panning');

  if (!gesture) return;
  clearGestureHoldTimer(gesture);

  if (gesture.type === 'pinch') {
    if (pointers.size < 2) gesture = null;
    return;
  }

  if (gesture.type === 'touch-item-pending') {
    // Quick tap on unselected furniture selects it cleanly
    selectItem(gesture.item.id);
    gesture = null;
    return;
  }

  if (gesture.type === 'pan' && !gesture.moved) {
    if (state.selectedId) selectItem(null);
  } else if (gesture.type === 'drag-item' && gesture.moved) {
    pushHistory();
    renderPlacedList();
  } else if (gesture.type === 'rotate-item' && gesture.changed) {
    pushHistory();
    renderPlacedList();
  } else if (gesture.type === 'ruler-drag') {
    if (gesture.moved && state.draftRuler) {
      state.rulers.push({ ...state.draftRuler });
      state.draftRuler = null;
      state.rulerTapStart = null;
    } else {
      // Short tap: anchor start point for 2-tap measurement
      state.rulerTapStart = gesture.startWorld;
      showToast('끝 지점을 탭하세요', 1400);
    }
    renderCanvasLayers();
  }

  gesture = null;
}

function onWheel(e) {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
  zoomAt(e.clientX, e.clientY, factor);
}

// -------------------- Export PNG --------------------
async function exportPng() {
  const plan = getActivePlan();
  if (!plan) return;
  try {
    const scaleOut = 2;
    const footerH = 44 * scaleOut;
    const canvas = document.createElement('canvas');
    canvas.width = FLOORPLAN.width * scaleOut;
    canvas.height = FLOORPLAN.height * scaleOut + footerH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw floor plan image
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = FLOORPLAN.src;
    });

    ctx.save();
    ctx.globalAlpha = state.settings.planOpacity / 100;
    if (state.settings.flipFloorplan) {
      ctx.translate(FLOORPLAN.width * scaleOut, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, 0, 0, FLOORPLAN.width * scaleOut, FLOORPLAN.height * scaleOut);
    ctx.restore();

    // Render clean SVG overlay (no selection box)
    const tempSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    tempSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    tempSvg.setAttribute('width', String(FLOORPLAN.width * scaleOut));
    tempSvg.setAttribute('height', String(FLOORPLAN.height * scaleOut));
    tempSvg.setAttribute('viewBox', `0 0 ${FLOORPLAN.width} ${FLOORPLAN.height}`);

    const cLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const fLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const rLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    tempSvg.appendChild(cLayer);
    tempSvg.appendChild(fLayer);
    tempSvg.appendChild(rLayer);

    renderCompassLayer(cLayer, {
      northAngleDeg: FLOORPLAN.northAngleDeg,
      flipFloorplan: state.settings.flipFloorplan,
      floorplanWidth: FLOORPLAN.width,
    });
    renderFurnitureLayer(fLayer, plan.items, {
      pxPerMeter: state.settings.pxPerMeter,
      selectedId: null,
      showLabels: state.settings.showLabels,
      viewScale: 1,
    });
    renderRulerLayer(rLayer, state.rulers, null, {
      pxPerMeter: state.settings.pxPerMeter,
      viewScale: 1,
    });

    const svgStr = new XMLSerializer().serializeToString(tempSvg);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);

    const overlayImg = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = svgUrl;
    });
    ctx.drawImage(overlayImg, 0, 0);
    URL.revokeObjectURL(svgUrl);

    // Crisp footer caption bar
    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(0, FLOORPLAN.height * scaleOut, canvas.width, footerH);
    ctx.strokeStyle = '#E4E0D8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, FLOORPLAN.height * scaleOut);
    ctx.lineTo(canvas.width, FLOORPLAN.height * scaleOut);
    ctx.stroke();

    ctx.fillStyle = '#1C1B18';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`43평 가구 배치 · ${plan.name}`, 32, FLOORPLAN.height * scaleOut + 54);
    ctx.fillStyle = '#66625A';
    ctx.font = '22px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`실내 가로 11,700mm · 가구 ${plan.items.length}개`, canvas.width - 32, FLOORPLAN.height * scaleOut + 54);

    const a = document.createElement('a');
    const safeName = plan.name.replace(/[^\w가-힣-]+/g, '_');
    a.download = `43평_가구배치_${safeName}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    showToast('고해상도 PNG 이미지를 저장했습니다');
  } catch (err) {
    console.error(err);
    showToast('이미지 저장 중 오류가 발생했습니다');
  }
}

// -------------------- Sheets & Modals --------------------
function openModal(modalEl) {
  closeAllSheets();
  modalEl.classList.remove('hidden');
  dom.backdrop.classList.remove('hidden');
}

function closeAllSheets() {
  dom.catalogPanel.classList.remove('mobile-open');
  dom.inspectorPanel.classList.remove('mobile-open');
  dom.modalSave.classList.add('hidden');
  dom.modalPlan.classList.add('hidden');
  dom.modalSettings.classList.add('hidden');
  dom.backdrop.classList.add('hidden');
}

function openMobileCatalog() {
  closeAllSheets();
  dom.catalogPanel.classList.add('mobile-open');
  dom.backdrop.classList.remove('hidden');
}

function openMobileInspector() {
  closeAllSheets();
  dom.inspectorPanel.classList.remove('hidden');
  dom.inspectorPanel.classList.add('mobile-open');
  dom.backdrop.classList.remove('hidden');
}

// -------------------- Catalog & Swatches Setup --------------------
function buildCatalogUI() {
  const renderGrid = (container, list) => {
    container.innerHTML = '';
    for (const p of list) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'preset-card';

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'preset-thumb';
      thumbWrap.appendChild(buildPresetThumbnailSvg(p));

      const name = document.createElement('span');
      name.className = 'preset-name';
      name.textContent = p.name;

      const dims = document.createElement('span');
      dims.className = 'preset-dims';
      dims.textContent = `${p.w} × ${p.h} mm`;

      card.append(thumbWrap, name, dims);
      card.addEventListener('click', () => addItemFromPreset(p));
      container.appendChild(card);
    }
  };

  renderGrid(dom.presetGridPrimary, PRIMARY_PRESETS);

  // Build swatches for custom form and inspector
  let customColor = COLOR_PALETTE[0].hex;
  const renderSwatches = (container, onPick, initialHex) => {
    container.innerHTML = '';
    for (const c of COLOR_PALETTE) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `color-swatch${c.hex === initialHex ? ' active' : ''}`;
      b.style.background = c.hex;
      b.dataset.color = c.hex;
      b.title = c.name;
      b.setAttribute('aria-label', c.name);
      b.addEventListener('click', () => {
        container.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('active'));
        b.classList.add('active');
        onPick(c.hex);
      });
      container.appendChild(b);
    }
  };

  renderSwatches(dom.customColorSwatches, (hex) => {
    customColor = hex;
  }, customColor);

  renderSwatches(dom.inspColorSwatches, (hex) => {
    const item = getSelectedItem();
    if (!item) return;
    item.color = hex;
    pushHistory();
    renderCanvasLayers();
    renderPlacedList();
  }, COLOR_PALETTE[0].hex);

  // Custom shape toggle
  let customShape = 'rect';
  dom.customForm.querySelectorAll('.shape-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      dom.customForm.querySelectorAll('.shape-opt').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      customShape = btn.dataset.shape;
      dom.customLFields.classList.toggle('hidden', customShape !== 'l-shape');
      if (customShape === 'l-shape') {
        dom.customW.value = '1500';
        dom.customH.value = '1200';
      } else {
        dom.customW.value = '1200';
        dom.customH.value = '600';
      }
    });
  });

  dom.customForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = dom.customName.value.trim() || (customShape === 'l-shape' ? '맞춤 ㄱ자 가구' : '맞춤 가구');
    const w = clamp(Number(dom.customW.value) || 1000, 150, 6000);
    const h = clamp(Number(dom.customH.value) || 600, 150, 6000);
    const armH = clamp(Number(dom.customArmH.value) || 600, 200, h - 100);
    const armW = clamp(Number(dom.customArmW.value) || 320, 200, w - 100);

    addItemFromPreset({
      name,
      w,
      h,
      armH,
      armW,
      shape: customShape,
      kind: customShape === 'l-shape' ? 'l-desk' : 'custom',
      color: customColor,
    });
    dom.customName.value = '';
  });
}

// -------------------- Event Bindings --------------------
function bindEvents() {
  // SVG Stage Pointer & Wheel (keeps floating controls independent of canvas pan/deselect)
  dom.svg.addEventListener('pointerdown', onPointerDown);
  dom.svg.addEventListener('pointermove', onPointerMove);
  dom.svg.addEventListener('pointerup', onPointerUp);
  dom.svg.addEventListener('pointercancel', onPointerUp);
  dom.svg.addEventListener('wheel', onWheel, { passive: false });

  // Prevent mobile browsers (Chrome, Samsung Internet, Safari, KakaoTalk) from showing
  // "이미지 저장 / 다운로드" context menu when holding a finger on furniture for fine positioning
  const blockNativeCallout = (e) => e.preventDefault();
  dom.svg.addEventListener('contextmenu', blockNativeCallout);
  dom.svg.addEventListener('selectstart', blockNativeCallout);
  dom.svg.addEventListener('dragstart', blockNativeCallout);
  dom.svg.addEventListener('touchstart', blockNativeCallout, { passive: false });
  dom.viewport.addEventListener('contextmenu', blockNativeCallout);

  // Sidebar collapse & tabs
  dom.btnToggleSidebar.addEventListener('click', () => {
    dom.catalogPanel.classList.toggle('collapsed');
  });

  document.querySelectorAll('.panel-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.panel-tab').forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      const target = tab.dataset.tab;
      ['presets', 'custom', 'placed'].forEach((name) => {
        $(`tab-${name}`).classList.toggle('active', name === target);
      });
    });
  });

  $('btn-close-catalog').addEventListener('click', closeAllSheets);
  $('btn-close-inspector').addEventListener('click', () => {
    if (isMobile()) {
      closeAllSheets();
    } else {
      selectItem(null);
    }
  });
  dom.backdrop.addEventListener('click', closeAllSheets);
  document.querySelectorAll('.modal-close').forEach((b) => b.addEventListener('click', closeAllSheets));

  // Topbar Modes & Toggles
  dom.btnModeSelect.addEventListener('click', () => setMode('select'));
  dom.btnModeRuler.addEventListener('click', () => setMode(state.mode === 'ruler' ? 'select' : 'ruler'));
  dom.btnClearRulers.addEventListener('click', () => {
    state.rulers = [];
    state.draftRuler = null;
    state.rulerTapStart = null;
    renderCanvasLayers();
  });
  dom.btnExitRuler.addEventListener('click', () => setMode('select'));

  dom.btnSnapToggle.addEventListener('click', () => {
    const cycle = [50, 10, 0];
    const next = cycle[(cycle.indexOf(state.settings.snapMm) + 1) % cycle.length];
    state.settings.snapMm = next;
    saveToStorage();
    syncToolbarControls();
    showToast(next ? `자석 스냅: ${next}mm` : '자석 스냅 끄기 (자유 이동)');
  });

  dom.btnLabelsToggle.addEventListener('click', () => {
    state.settings.showLabels = !state.settings.showLabels;
    saveToStorage();
    syncToolbarControls();
    renderCanvasLayers();
  });

  dom.btnUndo.addEventListener('click', undo);
  dom.btnRedo.addEventListener('click', redo);
  dom.btnQuickSave.addEventListener('click', openSaveModal);
  dom.btnShare.addEventListener('click', copyShareUrl);
  dom.btnExportPng.addEventListener('click', exportPng);
  dom.btnSettings.addEventListener('click', () => openModal(dom.modalSettings));

  // Quick Save Modal Controls
  $('btn-save-as-default').addEventListener('click', saveAsDefaultPlan);
  $('btn-save-current').addEventListener('click', saveCurrentPlanNow);
  dom.formSaveAs.addEventListener('submit', (e) => {
    e.preventDefault();
    saveAsNewPlan(dom.inputSaveAsName.value);
  });
  $('btn-save-modal-share').addEventListener('click', () => {
    copyShareUrl();
    closeAllSheets();
  });
  $('btn-save-modal-png').addEventListener('click', () => {
    exportPng();
    closeAllSheets();
  });

  // Zoom controls
  $('btn-zoom-in').addEventListener('click', () => {
    const rect = dom.viewport.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.25);
  });
  $('btn-zoom-out').addEventListener('click', () => {
    const rect = dom.viewport.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1 / 1.25);
  });
  $('btn-zoom-fit').addEventListener('click', () => fitToViewport());

  // Mobile Docks
  $('btn-mobile-add').addEventListener('click', openMobileCatalog);
  $('btn-mobile-save').addEventListener('click', openSaveModal);
  dom.btnMobileRuler.addEventListener('click', () => setMode(state.mode === 'ruler' ? 'select' : 'ruler'));
  $('btn-mobile-fit').addEventListener('click', () => fitToViewport());

  $('btn-mob-deselect').addEventListener('click', () => selectItem(null));
  $('btn-mob-rot-ccw').addEventListener('click', () => rotateSelected(-90));
  $('btn-mob-rot-cw').addEventListener('click', () => rotateSelected(90));
  dom.btnMobFreeRot.addEventListener('click', toggleFreeRotate);
  $('btn-mob-flip').addEventListener('click', flipSelected);
  $('btn-mob-edit').addEventListener('click', openMobileInspector);
  $('btn-mob-dup').addEventListener('click', duplicateSelected);
  $('btn-mob-del').addEventListener('click', () => {
    if (state.selectedId) deleteItem(state.selectedId);
  });
  dom.btnMobNudge.addEventListener('click', () => {
    const open = dom.mobNudgePad.classList.toggle('hidden') === false;
    dom.btnMobNudge.classList.toggle('active', open);
  });
  dom.mobNudgePad.querySelectorAll('.step-pill').forEach((p) => {
    p.addEventListener('click', () => {
      dom.mobNudgePad.querySelectorAll('.step-pill').forEach((x) => x.classList.remove('active'));
      p.classList.add('active');
      state.nudgeStepMm = Number(p.dataset.step) || 20;
    });
  });
  dom.mobNudgePad.querySelectorAll('.nudge-btn').forEach((b) => {
    b.addEventListener('click', () => {
      nudgeSelected(Number(b.dataset.dx), Number(b.dataset.dy), state.nudgeStepMm);
    });
  });

  // Inspector Edits
  dom.inspName.addEventListener('input', () => {
    const item = getSelectedItem();
    if (!item) return;
    item.name = dom.inspName.value;
    renderCanvasLayers();
    renderPlacedList();
    dom.mobSelName.textContent = item.name;
  });
  dom.inspName.addEventListener('change', pushHistory);

  const bindDimInput = (inputEl, key, minV = 150, maxV = 6000) => {
    inputEl.addEventListener('input', () => {
      const item = getSelectedItem();
      if (!item) return;
      const val = Number(inputEl.value);
      if (val >= minV && val <= maxV) {
        item[key] = val;
        renderCanvasLayers();
        renderPlacedList();
        dom.mobSelDims.textContent = `${item.w} × ${item.h} mm · ${Math.round(item.rotation)}°`;
      }
    });
    inputEl.addEventListener('change', pushHistory);
  };
  bindDimInput(dom.inspW, 'w');
  bindDimInput(dom.inspH, 'h');
  bindDimInput(dom.inspArmH, 'armH', 200, 2000);
  bindDimInput(dom.inspArmW, 'armW', 200, 2000);

  dom.inspRotRange.addEventListener('input', () => {
    const item = getSelectedItem();
    if (!item || item.locked) return;
    item.rotation = Number(dom.inspRotRange.value);
    dom.inspRotValue.textContent = `${item.rotation}°`;
    dom.mobSelDims.textContent = `${item.w} × ${item.h} mm · ${item.rotation}°`;
    renderCanvasLayers();
  });
  dom.inspRotRange.addEventListener('change', () => {
    pushHistory();
    renderPlacedList();
  });

  $('btn-insp-rot-ccw').addEventListener('click', () => rotateSelected(-90));
  $('btn-insp-rot-cw').addEventListener('click', () => rotateSelected(90));
  dom.btnInspFreeRot.addEventListener('click', toggleFreeRotate);
  $('btn-insp-flip').addEventListener('click', flipSelected);
  $('btn-insp-dup').addEventListener('click', duplicateSelected);
  $('btn-insp-del').addEventListener('click', () => {
    if (state.selectedId) {
      deleteItem(state.selectedId);
      if (isMobile()) closeAllSheets();
    }
  });
  dom.inspLocked.addEventListener('change', () => {
    const item = getSelectedItem();
    if (!item) return;
    item.locked = dom.inspLocked.checked;
    pushHistory();
    renderAll();
  });

  // Placed list quick buttons
  $('btn-load-starter').addEventListener('click', () => {
    const plan = getActivePlan();
    if (!plan) return;
    if (plan.items.length > 0 && !window.confirm('현재 가구를 모두 지우고 기본 요청 가구 세트로 채울까요?')) return;
    plan.items = createStarterItems();
    state.selectedId = null;
    pushHistory();
    renderAll();
    if (isMobile()) closeAllSheets();
    showToast('기본 가구 세트를 배치했습니다');
  });

  $('btn-clear-all').addEventListener('click', () => {
    const plan = getActivePlan();
    if (!plan || plan.items.length === 0) return;
    if (!window.confirm('현재 배치안의 모든 가구를 지울까요?')) return;
    plan.items = [];
    state.selectedId = null;
    pushHistory();
    renderAll();
    showToast('모든 가구를 비웠습니다');
  });

  // Plan Management
  dom.planSelect.addEventListener('change', () => {
    state.activePlanId = dom.planSelect.value;
    state.selectedId = null;
    resetHistoryForActivePlan();
    saveToStorage();
    renderAll();
    updateCloudUI();
  });

  dom.btnPlanMenu.addEventListener('click', () => openModal(dom.modalPlan));

  $('btn-plan-new-starter').addEventListener('click', () => {
    const p = {
      id: nextId('plan'),
      name: `배치안 ${String.fromCharCode(65 + state.plans.length)}`,
      items: createStarterItems(),
      isPublic: true,
    };
    state.plans.push(p);
    state.activePlanId = p.id;
    state.selectedId = null;
    resetHistoryForActivePlan();
    saveToStorage();
    scheduleCloudSave(p, true);
    closeAllSheets();
    renderAll();
    showToast(`'${p.name}'을 생성했습니다`);
  });

  $('btn-plan-new-empty').addEventListener('click', () => {
    const p = {
      id: nextId('plan'),
      name: `빈 배치안 ${state.plans.length + 1}`,
      items: [],
      isPublic: true,
    };
    state.plans.push(p);
    state.activePlanId = p.id;
    state.selectedId = null;
    resetHistoryForActivePlan();
    saveToStorage();
    scheduleCloudSave(p, true);
    closeAllSheets();
    renderAll();
    showToast(`'${p.name}'을 생성했습니다`);
  });

  $('btn-plan-duplicate').addEventListener('click', () => {
    const cur = getActivePlan();
    if (!cur) return;
    const p = {
      id: nextId('plan'),
      name: `${cur.name} 복사본`,
      items: cloneItems(cur.items).map((it) => ({ ...it, id: nextId() })),
      isPublic: true,
    };
    state.plans.push(p);
    state.activePlanId = p.id;
    state.selectedId = null;
    resetHistoryForActivePlan();
    saveToStorage();
    scheduleCloudSave(p, true);
    closeAllSheets();
    renderAll();
    showToast(`'${p.name}'으로 복제했습니다`);
  });

  $('btn-plan-rename').addEventListener('click', () => {
    const cur = getActivePlan();
    if (!cur) return;
    const next = window.prompt('새 배치안 이름을 입력하세요:', cur.name);
    if (next && next.trim()) {
      cur.name = next.trim().slice(0, 60);
      saveToStorage();
      scheduleCloudSave(cur, true);
      renderPlanSelect();
      showToast('배치안 이름을 변경했습니다');
    }
    closeAllSheets();
  });

  $('btn-plan-delete').addEventListener('click', () => {
    if (state.plans.length <= 1) {
      showToast('최소 1개의 배치안은 남겨두어야 합니다');
      return;
    }
    const cur = getActivePlan();
    if (!window.confirm(`'${cur.name}'을 삭제할까요?`)) return;
    state.plans = state.plans.filter((p) => p.id !== cur.id);
    state.activePlanId = state.plans[0].id;
    state.selectedId = null;
    resetHistoryForActivePlan();
    saveToStorage();
    deletePlanFromCloud(cur.id);
    closeAllSheets();
    renderAll();
    showToast('배치안을 삭제했습니다');
  });

  // Cloud Sync & Auth Controls
  dom.btnCloudAuth.addEventListener('click', () => {
    if (state.cloud.user) {
      openModal(dom.modalSettings);
    } else {
      triggerGoogleSignIn();
    }
  });
  dom.btnModalGoogleSignIn.addEventListener('click', triggerGoogleSignIn);
  dom.btnModalGoogleSignOut.addEventListener('click', async () => {
    await signOutGoogle();
    showToast('로그아웃되었습니다');
  });
  dom.btnModalPushAll.addEventListener('click', () => {
    pushAllLocalPlansToCloud(false);
  });
  dom.optPlanPublic.addEventListener('change', () => {
    const cur = getActivePlan();
    if (!cur) return;
    cur.isPublic = dom.optPlanPublic.checked;
    saveToStorage();
    scheduleCloudSave(cur, true);
    showToast(cur.isPublic ? '배치안을 공개 공유로 전환했습니다' : '배치안을 비공개로 전환했습니다');
  });

  // Settings Modal Controls
  $('btn-modal-share-url').addEventListener('click', () => {
    copyShareUrl();
    closeAllSheets();
  });
  $('btn-modal-export-png').addEventListener('click', () => {
    exportPng();
    closeAllSheets();
  });
  $('btn-modal-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ plans: state.plans, settings: state.settings }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '43평_가구배치_백업.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('JSON 백업 파일을 저장했습니다');
  });
  $('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed.plans) || parsed.plans.length === 0) throw new Error('Invalid');
      state.plans = parsed.plans;
      state.activePlanId = parsed.plans[0].id;
      if (parsed.settings) Object.assign(state.settings, parsed.settings);
      state.selectedId = null;
      resetHistoryForActivePlan();
      saveToStorage();
      closeAllSheets();
      renderAll();
      showToast('백업 파일을 불러왔습니다');
    } catch {
      showToast('올바른 백업 JSON 파일이 아닙니다');
    } finally {
      e.target.value = '';
    }
  });

  dom.optPlanOpacity.addEventListener('input', () => {
    state.settings.planOpacity = Number(dom.optPlanOpacity.value);
    dom.optPlanOpacityVal.textContent = `${state.settings.planOpacity}%`;
    applyFloorplanVisuals();
    saveToStorage();
  });
  dom.optSnapSize.addEventListener('change', () => {
    state.settings.snapMm = Number(dom.optSnapSize.value);
    saveToStorage();
    syncToolbarControls();
  });
  dom.optShowLabels.addEventListener('change', () => {
    state.settings.showLabels = dom.optShowLabels.checked;
    saveToStorage();
    syncToolbarControls();
    renderCanvasLayers();
  });
  dom.optFlipFloorplan.addEventListener('change', () => {
    state.settings.flipFloorplan = dom.optFlipFloorplan.checked;
    saveToStorage();
    applyFloorplanVisuals();
  });
  dom.optScalePx.addEventListener('change', () => {
    const val = clamp(Number(dom.optScalePx.value) || FLOORPLAN.defaultPxPerMeter, 20, 100);
    state.settings.pxPerMeter = val;
    saveToStorage();
    applyFloorplanVisuals();
    renderCanvasLayers();
  });
  $('btn-reset-scale').addEventListener('click', () => {
    state.settings.pxPerMeter = FLOORPLAN.defaultPxPerMeter;
    dom.optScalePx.value = FLOORPLAN.defaultPxPerMeter.toFixed(1);
    saveToStorage();
    applyFloorplanVisuals();
    renderCanvasLayers();
    showToast('기본 도면 축척(42.0 px/m)으로 복원했습니다');
  });

  // Keyboard Shortcuts (Desktop)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      if (state.selectedId) {
        e.preventDefault();
        duplicateSelected();
      }
      return;
    }

    if (e.key === 'Escape') {
      if (state.mode === 'ruler') setMode('select');
      else selectItem(null);
      closeAllSheets();
      return;
    }
    if (e.key.toLowerCase() === 'm') {
      setMode(state.mode === 'ruler' ? 'select' : 'ruler');
      return;
    }
    if (e.key.toLowerCase() === 'v') {
      setMode('select');
      return;
    }
    if (e.key === '0') {
      fitToViewport();
      return;
    }

    if (!state.selectedId) return;
    const step = e.shiftKey ? 100 : 10;
    if (e.key === 'ArrowLeft') { e.preventDefault(); nudgeSelected(-1, 0, step); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); nudgeSelected(1, 0, step); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); nudgeSelected(0, -1, step); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); nudgeSelected(0, 1, step); }
    else if (e.key.toLowerCase() === 'r') { e.preventDefault(); rotateSelected(e.shiftKey ? -90 : 90); }
    else if (e.key.toLowerCase() === 'f') { e.preventDefault(); flipSelected(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteItem(state.selectedId); }
  });

  window.addEventListener('resize', () => {
    renderInspectorAndMobileDock();
  });
}

// -------------------- Initialization --------------------
const LEGACY_V1_KEY = 'home_layout_43p_v1';
const LEGACY_V1_MIGRATED_KEY = 'home_layout_43p_v1_migrated';
const V1_TO_V2_DX = -232;
const V1_TO_V2_DY = -12;

function migrateLegacyV1Plans() {
  try {
    if (localStorage.getItem(LEGACY_V1_MIGRATED_KEY)) return null;
    const rawV1 = localStorage.getItem(LEGACY_V1_KEY);
    if (!rawV1) return null;
    const parsedV1 = JSON.parse(rawV1);
    if (!Array.isArray(parsedV1.plans) || parsedV1.plans.length === 0) return null;

    const idMap = new Map();
    const migratedPlans = parsedV1.plans.map((p) => {
      const newId = nextId('plan');
      idMap.set(p.id, newId);
      return {
        id: newId,
        name: String(p.name || '복구된 배치안'),
        items: Array.isArray(p.items)
          ? p.items.map((it) => ({
            ...it,
            id: nextId(),
            x: clamp((Number(it.x) || 460) + V1_TO_V2_DX, 20, FLOORPLAN.width - 20),
            y: clamp((Number(it.y) || 340) + V1_TO_V2_DY, 20, FLOORPLAN.height - 20),
          }))
          : [],
      };
    });

    localStorage.setItem(LEGACY_V1_MIGRATED_KEY, '1');
    const activeId = idMap.get(parsedV1.activePlanId) || migratedPlans[0].id;
    return { plans: migratedPlans, activePlanId: activeId };
  } catch (err) {
    console.warn('Legacy v1 migration failed:', err);
    return null;
  }
}

function loadInitialState() {
  // 1. Load saved local state
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.plans) && parsed.plans.length > 0) {
        state.plans = parsed.plans;
        const defaultPlan = parsed.plans.find((p) => p.isDefault);
        state.activePlanId = defaultPlan ? defaultPlan.id : (parsed.activePlanId || parsed.plans[0].id);
      }
      if (parsed.settings) {
        Object.assign(state.settings, parsed.settings);
      }
    }
  } catch (err) {
    console.warn('localStorage load failed:', err);
  }

  // 1b. Automatically recover & translate legacy v1 plans (e.g., "1안") to the cropped interior coordinates
  const recovered = migrateLegacyV1Plans();
  if (recovered) {
    const existingNames = new Set(state.plans.map((p) => p.name));
    const isFreshDefaultOnly = state.plans.length <= 1
      && (state.plans.length === 0 || state.plans[0].name === '기본 배치 A안');

    if (isFreshDefaultOnly) {
      state.plans = recovered.plans;
      state.activePlanId = recovered.activePlanId;
    } else {
      for (const rp of recovered.plans) {
        if (existingNames.has(rp.name)) rp.name = `${rp.name} (복구)`;
        state.plans.push(rp);
      }
      state.activePlanId = recovered.activePlanId;
    }
    state.cloud.hasLocalEdits = true;
    const activeName = state.plans.find((p) => p.id === state.activePlanId)?.name || '이전 배치안';
    setTimeout(() => showToast(`이전 배치안 '${activeName}'을 자동 복구했습니다`), 400);
  }

  // Fallback starter plan if first visit
  if (state.plans.length === 0) {
    const starter = {
      id: nextId('plan'),
      name: '기본 배치 A안',
      items: createStarterItems(),
      isPublic: true,
    };
    state.plans = [starter];
    state.activePlanId = starter.id;
  }

  // 2. Check for shared URL hash (#plan=...)
  if (window.location.hash.startsWith('#plan=')) {
    try {
      const token = window.location.hash.slice('#plan='.length);
      const shared = decodePlanFromHash(token);
      const sharedPlan = {
        id: nextId('plan'),
        name: `${shared.name} (공유)`,
        items: shared.items,
        isPublic: true,
      };
      state.plans.push(sharedPlan);
      state.activePlanId = sharedPlan.id;
      state.settings.pxPerMeter = shared.pxPerMeter;
      state.settings.flipFloorplan = shared.flipFloorplan;
      state.cloud.hasLocalEdits = true;
      history.replaceState(null, '', window.location.pathname + window.location.search);
      setTimeout(() => showToast(`공유된 배치안 '${shared.name}'을 불러왔습니다`), 350);
    } catch (err) {
      console.warn('Shared hash decode failed:', err);
    }
  }

  resetHistoryForActivePlan();
  saveToStorage();
}

function init() {
  buildCatalogUI();
  loadInitialState();
  bindEvents();
  renderAll();
  updateCloudUI();
  requestAnimationFrame(() => fitToViewport());

  initFirebaseSync({
    onAuthChange: (user) => {
      state.cloud.user = user;
      if (!user) {
        state.cloud.didInitialUpload = false;
      }
      updateCloudUI(user ? 'synced' : 'idle');
    },
    onCloudPlansChange: handleCloudPlansChange,
    onSyncStatus: (status, msg) => {
      updateCloudUI(status, status === 'saving' ? '저장 중' : status === 'error' ? '오류' : undefined);
      if (status === 'error' && msg) showToast(msg);
    },
    onAuthPopupFallback: (url) => {
      dom.authPopupFallbackLink.href = url;
      dom.authPopupFallback.classList.remove('hidden');
      openModal(dom.modalSettings);
    },
  });
}

init();

