const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

/**
 * Returns local L-shape polygon points in pixel coordinates centered around (0, 0).
 * Default (flipX=false): top horizontal arm (depth armH) + right vertical arm (width armW) -> looks like 'ㄱ'.
 */
export function getLShapePoints(wPx, hPx, armWPx, armHPx, flipX = false) {
  const hw = wPx / 2;
  const hh = hPx / 2;
  const aw = Math.min(Math.max(armWPx, 6), wPx - 4);
  const ah = Math.min(Math.max(armHPx, 6), hPx - 4);

  if (!flipX) {
    // 'ㄱ' shape: top bar + right leg
    return [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [hw - aw, hh],
      [hw - aw, -hh + ah],
      [-hw, -hh + ah],
    ];
  }
  // Mirrored 'ㄱ': top bar + left leg
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, -hh + ah],
    [-hw + aw, -hh + ah],
    [-hw + aw, hh],
    [-hw, hh],
  ];
}

function pointsAttr(pts) {
  return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Draws architectural top-down detail graphics inside a furniture group.
 */
function drawArchitecturalDetail(g, item, wPx, hPx, armWPx, armHPx) {
  const hw = wPx / 2;
  const hh = hPx / 2;
  const stroke = item.color;
  const fillSoft = hexToRgba(item.color, 0.24);
  const fillStrong = hexToRgba(item.color, 0.42);
  const lineCol = hexToRgba(item.color, 0.72);

  if (item.shape === 'l-shape') {
    const pts = getLShapePoints(wPx, hPx, armWPx, armHPx, item.flipX);
    el('polygon', {
      points: pointsAttr(pts),
      fill: fillSoft,
      stroke,
      'stroke-width': 1.5,
      'stroke-linejoin': 'round',
    }, g);

    const aw = Math.min(Math.max(armWPx, 6), wPx - 4);
    const ah = Math.min(Math.max(armHPx, 6), hPx - 4);

    if (item.kind === 'l-desk') {
      // Bookshelf dividers along vertical arm
      const shelfX = item.flipX ? -hw : hw - aw;
      el('rect', {
        x: shelfX,
        y: -hh,
        width: aw,
        height: hPx,
        fill: hexToRgba(item.color, 0.14),
        stroke: lineCol,
        'stroke-width': 0.8,
      }, g);

      const dividers = 4;
      for (let i = 1; i < dividers; i++) {
        const y = -hh + (hPx * i) / dividers;
        el('line', {
          x1: shelfX + 1.5,
          y1: y,
          x2: shelfX + aw - 1.5,
          y2: y,
          stroke: lineCol,
          'stroke-width': 0.7,
        }, g);
      }

      // Subtle desk front edge & chair hint in inner recess
      const deskCenterX = item.flipX ? (-hw + aw + hw) / 2 : (-hw + (hw - aw)) / 2;
      const chairR = Math.min(wPx - aw, hPx - ah) * 0.28;
      if (chairR >= 3.5) {
        el('circle', {
          cx: deskCenterX,
          cy: -hh + ah + chairR + 2,
          r: chairR,
          fill: 'none',
          stroke: lineCol,
          'stroke-width': 0.9,
          'stroke-dasharray': '2.2 1.8',
        }, g);
      }
    } else if (item.kind === 'l-sofa') {
      // Backrest strips on outer edges
      const back = Math.min(ah * 0.24, aw * 0.24, 10);
      el('rect', {
        x: -hw,
        y: -hh,
        width: wPx,
        height: back,
        fill: fillStrong,
      }, g);
      el('rect', {
        x: item.flipX ? -hw : hw - back,
        y: -hh,
        width: back,
        height: hPx,
        fill: fillStrong,
      }, g);
    }
    return;
  }

  // Standard Rectangular Furniture
  el('rect', {
    x: -hw,
    y: -hh,
    width: wPx,
    height: hPx,
    rx: 2,
    ry: 2,
    fill: fillSoft,
    stroke,
    'stroke-width': 1.5,
  }, g);

  switch (item.kind) {
    case 'bed': {
      // Headboard at top (-hh)
      const headH = Math.max(3, hPx * 0.08);
      el('rect', { x: -hw, y: -hh, width: wPx, height: headH, fill: fillStrong }, g);
      // Pillows (2 for queen/king, 1 for super single)
      const isDouble = item.w >= 1350;
      const pH = Math.max(4, hPx * 0.14);
      const pY = -hh + headH + 2.5;
      if (isDouble) {
        const pW = (wPx - 10) / 2;
        el('rect', { x: -hw + 3.5, y: pY, width: pW, height: pH, rx: 2, fill: '#FFFFFF', 'fill-opacity': 0.72, stroke: lineCol, 'stroke-width': 0.8 }, g);
        el('rect', { x: 1.5, y: pY, width: pW, height: pH, rx: 2, fill: '#FFFFFF', 'fill-opacity': 0.72, stroke: lineCol, 'stroke-width': 0.8 }, g);
      } else {
        const pW = wPx * 0.62;
        el('rect', { x: -pW / 2, y: pY, width: pW, height: pH, rx: 2, fill: '#FFFFFF', 'fill-opacity': 0.72, stroke: lineCol, 'stroke-width': 0.8 }, g);
      }
      // Blanket fold line
      const foldY = -hh + hPx * 0.42;
      el('line', { x1: -hw + 1, y1: foldY, x2: hw - 1, y2: foldY, stroke: lineCol, 'stroke-width': 0.9 }, g);
      break;
    }

    case 'desk': {
      // Front edge indicator at bottom (+hh) & dotted chair outline below
      el('line', { x1: -hw + 2, y1: hh - 2.5, x2: hw - 2, y2: hh - 2.5, stroke: lineCol, 'stroke-width': 0.8 }, g);
      const chairR = Math.min(wPx * 0.18, 8);
      el('circle', {
        cx: 0,
        cy: hh + chairR + 2,
        r: chairR,
        fill: 'none',
        stroke: lineCol,
        'stroke-width': 0.9,
        'stroke-dasharray': '2.2 1.8',
      }, g);
      break;
    }

    case 'fridge': {
      // Double doors at bottom (+hh) front
      const doorH = Math.max(3, hPx * 0.16);
      el('rect', { x: -hw, y: hh - doorH, width: wPx, height: doorH, fill: fillStrong }, g);
      el('line', { x1: 0, y1: hh - doorH, x2: 0, y2: hh, stroke: '#FFFFFF', 'stroke-width': 1.1 }, g);
      // Subtle front chevron/arrow indicator
      el('line', { x1: -hw + 3, y1: hh + 2.5, x2: hw - 3, y2: hh + 2.5, stroke: lineCol, 'stroke-width': 0.8, 'stroke-dasharray': '2 2' }, g);
      break;
    }

    case 'kimchi-fridge': {
      // Dual top lids (가로형 뚜껑식)
      const pad = 2.5;
      const lidW = (wPx - pad * 3) / 2;
      const lidH = hPx - pad * 2;
      el('rect', { x: -hw + pad, y: -hh + pad, width: lidW, height: lidH, rx: 1.5, fill: '#FFFFFF', 'fill-opacity': 0.35, stroke: lineCol, 'stroke-width': 0.8 }, g);
      el('rect', { x: pad / 2, y: -hh + pad, width: lidW, height: lidH, rx: 1.5, fill: '#FFFFFF', 'fill-opacity': 0.35, stroke: lineCol, 'stroke-width': 0.8 }, g);
      // Front handle bars
      el('line', { x1: -hw + pad + 3, y1: hh - 4, x2: -pad / 2 - 3, y2: hh - 4, stroke, 'stroke-width': 1.2 }, g);
      el('line', { x1: pad / 2 + 3, y1: hh - 4, x2: hw - pad - 3, y2: hh - 4, stroke, 'stroke-width': 1.2 }, g);
      break;
    }

    case 'dining': {
      // Chair outlines along top & bottom long sides
      const perSide = item.w >= 1650 ? 3 : 2;
      const chairW = Math.min(wPx / (perSide + 0.9), 14);
      const chairD = 5.5;
      for (let i = 0; i < perSide; i++) {
        const cx = -hw + ((i + 0.5) * wPx) / perSide;
        el('rect', {
          x: cx - chairW / 2,
          y: -hh - chairD - 1.5,
          width: chairW,
          height: chairD,
          rx: 1.5,
          fill: 'none',
          stroke: lineCol,
          'stroke-width': 0.85,
          'stroke-dasharray': '2 1.5',
        }, g);
        el('rect', {
          x: cx - chairW / 2,
          y: hh + 1.5,
          width: chairW,
          height: chairD,
          rx: 1.5,
          fill: 'none',
          stroke: lineCol,
          'stroke-width': 0.85,
          'stroke-dasharray': '2 1.5',
        }, g);
      }
      break;
    }

    case 'tv': {
      // TV panel line along the front/center so direction is unmistakable
      const screenW = wPx * 0.72;
      el('rect', {
        x: -screenW / 2,
        y: -2,
        width: screenW,
        height: 3.2,
        rx: 1,
        fill: stroke,
      }, g);
      // Small viewing-direction triangle pointing to +hh (front)
      el('polygon', {
        points: `-3,${hh + 1.5} 3,${hh + 1.5} 0,${hh + 5.5}`,
        fill: lineCol,
      }, g);
      break;
    }

    case 'sofa': {
      const backH = Math.max(4, hPx * 0.24);
      const armW = Math.max(3.5, wPx * 0.08);
      el('rect', { x: -hw, y: -hh, width: wPx, height: backH, fill: fillStrong }, g);
      el('rect', { x: -hw, y: -hh, width: armW, height: hPx, fill: fillStrong }, g);
      el('rect', { x: hw - armW, y: -hh, width: armW, height: hPx, fill: fillStrong }, g);
      // Cushion seams
      const seams = 3;
      const innerW = wPx - armW * 2;
      for (let i = 1; i < seams; i++) {
        const sx = -hw + armW + (innerW * i) / seams;
        el('line', { x1: sx, y1: -hh + backH, x2: sx, y2: hh, stroke: lineCol, 'stroke-width': 0.75 }, g);
      }
      break;
    }

    case 'wardrobe':
    case 'drawer':
    case 'shelf': {
      // Front edge line at bottom (+hh)
      el('line', { x1: -hw + 2, y1: hh - 2.5, x2: hw - 2, y2: hh - 2.5, stroke, 'stroke-width': 1.1 }, g);
      if (item.kind === 'wardrobe') {
        el('line', { x1: 0, y1: -hh, x2: 0, y2: hh, stroke: lineCol, 'stroke-width': 0.8 }, g);
      }
      break;
    }

    case 'washer': {
      el('circle', { cx: 0, cy: 0, r: Math.min(wPx, hPx) * 0.34, fill: 'none', stroke: lineCol, 'stroke-width': 1 }, g);
      el('line', { x1: -hw + 2, y1: hh - 2.5, x2: hw - 2, y2: hh - 2.5, stroke, 'stroke-width': 1.1 }, g);
      break;
    }

    case 'ac': {
      el('circle', { cx: 0, cy: 0, r: Math.min(wPx, hPx) * 0.3, fill: fillStrong }, g);
      break;
    }

    default: {
      // Subtle front indicator notch
      el('line', { x1: -hw * 0.4, y1: hh - 2, x2: hw * 0.4, y2: hh - 2, stroke, 'stroke-width': 1.2 }, g);
      break;
    }
  }
}

/**
 * Renders all furniture items onto the SVG furniture layer.
 */
export function renderFurnitureLayer(layer, items, opts) {
  const { pxPerMeter, selectedId, showLabels, viewScale } = opts;
  const pxPerMm = pxPerMeter / 1000;
  layer.innerHTML = '';

  for (const item of items) {
    const wPx = item.w * pxPerMm;
    const hPx = item.h * pxPerMm;
    const armWPx = (item.armW || 320) * pxPerMm;
    const armHPx = (item.armH || 600) * pxPerMm;
    const isSel = item.id === selectedId;

    const g = el('g', {
      class: `furniture-group${isSel ? ' selected' : ''}${item.locked ? ' locked' : ''}`,
      'data-id': item.id,
      transform: `translate(${item.x.toFixed(2)}, ${item.y.toFixed(2)}) rotate(${item.rotation})`,
      filter: isSel ? 'url(#sel-shadow)' : undefined,
    }, layer);

    drawArchitecturalDetail(g, item, wPx, hPx, armWPx, armHPx);

    // Upright label (counter-rotate 180deg if upside down)
    if (showLabels) {
      const normRot = ((item.rotation % 360) + 360) % 360;
      const upsideDown = normRot > 90 && normRot < 270;
      const minDim = item.shape === 'l-shape' ? Math.max(armHPx, armWPx) : Math.min(wPx, hPx);
      const fontSize = Math.max(5.5, Math.min(9.5, minDim * 0.36));

      // Place L-shape label centered on the desk bar so it doesn't float in empty space
      let labelX = 0;
      let labelY = 0;
      if (item.shape === 'l-shape') {
        const ah = Math.min(Math.max(armHPx, 6), hPx - 4);
        labelY = -hPx / 2 + ah / 2;
      }

      const textGroup = el('g', {
        transform: `translate(${labelX.toFixed(2)}, ${labelY.toFixed(2)})${upsideDown ? ' rotate(180)' : ''}`,
        'pointer-events': 'none',
      }, g);

      const title = el('text', {
        x: 0,
        y: (fontSize * 0.34).toFixed(2),
        'text-anchor': 'middle',
        'font-size': fontSize.toFixed(2),
        'font-weight': '700',
        fill: '#1C1B18',
        stroke: 'rgba(255,255,255,0.9)',
        'stroke-width': (fontSize * 0.3).toFixed(2),
        'paint-order': 'stroke',
      }, textGroup);
      title.textContent = item.name;
    }

    // Lock badge
    if (item.locked) {
      const lockBadge = el('text', {
        x: wPx / 2 - 4,
        y: -hPx / 2 + 8,
        'text-anchor': 'end',
        'font-size': '7',
        'pointer-events': 'none',
      }, g);
      lockBadge.textContent = '🔒';
    }
  }

  // Selection Overlay & Rotation Handle (drawn on top of everything in overlay-layer or end of furniture layer)
  if (selectedId) {
    const item = items.find((it) => it.id === selectedId);
    if (item) {
      const wPx = item.w * pxPerMm;
      const hPx = item.h * pxPerMm;
      const inv = 1 / Math.max(viewScale, 0.45);
      const handleOffset = hPx / 2 + 22 * inv;
      const handleR = 9.5 * inv;
      const hitR = 22 * inv;

      const selG = el('g', {
        transform: `translate(${item.x.toFixed(2)}, ${item.y.toFixed(2)}) rotate(${item.rotation})`,
      }, layer);

      // Selection bounding highlight
      el('rect', {
        x: (-wPx / 2 - 2 * inv).toFixed(2),
        y: (-hPx / 2 - 2 * inv).toFixed(2),
        width: (wPx + 4 * inv).toFixed(2),
        height: (hPx + 4 * inv).toFixed(2),
        rx: 2 * inv,
        fill: 'none',
        stroke: '#1F5C52',
        'stroke-width': (1.6 * inv).toFixed(2),
        'stroke-dasharray': `${4 * inv} ${2.5 * inv}`,
        'pointer-events': 'none',
      }, selG);

      if (!item.locked) {
        // Stem from top edge to rotation handle
        el('line', {
          x1: 0,
          y1: (-hPx / 2 - 2 * inv).toFixed(2),
          x2: 0,
          y2: (-handleOffset).toFixed(2),
          stroke: '#1F5C52',
          'stroke-width': (1.5 * inv).toFixed(2),
          'pointer-events': 'none',
        }, selG);

        const rotGroup = el('g', {
          class: 'rotate-handle-group',
          'data-rotate-id': item.id,
          transform: `translate(0, ${(-handleOffset).toFixed(2)})`,
        }, selG);

        // Generous invisible touch hit target
        el('circle', { cx: 0, cy: 0, r: hitR.toFixed(2), fill: 'transparent' }, rotGroup);

        // Visible circular handle
        el('circle', {
          cx: 0,
          cy: 0,
          r: handleR.toFixed(2),
          fill: '#FFFFFF',
          stroke: '#1F5C52',
          'stroke-width': (2 * inv).toFixed(2),
        }, rotGroup);

        // Curved arrow icon inside handle
        const ar = handleR * 0.48;
        el('path', {
          d: `M ${-ar} 0 A ${ar} ${ar} 0 1 1 ${ar * 0.6} ${-ar * 0.78}`,
          fill: 'none',
          stroke: '#1F5C52',
          'stroke-width': (1.4 * inv).toFixed(2),
          'stroke-linecap': 'round',
          'pointer-events': 'none',
        }, rotGroup);
      }
    }
  }
}

/**
 * Renders ruler measurement lines & distance badges.
 */
export function renderRulerLayer(layer, rulers, draftRuler, opts) {
  const { pxPerMeter, viewScale } = opts;
  const pxPerMm = pxPerMeter / 1000;
  const inv = 1 / Math.max(viewScale, 0.45);
  layer.innerHTML = '';

  const all = draftRuler ? [...rulers, { ...draftRuler, draft: true }] : rulers;
  for (const r of all) {
    const dx = r.x2 - r.x1;
    const dy = r.y2 - r.y1;
    const distPx = Math.hypot(dx, dy);
    const distMm = Math.round(distPx / pxPerMm);

    const g = el('g', { 'pointer-events': 'none' }, layer);

    el('line', {
      x1: r.x1,
      y1: r.y1,
      x2: r.x2,
      y2: r.y2,
      stroke: '#C53F32',
      'stroke-width': (2 * inv).toFixed(2),
      'stroke-dasharray': r.draft ? `${4 * inv} ${3 * inv}` : undefined,
    }, g);

    // End dots
    for (const [cx, cy] of [[r.x1, r.y1], [r.x2, r.y2]]) {
      el('circle', {
        cx,
        cy,
        r: (3.6 * inv).toFixed(2),
        fill: '#FFFFFF',
        stroke: '#C53F32',
        'stroke-width': (1.8 * inv).toFixed(2),
      }, g);
    }

    if (distMm >= 20) {
      const mx = (r.x1 + r.x2) / 2;
      const my = (r.y1 + r.y2) / 2;
      const label = `${distMm.toLocaleString('ko-KR')} mm`;
      const fontSize = 11 * inv;
      const padX = 7 * inv;
      const boxW = label.length * fontSize * 0.62 + padX * 2;
      const boxH = 19 * inv;

      el('rect', {
        x: (mx - boxW / 2).toFixed(2),
        y: (my - boxH / 2 - 12 * inv).toFixed(2),
        width: boxW.toFixed(2),
        height: boxH.toFixed(2),
        rx: (boxH / 2).toFixed(2),
        fill: '#1C1B18',
        'fill-opacity': '0.92',
      }, g);

      const txt = el('text', {
        x: mx.toFixed(2),
        y: (my - 12 * inv + fontSize * 0.36).toFixed(2),
        'text-anchor': 'middle',
        'font-size': fontSize.toFixed(2),
        'font-weight': '700',
        'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fill: '#FFFFFF',
      }, g);
      txt.textContent = label;
    }
  }
}

/**
 * Generates a miniature inline SVG preview string for preset catalog cards.
 */
export function buildPresetThumbnailSvg(preset) {
  const maxW = 54;
  const maxH = 30;
  const scale = Math.min(maxW / preset.w, maxH / preset.h);
  const wPx = Math.max(12, preset.w * scale);
  const hPx = Math.max(10, preset.h * scale);
  const armWPx = (preset.armW || 320) * scale;
  const armHPx = (preset.armH || 600) * scale;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '-34 -22 68 44');
  svg.setAttribute('width', '64');
  svg.setAttribute('height', '36');

  const g = el('g', {
    transform: `rotate(${preset.rotation || 0})`,
  }, svg);

  drawArchitecturalDetail(
    g,
    {
      ...preset,
      flipX: Boolean(preset.flipX),
    },
    wPx,
    hPx,
    armWPx,
    armHPx,
  );

  return svg;
}

