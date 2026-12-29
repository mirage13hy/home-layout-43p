import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  query,
  where,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

let app = null;
let auth = null;
let db = null;
let currentUser = null;
let initialized = false;

let unsubPublic = null;
let unsubOwned = null;
const publicDocs = new Map();
const ownedDocs = new Map();
const knownCreatedIds = new Set();
let publicReady = false;
let ownedReady = false;

let callbacks = {
  onAuthChange: () => {},
  onCloudPlansChange: () => {},
  onSyncStatus: () => {},
  onAuthPopupFallback: () => {},
};

export function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser || null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo: u?.providerData?.map((p) => ({
        providerId: p.providerId,
        email: p.email,
      })) || [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

function parsePlanDoc(docSnap) {
  const d = docSnap.data();
  let items = [];
  try {
    const parsed = JSON.parse(d.itemsJson || '[]');
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }
  return {
    id: docSnap.id,
    name: String(d.name || '배치안'),
    items,
    ownerId: d.ownerId || null,
    isPublic: d.isPublic !== false,
    isDefault: Boolean(d.isDefault),
    pxPerMeter: Number(d.pxPerMeter) || 42.0,
    flipFloorplan: Boolean(d.flipFloorplan),
    createdAt: d.createdAt || null,
    updatedAt: d.updatedAt || null,
    fromCloud: true,
  };
}

function emitMergedPlans() {
  const merged = new Map();
  for (const [id, plan] of publicDocs.entries()) {
    merged.set(id, plan);
  }
  for (const [id, plan] of ownedDocs.entries()) {
    merged.set(id, plan);
  }
  const list = [...merged.values()].sort((a, b) => {
    const ta = a.createdAt?.toMillis?.() || 0;
    const tb = b.createdAt?.toMillis?.() || 0;
    return ta - tb;
  });
  callbacks.onCloudPlansChange({
    plans: list,
    ownedCount: ownedDocs.size,
    publicReady,
    ownedReady,
    user: currentUser,
  });
}

function startPublicListener() {
  if (unsubPublic) unsubPublic();
  const q = query(collection(db, 'plans'), where('isPublic', '==', true));
  unsubPublic = onSnapshot(
    q,
    (snap) => {
      publicDocs.clear();
      snap.forEach((docSnap) => {
        publicDocs.set(docSnap.id, parsePlanDoc(docSnap));
      });
      publicReady = true;
      emitMergedPlans();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'plans(isPublic==true)');
      callbacks.onSyncStatus('error', '클라우드 불러오기 오류');
    },
  );
}

function startOwnedListener(uid) {
  if (unsubOwned) {
    unsubOwned();
    unsubOwned = null;
  }
  ownedDocs.clear();
  ownedReady = false;
  if (!uid) {
    emitMergedPlans();
    return;
  }
  const q = query(collection(db, 'plans'), where('ownerId', '==', uid));
  unsubOwned = onSnapshot(
    q,
    (snap) => {
      ownedDocs.clear();
      snap.forEach((docSnap) => {
        ownedDocs.set(docSnap.id, parsePlanDoc(docSnap));
      });
      ownedReady = true;
      emitMergedPlans();
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `plans(ownerId==${uid})`);
      callbacks.onSyncStatus('error', '내 클라우드 배치안 동기화 오류');
    },
  );
}

export async function initFirebaseSync(cb = {}) {
  callbacks = { ...callbacks, ...cb };
  try {
    const resp = await fetch('./firebase-applet-config.json', { cache: 'no-cache' });
    if (!resp.ok) throw new Error(`Config HTTP ${resp.status}`);
    const config = await resp.json();
    if (!config.projectId || !config.apiKey || !config.firestoreDatabaseId) {
      throw new Error('Incomplete firebase-applet-config.json');
    }

    app = initializeApp(config);
    db = getFirestore(app, config.firestoreDatabaseId);
    auth = getAuth(app);
    initialized = true;

    startPublicListener();

    onAuthStateChanged(auth, (user) => {
      currentUser = user || null;
      callbacks.onAuthChange(currentUser);
      startOwnedListener(currentUser ? currentUser.uid : null);
    });

    return true;
  } catch (err) {
    console.warn('Firebase sync unavailable (running in local mode):', err);
    callbacks.onSyncStatus('offline', '오프라인 모드');
    return false;
  }
}