/**
 * Renders an architectural True North compass rose on the floor plan.
 * Building 201 (142.7m2) balcony faces NW (311 deg azimuth), so True North is +49 deg clockwise from UP.
 */
export function renderCompassLayer(layer, opts) {
  const { northAngleDeg = 49, flipFloorplan = false, floorplanWidth = 624 } = opts;
  layer.innerHTML = '';

  const angle = flipFloorplan ? -northAngleDeg : northAngleDeg;
  const cx = flipFloorplan ? floorplanWidth - 456 : 456;
  const cy = 582;
  const r = 19;

  const root = el('g', { 'pointer-events': 'none' }, layer);

  // Subtle rounded pill container inside the bottom-right pocket
  const boxX = flipFloorplan ? cx - 94 : cx - 25;
  el('rect', {
    x: boxX,
    y: cy - 25,
    width: 119,
    height: 50,
    rx: 10,
    fill: '#FAF9F6',
    stroke: '#DCD7CE',
    'stroke-width': 1,
  }, root);

  // Compass circle
  el('circle', {
    cx,
    cy,
    r,
    fill: '#FFFFFF',
    stroke: '#CFC9BD',
    'stroke-width': 1.1,
  }, root);

  // Rotated cardinal ticks & needle
  const dial = el('g', {
    transform: `translate(${cx}, ${cy}) rotate(${angle})`,
  }, root);

  // Subtle E/W hairline ticks
  el('line', { x1: -r + 3, y1: 0, x2: -r + 7, y2: 0, stroke: '#B8B2A6', 'stroke-width': 1 }, dial);
  el('line', { x1: r - 7, y1: 0, x2: r - 3, y2: 0, stroke: '#B8B2A6', 'stroke-width': 1 }, dial);
  // Subtle S tick
  el('line', { x1: 0, y1: r - 6, x2: 0, y2: r - 2.5, stroke: '#B8B2A6', 'stroke-width': 1 }, dial);

  // South tail (muted charcoal)
  el('polygon', {
    points: `0,${r - 5} -3.6,0 3.6,0`,
    fill: '#9C968B',
  }, dial);

  // North arrowhead (architectural vermilion red)
  el('polygon', {
    points: `0,${-r + 3} -4.2,0.5 4.2,0.5`,
    fill: '#C53F32',
  }, dial);

  // Center pivot dot
  el('circle', { cx: 0, cy: 0, r: 2, fill: '#FFFFFF', stroke: '#1C1B18', 'stroke-width': 0.9 }, dial);

  // Upright 'N' badge at the tip of the North direction
  const rad = ((angle - 90) * Math.PI) / 180;
  const nx = cx + Math.cos(rad) * (r + 5.5);
  const ny = cy + Math.sin(rad) * (r + 5.5);
  el('circle', { cx: nx.toFixed(1), cy: ny.toFixed(1), r: 5.5, fill: '#C53F32' }, root);
  const nText = el('text', {
    x: nx.toFixed(1),
    y: (ny + 2.5).toFixed(1),
    'text-anchor': 'middle',
    'font-size': '7.2',
    'font-weight': '800',
    fill: '#FFFFFF',
    'font-family': 'sans-serif',
  }, root);
  nText.textContent = 'N';

  // Side caption: 정북 (N) + 베란다 북서향
  const textX = flipFloorplan ? cx - 28 : cx + 26;
  const anchor = flipFloorplan ? 'end' : 'start';

  const l1 = el('text', {
    x: textX,
    y: cy - 3,
    'text-anchor': anchor,
    'font-size': '10.5',
    'font-weight': '800',
    fill: '#C53F32',
  }, root);
  l1.textContent = '정북 (N)';

  const l2 = el('text', {
    x: textX,
    y: cy + 10,
    'text-anchor': anchor,
    'font-size': '8.2',
    'font-weight': '600',
    fill: '#66625A',
  }, root);
  l2.textContent = '베란다 북서향';
}