export function isCloudReady() {
  return initialized;
}

export function getCurrentUser() {
  return currentUser;
}

export async function signInWithGoogle() {
  if (!initialized || !auth) return null;

  // Normalize 127.0.0.1 -> localhost before signInWithPopup (Firebase Auth pre-authorizes localhost)
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return null;
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const res = await signInWithPopup(auth, provider);
    return res.user;
  } catch (err) {
    const code = err?.code || '';
    if (
      window.self !== window.top
      || code === 'auth/popup-blocked'
      || code === 'auth/popup-closed-by-user'
      || code === 'auth/cancelled-popup-request'
      || code === 'auth/unauthorized-domain'
    ) {
      callbacks.onAuthPopupFallback(standaloneUrl.toString(), code);
    }
    throw err;
  }
}

export async function signOutGoogle() {
  if (!initialized || !auth) return;
  await signOut(auth);
}

/**
 * Saves (creates or updates) a plan document in Firestore under /plans/{planId}.
 * Validates field bounds strictly to match firebase-blueprint.json & firestore.rules.
 */
export async function savePlanToCloud(plan, settings) {
  if (!initialized || !db || !currentUser) return false;

  const cleanName = String(plan.name || '배치안').trim().slice(0, 60) || '배치안';
  const itemsJson = JSON.stringify(Array.isArray(plan.items) ? plan.items : []);
  if (itemsJson.length > 65536) {
    callbacks.onSyncStatus('error', '가구 데이터가 너무 커서 클라우드 저장 한도를 초과했습니다');
    return false;
  }

  const pxPerMeter = Math.max(20, Math.min(100, Number(settings?.pxPerMeter) || 42.0));
  const flipFloorplan = Boolean(settings?.flipFloorplan);
  const isPublic = plan.isPublic !== false;
  const isDefault = Boolean(plan.isDefault);

  const existingOwned = ownedDocs.get(plan.id) || knownCreatedIds.has(plan.id);
  const docRef = doc(db, 'plans', plan.id);
  const docPath = `plans/${plan.id}`;
  callbacks.onSyncStatus('saving', '클라우드 저장 중...');

  try {
    if (existingOwned) {
      await updateDoc(docRef, {
        name: cleanName,
        itemsJson,
        isPublic,
        isDefault,
        pxPerMeter,
        flipFloorplan,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        name: cleanName,
        itemsJson,
        ownerId: currentUser.uid,
        isPublic,
        isDefault,
        pxPerMeter,
        flipFloorplan,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownCreatedIds.add(plan.id);
    }
    callbacks.onSyncStatus('synced', '클라우드 동기화됨');
    return true;
  } catch (err) {
    handleFirestoreError(err, existingOwned ? OperationType.UPDATE : OperationType.CREATE, docPath);
    callbacks.onSyncStatus('error', '클라우드 저장 실패');
    return false;
  }
}

export async function deletePlanFromCloud(planId) {
  if (!initialized || !db || !currentUser) return false;
  const existingOwned = ownedDocs.get(planId) || knownCreatedIds.has(planId);
  if (!existingOwned) return false;

  const docPath = `plans/${planId}`;
  callbacks.onSyncStatus('saving', '클라우드 삭제 중...');
  try {
    await deleteDoc(doc(db, 'plans', planId));
    knownCreatedIds.delete(planId);
    callbacks.onSyncStatus('synced', '클라우드 동기화됨');
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
    callbacks.onSyncStatus('error', '클라우드 삭제 실패');
    return false;
  }
}

