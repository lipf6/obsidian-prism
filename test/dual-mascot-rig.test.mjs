import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rig = require('../dual-mascot-rig.js');

test('dual-mascot-rig aligns strictly with official Claude Clawd PX=3 TICK=100 DOZE_TICK=400 open geometry', () => {
  assert.equal(rig.PX, 3);
  assert.equal(rig.TICK, 100);
  assert.equal(rig.DOZE_TICK, 400);
  const grid = rig.resolveClawdStandGrid();
  assert.deepEqual(grid, rig.OFFICIAL_OPEN_REF);
});

test('Gemini purple cat shares official blocky grammar without outlines or highlight noise', () => {
  const allowedChars = new Set(['#', 's', 'o', '.', ' ']);
  for (const partName of ['ears', 'body', 'eyes', 'legs', 'paws', 'tail']) {
    const group = rig.CAT_PARTS[partName];
    assert.ok(group && typeof group === 'object', `Expected CAT_PARTS.${partName}`);
    for (const [poseKey, layer] of Object.entries(group)) {
      if (!layer || !Array.isArray(layer.rows)) continue;
      for (const row of layer.rows) {
        for (const ch of row) {
          assert.ok(
            allowedChars.has(ch),
            `Unexpected char '${ch}' in CAT_PARTS.${partName}.${poseKey}`
          );
        }
      }
    }
  }
  assert.strictEqual(rig.CAT_PARTS.legs, rig.CLAWD_PARTS.legs);
});

test('buildClipLayers supports full theater, eggs, poke/sulk, and punctuation reactions', () => {
  const theaterPoses = [
    'idle',
    'happy',
    'groom',
    'pet',
    'write',
    'peek',
    'flat',
    'polish',
    'eat',
    'eatFish',
    'chaseDot',
    'catStretch',
    'letter',
    'plant',
    'butterfly',
    'stretch',
    'spinHop',
    'chatGreet',
    'tilt',
    'wow',
    'sulk',
    'onFire',
    'cheerSticks',
    'rickroll',
    'siren',
  ];
  for (const kind of ['clawd', 'cat']) {
    for (const pose of theaterPoses) {
      const layers = rig.buildClipLayers(kind, pose, 6, { clipTick: 6, dir: 'right', blink: false });
      assert.ok(Array.isArray(layers) && layers.length >= 3, `Expected rich layers for ${kind}:${pose}`);
    }
  }

  const fireLayers = rig.buildClipLayers('clawd', 'onFire', 12, { clipTick: 12 });
  assert.ok(fireLayers.includes(rig.PROPS.mug), 'onFire should include coffee mug');
  assert.ok(fireLayers.some((l) => l && l.grounded === true && l.rows.length > 5), 'onFire should include back fire layer');

  const cheerLayers = rig.buildClipLayers('cat', 'cheerSticks', 5, { clipTick: 5 });
  assert.ok(
    cheerLayers.some((l) => l === rig.PROPS.stickLT || l === rig.PROPS.stickUp || l === rig.PROPS.stickRT),
    'cheerSticks should include glowing stick prop'
  );

  const sirenLayers = rig.buildClipLayers('clawd', 'siren', 1, { clipTick: 1 });
  assert.ok(sirenLayers.includes(rig.PROPS.sirenF), 'siren phase 1 should mount front red siren');

  assert.deepEqual(Object.keys(rig.MINI_SPRITES).sort(), ['cowboy', 'shades', 'wizard']);
  for (const id of ['cowboy', 'shades', 'wizard']) {
    assert.ok(rig.MINI_ANIM_FRAMES[id]?.walkB?.rows?.length >= 6, `Missing walkB for ${id}`);
    assert.ok(rig.MINI_ANIM_FRAMES[id]?.trick?.rows?.length >= 6, `Missing trick for ${id}`);
  }
});

test('ecosystem poses, orchestrator ice crystal, doze Zzz, and mouth layers follow blocky grammar', () => {
  const allowedChars = new Set(['#', 's', 'o', '.', ' ']);
  for (const group of [rig.CLAWD_PARTS.mouth, rig.CAT_PARTS.mouth]) {
    assert.ok(group && typeof group === 'object', 'Expected mouth parts');
    for (const layer of Object.values(group)) {
      for (const row of layer.rows) {
        for (const ch of row) {
          assert.ok(allowedChars.has(ch), `Unexpected mouth char '${ch}'`);
        }
      }
    }
  }
  assert.ok(rig.PROPS.iceCrystal?.rows?.length >= 5, 'Expected iceCrystal prop');
  assert.ok(rig.SYMS.dozeZ1?.rows?.length >= 3, 'Expected dozeZ1 symbol');

  for (const pose of ['yawn', 'wave', 'salute', 'worry', 'carry']) {
    for (const kind of ['clawd', 'cat']) {
      const layers = rig.buildClipLayers(kind, pose, 4, { clipTick: 4, crystal: kind === 'clawd' });
      assert.ok(Array.isArray(layers) && layers.length >= 3, `Expected layers for ${kind}:${pose}`);
    }
  }
  const idleCrystal = rig.buildClipLayers('clawd', 'idle', 2, { crystal: true });
  assert.ok(idleCrystal.includes(rig.PROPS.iceCrystal), 'Clawd idle with crystal=true should mount iceCrystal');
});

test('classifyPairEncounter and stepMiniCrabCorridor model bump and pass-by mechanics deterministically', () => {
  assert.equal(typeof rig.classifyPairEncounter, 'function');
  assert.equal(typeof rig.stepMiniCrabCorridor, 'function');

  const headOn = rig.classifyPairEncounter({
    xA: 100,
    yA: 0,
    walkingA: true,
    dirA: 1,
    xB: 130,
    yB: 0,
    walkingB: true,
    dirB: -1,
    contactDist: 42,
  });
  assert.deepEqual(headOn, { kind: 'bump', sign: 1 });

  const soloPass = rig.classifyPairEncounter({
    xA: 100,
    yA: 0,
    walkingA: true,
    dirA: 1,
    xB: 126,
    yB: 0,
    walkingB: false,
    dirB: -1,
    contactDist: 42,
  });
  assert.deepEqual(soloPass, { kind: 'passBy', mover: 'A', stationary: 'B', dir: 1 });

  const overtake = rig.classifyPairEncounter({
    xA: 110,
    yA: 0,
    walkingA: true,
    dirA: 1,
    xB: 124,
    yB: 0,
    walkingB: true,
    dirB: 1,
    contactDist: 42,
  });
  assert.deepEqual(overtake, { kind: 'passBy', mover: 'A', stationary: 'B', dir: 1 });

  assert.equal(
    rig.classifyPairEncounter({ xA: 100, yA: 0, walkingA: true, dirA: 1, xB: 200, yB: 0, walkingB: true, dirB: -1 }),
    null
  );

  const boundaryCrabs = [{ id: 'cowboy', x: 3, px: 3, dir: -1, speed: 5 }];
  rig.stepMiniCrabCorridor(boundaryCrabs, { minX: 2, maxX: 120, nowTick: 1 });
  assert.equal(boundaryCrabs[0].px, 2);
  assert.equal(boundaryCrabs[0].dir, 1);

  const pairCrabs = [
    { id: 'cowboy', px: 50, dir: 1, speed: 2, blinkAt: -99 },
    { id: 'shades', px: 70, dir: -1, speed: 2, blinkAt: -99 },
  ];
  const ev1 = rig.stepMiniCrabCorridor(pairCrabs, { minX: 2, maxX: 220, contactDist: 26, nowTick: 10 });
  assert.equal(ev1.length, 1);
  assert.equal(ev1[0].type, 'crabBump');

  pairCrabs[0].px = 50;
  pairCrabs[0].dir = 1;
  pairCrabs[0].cooldownTick = -1;
  pairCrabs[0].bumpUntilTick = -1;
  pairCrabs[1].px = 70;
  pairCrabs[1].dir = -1;
  pairCrabs[1].cooldownTick = -1;
  pairCrabs[1].bumpUntilTick = -1;
  const ev2 = rig.stepMiniCrabCorridor(pairCrabs, { minX: 2, maxX: 220, contactDist: 26, nowTick: 25 });
  assert.equal(ev2.length, 1);
  assert.equal(ev2[0].type, 'crabPass');
});

test('static frame cache & adaptive heartbeat: skips redundant clearRect + style.transform writes, widens doze timer to 400ms, and pauses 100% when document.hidden', async () => {
  let clearRectCount = 0;
  let transformAssignCount = 0;
  const docListeners = new Map();

  function makeElem(tag, docRef) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let _transform = '';
    const style = {
      display: '',
      zIndex: '',
      get transform() {
        return _transform;
      },
      set transform(v) {
        _transform = String(v);
        transformAssignCount += 1;
      },
    };
    const el = {
      tagName: String(tag).toUpperCase(),
      ownerDocument: docRef,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style,
      children,
      get firstChild() {
        return children[0] || null;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.get(k) ?? null;
      },
      appendChild(ch) {
        children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) children.splice(i, 1);
        return ch;
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, right: 96, bottom: 84, width: 720, height: 84 };
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of [...(listeners.get(type) || [])]) fn({ type, button: 0, preventDefault() {}, stopPropagation() {}, ...evt });
      },
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          imageSmoothingEnabled: false,
          fillStyle: '',
          save() {},
          restore() {},
          setTransform() {},
          clearRect() {
            clearRectCount += 1;
          },
          beginPath() {},
          rect() {},
          clip() {},
          translate() {},
          scale() {},
          rotate() {},
          fillRect() {},
          drawImage() {},
        };
      },
    };
    return el;
  }

  const mockDoc = {
    hidden: false,
    defaultView: {
      devicePixelRatio: 1,
      matchMedia: () => ({ matches: false }),
    },
    createElement(tag) {
      return makeElem(tag, mockDoc);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchDoc(type) {
      for (const fn of [...(docListeners.get(type) || [])]) fn({ type });
    },
  };

  const host = makeElem('div', mockDoc);
  const stage = rig.mountDualMascotStage(host, {
    camp: 'gemini',
    streaming: false,
    reducedMotion: false, // 挂载后前 2.4s 内无随机眨眼/微抖，直接测试活跃 100ms 心跳下的静态帧缓存命中
  });

  try {
    const snap0 = stage.getLayoutSnapshot();
    assert.equal(snap0.perf.timerIntervalMs, 100, 'Active heartbeat must run at 100ms');
    assert.equal(clearRectCount, 2, 'Initial mount draws both main mascots once (habitat prop uses pure CSS SVG DataURI, 0 Canvas)');
    assert.equal(transformAssignCount, 2, 'Initial mount writes initial style.transform once per mascot');

    // 等待 260ms（跨过 2 拍心跳）：因姿态、帧签名与坐标完全未变，必须 0 次 clearRect、0 次 style.transform 写入！
    await new Promise((r) => setTimeout(r, 260));
    const snapIdle = stage.getLayoutSnapshot();
    assert.equal(clearRectCount, 2, 'Unchanged idle frames must completely skip Canvas clearRect/redraw');
    assert.equal(transformAssignCount, 2, 'Stationary mascots must completely skip DOM style.transform writes');
    assert.ok(snapIdle.perf.canvasSkips >= 2, 'Must record skipped canvas redraws');
    assert.ok(snapIdle.perf.domTransformSkips >= 2, 'Must record skipped DOM transform writes');

    // 进入 dozing 打盹态 -> 定时器自动拉宽至 400ms！
    stage.triggerDemo('doze');
    const snapDoze = stage.getLayoutSnapshot();
    assert.equal(snapDoze.dozing, true);
    assert.equal(snapDoze.perf.timerIntervalMs, 400, 'Dozing state must widen heartbeat timer to 400ms');

    // 鼠标靠近舞台 -> 0ms 立即唤醒恢复 100ms 灵敏心跳！
    host.dispatch('pointerenter');
    const snapWoke = stage.getLayoutSnapshot();
    assert.equal(snapWoke.dozing, false);
    assert.equal(snapWoke.perf.timerIntervalMs, 100, 'Pointer approach must restore 100ms heartbeat in 0ms');

    // 再次进入打盹，验证打字同样瞬间唤醒 100ms
    stage.triggerDemo('doze');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 400);
    stage.onUserType('hello!');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'User typing must restore 100ms heartbeat in 0ms');

    // document.hidden = true -> 100% 暂停定时器（timerIntervalMs === 0）
    mockDoc.hidden = true;
    mockDoc.dispatchDoc('visibilitychange');
    const snapHidden = stage.getLayoutSnapshot();
    assert.equal(snapHidden.perf.timerPaused, true, 'document.hidden must pause heartbeat 100%');
    assert.equal(snapHidden.perf.timerIntervalMs, 0);

    const tickAtHide = snapHidden.actors[0].tick;
    await new Promise((r) => setTimeout(r, 240));
    assert.equal(stage.getLayoutSnapshot().actors[0].tick, tickAtHide, 'Zero ticks may fire while document.hidden');

    // 标签页恢复可见 -> 自动重启心跳
    mockDoc.hidden = false;
    mockDoc.dispatchDoc('visibilitychange');
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, false);
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);
  } finally {
    stage.dispose();
  }
});

function createInteractiveStageHarness(opts = {}) {
  const store = new Map(Object.entries(opts.initialStore || {}));
  const fillColors = new Map();

  function makeElem(tag, docRef) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const style = {
      display: '',
      zIndex: '',
      transform: '',
      pointerEvents: '',
      cursor: '',
      touchAction: '',
    };
    const el = {
      tagName: String(tag).toUpperCase(),
      ownerDocument: docRef,
      clientWidth: opts.width || 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style,
      children,
      get firstChild() {
        return children[0] || null;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.get(k) ?? null;
      },
      appendChild(ch) {
        children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) children.splice(i, 1);
        return ch;
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, right: 96, bottom: 84, width: opts.width || 720, height: 84 };
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of [...(listeners.get(type) || [])]) {
          fn({ type, button: 0, pointerId: 1, preventDefault() {}, stopPropagation() {}, ...evt });
        }
      },
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          imageSmoothingEnabled: false,
          _fill: '',
          get fillStyle() {
            return this._fill;
          },
          set fillStyle(v) {
            this._fill = String(v);
          },
          save() {},
          restore() {},
          setTransform() {},
          clearRect() {},
          beginPath() {},
          rect() {},
          clip() {},
          translate() {},
          scale() {},
          rotate() {},
          fillRect() {
            const key = el.dataset.miniCrab || el.className || 'canvas';
            if (!fillColors.has(key)) fillColors.set(key, new Set());
            fillColors.get(key).add(this._fill);
          },
          drawImage() {},
        };
      },
    };
    return el;
  }

  const localStorage = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
  };

  const mockDoc = {
    hidden: false,
    defaultView: {
      ...opts.windowEvents,
      devicePixelRatio: 1,
      localStorage,
      matchMedia: () => ({ matches: false }),
    },
    createElement(tag) {
      return makeElem(tag, mockDoc);
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const host = makeElem('div', mockDoc);
  const stage = rig.mountDualMascotStage(host, {
    camp: opts.camp || 'gemini',
    mascot: opts.mascot,
    miniPileEnabled: opts.miniPileEnabled ?? true,
    reducedMotion: opts.reducedMotion ?? false,
    quietAfterMs: opts.quietAfterMs,
  });

  const findActorEl = (id) => host.children.find((c) => c.getAttribute?.('data-mascot-id') === id);
  const findMiniEl = (id) => {
    const group = host.children.find((c) => c.className === 'ag-v2-mini-pile');
    return group?.children.find((c) => c.dataset?.miniCrab === id) || null;
  };

  return { host, stage, store, fillColors, findActorEl, findMiniEl };
}

test('resolveGroundSeparation enforces >= 6px rigid-body clear gap across all 5 pets without overlap', () => {
  const crowded = [
    { id: 'cat', cx: 300, halfW: 22 },
    { id: 'clawd', cx: 300, halfW: 22 },
    { id: 'cowboy', cx: 300, halfW: 13 },
    { id: 'shades', cx: 301, halfW: 13 },
    { id: 'wizard', cx: 299, halfW: 13 },
  ];
  rig.resolveGroundSeparation(crowded, 14, 706, 6);
  const sorted = [...crowded].sort((a, b) => a.cx - b.cx);
  for (let i = 0; i < sorted.length; i++) {
    assert.ok(sorted[i].cx - sorted[i].halfW >= 13.99, 'Must stay inside left stage bound');
    assert.ok(sorted[i].cx + sorted[i].halfW <= 706.01, 'Must stay inside right stage bound');
    if (i < sorted.length - 1) {
      const gap = sorted[i + 1].cx - sorted[i].cx - (sorted[i].halfW + sorted[i + 1].halfW);
      assert.ok(gap >= 5.95, `Expected >= 6px clear gap between ${sorted[i].id} and ${sorted[i + 1].id}, got ${gap}`);
    }
  }

  // 验证真实 5 宠舞台拖拽同位松手后自动刚体推挤防重叠
  const { stage, findActorEl } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: true });
  try {
    const snap0 = stage.getLayoutSnapshot();
    const clawdCx = snap0.actors.find((a) => a.id === 'clawd').worldCx;
    const catCx = snap0.actors.find((a) => a.id === 'cat').worldCx;
    const catEl = findActorEl('cat');
    // 将 cat 直接拖到与 clawd 完全重合的地面位置松手
    catEl.dispatch('pointerdown', { clientX: catCx, clientY: 80 });
    catEl.dispatch('pointermove', { clientX: clawdCx, clientY: 80 });
    catEl.dispatch('pointerup', { clientX: clawdCx, clientY: 80 });

    const snap1 = stage.getLayoutSnapshot();
    const grounded = [
      ...snap1.actors.map((a) => ({ id: a.id, cx: a.worldCx, hw: 22 })),
      ...snap1.minis.map((m) => ({ id: m.id, cx: m.worldCx, hw: 13 })),
    ].sort((a, b) => a.cx - b.cx);
    for (let i = 0; i < grounded.length - 1; i++) {
      const clearGap = grounded[i + 1].cx - grounded[i].cx - (grounded[i].hw + grounded[i + 1].hw);
      assert.ok(clearGap >= 5.5, `Grounded pets ${grounded[i].id} & ${grounded[i + 1].id} must not overlap (gap=${clearGap})`);
    }
  } finally {
    stage.dispose();
  }
});

test('obstacle encounters support parabolic leapfrog (~26px peak), autoPerch hitchhike, and greetTurn reversal', async () => {
  assert.equal(rig.chooseObstacleAction({ canLeap: true, canPerch: true, roll: 0.2 }), 'leapfrog');
  assert.equal(rig.chooseObstacleAction({ canLeap: true, canPerch: true, roll: 0.55 }), 'autoPerch');
  assert.equal(rig.chooseObstacleAction({ canLeap: true, canPerch: true, roll: 0.9 }), 'greetTurn');
  assert.equal(rig.chooseObstacleAction({ canLeap: false, canPerch: false, roll: 0.1 }), 'greetTurn');

  const { stage } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    // (a) 抛物线撑跳越过（leapfrog）：跃起峰值约 ~26px，落地到伙伴另一侧
    stage.triggerDemo('leapfrog');
    let minArcY = 0;
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 95));
      const cat = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat');
      if (cat.y < minArcY) minArcY = cat.y;
    }
    assert.ok(minArcY <= -20 && minArcY >= -30, `Leapfrog parabolic arc peak should be ~26px, observed ${-minArcY}px`);
    const afterLeap = stage.getLayoutSnapshot();
    const catAfter = afterLeap.actors.find((a) => a.id === 'cat');
    const clawdAfter = afterLeap.actors.find((a) => a.id === 'clawd');
    assert.ok(catAfter.worldCx > clawdAfter.worldCx + 44, 'Cat must land cleanly on the far side of Clawd after leapfrog');

    // (b) 顺势跳上头顶搭便车（autoPerch）：底座散步驮着上层同步位移
    stage.triggerDemo('autoPerch');
    await new Promise((r) => setTimeout(r, 680));
    const perched = stage.getLayoutSnapshot();
    const catP = perched.actors.find((a) => a.id === 'cat');
    const clawdP = perched.actors.find((a) => a.id === 'clawd');
    assert.equal(catP.stackedOn, 'clawd', 'AutoPerch must land cat onto Clawd head');
    const startBaseCx = clawdP.worldCx;
    await new Promise((r) => setTimeout(r, 320));
    const movedSnap = stage.getLayoutSnapshot();
    const catMoved = movedSnap.actors.find((a) => a.id === 'cat');
    const clawdMoved = movedSnap.actors.find((a) => a.id === 'clawd');
    assert.notEqual(clawdMoved.worldCx, startBaseCx, 'Walking base must carry the stack forward');
    assert.equal(catMoved.worldCx, clawdMoved.worldCx, 'Perched rider must move in lockstep with walking base');

    // (c) 驻足礼貌互动后转身（greetTurn）
    stage.triggerDemo('unstack');
    const act = stage.triggerObstacle('cowboy', 'clawd', 'greetTurn');
    assert.equal(act, 'greetTurn');
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'greetTurn');
  } finally {
    stage.dispose();
  }
});

test('multi-tier totem stack (up to 5 tiers), pointer drag stacking, pull-out gravity settle, and vigorous side-hop dismount', async () => {
  const { stage, findMiniEl } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    // 1. 构建 4 层混搭图腾塔：clawd -> cowboy -> cat -> shades，再用鼠标指针拖拽 wizard 叠上第 5 层！
    assert.equal(stage.stackOnto('cowboy', 'clawd'), true);
    assert.equal(stage.stackOnto('cat', 'cowboy'), true);
    assert.equal(stage.stackOnto('shades', 'cat'), true);

    const snap4 = stage.getLayoutSnapshot();
    const shadesSnap = snap4.minis.find((m) => m.id === 'shades');
    const wizSnap0 = snap4.minis.find((m) => m.id === 'wizard');
    const wizEl = findMiniEl('wizard');

    // 模拟真实鼠标拖拽第 5 只迷你蟹 wizard 到塔顶 shades 头顶（perchY = shades.y - 16）悬停稳放松手
    const targetDropY = shadesSnap.y - 16;
    wizEl.dispatch('pointerdown', { clientX: wizSnap0.worldCx, clientY: 100 });
    wizEl.dispatch('pointermove', { clientX: shadesSnap.worldCx, clientY: 100 + targetDropY });
    await new Promise((r) => setTimeout(r, 45));
    wizEl.dispatch('pointerup', { clientX: shadesSnap.worldCx, clientY: 100 + targetDropY });

    const snap5 = stage.getLayoutSnapshot();
    assert.deepEqual(snap5.towers, [['clawd', 'cowboy', 'cat', 'shades', 'wizard']], '5-pet mode must support full 5-tier mixed totem stack');

    // 2. 抽走中间层 'cowboy'：上方 ['cat', 'shades', 'wizard'] 受重力顺滑下落补位，扣合在 'clawd' 头顶重组为 4 层塔！
    stage.pullFromStack('cowboy', 'settle');
    await new Promise((r) => setTimeout(r, 340));
    const snapSettledMid = stage.getLayoutSnapshot();
    assert.deepEqual(
      snapSettledMid.towers,
      [['clawd', 'cat', 'shades', 'wizard']],
      'Upper sub-tower must smoothly gravity-settle onto lower holder after middle pet is pulled out'
    );

    // 3. 抽走最底层底座 'clawd'：上方子塔 ['cat', 'shades', 'wizard'] 顺滑落回地面 y=0！
    stage.pullFromStack('clawd', 'settle');
    await new Promise((r) => setTimeout(r, 360));
    const snapSettledBottom = stage.getLayoutSnapshot();
    assert.deepEqual(
      snapSettledBottom.towers,
      [['cat', 'shades', 'wizard']],
      'Upper sub-tower must remain intact and settle smoothly onto ground when base is pulled out'
    );
    const catBase = snapSettledBottom.actors.find((a) => a.id === 'cat');
    assert.equal(catBase.y, 0, 'New root cat must settle cleanly on ground y=0');

    // 4. 剧烈动作（如 onFire）触发上方骑乘者轻巧侧跳落地解绑
    stage.triggerDemo('fire');
    await new Promise((r) => setTimeout(r, 450));
    const snapAfterFire = stage.getLayoutSnapshot();
    assert.deepEqual(snapAfterFire.towers, [], 'Vigorous action on base must dismount riders safely to ground');
  } finally {
    stage.dispose();
  }
});

test('three-stage chromaResonance state machine, diagonal spectrum flow, crystal ear glints, persistence, and 4-tap toggle', () => {
  // 验证对角线色相梯度与暗部体块阴影插值
  const cA = rig.evalChromaColorAt(2, 2, 0.1, false);
  const cB = rig.evalChromaColorAt(9, 6, 0.1, false);
  const cShadow = rig.evalChromaColorAt(2, 2, 0.1, true);
  assert.match(cA, /^#[0-9a-f]{6}$/);
  assert.notEqual(cA, cB, 'Chroma coat must vary diagonally across (gx + gy)');
  assert.notEqual(cA, cShadow, 'Shadow pixels must use darkened matching hue for blocky volume');

  const windowEvents = new EventTarget();
  const h1 = createInteractiveStageHarness({
    miniPileEnabled: true, reducedMotion: false,
    windowEvents: {
      addEventListener: windowEvents.addEventListener.bind(windowEvents),
      removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    },
  });
  try {
    // 搭起 3 层塔（clawd -> cowboy -> cat），但在前置编码门禁达成前连点 4 次绝不误触发
    h1.stage.stackOnto('cowboy', 'clawd');
    h1.stage.stackOnto('cat', 'cowboy');
    for (let i = 0; i < 4; i++) h1.stage.poke('cat');
    assert.equal(h1.stage.getLayoutSnapshot().chromaResonance.active, false, 'Must not awaken before both session gates');

    // 达成 Gate 1（算力调谐）+ Gate 2（编码锻造）
    h1.stage.notify('model-shift');
    h1.stage.notify('code-copied');
    const gated = h1.stage.getLayoutSnapshot().chromaResonance;
    assert.equal(gated.tuned, true);
    assert.equal(gated.forged, true);
    assert.equal(gated.active, false);

    // Gate 3：在 >=3 层叠塔态 1.8s 内连点小紫猫 4 次 -> 迸发 12 粒棱镜像素星屑并觉醒！
    for (let i = 0; i < 4; i++) h1.stage.poke('cat');
    const awakened = h1.stage.getLayoutSnapshot();
    assert.equal(awakened.chromaResonance.active, true, '4 taps in 3-tier tower after gates must awaken chromaResonance');
    assert.ok(awakened.chromaResonance.sparkCount >= 12, 'Awakening must burst >= 12 four-color prismatic sparks');
    assert.equal(h1.store.get('__op_chroma_v1'), '1', 'Must persist unlocked state to __op_chroma_v1');

    const catCanvasColors = h1.fillColors.get('ag-v2-mascot-canvas') || new Set();
    assert.ok(
      [...catCanvasColors].some((c) => c.toUpperCase() === '#FFFFFF'),
      'Chroma cat must paint pure #FFFFFF crystal ear glints'
    );

    const fx = h1.host.children.find((el) => el.className === 'ag-v2-chroma-fx');
    assert.ok(fx.width > 0 && fx.height > 0, 'Awakening must allocate the spark surface');
    windowEvents.dispatchEvent(new Event('blur'));
    assert.deepEqual([fx.width, fx.height], [0, 0], 'Paused sparks must release their surface');
    assert.equal(h1.stage.getLayoutSnapshot().chromaResonance.sparkCount, 0);
    for (const id of ['clawd', 'cat']) {
      const canvas = h1.findActorEl(id).children.find((el) => el.className === 'ag-v2-mascot-canvas');
      assert.ok(canvas.width > 0 && canvas.height > 0, 'A visible, unfocused window must keep its actors');
    }
    windowEvents.dispatchEvent(new Event('focus'));
    // The airborne cat can immediately emit one fresh trail particle.
    assert.ok(h1.stage.getLayoutSnapshot().chromaResonance.sparkCount <= 1, 'Focus must not replay the burst');

    // 验证跨会话重挂载自动恢复炫彩形态，且叠塔连点 4 次可自由切回原色紫猫
    const h2 = createInteractiveStageHarness({
      miniPileEnabled: false,
      reducedMotion: false,
      initialStore: { __op_chroma_v1: '1' },
    });
    try {
      assert.equal(h2.stage.getLayoutSnapshot().chromaResonance.active, true, 'Saved __op_chroma_v1=1 must restore on mount');
      // 双宠模式下叠成 2 层塔，连点 4 次切回原色紫猫
      h2.stage.stackOnto('cat', 'clawd');
      for (let i = 0; i < 4; i++) h2.stage.poke('cat');
      assert.equal(h2.stage.getLayoutSnapshot().chromaResonance.active, false, '4 taps in tower must toggle off back to classic purple coat');
      assert.equal(h2.store.has('__op_chroma_v1'), false, 'Toggling off must clear __op_chroma_v1');
    } finally {
      h2.stage.dispose();
    }
  } finally {
    h1.stage.dispose();
  }
});

test('high-rate pointer dragging of mini-crabs and main actors disables CSS transition lag and writes subpixel GPU transforms directly', () => {
  const { host, stage, findMiniEl, findActorEl } = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    let rectReadsDuringMove = 0;
    const origRect = host.getBoundingClientRect;
    host.getBoundingClientRect = () => {
      rectReadsDuringMove += 1;
      return origRect();
    };

    const miniEl = findMiniEl('cowboy');
    const snap0 = stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    miniEl.dispatch('pointerdown', { clientX: snap0.worldCx, clientY: 100 });
    rectReadsDuringMove = 0;

    // 模拟 1000Hz 电竞鼠标连续亚像素微移
    miniEl.dispatch('pointermove', { clientX: snap0.worldCx + 8.37, clientY: 91.64 });
    miniEl.dispatch('pointermove', { clientX: snap0.worldCx + 14.73, clientY: 84.28 });
    assert.equal(rectReadsDuringMove, 0, 'pointermove must perform 0 synchronous getBoundingClientRect reflows');
    assert.equal(miniEl.getAttribute('data-direct'), '1', 'Dragging mini-crab must lock data-direct="1" to bypass 180ms steps(2,end) CSS transition');
    assert.equal(miniEl.style.transition, 'none', 'Inline transition must be none during drag');
    assert.match(miniEl.style.transform, /\d+\.\d+px/, 'Subpixel coordinates must stream directly without coarse integer rounding lag');

    miniEl.dispatch('pointerup', { clientX: snap0.worldCx + 14.73, clientY: 84.28 });

    // Mascot elements must never expose hover title tooltips
    const clawdEl = findActorEl('clawd');
    const catEl = findActorEl('cat');
    assert.equal(clawdEl.getAttribute('title'), null, 'Clawd must never show hover title tooltip');
    assert.equal(catEl.getAttribute('title'), null, 'Cat must never show hover title tooltip');
    assert.equal(miniEl.getAttribute('title'), null, 'Mini crabs must never show hover title tooltip');

    // 主宠同步验证零重排与直通锁
    const catCx0 = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').worldCx;
    catEl.dispatch('pointerdown', { clientX: catCx0, clientY: 100 });
    rectReadsDuringMove = 0;
    catEl.dispatch('pointermove', { clientX: catCx0 - 12.42, clientY: 88.15 });
    assert.equal(rectReadsDuringMove, 0, 'Actor pointermove must also perform 0 getBoundingClientRect reflows');
    assert.equal(catEl.getAttribute('data-direct'), '1');
    assert.equal(catEl.style.transition, 'none');
    catEl.dispatch('pointerup', { clientX: catCx0 - 12.42, clientY: 88.15 });
  } finally {
    stage.dispose();
  }
});

test('reducedMotion pauses idle heartbeat to 0fps (timerIntervalMs=0) and revives 100ms heartbeat on setState unfreeze', () => {
  const h = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  try {
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 100);
    assert.equal(h.stage.getLayoutSnapshot().perf.timerPaused, false);

    // 切换全局禁动效 reducedMotion: true（非流式忙碌态）-> 立即停表至 0fps
    h.stage.setState({ reducedMotion: true });
    const pausedSnap = h.stage.getLayoutSnapshot();
    assert.equal(pausedSnap.reducedMotion, true);
    assert.equal(pausedSnap.perf.timerIntervalMs, 0, 'Idle reducedMotion must stop 100ms heartbeat to 0fps');
    assert.equal(pausedSnap.perf.timerPaused, true);

    // 在 reducedMotion (motionLevel='off') 下即使进入流式忙碌态，仍保持 0fps 停摆并同步一次单帧姿态
    h.stage.setState({ streaming: true });
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    assert.equal(h.stage.getLayoutSnapshot().perf.timerPaused, true);
    h.stage.setState({ streaming: false });
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);

    // 从 reducedMotion: true 解冻切回 false -> 立即复活 100ms 心跳，绝不僵死！
    h.stage.setState({ reducedMotion: false });
    const revivedSnap = h.stage.getLayoutSnapshot();
    assert.equal(revivedSnap.reducedMotion, false);
    assert.equal(revivedSnap.perf.timerIntervalMs, 100, 'Unfreezing reducedMotion must revive 100ms heartbeat immediately');
    assert.equal(revivedSnap.perf.timerPaused, false);
  } finally {
    h.stage.dispose();
  }
});

test('OP-1 & OP-3 regressions: streamDone error worry pose, window blur drag release, dynamic DPR resize & clean DOM dispose', () => {
  const winListeners = new Map();
  const mockWin = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatch(type) {
      for (const fn of [...(winListeners.get(type) || [])]) fn({ type });
    },
  };
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const children = [];
    return {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      dispatch(t, ev = {}) { for (const fn of [...(listeners.get(t) || [])]) fn({ type: t, button: 0, preventDefault() {}, stopPropagation() {}, ...ev }); },
      getContext: (k) => k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null,
    };
  };
  const doc = {
    hidden: false,
    defaultView: mockWin,
    createElement(tag) {
      const n = makeNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: true, reducedMotion: true });

  // 1. Error termination sets 'worry' + 'sweat' instead of celebrating
  stage.notify('streamDone', { error: true });
  const errSnap = stage.getLayoutSnapshot();
  assert.ok(errSnap.actors.every((a) => a.pose === 'worry' && a.sym === 'sweat'));

  // 2. Dynamic multi-monitor DPR change resizes actor & mini-crab canvases on next render
  const catActorEl = hostEl.children.find((n) => n.getAttribute('data-mascot-id') === 'cat');
  assert.equal(catActorEl.children[0].width, 96);
  mockWin.devicePixelRatio = 2;
  stage.notify('activity');
  stage.setState({ camp: 'claude' });
  assert.equal(catActorEl.children[0].width, 192, 'Actor canvas must rescale to 2x DPR when moved across displays');

  // 3. Window blur during active drag releases dragging state and settles back to ground
  catActorEl.dispatch('pointerdown', { clientX: 600, clientY: 80 });
  catActorEl.dispatch('pointermove', { clientX: 120, clientY: 40 });
  assert.equal(catActorEl.getAttribute('data-dragging'), '1');
  mockWin.dispatch('blur');
  assert.equal(catActorEl.getAttribute('data-dragging'), null, 'Window blur must release mid-air drag lock');
  assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0);

  // 4. dispose() removes all mounted DOM subtrees from hostEl (includes .ag-v2-habitat-prop)
  assert.equal(hostEl.children.length, 5);
  stage.dispose();
  assert.equal(hostEl.children.length, 0, 'dispose() must detach all stage children from hostEl');
});

test('Issue #1 & perf guard: dual mascots (cat + clawd) track side-panel push/drag-snap/close-rebound via rAF, skip unaffected pets, and pulse bar uses 0-reflow ResizeObserver tiers', async () => {
  const winListeners = new Map();
  let roCb = null, roDisconnected = false, rafQueue = [], passiveCount = 0;
  const prevRO = globalThis.ResizeObserver;
  class FakeRO {
    constructor(cb) { roCb = cb; }
    observe() {}
    disconnect() { roDisconnected = true; }
  }
  globalThis.ResizeObserver = FakeRO;
  const mockWin = {
    devicePixelRatio: 1,
    ResizeObserver: FakeRO,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame(fn) { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame() {},
    addEventListener(type, fn, opts) {
      if (opts && typeof opts === 'object' && opts.passive) passiveCount++;
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    dispatch(type) { for (const fn of [...(winListeners.get(type) || [])]) fn({ type }); },
  };
  const flushRaf = () => { const q = rafQueue.splice(0); for (const fn of q) fn(performance.now()); };
  const makeNode = (tag) => {
    const listeners = new Map(), attrs = new Map(), children = [];
    const node = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      getContext: (k) => k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null,
    };
    return node;
  };
  const doc = { hidden: false, defaultView: mockWin, createElement(tag) { const n = makeNode(tag); n.ownerDocument = doc; return n; }, addEventListener() {}, removeEventListener() {} };
  const hostEl = doc.createElement('div');
  Object.setPrototypeOf(hostEl, { get clientWidth() { return 720; } });

  try {
    const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: false, reducedMotion: true });
    assert.ok(roCb, 'Must attach ResizeObserver to stage host');
    assert.ok(passiveCount >= 3, 'Window pointer listeners must be passive');

    const snap0 = stage.getLayoutSnapshot();
    const cat0 = snap0.actors.find((a) => a.id === 'cat').x;
    const clawd0 = snap0.actors.find((a) => a.id === 'clawd').x;
    const draws0 = snap0.perf.canvasDraws;

    // 1) Side panel widens (stage shrinks 720 -> 360): BOTH cat & clawd get pushed left cleanly in a single rAF batch
    roCb([{ contentRect: { width: 520 } }]);
    roCb([{ contentRect: { width: 360 } }]);
    assert.equal(rafQueue.length, 1, 'Multiple ResizeObserver ticks in same frame must coalesce into 1 rAF');
    flushRaf();
    const snapNarrow = stage.getLayoutSnapshot();
    const catN = snapNarrow.actors.find((a) => a.id === 'cat').x;
    const clawdN = snapNarrow.actors.find((a) => a.id === 'clawd').x;
    assert.ok(catN < cat0 - 150 && clawdN < clawd0 - 150, `Both cat (${cat0}->${catN}) and clawd (${clawd0}->${clawdN}) must be pushed left`);
    assert.equal(snapNarrow.perf.canvasDraws, draws0, 'Side-panel push only updates GPU translate3d and must not trigger redundant canvasDraws');

    // 2) Dragging side panel back right (pointerdown active): BOTH follow right edge smoothly
    mockWin.dispatch('pointerdown');
    roCb([{ contentRect: { width: 500 } }]);
    flushRaf();
    const snapMid = stage.getLayoutSnapshot();
    assert.ok(snapMid.actors.find((a) => a.id === 'cat').x > catN + 80, 'cat must snap-follow right edge during drag');
    assert.ok(snapMid.actors.find((a) => a.id === 'clawd').x > clawdN + 80, 'clawd must snap-follow right edge during drag');
    assert.equal(snapMid.perf.canvasDraws, draws0, 'Side-panel drag-snap must not trigger redundant canvasDraws');

    // 3) Closing side panel (pointerup + wide jump to 720): BOTH rebound back to original right-side positions
    mockWin.dispatch('pointerup');
    roCb([{ contentRect: { width: 620 } }]);
    flushRaf();
    roCb([{ contentRect: { width: 720 } }]);
    flushRaf();
    await new Promise((r) => setTimeout(r, 340));
    const snapBack = stage.getLayoutSnapshot();
    assert.ok(Math.abs(snapBack.actors.find((a) => a.id === 'cat').x - cat0) <= 6, 'cat must rebound back to original right position');
    assert.ok(Math.abs(snapBack.actors.find((a) => a.id === 'clawd').x - clawd0) <= 6, 'clawd must rebound back to original right position');

    // 4) Clean dispose removes ResizeObserver & all passive window listeners
    stage.dispose();
    assert.equal(roDisconnected, true, 'dispose() must disconnect ResizeObserver');
    assert.equal((winListeners.get('pointerdown')?.size || 0), 0, 'dispose() must remove pointerdown listener');
  } finally {
    globalThis.ResizeObserver = prevRO;
  }

  // 5) Verify inline-fallback 5-tier 0-reflow ResizeObserver behavior
  const fbMod = require('../vendor/pulse-dashboard/inline-fallback.js');
  let ftRoCb = null, rectCalls = 0, ftRoDisc = false;
  class PulseRO {
    constructor(cb) { ftRoCb = cb; }
    observe() {}
    disconnect() { ftRoDisc = true; }
  }
  const ftAttrs = new Map(), barAttrs = new Map();
  const footer = {
    isConnected: true, className: 'agy-composer-footer', hidden: false, children: [],
    getAttribute: (k) => ftAttrs.get(k) ?? null,
    setAttribute: (k, v) => ftAttrs.set(k, String(v)),
    removeAttribute: (k) => ftAttrs.delete(k),
    getBoundingClientRect: () => { rectCalls++; return { width: 700, height: 30 }; },
    appendChild(c) { this.children.push(c); c.parentElement = this; },
    closest: () => null,
  };
  let injectedTierCss = '', injectedExtCss = '';
  const prismBarAttrs = new Map();
  const prismBarNode = {
    id: 'ag-prism-pulse-bar', isConnected: true, hidden: false,
    shadowRoot: { querySelector: () => null, appendChild(el) { if (el?.textContent) injectedTierCss = el.textContent; } },
    getAttribute: (k) => prismBarAttrs.get(k) ?? null,
    setAttribute: (k, v) => prismBarAttrs.set(k, String(v)),
    removeAttribute: (k) => prismBarAttrs.delete(k),
    getBoundingClientRect: () => ({ width: 180, height: 24 }),
  };
  const extBarAttrs = new Map();
  const extBar = {
    id: 'ag-pulse-status-bar', isConnected: true, hidden: false,
    shadowRoot: { querySelector: () => null, appendChild(el) { if (el?.textContent) injectedExtCss = el.textContent; } },
    getAttribute: (k) => extBarAttrs.get(k) ?? null,
    setAttribute: (k, v) => extBarAttrs.set(k, String(v)),
    removeAttribute: (k) => extBarAttrs.delete(k),
    getBoundingClientRect: () => ({ width: 180, height: 24 }),
  };
  const pDoc = {
    hidden: false,
    documentElement: { getAttribute: () => 'zh-CN' },
    body: { appendChild() {}, contains: () => true },
    createElement: (tag) => {
      const attrs = new Map();
      const kids = [];
      return {
        tagName: String(tag).toUpperCase(),
        isConnected: true,
        style: { setProperty() {}, removeProperty() {} },
        setAttribute(k, v) { attrs.set(String(k), String(v)); },
        getAttribute(k) { return attrs.get(String(k)) ?? null; },
        removeAttribute(k) { attrs.delete(String(k)); },
        hasAttribute(k) { return attrs.has(String(k)); },
        appendChild(c) { kids.push(c); return c; },
        attachShadow() {
          return {
            getElementById: () => null,
            querySelector: () => null,
            querySelectorAll: () => [],
            appendChild(el) {
              const txt = el?.textContent || '';
              const ti = txt.indexOf('[hidden]{display:none!important}:host{--e:cubic-bezier');
              if (ti >= 0) injectedTierCss = txt.slice(ti);
              return el;
            },
          };
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ width: 180, height: 24 }),
        children: kids,
        childNodes: kids,
      };
    },
    querySelector: (sel) => (sel.includes('agy-composer-footer') ? footer : sel.includes('conversation-view') ? {} : null),
    querySelectorAll: (sel) => (sel.includes('ag-prism-pulse-bar') ? [prismBarNode] : sel.includes('ag-pulse-status-bar') ? [] : []),
    contains: () => true,
  };
  const pWin = {
    document: pDoc,
    location: { pathname: '/c/11111111-2222-3333-4444-555555555555' },
    ResizeObserver: PulseRO,
    addEventListener() {},
    removeEventListener() {},
  };
  const ctl = fbMod.createTelemetryController({ window: pWin, document: pDoc });
  ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
  assert.equal(ftAttrs.get('data-t'), '0');
  const callsAfterInit = rectCalls;
  ftRoCb([{ contentRect: { width: 610 } }]);
  assert.equal(ftAttrs.get('data-t'), '0');
  const mountedHost = footer.children.find((c) => c.getAttribute?.('id') === 'ag-prism-pulse-bar' || c.hasAttribute?.('data-ag-prism-pulse-bar'));
  assert.ok(mountedHost, 'standalone/on mode must mount Prism #ag-prism-pulse-bar inside composer footer');
  assert.equal(mountedHost.getAttribute('data-t'), '1 2');
  assert.equal(extBarAttrs.get('data-t'), undefined, 'external #ag-pulse-status-bar must never receive data-t');
  assert.equal(injectedExtCss, '', 'external #ag-pulse-status-bar must never receive TIER_CSS');
  ftRoCb([{ contentRect: { width: 340 } }]);
  assert.equal(ftAttrs.get('data-t'), '1 2');
  assert.equal(mountedHost.getAttribute('data-t'), '1 2 3 4 5');
  assert.equal(rectCalls, callsAfterInit, 'ResizeObserver path must use contentRect.width with 0 getBoundingClientRect reflows');
  assert.equal(/(?<![a-z-])width:0!important/.test(injectedTierCss), false, 'TIER_CSS must not use non-interpolable width:0!important');
  assert.equal(injectedTierCss.includes('flex:0 0 0!important'), false, 'TIER_CSS must not use non-interpolable flex:0 0 0!important');
  assert.ok(injectedTierCss.includes('transform:scale(1.27)'), 'Tier 5 context-ring must scale via GPU transform');
  ctl.destroy();
  assert.equal(ftRoDisc, true, 'destroy() must disconnect pulse ResizeObserver');
});

test('Red-team regressions: wide rebound (reducedMotion=false), narrower restore order, mini tower syncTower, TIER_CSS specificity, and late/rebuild ResizeObserver rebind', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { performance } = require('node:perf_hooks');

  // Helper to mount a stage with controllable ResizeObserver + rAF
  const createStageHarness = (initW, opts = {}) => {
    let roCb = null;
    let curW = initW;
    const rafQueue = [];
    const winListeners = new Map();
    const prevRO = globalThis.ResizeObserver;
    class TestRO {
      constructor(cb) { roCb = cb; }
      observe() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = TestRO;
    const mockWin = {
      devicePixelRatio: 1,
      ResizeObserver: TestRO,
      matchMedia: () => ({ matches: false }),
      requestAnimationFrame(fn) { rafQueue.push(fn); return rafQueue.length; },
      cancelAnimationFrame() {},
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    };
    const makeNode = (tag) => {
      const listeners = new Map(), attrs = new Map(), children = [];
      return {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        ownerDocument: null,
        width: 96,
        height: 84,
        className: '',
        dataset: {},
        style: {},
        children,
        get firstChild() { return children[0] || null; },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k) ?? null; },
        removeAttribute(k) { attrs.delete(k); },
        appendChild(c) { children.push(c); return c; },
        removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
        getBoundingClientRect: () => ({ left: 0, top: 0, right: curW, bottom: 84, width: curW, height: 84 }),
        addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
        removeEventListener(t, f) { listeners.get(t)?.delete(f); },
        getContext: (k) => (k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null),
      };
    };
    const doc = {
      hidden: false,
      defaultView: mockWin,
      createElement(tag) { const n = makeNode(tag); n.ownerDocument = doc; return n; },
      addEventListener() {},
      removeEventListener() {},
    };
    const hostEl = doc.createElement('div');
    Object.setPrototypeOf(hostEl, { get clientWidth() { return curW; } });
    const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: Boolean(opts.miniPileEnabled), reducedMotion: Boolean(opts.reducedMotion) });
    const resizeTo = (nextW) => {
      curW = nextW;
      roCb([{ contentRect: { width: nextW } }]);
      const q = rafQueue.splice(0);
      for (const fn of q) fn(performance.now());
    };
    let fakeNow = performance.now();
    const flushBallistic = async (steps = 90) => {
      for (let i = 0; i < steps && rafQueue.length > 0; i++) {
        fakeNow += 16.7;
        const q = rafQueue.splice(0);
        for (const fn of q) fn(fakeNow);
      }
    };
    const waitRebound = async (pred, maxMs = 1200) => {
      const deadline = Date.now() + maxMs;
      await new Promise((r) => setTimeout(r, 200));
      while (Date.now() < deadline) {
        await flushBallistic(100);
        if (!pred || pred(stage.getLayoutSnapshot())) return;
        await new Promise((r) => setTimeout(r, 25));
      }
      await flushBallistic(100);
    };
    const cleanup = () => {
      stage.dispose();
      globalThis.ResizeObserver = prevRO;
    };
    return { stage, resizeTo, flushBallistic, waitRebound, cleanup };
  };

  // ① reducedMotion: false wide screen (1100 -> 360 -> 1100) rebounds accurately without stalling at 351px
  {
    const h = createStageHarness(1100, { miniPileEnabled: false, reducedMotion: false });
    try {
      const snap0 = h.stage.getLayoutSnapshot();
      const cat0 = snap0.actors.find((a) => a.id === 'cat').x;
      const clawd0 = snap0.actors.find((a) => a.id === 'clawd').x;
      assert.ok(cat0 > 950 && clawd0 > 880, `Wide stage should place mascots near right edge (cat=${cat0}, clawd=${clawd0})`);

      h.resizeTo(360);
      const snapN = h.stage.getLayoutSnapshot();
      assert.ok(snapN.actors.find((a) => a.id === 'clawd').x <= 270, 'Clawd must push left at 360px');

      // Multi-step expand with debounce reset
      h.resizeTo(700);
      await new Promise((r) => setTimeout(r, 60));
      h.resizeTo(1100);
      await h.waitRebound((s) => {
        const cb = s.actors.find((a) => a.id === 'cat').x;
        const db = s.actors.find((a) => a.id === 'clawd').x;
        return Math.abs(cb - cat0) <= 2 && Math.abs(db - clawd0) <= 2;
      });

      const snapBack = h.stage.getLayoutSnapshot();
      const catBack = snapBack.actors.find((a) => a.id === 'cat').x;
      const clawdBack = snapBack.actors.find((a) => a.id === 'clawd').x;
      assert.ok(Math.abs(catBack - cat0) <= 2, `cat must rebound accurately on 1100px wide screen (${cat0} vs ${catBack})`);
      assert.ok(Math.abs(clawdBack - clawd0) <= 2, `clawd must rebound accurately on 1100px wide screen (${clawd0} vs ${clawdBack})`);
      assert.notEqual(snapBack.lastInteraction.type, 'ballisticBump', 'Rebound flights must not mid-air bump each other');
    } finally {
      h.cleanup();
    }
  }

  // ② Restore to narrower window (720 -> 360 -> 580): no overlap and no order inversion
  {
    const h = createStageHarness(720, { miniPileEnabled: false, reducedMotion: false });
    try {
      const snap0 = h.stage.getLayoutSnapshot();
      const cat0 = snap0.actors.find((a) => a.id === 'cat').x;
      const clawd0 = snap0.actors.find((a) => a.id === 'clawd').x;
      assert.ok(cat0 > clawd0, 'Baseline gemini camp puts cat right of clawd');

      h.resizeTo(360);
      const snapN = h.stage.getLayoutSnapshot();
      const clawdN = snapN.actors.find((a) => a.id === 'clawd').x;
      h.resizeTo(580);
      await h.waitRebound((s) => {
        const c1 = s.actors.find((a) => a.id === 'cat').x;
        const d1 = s.actors.find((a) => a.id === 'clawd').x;
        return d1 > clawdN + 60 && c1 - d1 >= 56;
      });

      const snap580 = h.stage.getLayoutSnapshot();
      const cat1 = snap580.actors.find((a) => a.id === 'cat').x;
      const clawd1 = snap580.actors.find((a) => a.id === 'clawd').x;
      assert.ok(cat1 - clawd1 >= 56, `Restoring to narrower 580px must preserve >= 56px gap without order flip (cat=${cat1}, clawd=${clawd1})`);
    } finally {
      h.cleanup();
    }
  }

  // ③ Mini-crab tower push/pull syncTower keeps exact worldCx without 16px left offset
  {
    const h = createStageHarness(720, { miniPileEnabled: true, reducedMotion: true });
    try {
      assert.equal(h.stage.stackOnto('cowboy', 'clawd'), true);
      h.resizeTo(360);
      const snapN = h.stage.getLayoutSnapshot();
      const clawdN = snapN.actors.find((a) => a.id === 'clawd');
      const cowboyN = snapN.minis.find((m) => m.id === 'cowboy');
      assert.ok(Math.abs(cowboyN.worldCx - clawdN.worldCx) <= 1, `Stacked mini crab worldCx (${cowboyN.worldCx}) must match clawd worldCx (${clawdN.worldCx}) during push`);

      h.resizeTo(720);
      await h.waitRebound((s) => s.actors.find((a) => a.id === 'clawd').x > clawdN.x + 100);
      const snapR = h.stage.getLayoutSnapshot();
      const clawdR = snapR.actors.find((a) => a.id === 'clawd');
      const cowboyR = snapR.minis.find((m) => m.id === 'cowboy');
      assert.ok(Math.abs(cowboyR.worldCx - clawdR.worldCx) <= 1, `Stacked mini crab worldCx (${cowboyR.worldCx}) must match clawd worldCx (${clawdR.worldCx}) after rebound`);
    } finally {
      h.cleanup();
    }
  }

  // ④ Verify TIER_CSS applies only to Prism's own bar (external #ag-pulse-status-bar untouched) & never overrides .collection-label{display:none} or .card positioning
  {
    const fbMod = require('../vendor/pulse-dashboard/inline-fallback.js');
    let injectedTierCss = '', injectedExtCss = '';
    const barAttrs = new Map();
    const ftAttrs = new Map();
    const extBar = {
      id: 'ag-pulse-status-bar',
      isConnected: true,
      hidden: false,
      shadowRoot: {
        querySelector: () => null,
        appendChild(el) { if (el?.textContent) injectedExtCss = el.textContent; },
      },
      getAttribute: (k) => barAttrs.get(k) ?? null,
      setAttribute: (k, v) => barAttrs.set(k, String(v)),
      removeAttribute: (k) => barAttrs.delete(k),
      getBoundingClientRect: () => ({ width: 180, height: 24 }),
    };
    const ft = {
      isConnected: true,
      children: [],
      appendChild(c) { this.children.push(c); c.parentElement = this; },
      getAttribute: (k) => ftAttrs.get(k) ?? null,
      setAttribute: (k, v) => ftAttrs.set(k, String(v)),
      removeAttribute: (k) => ftAttrs.delete(k),
      getBoundingClientRect: () => ({ width: 420, height: 30 }),
    };
    const pDoc = {
      hidden: false,
      documentElement: { getAttribute: () => 'zh-CN' },
      body: { appendChild() {}, contains: () => true },
      createElement: (tag) => {
        const attrs = new Map();
        const kids = [];
        return {
          tagName: String(tag).toUpperCase(),
          isConnected: true,
          style: { setProperty() {}, removeProperty() {} },
          setAttribute(k, v) { attrs.set(String(k), String(v)); },
          getAttribute(k) { return attrs.get(String(k)) ?? null; },
          removeAttribute(k) { attrs.delete(String(k)); },
          hasAttribute(k) { return attrs.has(String(k)); },
          appendChild(c) { kids.push(c); return c; },
          attachShadow() {
            return {
              getElementById: () => null,
              querySelector: () => null,
              querySelectorAll: () => [],
              appendChild(el) {
                const txt = el?.textContent || '';
                const ti = txt.indexOf('[hidden]{display:none!important}:host{--e:cubic-bezier');
                if (ti >= 0) injectedTierCss = txt.slice(ti);
                return el;
              },
            };
          },
          querySelector: () => null,
          querySelectorAll: () => [],
          getBoundingClientRect: () => ({ width: 180, height: 24 }),
          children: kids,
          childNodes: kids,
        };
      },
      querySelector: (sel) => (sel.includes('agy-composer-footer') ? ft : sel.includes('conversation-view') ? {} : null),
      querySelectorAll: (sel) => (sel.includes('ag-pulse-status-bar') ? [extBar] : []),
      contains: () => true,
    };
    const pWin = {
      document: pDoc,
      location: { pathname: '/c/11111111-2222-3333-4444-555555555555' },
      ResizeObserver: class { observe() {} disconnect() {} },
      addEventListener() {},
      removeEventListener() {},
    };
    const ctl = fbMod.createTelemetryController({ window: pWin, document: pDoc });
    ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
    assert.equal(injectedExtCss, '', 'v1.1.0: external #ag-pulse-status-bar shadowRoot must receive 0 TIER_CSS');
    assert.ok(injectedTierCss.includes(':where(.bar>.chip>*:not(.context-ring):not(svg))'), 'TIER_CSS must downgrade chip children with :where() (0,0,0 specificity)');
    assert.ok(injectedTierCss.includes('[hidden]{display:none!important}'), 'TIER_CSS must reinforce [hidden]{display:none!important}');
    assert.equal(injectedTierCss.includes('display:inline-flex'), false, 'TIER_CSS must not inject display:inline-flex onto external widget children');
    assert.equal(injectedTierCss.includes(':host([data-t~="4"]) .card'), false, 'TIER_CSS must not override external fixed .card positioning');
    ctl.destroy();
  }

  // ⑤ External bar late mount + SPA session switch rebuilding footer triggers ResizeObserver rebind & style[data-pt="1"] re-injection
  {
    const fbMod = require('../vendor/pulse-dashboard/inline-fallback.js');
    const observedEls = [];
    let disconnectedCount = 0;
    let moCb = null;
    class TrackRO {
      constructor(cb) { this.cb = cb; }
      observe(el) { observedEls.push(el); }
      disconnect() { disconnectedCount++; }
    }
    class FakeMO {
      constructor(cb) { moCb = cb; }
      observe() {}
      disconnect() {}
    }
    const mkFt = (w) => {
      const attrs = new Map();
      return {
        isConnected: true,
        className: 'agy-composer-footer',
        children: [],
        getAttribute: (k) => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        removeAttribute: (k) => attrs.delete(k),
        getBoundingClientRect: () => ({ width: w, height: 30 }),
        appendChild(c) { this.children.push(c); c.parentElement = this; },
        closest: () => null,
      };
    };
    const mkExtBar = (id) => {
      const attrs = new Map();
      let styleNode = null;
      return {
        id,
        isConnected: true,
        hidden: false,
        shadowRoot: {
          querySelector: (sel) => (sel.includes('data-pt') ? styleNode : null),
          appendChild(el) { styleNode = el; },
        },
        getAttribute: (k) => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        removeAttribute: (k) => attrs.delete(k),
        getBoundingClientRect: () => ({ width: 180, height: 24 }),
        hasStyle() { return Boolean(styleNode); },
      };
    };

    let activeFt = mkFt(500);
    let activeBar = null; // External bar not mounted yet at sync()!
    const pDoc = {
      hidden: false,
      documentElement: { getAttribute: () => 'zh-CN' },
      body: {},
      createElement: (tag) => ({ tagName: tag, setAttribute() {}, textContent: '' }),
      querySelector: (sel) => (sel.includes('agy-composer-footer') ? activeFt : sel.includes('conversation-view') ? {} : null),
      querySelectorAll: (sel) => (sel.includes('ag-pulse-status-bar') && activeBar ? [activeBar] : []),
      contains: () => true,
    };
    const pWin = {
      document: pDoc,
      location: { pathname: '/c/11111111-2222-3333-4444-555555555555' },
      ResizeObserver: TrackRO,
      MutationObserver: FakeMO,
      addEventListener() {},
      removeEventListener() {},
    };
    const ctl = fbMod.createTelemetryController({ window: pWin, document: pDoc });
    ctl.sync({ telemetryModule: 'auto', language: 'zh-CN', __fallbackDelayMs: 40 });
    // External bar mounts right before waitTimerDone fires
    activeBar = mkExtBar('ag-pulse-status-bar-1');
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(observedEls[0], activeFt, 'waitTimerDone() yielding to late external bar must bind ResizeObserver to footer');
    assert.equal(activeBar.hasStyle(), false, 'v1.1.0: late external bar must NEVER receive TIER_CSS style[data-pt="1"]');

    // Simulate SPA conversation switch: old footer detached, new footer + fresh external bar mounted
    activeFt.isConnected = false;
    const newFt = mkFt(340);
    const newBar = mkExtBar('ag-pulse-status-bar-2');
    activeFt = newFt;
    activeBar = newBar;
    moCb([{ target: pDoc.body }]);
    await new Promise((r) => setTimeout(r, 80));

    assert.ok(disconnectedCount >= 1, 'Session switch rebuilding footer must disconnect stale ResizeObserver');
    assert.equal(observedEls[observedEls.length - 1], newFt, 'Session switch must rebind ResizeObserver to rebuilt footer');
    assert.equal(newBar.hasStyle(), false, 'v1.1.0: rebuilt external bar must NEVER receive style[data-pt="1"]');
    assert.equal(newFt.getAttribute('data-t'), '1 2', 'Rebuilt narrow footer must immediately compute decoupled outer footerTier "1 2"');
    assert.equal(newBar.getAttribute('data-t'), null, 'v1.1.0: rebuilt external bar must NEVER be stamped with Prism data-t');
    ctl.destroy();
  }
});

test('Issue #2/#4/#5 regressions: RLE fillRect batching pixel-equivalence, tier-3 write animation, Cat sleep 100% static cache hit, and win-blur 0fps pause/wake', async () => {
  // 1) RLE batching significantly cuts fillRect & fillStyle calls while producing 100% identical per-pixel output
  const makeRaster = (w, h) => {
    const grid = Array.from({ length: h }, () => Array(w).fill(''));
    let fillRectCalls = 0;
    let fillStyleWrites = 0;
    let curFill = '';
    const ctx = {
      get fillStyle() { return curFill; },
      set fillStyle(v) { curFill = String(v); fillStyleWrites += 1; },
      fillRect(x, y, rw, rh) {
        fillRectCalls += 1;
        for (let py = y; py < y + rh; py++) {
          if (py < 0 || py >= h) continue;
          for (let px = x; px < x + rw; px++) {
            if (px >= 0 && px < w) grid[py][px] = curFill;
          }
        }
      },
    };
    return { grid, ctx, stats: () => ({ fillRectCalls, fillStyleWrites }) };
  };

  const drawNaive = (ctx, oxGrid, oyGrid, pxSize, palette, layers, colorResolver = null) => {
    for (const part of layers) {
      if (!part || !part.rows || !part.rows.length) continue;
      for (let ry = 0; ry < part.rows.length; ry++) {
        const row = part.rows[ry];
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.' || ch === ' ') continue;
          const gx = part.ox + rx;
          const gy = part.oy + ry;
          const color = colorResolver ? colorResolver(ch, gx, gy, palette) : palette[ch];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect((oxGrid + gx) * pxSize, (oyGrid + gy) * pxSize, pxSize, pxSize);
        }
      }
    }
  };

  let totalNaiveRects = 0;
  let totalRleRects = 0;
  let totalNaiveFills = 0;
  let totalRleFills = 0;
  for (const kind of ['clawd', 'cat']) {
    for (const pose of ['idle', 'write', 'sleep', 'walk', 'onFire', 'cheerSticks']) {
      const layers = rig.buildClipLayers(kind, pose, 3, { clipTick: 3 });
      const resolver =
        kind === 'cat' && pose === 'idle'
          ? (ch, gx, gy, pal) =>
              ch === '#'
                ? rig.evalChromaColorAt(gx, gy, 0.25, false)
                : ch === 's'
                  ? rig.evalChromaColorAt(gx, gy, 0.25, true)
                  : pal[ch]
          : null;
      const rNaive = makeRaster(96, 84);
      const rRle = makeRaster(96, 84);
      drawNaive(rNaive.ctx, 8, 17, 3, rig.PALETTES[kind], layers, resolver);
      rig.drawLayerSet(rRle.ctx, 8, 17, 3, rig.PALETTES[kind], layers, resolver);
      assert.deepEqual(rRle.grid, rNaive.grid, `RLE pixel grid must match cell-by-cell draw 100% for ${kind}:${pose}`);
      if (!resolver) {
        totalNaiveRects += rNaive.stats().fillRectCalls;
        totalRleRects += rRle.stats().fillRectCalls;
        totalNaiveFills += rNaive.stats().fillStyleWrites;
        totalRleFills += rRle.stats().fillStyleWrites;
      }
    }
  }
  for (const id of ['cowboy', 'shades', 'wizard']) {
    const layers = [rig.MINI_SPRITES[id]];
    const rNaive = makeRaster(40, 32);
    const rRle = makeRaster(40, 32);
    drawNaive(rNaive.ctx, 2, 5, 2, rig.PALETTES[id], layers);
    rig.drawLayerSet(rRle.ctx, 2, 5, 2, rig.PALETTES[id], layers);
    assert.deepEqual(rRle.grid, rNaive.grid, `RLE mini-crab pixel grid must match 100% for ${id}`);
    totalNaiveRects += rNaive.stats().fillRectCalls;
    totalRleRects += rRle.stats().fillRectCalls;
  }
  assert.ok(totalRleRects < totalNaiveRects * 0.35, `Expected >65% fillRect reduction (${totalRleRects} vs ${totalNaiveRects})`);
  assert.ok(totalRleFills < totalNaiveFills * 0.15, `Expected >85% fillStyle reduction (${totalRleFills} vs ${totalNaiveFills})`);

  // 2) Cat 'sleep' pose keeps static tail across all ticks so static frame cache hits 100%
  const sleepRef = rig.buildClipLayers('cat', 'sleep', 0);
  for (let t = 1; t <= 16; t++) {
    assert.deepEqual(
      rig.buildClipLayers('cat', 'sleep', t),
      sleepRef,
      `Cat sleep layers must not flip tail at tick=${t}`
    );
  }

  // 3) Live stage: Cached 2D context, write pose streamTier===3 frame alternation, Cat sleep 0 redraws, and win-blur 0fps pause/wake
  let getCtxCalls = 0;
  let catClears = 0;
  const winListeners = new Map();
  let moCb = null;
  let moDisconnected = false;
  const htmlAttrs = new Map();
  const mockHtml = {
    getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
    setAttribute(k, v) { htmlAttrs.set(k, String(v)); if (moCb) moCb([{ attributeName: k }]); },
    removeAttribute(k) { htmlAttrs.delete(k); if (moCb) moCb([{ attributeName: k }]); },
  };
  const mockWin = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    MutationObserver: class {
      constructor(cb) { moCb = cb; }
      observe() {}
      disconnect() { moDisconnected = true; }
    },
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatch(t) { for (const fn of [...(winListeners.get(t) || [])]) fn({ type: t }); },
  };
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      parentNode: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { c.parentNode = el; children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      getContext(kind) {
        if (kind !== '2d') return null;
        getCtxCalls += 1;
        return {
          imageSmoothingEnabled: false,
          fillStyle: '',
          save() {}, restore() {}, setTransform() {},
          clearRect() {
            if (el.parentNode?.getAttribute?.('data-mascot-id') === 'cat') catClears += 1;
          },
          beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {},
        };
      },
    };
    return el;
  };
  const mockDoc = {
    hidden: false,
    documentElement: mockHtml,
    defaultView: mockWin,
    createElement(t) { const n = makeEl(t); n.ownerDocument = mockDoc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const host = mockDoc.createElement('div');
  const stage = rig.mountDualMascotStage(host, {
    camp: 'gemini',
    streaming: true,
    streamTier: 3,
    miniPileEnabled: true,
    reducedMotion: false,
  });

  try {
    const initialCtxCalls = getCtxCalls;
    assert.equal(initialCtxCalls, 5, 'Should acquire 2D context exactly once for 2 main actors + 3 mini crabs (0 habitat canvas)');

    // Verify streamTier === 3 write pose alternates frames across ticks instead of freezing on even localTick
    const seenWriteFrames = new Set([
      stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').renderCache.frameIdx,
    ]);
    await new Promise((r) => setTimeout(r, 240));
    seenWriteFrames.add(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').renderCache.frameIdx);
    await new Promise((r) => setTimeout(r, 110));
    seenWriteFrames.add(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').renderCache.frameIdx);
    assert.ok(seenWriteFrames.size >= 2, 'write pose at streamTier===3 must alternate frames smoothly instead of freezing');
    assert.equal(getCtxCalls, initialCtxCalls, 'Cached _ctx must avoid redundant canvas.getContext("2d") calls across ticks');

    // Enter doze sleep (stop streaming) -> Cat sleep pose hits static frame cache 100% across consecutive doze ticks
    stage.setState({ streaming: false });
    stage.triggerDemo('doze');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 400);
    const catClearsAtSleepStart = catClears;
    const skipsAtSleepStart = stage.getLayoutSnapshot().perf.canvasSkips;
    await new Promise((r) => setTimeout(r, 860)); // ~2 doze ticks within same Zzz phase
    assert.equal(catClears, catClearsAtSleepStart, 'Cat sleep must hit static frame cache with 0 Canvas clearRect redraws');
    assert.ok(stage.getLayoutSnapshot().perf.canvasSkips >= skipsAtSleepStart + 2, 'Cat & Clawd sleep must increment canvasSkips');

    // macOS data-ag-cs-win-blur="1" -> pauses heartbeat to 0fps even from doze state, and removal restores 100ms TICK!
    mockHtml.setAttribute('data-ag-cs-win-blur', '1');
    const blurSnap = stage.getLayoutSnapshot();
    assert.equal(blurSnap.perf.timerIntervalMs, 0, 'data-ag-cs-win-blur="1" must stop mascot timer to 0fps');
    assert.equal(blurSnap.perf.timerPaused, true);
    assert.equal(blurSnap.perf.vramReclaimed, false, 'Keep the last visible frame on blur');
    const tickAtBlur = blurSnap.actors[0].tick;
    await new Promise((r) => setTimeout(r, 230));
    assert.equal(stage.getLayoutSnapshot().actors[0].tick, tickAtBlur, 'Zero ticks may fire while data-ag-cs-win-blur="1"');

    mockHtml.removeAttribute('data-ag-cs-win-blur');
    const wokeSnap = stage.getLayoutSnapshot();
    assert.equal(wokeSnap.perf.timerIntervalMs, 100, 'Removing data-ag-cs-win-blur must immediately restore 100ms TICK');
    assert.equal(wokeSnap.perf.timerPaused, false);

    // Direct window.blur / window.focus events also pause to 0fps and wake back to 100ms TICK
    mockWin.dispatch('blur');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, true);
    mockWin.dispatch('focus');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, false);
  } finally {
    stage.dispose();
  }
  assert.equal(moDisconnected, true, 'dispose() must disconnect win-blur MutationObserver');
  assert.equal(winListeners.get('blur')?.size || 0, 0, 'dispose() must unbind window blur listeners');
  assert.equal(winListeners.get('focus')?.size || 0, 0, 'dispose() must unbind window focus listeners');
});

test('WO-MAIN-001A pixel audit: all grounded poses have maxY=9 with zero row gaps, missing sprites filled, dead frames removed, peek/letter unoccluded', () => {
  assert.equal(rig.CLAWD_PARTS.clawL.low, undefined, 'Dead frame clawL.low must be removed');
  assert.equal(rig.CLAWD_PARTS.clawR.reach2, undefined, 'Dead frame clawR.reach2 must be removed');
  for (const k of ['laser0', 'laser1', 'laser2']) {
    assert.ok(rig.PROPS[k]?.rows?.length >= 2 && rig.PROPS[k].grounded === true, `Expected grounded PROPS.${k}`);
  }
  for (const k of ['fireSpark0', 'fireSpark1', 'fireSpark2']) {
    assert.ok(rig.SYMS[k]?.rows?.length >= 3, `Expected SYMS.${k}`);
  }
  assert.equal(rig.CLAWD_PARTS.clawL.peekGrip.ox, 1);
  assert.equal(rig.CLAWD_PARTS.clawR.peekGrip.ox, 13);
  assert.equal(rig.CAT_PARTS.paws.peekGrip.ox, 1);
  assert.ok(rig.PROPS.letter.ox >= 14, 'PROPS.letter must not occlude face/eyes');

  // Cowboy trick aligned to same ground baseline maxY=5 as cowboy/shades/wizard
  for (const id of ['cowboy', 'shades', 'wizard']) {
    const base = rig.MINI_SPRITES[id];
    const trick = rig.MINI_ANIM_FRAMES[id].trick;
    assert.equal(base.oy + base.rows.length - 1, 5, `${id} base must align maxY=5`);
    assert.equal(trick.oy + trick.rows.length - 1, 5, `${id} trick must align maxY=5`);
  }

  const propSet = new Set([...Object.values(rig.PROPS), ...Object.values(rig.SYMS)]);
  const groundedPoses = [
    'idle', 'squash', 'sleep', 'walk', 'write', 'pet', 'happy', 'jiggle', 'angry', 'tilt', 'wow', 'sulk',
    'polish', 'eat', 'eatFish', 'letter', 'plant', 'butterfly', 'stretch', 'spinHop', 'onFire',
    'cheerSticks', 'rickroll', 'siren', 'chatGreet', 'lookNod', 'readAlong', 'balance', 'yawn',
    'wave', 'gaze', 'worry', 'salute', 'carry', 'yawnStretch',
  ];
  for (const kind of ['clawd', 'cat']) {
    const poses = kind === 'cat' ? [...groundedPoses, 'loaf', 'groom', 'chaseDot', 'catStretch'] : groundedPoses;
    for (const pose of poses) {
      for (const tick of [0, 1, 2, 3, 5, 7, 10, 15, 22, 26, 32]) {
        const layers = rig.buildClipLayers(kind, pose, tick, { clipTick: tick, dir: 'right' });
        const ys = new Set();
        let minY = 99;
        let maxY = -99;
        for (const l of layers) {
          if (!l || l.grounded || propSet.has(l)) continue;
          for (let ry = 0; ry < l.rows.length; ry++) {
            if (/[^. ]/.test(l.rows[ry])) {
              const y = l.oy + ry;
              ys.add(y);
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        assert.equal(maxY, 9, `${kind}:${pose}@${tick} must touch ground y=9, got ${maxY}`);
        for (let y = minY; y <= maxY; y++) {
          assert.ok(ys.has(y), `${kind}:${pose}@${tick} has horizontal row gap at y=${y}`);
        }
      }
    }
  }
});

test('WO-MAIN-001A state-machine reset, poke-2 cancel, host-sleep/blur/chat 0fps halt, and workbench demo/inspect APIs', () => {
  const rootAttrs = new Map();
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const ctx = {
      setTransform() {}, clearRect() {}, save() {}, restore() {}, translate() {},
      scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, drawImage() {},
    };
    return {
      tagName: String(tag).toUpperCase(),
      clientWidth: 720, width: 96, height: 84, className: '', dataset: {},
      style: { display: '', zIndex: '', transform: '', transition: '', cursor: '' },
      children,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { children.push(ch); ch.parentNode = this; return ch; },
      removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, right: 96, top: 0, bottom: 84, width: 96, height: 84 }; },
    };
  };
  const doc = {
    hidden: false,
    documentElement: {
      setAttribute(k, v) { rootAttrs.set(k, String(v)); },
      getAttribute(k) { return rootAttrs.get(k) ?? null; },
      hasAttribute(k) { return rootAttrs.has(k); },
      removeAttribute(k) { rootAttrs.delete(k); },
    },
    defaultView: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {} },
    createElement(tag) { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: true, reducedMotion: false });

  try {
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 1. host-sleep pauses heartbeat to 0fps immediately
    stage.notify('host-sleep', { sleep: true });
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, true);
    stage.notify('host-sleep', { sleep: false });
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 2. data-ag-cs-win-blur attribute forces 0fps on sync
    doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    doc.documentElement.removeAttribute('data-ag-cs-win-blur');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 3. data-ag-prism-mode="chat" forces 0fps on sync
    doc.documentElement.setAttribute('data-ag-prism-mode', 'chat');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    doc.documentElement.removeAttribute('data-ag-prism-mode');
    stage.notify('activity');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100);

    // 4. Cross-interrupt cleanup & poke-2 jiggle cancels pending bounce
    stage.poke('cat');
    stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pose, 'jiggle');
    stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').rot, -9);
    stage.triggerDemo('unstack');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').rot, 0);

    // 5. All workbench demo branches + inspectPose / stepTick / listPoses
    for (const cmd of ['campSwitch', 'streamDone', 'crabRide', 'bump', 'passBy', 'theater']) {
      assert.doesNotThrow(() => stage.triggerDemo(cmd), `triggerDemo(${cmd}) must not throw`);
    }
    assert.ok(stage.listPoses().includes('chaseDot') && stage.listPoses().includes('yawnStretch'));
    const st = stage.inspectPose({ pose: 'sulk', tick: 5, mirror: true, sqW: 1, sqH: -1, ruler: true });
    assert.equal(st.pose, 'sulk');
    assert.equal(stage.stepTick(1), 6);
    stage.inspectPose({ active: false });
  } finally {
    stage.dispose();
  }
});

test('WO-MAIN-001B: 9 Slash theaters, 4 contextual links, habitat 3-mode 0fps prop, feed donut/coffee sulk-reset, and all new poses maxY=9', () => {
  // 1. All 13 new poses grounded at maxY=9 with zero row gaps
  const propSet = new Set([...Object.values(rig.PROPS), ...Object.values(rig.SYMS)]);
  const newPoses = [
    'slashPlan', 'slashGoal', 'slashBoost', 'slashTeam', 'slashBrowser', 'slashCompact',
    'slashSchedule', 'slashGrill', 'slashLearnBook', 'slashLearnBulb',
    'nightSip', 'feedDonut', 'feedCoffee',
  ];
  for (const kind of ['clawd', 'cat']) {
    for (const pose of newPoses) {
      for (const tick of [0, 1, 5, 10, 16, 20]) {
        const layers = rig.buildClipLayers(kind, pose, tick, { clipTick: tick, dir: 'right' });
        const ys = new Set();
        let minY = 99, maxY = -99;
        for (const l of layers) {
          if (!l || l.grounded || propSet.has(l)) continue;
          for (let ry = 0; ry < l.rows.length; ry++) {
            if (/[^. ]/.test(l.rows[ry])) {
              const y = l.oy + ry;
              ys.add(y);
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        assert.equal(maxY, 9, `New pose ${kind}:${pose}@${tick} must touch y=9, got ${maxY}`);
        for (let y = minY; y <= maxY; y++) assert.ok(ys.has(y), `New pose ${kind}:${pose}@${tick} gap at y=${y}`);
      }
    }
  }

  // 2. Interactive test: all 9 slash cmds, feed donut/coffee clearing sulk, habitat 3 states, contextual notifications
  let habDraws = 0;
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let isHab = false;
    const ctx = {
      setTransform() {}, clearRect() { if (isHab) habDraws += 1; }, save() {}, restore() {},
      translate() {}, scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, drawImage() {},
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      clientWidth: 720, width: 96, height: 84, dataset: {},
      style: { display: '', zIndex: '', transform: '', transition: '', cursor: '' },
      children,
      set className(v) { this._cls = v; isHab = v === 'ag-v2-habitat-prop'; },
      get className() { return this._cls || ''; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) { children.push(ch); ch.parentNode = this; return ch; },
      removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatch(t, ev = {}) {
        const e = { button: 0, altKey: false, preventDefault() {}, stopPropagation() {}, ...ev };
        for (const fn of listeners.get(t) || []) fn(e);
      },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, right: 96, top: 0, bottom: 84, width: 96, height: 84 }; },
    };
    return node;
  };
  const doc = {
    hidden: false,
    documentElement: { getAttribute: () => null, hasAttribute: () => false },
    defaultView: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {} },
    createElement(tag) { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { miniPileEnabled: true, reducedMotion: true });

  try {
    const habEl = hostEl.children.find((n) => n.className === 'ag-v2-habitat-prop');
    assert.ok(habEl, 'Expected .ag-v2-habitat-prop mounted in stage');
    assert.notEqual(habEl.tagName, 'CANVAS', 'Habitat prop must use pure CSS SVG DataURI div (0 Canvas)');
    assert.equal(habDraws, 0, 'Habitat prop must perform 0 Canvas2D draws');
    assert.ok(String(habEl.style.backgroundImage || '').includes('data:image/svg+xml'), 'Habitat prop must render SVG DataURI backgroundImage');

    // Test all 9 slash commands + /swarm alias
    for (const cmd of ['plan', 'goal', 'boost', 'teamwork', 'swarm', 'browser', 'compact', 'schedule', 'grill-me', 'learn']) {
      stage.notify('slash-cmd', { cmd });
      const snap = stage.getLayoutSnapshot();
      assert.ok(snap.lastInteraction.type.startsWith('slash:'), `Expected slash interaction for /${cmd}`);
    }
    // /schedule activates 30-min hourglass watch mode on habitat prop
    assert.equal(stage.getLayoutSnapshot().habitat.mode, 'hourglass');
    assert.equal(stage.getLayoutSnapshot().habitat.scheduleActive, true);
    assert.equal(stage.setHabitatPreview('lamp'), 'lamp');
    assert.equal(stage.setHabitatPreview('cactus'), 'cactus');
    assert.equal(stage.setHabitatPreview('auto'), 'hourglass');

    // Contextual notifications: effort-tier, vial-high, aura-complete
    stage.notify('effort-tier', { tier: 'high' });
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'effort-tier:high');
    stage.notify('vial-high', { fraction: 0.82 });
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'vial-high');
    stage.notify('aura-complete', { durationMs: 20000 });
    assert.equal(stage.getLayoutSnapshot().lastInteraction.type, 'aura-complete');

    // Feed donut (contextmenu) & coffee (Alt+pointerdown) immediately clear pokeCount & sulk
    const catEl = hostEl.children.find((n) => n.getAttribute('data-mascot-id') === 'cat');
    for (let i = 0; i < 5; i++) stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pose, 'sulk');
    catEl.dispatch('contextmenu', { button: 2 });
    const afterDonut = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat');
    assert.equal(afterDonut.pose, 'feedDonut');
    assert.equal(afterDonut.pokeCount, 0);

    stage.poke('cat');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, 1);
    catEl.dispatch('pointerdown', { button: 0, altKey: true });
    const afterCoffee = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat');
    assert.equal(afterCoffee.pose, 'feedCoffee');
    assert.equal(afterCoffee.pokeCount, 0);
  } finally {
    stage.dispose();
  }
});

function createRigMockDom(clientWidth = 760) {
  const htmlAttrs = new Map();
  const moInstances = [];
  const docListeners = new Map();
  const metrics = { fillRectCalls: 0, rafCalls: 0, cancelRafCalls: 0, activeRafIds: new Set(), nextRafId: 1 };
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const ctx = {
      setTransform() {}, clearRect() {}, save() {}, restore() {},
      translate() {}, scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
      moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, ellipse() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      fillRect() { metrics.fillRectCalls += 1; },
    };
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      clientWidth,
      width: 96,
      height: 84,
      dataset: {},
      className: '',
      textContent: '',
      disabled: false,
      style: { display: '', zIndex: '', transform: '', transition: '', cursor: '', opacity: '' },
      children,
      parentNode: null,
      get parentElement() { return this.parentNode; },
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === body || cur === head || cur === documentElement) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(ch) {
        if (ch.parentNode && ch.parentNode !== this) ch.parentNode.removeChild?.(ch);
        children.push(ch);
        ch.parentNode = this;
        return ch;
      },
      insertBefore(ch, ref) {
        if (ch.parentNode && ch.parentNode !== this) ch.parentNode.removeChild?.(ch);
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        ch.parentNode = this;
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) {
          children.splice(i, 1);
          ch.parentNode = null;
          for (const mo of [...moInstances]) {
            if (mo.active && mo.opts?.childList) {
              let cur = this;
              while (cur) {
                if (cur === mo.target) {
                  mo.cb([{ type: 'childList', target: this, removedNodes: [ch] }]);
                  break;
                }
                if (!mo.opts?.subtree) break;
                cur = cur.parentNode;
              }
            }
          }
        }
      },
      remove() { this.parentNode?.removeChild?.(this); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatchEvent(ev) {
        const set = listeners.get(ev.type);
        if (set) for (const fn of [...set]) fn(ev);
      },
      click() { this.dispatchEvent({ type: 'click', stopPropagation() {}, preventDefault() {} }); },
      getContext() { return ctx; },
      getBoundingClientRect() { return { left: 0, right: 96, top: 0, bottom: 84, width: 96, height: 84 }; },
      matchesSingle(sel) {
        const s = sel.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this.id === s.slice(1);
        const m = /^(?:([a-z0-9_-]+))?(?:\.([a-z0-9_-]+))?(?:\[([^\]=]+)(?:="([^"]*)")?\])?$/i.exec(s);
        if (!m) return false;
        if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
        if (m[2] && !String(this.className || '').split(/\s+/).includes(m[2])) return false;
        if (m[3]) {
          if (!this.hasAttribute(m[3])) return false;
          if (m[4] !== undefined && this.getAttribute(m[3]) !== m[4]) return false;
        }
        return true;
      },
      querySelectorAll(sel) {
        const out = [];
        const groups = sel.split(',').map((g) => g.trim().split(/\s+/).filter(Boolean));
        const matchParts = (el, parts) => {
          if (!parts.length || !el.matchesSingle(parts[parts.length - 1])) return false;
          if (parts.length === 1) return true;
          let idx = parts.length - 2;
          let p = el.parentNode;
          while (p && idx >= 0) {
            if (p.matchesSingle?.(parts[idx])) idx -= 1;
            p = p.parentNode;
          }
          return idx < 0;
        };
        const walk = (cur) => {
          for (const ch of cur.children || []) {
            if (groups.some((parts) => matchParts(ch, parts))) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.matchesSingle?.(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      },
    };
    return node;
  };
  class MockMutationObserver {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; this.opts = null; moInstances.push(this); }
    observe(target, opts = {}) { this.active = true; this.target = target; this.opts = opts; }
    disconnect() { this.active = false; }
  }
  const documentElement = {
    setAttribute(k, v) {
      htmlAttrs.set(k, String(v));
      for (const mo of [...moInstances]) if (mo.active && (!mo.target || mo.target === documentElement)) mo.cb([{ attributeName: k }]);
    },
    getAttribute(k) { return htmlAttrs.has(k) ? htmlAttrs.get(k) : null; },
    hasAttribute(k) { return htmlAttrs.has(k); },
    removeAttribute(k) {
      htmlAttrs.delete(k);
      for (const mo of [...moInstances]) if (mo.active && (!mo.target || mo.target === documentElement)) mo.cb([{ attributeName: k }]);
    },
    classList: { contains: () => false },
  };
  const head = makeEl('head');
  const body = makeEl('body');
  const doc = {
    hidden: false,
    documentElement,
    head,
    body,
    defaultView: {
      devicePixelRatio: 1,
      MutationObserver: MockMutationObserver,
      addEventListener() {},
      removeEventListener() {},
      requestAnimationFrame: () => {
        metrics.rafCalls += 1;
        const id = metrics.nextRafId++;
        metrics.activeRafIds.add(id);
        return id;
      },
      cancelAnimationFrame: (id) => {
        metrics.cancelRafCalls += 1;
        metrics.activeRafIds.delete(id);
      },
    },
    createElement(tag) { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    addEventListener(t, fn) { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn); },
    removeEventListener(t, fn) { docListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      const set = docListeners.get(ev.type);
      if (set) for (const fn of [...set]) fn(ev);
    },
    getElementById(id) {
      const find = (cur) => {
        for (const ch of cur.children || []) {
          if (ch.id === id) return ch;
          const hit = find(ch);
          if (hit) return hit;
        }
        return null;
      };
      return find(head) || find(body);
    },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    querySelector(sel) { return body.querySelector(sel); },
  };
  return { doc, html: documentElement, moInstances, metrics, docListeners };
}

test('PR #45 Quad mascot mode: GPT White Dragon & DeepSeek Whale sprites, 4-camp handoff, 7-tier stacking, hot quad toggle, and resolveMascotCamp', () => {
  assert.equal(rig.CLAWD_PARTS.clawL.low, undefined, 'CLAWD_PARTS.clawL.low invariant must remain undefined');
  assert.ok(rig.DRAGON_PARTS?.body?.stand, 'DRAGON_PARTS should be exported with body.stand');
  assert.ok(rig.WHALE_PARTS?.body?.stand, 'WHALE_PARTS should be exported with body.stand');
  assert.ok(rig.PALETTES.dragon && rig.PALETTES.whale, 'PALETTES must include dragon and whale');

  // 1. Every pose across all 4 species resolves valid palette keys and grounded maxY <= 9
  const checkPoses = ['idle', 'walk', 'happy', 'sleep', 'loaf', 'squash', 'flat', 'peek', 'angry', 'dragonFlame', 'whaleSpout', 'slashBoost'];
  for (const kind of ['clawd', 'cat', 'dragon', 'whale']) {
    const pal = rig.PALETTES[kind];
    for (const pose of checkPoses) {
      for (let t = 0; t < 4; t++) {
        const layers = rig.buildClipLayers(kind, pose, t, { clipTick: t, noShadow: pose === 'peek' });
        assert.ok(layers.length > 0, `${kind}:${pose}@${t} must emit layers`);
        let maxY = -99;
        for (const l of layers) {
          for (let r = 0; r < (l.rows || []).length; r++) {
            const row = l.rows[r];
            for (let i = 0; i < row.length; i++) {
              const ch = row[i];
              if (ch === '.' || ch === ' ') continue;
              assert.ok(pal[ch], `Missing palette key '${ch}' for ${kind}:${pose}@${t}`);
              if (!l.grounded && l.oy + r > maxY) maxY = l.oy + r;
            }
          }
        }
        if (pose !== 'peek' && pose !== 'walk') {
          assert.ok(maxY <= 9, `${kind}:${pose}@${t} exceeded ground baseline maxY=${maxY}`);
        }
      }
    }
  }

  // 2. Quad mount, 4-camp leadership, 7-tier stacking, and lossless hot toggle quad <-> dual
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { quadEnabled: true, miniPileEnabled: true, camp: 'gpt', reducedMotion: true });
  try {
    let snap = stage.getLayoutSnapshot();
    assert.equal(snap.quadEnabled, true);
    assert.equal(snap.mascot, 'quad-minis');
    assert.equal(snap.camp, 'gpt');
    assert.deepEqual(snap.actors.map((a) => a.id), ['cat', 'clawd', 'dragon', 'whale']);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 4);

    // Camp switch to deepseek moves whale into leader slot
    stage.setState({ camp: 'deepseek' });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.camp, 'deepseek');

    // 7-tier totem stacking across 4 mains + 3 mini crabs
    assert.equal(stage.stackOnto('cat', 'clawd'), true);
    assert.equal(stage.stackOnto('dragon', 'cat'), true);
    assert.equal(stage.stackOnto('whale', 'dragon'), true);
    assert.equal(stage.stackOnto('cowboy', 'whale'), true);
    assert.equal(stage.stackOnto('shades', 'cowboy'), true);
    assert.equal(stage.stackOnto('wizard', 'shades'), true);
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.towers[0].length, 7, 'Quad + minis must support up to 7-tier totem tower');

    // Hot toggle quadEnabled -> false cleanly unmounts dragon & whale DOM
    stage.setState({ quadEnabled: false, camp: 'claude' });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.quadEnabled, false);
    assert.equal(snap.mascot, 'minis');
    assert.deepEqual(snap.actors.map((a) => a.id), ['cat', 'clawd']);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 2);

    // Hot toggle back to true remounts dragon & whale cleanly
    stage.setState({ quadEnabled: true });
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 4);
  } finally {
    stage.dispose();
  }
  assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 0);

  // 3. Model camp resolver + strict parseModelLabelInfo shape preservation
  const mgc = require('../model-glyph-crystal.js');
  assert.equal(mgc.resolveMascotCamp('Claude Sonnet 4.6'), 'claude');
  assert.equal(mgc.resolveMascotCamp('Gemini 2.5 Pro'), 'gemini');
  assert.equal(mgc.resolveMascotCamp('GPT-5.2 (低)'), 'gpt');
  assert.equal(mgc.resolveMascotCamp('o3-mini'), 'gpt');
  assert.equal(mgc.resolveMascotCamp('DeepSeek R1'), 'deepseek');
  assert.equal(mgc.resolveMascotCamp('深度求索 V3'), 'deepseek');
  assert.deepEqual(mgc.parseModelLabelInfo('GPT-5.2 (低)'), {
    brand: 'openai',
    tier: 'low',
    isOrchestrator: false,
    camp: 'gemini',
  });
  const ctrl = mgc.createModelGlyphCrystalController({});
  const mockBtn = { nodeType: 1, textContent: 'DeepSeek R1 (高思考)', getAttribute: () => null };
  const trigInfo = ctrl.parseModelTriggerInfo(mockBtn);
  assert.equal(trigInfo.brand, 'deepseek');
  assert.equal(trigInfo.camp, 'gemini');
  assert.equal(trigInfo.mascotCamp, 'deepseek');
});

test('Custom mascot roster DSL: single-toggle 0/1 clamp, canonical folding, validator parity, 4-actor hot swap & VRAM cleanup, 520px layout, camp fallback & pure-minis r:+m', () => {
  const cdp = require('../cdp.js');
  const sp = require('../settings-panel.js');

  assert.equal(rig.MASCOT_MAX_PER_SPECIES, 1, 'MASCOT_MAX_PER_SPECIES must be strictly 1');
  assert.equal(rig.MASCOT_MAX_TOTAL, 4, 'MASCOT_MAX_TOTAL must be strictly 4');

  // 1. Canonical folding, legacy multi-count 0/1 clamping & consistency across rig and cdp
  const foldCases = [
    ['off', 'off'],
    ['crab', 'crab'],
    ['dual', 'crab'],
    ['minis', 'minis'],
    ['quad', 'quad'],
    ['quad-minis', 'quad-minis'],
    ['r:c0', 'off'],
    ['r:c0,k0,d0,w0', 'off'],
    ['r:c1,k1', 'crab'],
    ['r:k1,c1', 'crab'],
    ['r:c1,k1+m', 'minis'],
    ['r:w1,d1,k1,c1', 'quad'],
    ['r:w1,d1,k1,c1+m', 'quad-minis'],
    ['r:w1,d1', 'r:d1,w1'],
    ['r:c2,k1', 'crab'],
    ['r:c2,k1+m', 'minis'],
    ['r:d2,w3', 'r:d1,w1'],
    ['r:+m', 'r:+m'],
    ['r:c4,k2', 'crab'],
    ['r:c4,k2+m', 'minis'],
    ['r:c2,k2,d1,w1+m', 'quad-minis'],
  ];
  for (const [input, expected] of foldCases) {
    assert.equal(rig.isValidMascotValue(input), true, `rig must accept ${input}`);
    assert.equal(rig.normalizeMascotValue(input), expected, `rig fold mismatch for ${input}`);
    assert.equal(cdp.validateConfigEntry('mascot', input), true, `cdp must accept ${input}`);
    assert.equal(cdp.reconcileConfigAliases({ mascot: input }).mascot, expected, `cdp reconcile fold mismatch for ${input}`);
    assert.equal(sp.buildSanitizedConfigExport({ mascot: input }).settings.mascot, input);
  }

  // Invalid DSL inputs strictly rejected by rig and cdp validators
  const invalidCases = ['r:', 'r:x1', 'r:c5', 'r:c4,k3', 'r:c2,k2,d2,w1', 'r:c1,c2', 'r:c-1', 'r:c1+x', 'r:c1+m+m', 'invalid', ''];
  for (const bad of invalidCases) {
    assert.equal(rig.isValidMascotValue(bad), false, `rig must reject ${bad}`);
    assert.equal(cdp.validateConfigEntry('mascot', bad), false, `cdp must reject ${bad}`);
  }

  // 2. Legacy multi-count input clamps cleanly to 4 unique main actors + 7-tier totem stack inside 520px
  const { doc } = createRigMockDom(520);
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'r:c2,k2,d1,w1+m', camp: 'claude', streaming: true, reducedMotion: true });
  try {
    let snap = stage.getLayoutSnapshot();
    assert.equal(snap.mascot, 'quad-minis');
    assert.deepEqual(snap.actors.map((a) => a.id), ['cat', 'clawd', 'dragon', 'whale']);

    // All 4 actors fit cleanly inside 520px stage without overflow or overlap
    const xs = snap.actors.map((a) => a.x).sort((a, b) => a - b);
    assert.ok(xs[0] >= 8, `Leftmost actor overflowed: x=${xs[0]}`);
    assert.ok(xs[xs.length - 1] <= 432, `Rightmost actor overflowed 520px stage: x=${xs[xs.length - 1]}`);
    for (let i = 1; i < xs.length; i++) {
      assert.ok(xs[i] - xs[i - 1] >= 34, `Actors overlapped at 520px: gap=${xs[i] - xs[i - 1]}`);
    }

    // Camp teamwork: Claude crab writes while others loaf/sleep
    const byId = Object.fromEntries(snap.actors.map((a) => [a.id, a]));
    assert.equal(byId.clawd.pose, 'write');
    assert.equal(byId.cat.pose, 'loaf');
    assert.equal(byId.dragon.pose, 'sleep');
    assert.equal(byId.whale.pose, 'loaf');

    // Dynamic 7-tier totem stack (4 unique mains + 3 mini crabs)
    const chain = ['cat', 'clawd', 'dragon', 'whale', 'cowboy', 'shades', 'wizard'];
    for (let i = 1; i < chain.length; i++) {
      assert.equal(stage.stackOnto(chain[i], chain[i - 1]), true, `stackOnto(${chain[i]}, ${chain[i - 1]}) should succeed`);
    }
    assert.equal(stage.getLayoutSnapshot().towers[0].length, 7, '4 mains + 3 minis must support 7-tier totem tower');

    // 3. Hot swap down to dragon+whale only: removed DOM nodes & canvases reclaimed to 0x0
    const removedEls = hostEl.children.filter((n) => ['cat', 'clawd'].includes(n.getAttribute?.('data-mascot-id')));
    assert.equal(removedEls.length, 2);
    const removedCanvases = removedEls.map((el) => el.children[0]);

    stage.setState({ mascot: 'r:d1,w1', camp: 'gemini', streaming: true });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.mascot, 'r:d1,w1');
    assert.deepEqual(snap.actors.map((a) => a.id), ['dragon', 'whale']);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 2);
    for (const cv of removedCanvases) {
      assert.equal(cv.width, 0, 'Removed actor canvas width must be reclaimed to 0');
      assert.equal(cv.height, 0, 'Removed actor canvas height must be reclaimed to 0');
      assert.equal(cv._ctx, null, 'Removed actor canvas _ctx must be cleared');
    }

    // Absent-camp fallback: camp='gemini' with only dragon+whale triggers handoff onto dragon ('happy'),
    // and direct streaming mount with absent camp cleanly assigns 'write' to activeMainActors()[0] (dragon)
    const dOnly = Object.fromEntries(snap.actors.map((a) => [a.id, a]));
    assert.equal(dOnly.dragon.pose, 'happy', 'Camp handoff with absent camp must target fallback leader dragon');
    const hostFallback = doc.createElement('div');
    const stageFallback = rig.mountDualMascotStage(hostFallback, { mascot: 'r:d1,w1', camp: 'gemini', streaming: true, reducedMotion: true });
    try {
      const fbById = Object.fromEntries(stageFallback.getLayoutSnapshot().actors.map((a) => [a.id, a]));
      assert.equal(fbById.dragon.pose, 'write', 'Absent camp during streaming must gracefully fall back to activeMainActors()[0]');
      assert.equal(fbById.whale.pose, 'loaf');
    } finally {
      stageFallback.dispose();
    }

    // 4. Pure mini-crabs mode r:+m (0 main actors): zero errors across all interactions & notifications
    stage.setState({ mascot: 'r:+m', camp: 'claude', streaming: false });
    snap = stage.getLayoutSnapshot();
    assert.equal(snap.mascot, 'r:+m');
    assert.equal(snap.actors.length, 0);
    assert.equal(snap.miniPileEnabled, true);
    assert.equal(hostEl.children.filter((n) => n.className === 'ag-v2-mascot-actor').length, 0);

    assert.doesNotThrow(() => {
      stage.notify('send');
      stage.notify('vial-high');
      stage.notify('aura-complete');
      stage.notify('code-copied');
      stage.notify('files-changed');
      stage.notify('model-shift');
      stage.notify('effort-tier', { tier: 'high' });
      stage.notify('slash-cmd', { cmd: 'plan' });
      stage.notify('slash-cmd', { cmd: 'teamwork' });
      stage.notify('streamDone', { error: false });
      stage.notify('streamDone', { error: true });
      stage.onUserType('hello?');
      stage.onUserType('world!');
      stage.onUserType('typing');
      stage.triggerDemo('bump');
      stage.triggerDemo('stack');
      stage.triggerDemo('unstack');
      stage.triggerDemo('toss');
      stage.triggerDemo('poke');
      stage.triggerDemo('campSwitch');
      stage.triggerDemo('theater');
      stage.poke('cat');
      stage.feed('cat', 'donut');
    }, 'Pure mini-crabs mode r:+m must execute all actions with zero errors');

    // Mini crabs can still stack up to 3 tiers in r:+m mode
    assert.equal(stage.stackOnto('shades', 'cowboy'), true);
    assert.equal(stage.stackOnto('wizard', 'shades'), true);
    assert.equal(stage.getLayoutSnapshot().towers[0].length, 3);
  } finally {
    stage.dispose();
  }
});

test('Periodic picker PP_OPEN keeps 100ms breathing in balanced/quality and enforces 0fps sleep in performance/eco or win-blur', () => {
  const { doc, html } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'quad-minis', camp: 'gpt', reducedMotion: false });
  try {
    assert.equal(stage.getLayoutSnapshot().actors.length, 4);
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'Active quad-minis roster must tick at 100ms');

    // Open periodic picker in balanced/quality -> stays alive at 100ms (cute peek breathing/blinking preserved)
    html.setAttribute('data-ag-cs-perf-mode', 'balanced');
    html.setAttribute('data-ag-pp-open', '1');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'Balanced mode + PP_OPEN=1 must keep mascot breathing alive');

    // Switch to performance / eco mode while PP_OPEN=1 -> immediate 0fps heartbeat pause
    html.setAttribute('data-ag-cs-perf-mode', 'performance');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0, 'Performance mode + PP_OPEN=1 must pause roster heartbeat to 0fps');
    assert.equal(stage.getLayoutSnapshot().perf.timerPaused, true);

    html.setAttribute('data-ag-cs-perf-mode', 'eco');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 0, 'Eco mode + PP_OPEN=1 must pause roster heartbeat to 0fps');

    // Close periodic picker -> cleanly wakes back to 100ms
    html.removeAttribute('data-ag-pp-open');
    assert.equal(stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'Removing PP_OPEN must wake roster back to 100ms');
    html.removeAttribute('data-ag-cs-perf-mode');
  } finally {
    stage.dispose();
  }
});

test('Star Tavern 16:9 Mascot Casting Stage (Ch20 dock-mascot-stage): 5-slot toggles, 4 presets, 0x0 VRAM reclaim, schema SSOT, 8-lang zero-CJK & MIT credits', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const schemaMod = require('../src/config/schema.cjs');
  const i18nLocales = require('../i18n-locales.js');
  const stageMod = require('../vendor/prism-dock/dock-mascot-stage.js');

  // 1. Schema SSOT (CONFIG_SCHEMA >= 47 keys) & mascot allowed presets
  assert.ok(Object.keys(schemaMod.CONFIG_SCHEMA).length >= 47, 'CONFIG_SCHEMA must have >= 47 keys');
  assert.ok(['crab', 'minis', 'quad', 'quad-minis', 'off'].every((v) => schemaMod.VALIDATORS.mascot.includes(v)));
  const appTabSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'prism-dock', 'dock-tab-appearance.js'), 'utf8');
  assert.ok(/eco:F\(\{[^}]*mascot:'off'/.test(appTabSrc), 'Eco scene preset in Dock Appearance must set mascot to off');

  // 2. 8-language coverage (including all stage keys), /4 cap copy, zero CJK in en/es/fr/de, and 0 new keys leaked into RUNTIME_UI_KEYS
  const newKeys = [
    'optMascotCrab', 'optMascotMinis', 'optMascotQuad', 'optMascotQuadMinis', 'optMascotOff',
    'mascotRosterTitle', 'mascotRosterCount', 'mascotRosterMinis',
    'mascotSpeciesCrab', 'mascotSpeciesCat', 'mascotSpeciesDragon', 'mascotSpeciesWhale',
    'mascotStageOpenBtn', 'mascotStageTitle', 'mascotStageBackBtn', 'mascotStageHint',
    'mascotStagePresetDual', 'mascotStagePresetQuad', 'mascotStagePresetOff',
    'mascotStageMinisSlot', 'mascotStageActiveOn', 'mascotStageActiveOff',
  ];
  const runtimeKeySet = new Set(i18nLocales.RUNTIME_UI_KEYS);
  for (const k of newKeys) {
    assert.equal(runtimeKeySet.has(k), false, `New mascot settings key '${k}' must NOT be in RUNTIME_UI_KEYS`);
  }
  const CJK_RE = /[\u3000-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/;
  for (const lang of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de']) {
    const ui = i18nLocales.getUiStrings(lang);
    assert.ok(ui.mascotRosterCount.includes('/4'), `mascotRosterCount for ${lang} must reflect /4 cap`);
    for (const k of newKeys) {
      assert.ok(typeof ui[k] === 'string' && ui[k].trim().length > 0, `Missing i18n key ${k} for ${lang}`);
      if (['en', 'es', 'fr', 'de'].includes(lang)) {
        assert.equal(CJK_RE.test(ui[k]), false, `CJK leak in ${lang}.${k}: ${ui[k]}`);
      }
    }
  }

  // 3. Credits & third-party MIT attribution for wp3171216237/dsh-TUI
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const noticeTxt = fs.readFileSync(path.join(rootDir, 'NOTICE'), 'utf8');
  const thirdPartyTxt = fs.readFileSync(path.join(rootDir, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.ok(noticeTxt.includes('wp3171216237/dsh-TUI'), 'NOTICE must credit wp3171216237/dsh-TUI');
  assert.ok(thirdPartyTxt.includes('wp3171216237/dsh-TUI') && thirdPartyTxt.includes('chimney'), 'THIRD_PARTY_NOTICES.md must include wp3171216237/dsh-TUI MIT notice');

  // 4. Interactive 16:9 Stage test in Ch20 dock-mascot-stage (fallback 2D, 5 slots, 4 presets, visibility/dispose 0x0 VRAM reclaim)
  const { doc, metrics } = createRigMockDom(760);
  const inlineHost = doc.createElement('div');
  doc.body.appendChild(inlineHost);
  const state = { mascot: 'off' };
  const prevDoc = globalThis.document;
  const prevArt = globalThis.__agPrismMascotArt;
  const prevRig = globalThis.__agDualMascotRig;
  const prevGl = globalThis.__agStarTavernStageWebGL;
  delete globalThis.__agPrismMascotArt;
  delete globalThis.__agDualMascotRig;
  globalThis.__agStarTavernStageWebGL = require('../vendor/clawd-mascot/octopath-stage-webgl.js');
  globalThis.document = doc;
  try {
    const parseR = (spec) => {
      const s = String(spec || 'off').trim();
      if (s === 'off') return { c: 0, k: 0, d: 0, w: 0, minis: false };
      if (s === 'crab') return { c: 1, k: 1, d: 0, w: 0, minis: false };
      if (s === 'minis') return { c: 1, k: 1, d: 0, w: 0, minis: true };
      if (s === 'quad') return { c: 1, k: 1, d: 1, w: 1, minis: false };
      if (s === 'quad-minis') return { c: 1, k: 1, d: 1, w: 1, minis: true };
      const out = { c: 0, k: 0, d: 0, w: 0, minis: s.includes('+m') };
      for (const k of ['c', 'k', 'd', 'w']) if (new RegExp(`${k}1`).test(s)) out[k] = 1;
      return out;
    };
    const encodeR = (r) => rig.normalizeMascotValue(`r:c${r.c ? 1 : 0},k${r.k ? 1 : 0},d${r.d ? 1 : 0},w${r.w ? 1 : 0}${r.minis ? '+m' : ''}`);
    const st = stageMod.openStage(
      { win: doc.defaultView, doc, tr: (k) => k, state: { config: state } },
      {
        inlineFallbackHost: inlineHost,
        parseRosterSpec: parseR,
        encodeRosterSpec: encodeR,
        applyMascotConfig: (_c, next) => { state.mascot = next; },
      }
    );
    const wrap = st.wrap;
    const canvas = wrap.querySelector('[data-testid="prism-star-tavern-canvas"]');
    assert.ok(canvas && canvas.width > 0 && canvas.height > 0);
    assert.ok(metrics.fillRectCalls >= 40, `Stage must render real pixels on first frame (got ${metrics.fillRectCalls})`);

    const slots = ['c', 'k', 'd', 'w', 'm'].map((k) => wrap.querySelector(`[data-testid="prism-tavern-slot-${k}"]`));
    assert.equal(slots.every(Boolean), true, 'All 5 tavern slot buttons must mount');
    const presets = ['crab', 'quad', 'quad-minis', 'off'].map((id) => wrap.querySelector(`[data-tavern-preset="${id}"]`));
    assert.equal(presets.every(Boolean), true, 'All 4 tavern preset buttons must mount');

    // Toggle crab on -> quad -> quad-minis -> preset off
    slots[0].click();
    assert.equal(state.mascot, 'r:c1');
    presets[1].click();
    assert.equal(state.mascot, 'quad');
    slots[4].click();
    assert.equal(state.mascot, 'quad-minis');
    presets[3].click();
    assert.equal(state.mascot, 'off');

    // document.hidden = true cancels rAF; dispose reclaims 0x0 canvas
    const cancelsBefore = metrics.cancelRafCalls;
    doc.hidden = true;
    doc.dispatchEvent({ type: 'visibilitychange' });
    assert.ok(metrics.cancelRafCalls > cancelsBefore);
    st.dispose(false);
    assert.equal(canvas.width, 0);
    assert.equal(canvas.height, 0);
  } finally {
    if (prevArt === undefined) delete globalThis.__agPrismMascotArt;
    else globalThis.__agPrismMascotArt = prevArt;
    if (prevRig === undefined) delete globalThis.__agDualMascotRig;
    else globalThis.__agDualMascotRig = prevRig;
    if (prevGl === undefined) delete globalThis.__agStarTavernStageWebGL;
    else globalThis.__agStarTavernStageWebGL = prevGl;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('Octopath WebGL2 HD-2D engine: 4-FBO MRT pipeline, GL_NEAREST pixel filtering, 3D parallax & ray picking, hot-swap atlas & full WEBGL_lose_context VRAM reclaim', () => {
  const octo = require('../vendor/clawd-mascot/octopath-stage-webgl.js');
  const cdp = require('../cdp.js');

  // 1. Strict WebGL2 capability probe rejects Mock 2D contexts
  assert.equal(octo.isRealWebGL2Context({ fillRect() {}, clearRect() {} }), false);
  assert.equal(octo.isSupported({ getContext: () => ({ fillRect() {} }) }), false);

  // 2. Instrument a faithful WebGL2 mock context to verify shaders, 4 FBOs, MRT, NEAREST filtering, draw calls, and full disposal
  const counts = {
    shaders: 0, programs: 0, vaos: 0, buffers: 0, textures: 0, fbos: 0, rbos: 0,
    delShaders: 0, delPrograms: 0, delVaos: 0, delBuffers: 0, delTextures: 0, delFbos: 0, delRbos: 0,
    drawCalls: 0, drawBuffersMrt: 0, nearestFilters: 0, loseContextCalls: 0, texSubImageCalls: 0,
  };
  let idSeq = 1;
  const mockGl = {
    VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30, COMPILE_STATUS: 0x8b81, LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892, STATIC_DRAW: 0x88e4, FLOAT: 0x1406, TRIANGLES: 0x0004,
    TEXTURE_2D: 0x0de1, TEXTURE0: 0x84c0, TEXTURE1: 0x84c1, TEXTURE2: 0x84c2,
    RGBA: 0x1908, UNSIGNED_BYTE: 0x1401, UNPACK_ALIGNMENT: 0x0cf5, UNPACK_FLIP_Y_WEBGL: 0x9240,
    TEXTURE_MIN_FILTER: 0x2801, TEXTURE_MAG_FILTER: 0x2800, TEXTURE_WRAP_S: 0x2802, TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600, LINEAR: 0x2601, CLAMP_TO_EDGE: 0x812f, REPEAT: 0x2901,
    FRAMEBUFFER: 0x8d40, RENDERBUFFER: 0x8d41, DEPTH_COMPONENT16: 0x81a5,
    COLOR_ATTACHMENT0: 0x8ce0, COLOR_ATTACHMENT1: 0x8ce1, DEPTH_ATTACHMENT: 0x8d00,
    FRAMEBUFFER_COMPLETE: 0x8cd5, COLOR: 0x1800, DEPTH_BUFFER_BIT: 0x0100,
    DEPTH_TEST: 0x0b71, BLEND: 0x0be2, SRC_ALPHA: 0x0302, ONE_MINUS_SRC_ALPHA: 0x0303, ONE: 1,
    createShader() { counts.shaders += 1; return { id: idSeq++ }; },
    shaderSource() {},
    compileShader() {},
    getShaderParameter() { return true; },
    deleteShader() { counts.delShaders += 1; },
    createProgram() { counts.programs += 1; return { id: idSeq++ }; },
    attachShader() {},
    linkProgram() {},
    getProgramParameter() { return true; },
    deleteProgram() { counts.delPrograms += 1; },
    getUniformLocation(_p, name) { return { name }; },
    createVertexArray() { counts.vaos += 1; return { id: idSeq++ }; },
    bindVertexArray() {},
    deleteVertexArray() { counts.delVaos += 1; },
    createBuffer() { counts.buffers += 1; return { id: idSeq++ }; },
    bindBuffer() {},
    bufferData() {},
    deleteBuffer() { counts.delBuffers += 1; },
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    createTexture() { counts.textures += 1; return { id: idSeq++ }; },
    activeTexture() {},
    bindTexture() {},
    pixelStorei() {},
    texParameteri(_t, _p, val) { if (val === 0x2600) counts.nearestFilters += 1; },
    texImage2D() {},
    texSubImage2D() { counts.texSubImageCalls += 1; },
    deleteTexture() { counts.delTextures += 1; },
    createFramebuffer() { counts.fbos += 1; return { id: idSeq++ }; },
    bindFramebuffer() {},
    framebufferTexture2D() {},
    checkFramebufferStatus() { return 0x8cd5; },
    deleteFramebuffer() { counts.delFbos += 1; },
    createRenderbuffer() { counts.rbos += 1; return { id: idSeq++ }; },
    bindRenderbuffer() {},
    renderbufferStorage() {},
    framebufferRenderbuffer() {},
    deleteRenderbuffer() { counts.delRbos += 1; },
    drawBuffers(arr) { if (Array.isArray(arr) && arr.length === 2) counts.drawBuffersMrt += 1; },
    viewport() {},
    enable() {},
    disable() {},
    depthMask() {},
    blendFunc() {},
    clearBufferfv() {},
    clear() {},
    useProgram() {},
    uniform1i() {},
    uniform2f() {},
    uniform4f() {},
    uniform4fv() {},
    uniformMatrix4fv() {},
    drawArrays() { counts.drawCalls += 1; },
    getExtension(name) {
      if (name === 'WEBGL_lose_context') {
        return { loseContext() { counts.loseContextCalls += 1; } };
      }
      return null;
    },
  };

  assert.equal(octo.isRealWebGL2Context(mockGl), true);

  const sprite2d = {
    imageSmoothingEnabled: false,
    fillStyle: '',
    clearRect() {},
    fillRect() {},
  };
  const mockDoc = {
    defaultView: { devicePixelRatio: 1.5 },
    createElement(tag) {
      return { tagName: tag.toUpperCase(), width: 0, height: 0, getContext: (k) => (k === '2d' ? sprite2d : null) };
    },
  };
  const mockCanvas = {
    width: 0,
    height: 0,
    ownerDocument: mockDoc,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }),
    getContext: (kind) => (kind === 'webgl2' ? mockGl : null),
    addEventListener() {},
    removeEventListener() {},
  };

  const inst = octo.createStage({ canvas: mockCanvas, doc: mockDoc });
  assert.ok(inst, 'WebGL2 createStage must initialize cleanly on valid WebGL2 context');
  assert.equal(counts.programs, 4, 'Must compile 4 programs (Scene MRT, FX, Blur, Composite)');
  assert.ok(counts.nearestFilters >= 10, 'Pixel textures must strictly apply gl.NEAREST');

  // Render a frame with all 5 slots & pointer parallax active
  inst.setPointer(0.8, -0.5, true);
  const slotInfos = octo.SLOT_WORLD_POS.map((sp, i) => ({
    kind: sp.kind,
    pose: i === 2 ? 'dragonFlame' : i === 3 ? 'whaleSpout' : 'idle',
    sym: null,
    cnt: 1,
    light: 1,
    cheering: i === 2,
    cheerProg: i === 2 ? 0.35 : 0,
    rippleProg: i === 2 ? 0.35 : 0,
    farewell: false,
    isHov: false,
    jumpWorld: 0.1,
    breath: false,
    blink: false,
    animTick: 3,
    clipTick: 3,
  }));
  const ok = inst.render(1000, { dt: 33, light: false, reducedMotion: false, art: rig.mascotArt, tickIdx: 6, slotInfos });
  assert.equal(ok, true);
  assert.equal(counts.fbos, 5, 'Must allocate 5 FBOs (Scene MRT + Bloom A/B + Blur A/B)');
  assert.ok(counts.drawBuffersMrt >= 2, 'Scene pass must target 2-attachment MRT (scene + emissive)');
  assert.ok(counts.drawCalls >= 40, `Expected full 3D tavern props + mascots + beams + post-FX draw calls (got ${counts.drawCalls})`);
  assert.ok(counts.texSubImageCalls >= 1, 'Dirty mascot sprites must upload via texSubImage2D');

  const st = inst.getStats();
  assert.equal(st.backend, 'webgl2');
  assert.equal(st.width, 960);
  assert.equal(st.height, 540);
  assert.equal(st.propCount, 21);
  assert.ok(st.cameraYawDeg > 0, 'Right pointer must pan camera yaw smoothly');

  // 3D ray/NDC picking hits center slot (index 2: dragon) cleanly
  assert.equal(inst.pickSlot(0.0, -0.1), 2, '3D projected picking near center must hit slot 2 (GPT Dragon)');
  assert.equal(inst.pickSlot(0.99, 0.99), -1, 'Upper-right corner sky must return -1');

  // Hot-swap external tavern-atlas-data.js if present (seamless Image decode -> gl.NEAREST upgrade)
  const fs = require('node:fs');
  const path = require('node:path');
  const atlasFile = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'vendor', 'clawd-mascot', 'tavern-atlas-data.js');
  if (fs.existsSync(atlasFile)) {
    const prevAtlas = globalThis.__agStarTavernAtlas;
    const prevImg = globalThis.Image;
    try {
      const atlas = require(atlasFile);
      globalThis.__agStarTavernAtlas = atlas;
      globalThis.Image = class MockImage {
        set src(val) {
          this._src = val;
          this.naturalWidth = val === atlas.wallDataUrl ? atlas.wallW : val === atlas.floorDataUrl ? atlas.floorW : atlas.propsW;
          this.naturalHeight = val === atlas.wallDataUrl ? atlas.wallH : val === atlas.floorDataUrl ? atlas.floorH : atlas.propsH;
          if (typeof this.onload === 'function') this.onload();
        }
      };
      const okAtlas = inst.render(1050, { dt: 33, light: false, reducedMotion: false, art: rig.mascotArt, tickIdx: 7, slotInfos });
      assert.equal(okAtlas, true);
      assert.deepEqual(inst.getStats().atlasLoaded, { wall: true, floor: true, props: true }, 'External tavern-atlas-data.js must hot-swap all 3 textures');
    } finally {
      if (prevAtlas === undefined) delete globalThis.__agStarTavernAtlas;
      else globalThis.__agStarTavernAtlas = prevAtlas;
      if (prevImg === undefined) delete globalThis.Image;
      else globalThis.Image = prevImg;
    }
  }

  // Full VRAM reclaim on dispose()
  inst.dispose();
  assert.equal(mockCanvas.width, 0);
  assert.equal(mockCanvas.height, 0);
  assert.equal(counts.loseContextCalls, 1, 'dispose() must invoke WEBGL_lose_context.loseContext()');
  assert.equal(counts.delPrograms, counts.programs, 'All WebGL programs must be deleted on dispose');
  assert.equal(counts.delFbos, counts.fbos, 'All FBOs must be deleted on dispose');
  assert.equal(counts.delTextures, counts.textures, 'All textures must be deleted on dispose');

  // Star Tavern on-demand stage bundle embeds WebGL2 stage module, while Channel 9 stays compact without bundling WebGL2
  const stageBundleExpr = cdp.buildMascotStageBundleExpression(cdp.DEFAULT_CONFIG);
  const ch9Expr = cdp.buildSettingsChannelExpression();
  assert.ok(stageBundleExpr.includes('__agStarTavernStageWebGL'), 'MascotStage bundle must embed stage WebGL module');
  assert.ok(!stageBundleExpr.includes('__agOctopathStageWebGL'), 'MascotStage bundle must not emit legacy symbol');
  assert.equal(ch9Expr.includes('__agStarTavernStageWebGL'), false, 'Channel 9 Dock bridge must not bundle heavy WebGL stage');
  assert.ok(cdp.PRISM_DOCK_REMOVE_EXPRESSION.includes('__agStarTavernStage'), 'PRISM_DOCK_REMOVE_EXPRESSION must clean WebGL stage globals');
});

test('Dock Mascot Casting Stage under prefers-reduced-motion: detaching container immediately reclaims 0x0 VRAM and unbinds document listeners + MutationObserver', () => {
  const stageMod = require('../vendor/prism-dock/dock-mascot-stage.js');
  const { doc, moInstances, docListeners, metrics } = createRigMockDom(760);
  doc.defaultView.matchMedia = () => ({ matches: true });

  const container = doc.createElement('div');
  doc.body.appendChild(container);
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const st = stageMod.openStage(
      { win: doc.defaultView, doc, tr: (k) => k, state: { config: { mascot: 'quad' } } },
      {
        inlineFallbackHost: container,
        parseRosterSpec: () => ({ c: 1, k: 1, d: 1, w: 1, minis: false }),
        encodeRosterSpec: () => 'quad',
        applyMascotConfig: () => {},
      }
    );
    const canvas = st.wrap.querySelector('[data-testid="prism-star-tavern-canvas"]');
    assert.equal(metrics.activeRafIds.size, 0, 'reducedMotion stage must not schedule continuous rAF loop');
    assert.ok(canvas.width > 0 && canvas.height > 0, 'reducedMotion stage must still draw initial frame');
    assert.equal(docListeners.get('visibilitychange')?.size || 0, 1);
    assert.ok(moInstances.some((m) => m.active && m.opts?.childList), 'Detach MutationObserver must be active while stage is open');

    // Simulate unmounting the inline container and notifying the childList MO
    container.removeChild(st.wrap);
    for (const mo of moInstances) {
      if (mo.active && mo.target === container) mo.cb([{ type: 'childList', target: container, removedNodes: [st.wrap] }]);
    }
    assert.equal(canvas.width, 0, 'Detaching stage must immediately reclaim canvas width to 0');
    assert.equal(canvas.height, 0, 'Detaching stage must immediately reclaim canvas height to 0');
    assert.equal(docListeners.get('visibilitychange')?.size || 0, 0, 'visibilitychange listener must be unbound immediately on detach');
    assert.equal(moInstances.some((m) => m.active && m.opts?.childList), false, 'Detach MutationObserver must self-disconnect after cleanup');
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('PR #51 queued-messages-card roof-perch: zero bottom gap, interactive roof anchor, upper takeover clearance, zero W->R reflow, and smooth fallback on [data-ag-queued-act="1"] exit', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const vm = await import('node:vm');
  const { fileURLToPath } = await import('node:url');
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cdp = require('../cdp.js');

  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(
    css.includes('& [data-ag-cs-crab-anchor="queued"]{position:relative !important;overflow:visible !important;}'),
    'style.css must enforce relative+visible positioning on [data-ag-cs-crab-anchor="queued"]'
  );

  const events = [];
  let tracking = false;
  const observers = [];
  const rafQueue = [];
  const timers = new Set();

  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    if (opts.id) attrs.set('id', opts.id);
    if (opts.className) attrs.set('class', opts.className);
    const styles = new Map();
    const children = [];
    const node = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: null,
      children,
      childNodes: children,
      _text: opts.text || '',
      _rect: opts.rect || { left: 0, top: 0, width: 320, height: 40, right: 320, bottom: 40 },
      _offsetHeight: opts.offsetHeight ?? 40,
      get id() { return attrs.get('id') || ''; },
      set id(v) { attrs.set('id', String(v)); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v)); },
      get hidden() { return attrs.has('hidden'); },
      set hidden(v) { if (v) attrs.set('hidden', ''); else attrs.delete('hidden'); },
      get childElementCount() { return children.length; },
      get firstChild() { return children[0] || null; },
      get firstElementChild() { return children[0] || null; },
      get offsetHeight() { if (tracking) events.push({ op: 'R', kind: 'offsetHeight' }); return this._offsetHeight; },
      get textContent() { return this._text + children.map((c) => c.textContent).join(''); },
      set textContent(v) { this._text = String(v); children.length = 0; },
      get isConnected() {
        let cur = this;
        while (cur) { if (cur === html) return true; cur = cur.parentElement; }
        return false;
      },
      classList: {
        contains: (c) => (attrs.get('class') || '').split(/\s+/).filter(Boolean).includes(c),
        add: (...cs) => { const s = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean)); cs.forEach((c) => s.add(c)); attrs.set('class', [...s].join(' ')); },
        remove: (...cs) => { const s = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean)); cs.forEach((c) => s.delete(c)); attrs.set('class', [...s].join(' ')); },
      },
      style: {
        get display() { return styles.get('display') || ''; },
        set display(v) { if (v) styles.set('display', String(v)); else styles.delete('display'); },
        get visibility() { return styles.get('visibility') || ''; },
        set visibility(v) { if (v) styles.set('visibility', String(v)); else styles.delete('visibility'); },
        setProperty(k, v) { if (tracking && k === 'margin-bottom') events.push({ op: 'W', detail: k }); styles.set(String(k), String(v)); },
        getPropertyValue: (k) => styles.get(String(k)) || '',
        removeProperty(k) { if (tracking && k === 'margin-bottom') events.push({ op: 'W', detail: k }); styles.delete(String(k)); },
      },
      getBoundingClientRect() { if (tracking) events.push({ op: 'R', kind: 'rect' }); return this._rect; },
      checkVisibility() { if (tracking) events.push({ op: 'R', kind: 'checkVis' }); return !this.hidden && styles.get('display') !== 'none' && styles.get('visibility') !== 'hidden'; },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute(k, v) {
        if (tracking && ['data-ag-cs-queued', 'data-ag-cs-takeover', 'data-ag-cs-crab-anchor'].includes(k)) events.push({ op: 'W', detail: k });
        attrs.set(k, String(v));
      },
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) {
        if (tracking && ['data-ag-cs-queued', 'data-ag-cs-takeover', 'data-ag-cs-crab-anchor'].includes(k)) events.push({ op: 'W', detail: k });
        attrs.delete(k);
      },
      appendChild(c) { if (c.parentElement) c.remove(); c.parentElement = this; children.push(c); return c; },
      insertBefore(c, ref) { if (c.parentElement) c.remove(); c.parentElement = this; const i = children.indexOf(ref); if (i >= 0) children.splice(i, 0, c); else children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) { children.splice(i, 1); c.parentElement = null; } return c; },
      remove() { if (!this.parentElement) return; const i = this.parentElement.children.indexOf(this); if (i >= 0) this.parentElement.children.splice(i, 1); this.parentElement = null; },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((s) => {
          const leaf = s.split(/\s+/).pop();
          if (leaf.startsWith('#')) return this.id === leaf.slice(1).replace(/\\/g, '');
          if (leaf.startsWith('.')) return this.classList.contains(leaf.slice(1));
          const am = leaf.match(/^([a-zA-Z0-9_-]*)\[([^=\]]+)(?:="([^"]*)")?\]$/);
          if (am) {
            if (am[1] && this.tagName !== am[1].toUpperCase()) return false;
            return am[3] !== undefined ? this.getAttribute(am[2]) === am[3] : this.hasAttribute(am[2]);
          }
          return this.tagName === leaf.toUpperCase();
        });
      },
      closest(sel) { let c = this; while (c) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      addEventListener() {},
      removeEventListener() {},
    };
    return node;
  };

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  html.appendChild(head);
  html.appendChild(body);

  const convView = makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const rtcWrap = makeEl('div', { className: 'flex flex-col' });
  const takeoverWrap = makeEl('div', { className: 'relative' });
  const takeoverCard = makeEl('div', { attrs: { 'data-testid': 'interaction-takeover-card' }, text: 'Approve command' });
  takeoverWrap.appendChild(takeoverCard);
  const inputBox = makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const queuedWrap = makeEl('div', { className: 'relative z-[1] flex flex-col gap-2 w-full mb-2' });
  const queuedCard = makeEl('div', { attrs: { 'data-testid': 'queued-messages-card' } });
  const queuedRow = makeEl('div', { text: '1 queued message' });
  queuedCard.appendChild(queuedRow);
  queuedWrap.appendChild(queuedCard);

  const composerShell = makeEl('div', { id: 'antigravity.agentSidePanelInputBox', className: 'surface-composer' });
  const card = makeEl('div', { className: 'surface-composer-card', rect: { left: 0, top: 200, width: 640, height: 96, right: 640, bottom: 296 }, offsetHeight: 96 });
  card.appendChild(makeEl('div', { className: 'agy-composer-footer' }));
  composerShell.appendChild(card);

  inputBox.appendChild(queuedWrap);
  inputBox.appendChild(composerShell);
  rtcWrap.appendChild(inputBox);
  convView.appendChild(rtcWrap);
  body.appendChild(convView);

  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    hasFocus: () => true,
    createElement: (t) => makeEl(t),
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    console,
    document: doc,
    location: { pathname: '/conv' },
    navigator: { language: 'en-US' },
    performance: { now: () => Date.now() },
    CSS: { highlights: new Map() },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe(t, opts) { this.target = t; this.opts = opts; }
      disconnect() {}
      takeRecords() { return []; }
    },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame() {},
    getComputedStyle: (el) => ({
      display: el.style.display || 'block',
      visibility: el.style.visibility || 'visible',
      position: 'static',
      borderTopLeftRadius: '10px',
      getPropertyValue: (k) => el?.style?.getPropertyValue?.(k) || '',
    }),
    matchMedia: () => ({ matches: false }),
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 0,
    clearInterval() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const flushRaf = () => { while (rafQueue.length) rafQueue.shift()(Date.now()); };

  try {
    const res = vm.runInNewContext(cdp.buildInjectExpression(cdp.DEFAULT_CONFIG, { bundleCachePath: '' }), sandbox);
    assert.equal(res.status, 'ok');

    // 1) Visible queued-messages-card becomes mascot roof anchor with zero bottom gap & full interactivity
    assert.equal(queuedWrap.hasAttribute('data-ag-cs-queued'), false, 'queued wrapper must have 0 bottom-gap attribute');
    assert.equal(queuedWrap.style.getPropertyValue('margin-bottom'), '', 'queued wrapper must have 0 inline margin-bottom');
    assert.equal(queuedCard.getAttribute('data-ag-cs-crab-anchor'), 'queued');
    assert.equal(card.hasAttribute('data-ag-cs-crab-anchor'), false);
    const crab = queuedCard.querySelector('.ag-cs-crab');
    assert.ok(crab, 'mascot stage must perch on queued-messages-card roof');
    assert.equal(crab.getAttribute('data-ag-mascot-peek'), null, 'mascot must remain interactive (non-peek) when queued card is alone');

    const mainMo = observers.find((o) => Array.isArray(o.opts?.attributeFilter) && o.opts.attributeFilter.includes('data-ag-queued-act'));
    assert.ok(mainMo, 'Main MutationObserver must observe data-ag-queued-act');

    // 2) Upper interaction-takeover-card preserves clearance above queued roof & executes zero W->R reflows
    events.length = 0;
    tracking = true;
    rtcWrap.children.unshift(takeoverWrap);
    takeoverWrap.parentElement = rtcWrap;
    mainMo.cb([{ type: 'childList', target: rtcWrap, addedNodes: [takeoverWrap], removedNodes: [] }]);
    flushRaf();
    tracking = false;
    const firstWriteIdx = events.findIndex((e) => e.op === 'W');
    const readAfterWrite = firstWriteIdx >= 0 && events.slice(firstWriteIdx + 1).some((e) => e.op === 'R');
    assert.equal(readAfterWrite, false, 'sync must perform zero layout reads after clearance/anchor writes (0 W->R)');
    assert.equal(takeoverWrap.getAttribute('data-ag-cs-takeover'), '1', 'takeover above queued card must keep clearance');
    assert.equal(queuedCard.getAttribute('data-ag-cs-crab-anchor'), 'queued');
    takeoverWrap.remove();
    mainMo.cb([{ type: 'childList', target: rtcWrap, addedNodes: [], removedNodes: [takeoverWrap] }]);
    flushRaf();

    // 3) Hardening: during [data-ag-queued-act="1"] 150ms exit animation, keep mascot anchored on queuedCard without jumping or toggling margin-bottom
    queuedRow.setAttribute('data-ag-queued-act', '1');
    mainMo.cb([{ type: 'attributes', target: queuedRow, attributeName: 'data-ag-queued-act' }]);
    flushRaf();
    assert.equal(queuedCard.getAttribute('data-ag-cs-crab-anchor'), 'queued', 'exiting queued card must hold mascot anchor until node hides/unmounts to avoid jump flicker');
    assert.equal(queuedCard.querySelector('.ag-cs-crab'), crab);
    assert.equal(queuedWrap.hasAttribute('data-ag-cs-queued'), false, 'exiting queued card must NOT jump +46px via data-ag-cs-queued');

    // 4) Clearing exit flag stays on queued roof; hiding/removing queued card returns cleanly to composer
    queuedRow.removeAttribute('data-ag-queued-act');
    mainMo.cb([{ type: 'attributes', target: queuedRow, attributeName: 'data-ag-queued-act' }]);
    flushRaf();
    assert.equal(queuedCard.getAttribute('data-ag-cs-crab-anchor'), 'queued');
    assert.equal(queuedCard.querySelector('.ag-cs-crab'), crab);

    queuedCard.hidden = true;
    mainMo.cb([{ type: 'attributes', target: queuedCard, attributeName: 'hidden' }]);
    flushRaf();
    assert.equal(card.getAttribute('data-ag-cs-crab-anchor'), 'composer', 'hidden queued card must return mascot to primary composer card');
    assert.equal(card.querySelector('.ag-cs-crab'), crab);
  } finally {
    try { sandbox.__agPrism?.destroy?.(); } catch {}
    for (const id of timers) clearTimeout(id);
  }
});

test('subtle motion [role="button"] rules exclude .ag-v2-mascot-actor and [data-no-press-spring="1"] so transform positioning is preserved on hover/active', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { fileURLToPath } = require('node:url');
  const cssPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'style.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  const subtleStart = css.indexOf('&[data-ag-cs-motion="subtle"]{');
  assert.ok(subtleStart >= 0, 'style.css must define &[data-ag-cs-motion="subtle"]');
  const subtleEnd = css.indexOf('\n}', subtleStart);
  assert.ok(subtleEnd > subtleStart, 'subtle motion block must close cleanly');
  const subtleBlock = css.slice(subtleStart, subtleEnd);

  const lines = subtleBlock.split('\n').filter((line) => line.includes('[role="button"]'));
  assert.equal(lines.length, 2, 'expected transition override and :hover/:active transform:none rules for [role="button"] in subtle block');
  for (const line of lines) {
    assert.ok(
      line.includes('[role="button"]:not(.ag-v2-mascot-actor):not([data-no-press-spring="1"])'),
      `subtle rule must exclude mascot actors so inline translate3d is never clobbered: ${line}`
    );
  }
});

test('Issue #109 (PR #111): whale and cat keep eyes closed (loafShut) without 400ms blinking during loaf and sleep', () => {
  // 1) Pure layer check across ticks 0..15 for whale & cat in both loaf and sleep
  const whaleLoafRef = rig.buildClipLayers('whale', 'loaf', 0);
  const whaleSleepRef = rig.buildClipLayers('whale', 'sleep', 0);
  const catSleepRef = rig.buildClipLayers('cat', 'sleep', 0);

  for (let t = 0; t < 16; t++) {
    for (const pose of ['loaf', 'sleep']) {
      const wLayers = rig.buildClipLayers('whale', pose, t);
      assert.ok(wLayers.includes(rig.WHALE_PARTS.eyes.loafShut), `whale:${pose}@${t} must keep loafShut eyes`);
      assert.equal(wLayers.includes(rig.WHALE_PARTS.eyes.loafHalf), false, `whale:${pose}@${t} must not blink to loafHalf`);

      const wBlinkLayers = rig.buildClipLayers('whale', pose, t, { blink: true, blinkStage: 'closed', eyeScan: 1 });
      assert.ok(wBlinkLayers.includes(rig.WHALE_PARTS.eyes.loafShut), `whale:${pose}@${t} must ignore blink overrides`);

      const cLayers = rig.buildClipLayers('cat', pose, t);
      assert.ok(cLayers.includes(rig.CAT_PARTS.eyes.loafShut), `cat:${pose}@${t} must keep loafShut eyes`);
      assert.equal(cLayers.includes(rig.CAT_PARTS.eyes.loafHalf), false, `cat:${pose}@${t} must not blink to loafHalf`);

      const cBlinkLayers = rig.buildClipLayers('cat', pose, t, { blink: true, blinkStage: 'half', eyeScan: -1 });
      assert.ok(cBlinkLayers.includes(rig.CAT_PARTS.eyes.loafShut), `cat:${pose}@${t} must ignore blink overrides`);
    }

    // Whale loaf/sleep and cat sleep remain 100% static across ticks; cat loaf preserves slow 4-tick tail swish
    assert.deepEqual(rig.buildClipLayers('whale', 'loaf', t), whaleLoafRef, `whale:loaf@${t} layers must stay static`);
    assert.deepEqual(rig.buildClipLayers('whale', 'sleep', t), whaleSleepRef, `whale:sleep@${t} layers must stay static`);
    assert.deepEqual(rig.buildClipLayers('cat', 'sleep', t), catSleepRef, `cat:sleep@${t} layers must stay static`);

    const catLoafLayers = rig.buildClipLayers('cat', 'loaf', t);
    const expectedCatTail = Math.floor(t / 4) % 2 ? rig.CAT_PARTS.tail.loaf : rig.CAT_PARTS.tail.curl;
    assert.ok(catLoafLayers.includes(expectedCatTail), `cat:loaf@${t} must preserve gentle tail cadence`);
  }

  // Non-regression: clawd/dragon sleep keep shut eyes; loafHalf sprite remains intact for peek/catStretch
  assert.ok(rig.buildClipLayers('clawd', 'sleep', 3).includes(rig.CLAWD_PARTS.eyes.shut));
  assert.ok(rig.buildClipLayers('dragon', 'sleep', 3).includes(rig.DRAGON_PARTS.eyes.shut));
  assert.ok(rig.buildClipLayers('whale', 'peek', 3).includes(rig.WHALE_PARTS.eyes.loafHalf));
  assert.ok(rig.buildClipLayers('cat', 'catStretch', 18, { clipTick: 18 }).includes(rig.CAT_PARTS.eyes.loafHalf));

  // 2) Live stage check: non-working whale & cat loaf during streaming without tick-3 eye-blink redraw churn
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'quad-minis',
    camp: 'claude',
    streaming: true,
    reducedMotion: true,
  });
  try {
    const getFrames = () => {
      const byId = Object.fromEntries(stage.getLayoutSnapshot().actors.map((a) => [a.id, a]));
      return {
        whalePose: byId.whale.pose,
        catPose: byId.cat.pose,
        whaleFrame: byId.whale.renderCache.frameIdx,
        catFrame: byId.cat.renderCache.frameIdx,
      };
    };
    const f0 = getFrames();
    assert.equal(f0.whalePose, 'loaf');
    assert.equal(f0.catPose, 'loaf');
    assert.notEqual(f0.whaleFrame, null, 'whale frame cache must be populated when host is connected');
    assert.notEqual(f0.catFrame, null, 'cat frame cache must be populated when host is connected');

    // Ticks 1..3 stay within z1 window (tickIdx % 8 < 4) — no phase4===3 eye flip on either whale or cat
    for (let step = 1; step <= 3; step++) {
      stage.stepTick(1);
      const ft = getFrames();
      assert.equal(ft.whaleFrame, f0.whaleFrame, `whale loaf frame must stay steady across z1 window at tick=${step}`);
      assert.equal(ft.catFrame, f0.catFrame, `cat loaf frame must stay steady across z1 window at tick=${step}`);
    }

    // Tick 4 transitions z1 -> z2 (and cat tail curl -> loaf), then stays steady across ticks 5..7
    stage.stepTick(1);
    const f4 = getFrames();
    assert.notEqual(f4.whaleFrame, f0.whaleFrame, 'whale loaf frame should update cleanly on z1 -> z2 transition');
    assert.notEqual(f4.catFrame, f0.catFrame, 'cat loaf frame should update cleanly on z1 -> z2 transition');
    for (let step = 5; step <= 7; step++) {
      stage.stepTick(1);
      const ft = getFrames();
      assert.equal(ft.whaleFrame, f4.whaleFrame, `whale loaf frame must stay steady across z2 window at tick=${step}`);
      assert.equal(ft.catFrame, f4.catFrame, `cat loaf frame must stay steady across z2 window at tick=${step}`);
    }
  } finally {
    stage.dispose();
  }
});

test('peek 探头姿态深度（PEEK_Y=7）与输入框顶边裁切保护（不露腿穿帮、保留 z-index 8 与 pointer-events none）', () => {
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'quad-minis',
    camp: 'claude',
    reducedMotion: true,
  });
  try {
    stage.setState({ yieldMode: 'peek' });
    const actors = hostEl.querySelectorAll('.ag-v2-mascot-actor');
    assert.ok(actors.length >= 2, 'dual-minis 应渲染双主宠');
    for (const a of actors) {
      assert.equal(a.style.zIndex, '8', 'peek 态主宠应保持 z-index 8');
      assert.equal(a.style.pointerEvents, 'none', 'peek 态主宠应保持 pointer-events none');
      assert.match(a.style.transform || '', /translate3d\([^,]+,\s*7px,\s*0\)/, 'peek 态主宠应下沉 7px 仅露半张脸与前爪');
    }
    const minis = hostEl.querySelectorAll('.ag-v2-mini-crab-canvas');
    assert.ok(minis.length > 0, '应渲染迷你螃蟹');
    for (const mc of minis) {
      assert.equal(mc.style.zIndex, '8');
      assert.equal(mc.style.pointerEvents, 'none');
      assert.match(mc.style.transform || '', /translate3d\([^,]+,\s*2px,\s*0\)/, '迷你螃蟹应保持 +2px 轻量下沉');
    }
  } finally {
    stage.dispose();
  }

  const css = require('node:fs').readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const peekLine = css.split('\n').find((l) => l.startsWith('.ag-cs-crab[data-ag-mascot-peek="1"],')) || '';
  assert.ok(peekLine.includes('z-index:8 !important;'), 'peek 规则必须保留 z-index:8 !important');
  assert.ok(peekLine.includes('pointer-events:none !important;'), 'peek 规则必须保留 pointer-events:none !important');
  assert.ok(peekLine.includes('clip-path:inset(-48px -24px 8px -24px)!important;'), 'peek 规则必须通过底部 clip-path 裁切防止压过输入框顶边穿帮');
});

test('高频 setRimLight 鼠标横扫经像素/强度/方向量化防抖抑制重绘风暴，且静止态心跳跳过冗余重绘', () => {
  const { doc } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'dual',
    camp: 'gemini',
    reducedMotion: false,
  });
  try {
    const snap0 = stage.getLayoutSnapshot();
    const draws0 = snap0.perf.canvasDraws;
    const catX = snap0.actors.find((a) => a.id === 'cat').x;

    // 1) 在感知区外（距离两只主宠均 > 240px）连续高频扫过 30 次：应触发 0 次 canvasDraws
    const farX = Math.max(0, catX - 420);
    for (let i = 0; i < 30; i++) {
      stage.setRimLight({ active: true, localX: farX + (i % 6) * 3, strength: 0.7, toneKey: 'default', dark: true });
    }
    const drawsAfterFar = stage.getLayoutSnapshot().perf.canvasDraws;
    assert.equal(drawsAfterFar, draws0, 'Out-of-range (>240px) rim-light sweeps must cause 0 canvasDraws');

    // 2) 贴近双主宠上方连续 60 次细粒度横扫（每步 4px）：经量化桶防抖后总重绘次数远低于 60（无 1,561 fillRect 风暴）
    const startX = Math.max(20, catX - 160);
    for (let i = 0; i < 60; i++) {
      stage.setRimLight({ active: true, localX: startX + i * 4, strength: 0.6 + (i % 5) * 0.02, toneKey: 'default', dark: true });
    }
    const drawsAfterSweep = stage.getLayoutSnapshot().perf.canvasDraws;
    const deltaSweep = drawsAfterSweep - drawsAfterFar;
    assert.ok(deltaSweep >= 1, 'In-range rim-light sweep must still update mascot edge light');
    assert.ok(deltaSweep <= 22, `Quantized rim-light sweep across 60 moves must stay tightly bounded (<=22 draws), got ${deltaSweep}`);

    // 3) 同一量化桶内微小抖动（+/- 2px, +/- 0.01 强度）触发严格 0 次重绘
    for (let i = 0; i < 25; i++) {
      stage.setRimLight({ active: true, localX: startX + 236 + (i % 3), strength: 0.62 + (i % 2) * 0.01, toneKey: 'default', dark: true });
    }
    assert.equal(stage.getLayoutSnapshot().perf.canvasDraws, drawsAfterSweep, 'Sub-quantum jitter within same rim bucket must cause 0 redraws');

    // 4) 静止休眠态且关闭 rim-light 时，连续推进心跳应命中静态帧缓存（Zzz 窗口外 0 额外绘制，至多 1 次 Zzz 换相）
    stage.setRimLight({ active: false, localX: -9999, strength: 0, toneKey: 'default', dark: true });
    stage.triggerDemo('doze');
    const drawsBeforeDoze = stage.getLayoutSnapshot().perf.canvasDraws;
    const skipsBefore = stage.getLayoutSnapshot().perf.canvasSkips;
    stage.stepTick(1);
    stage.stepTick(1);
    stage.stepTick(1);
    const snapAfterDoze = stage.getLayoutSnapshot();
    assert.ok(snapAfterDoze.perf.canvasDraws - drawsBeforeDoze <= 2, `Stationary doze 3 ticks must cause at most 1 Zzz phase swap (<=2 draws), got ${snapAfterDoze.perf.canvasDraws - drawsBeforeDoze}`);
    assert.ok(snapAfterDoze.perf.canvasSkips >= skipsBefore + 4, 'Stationary doze ticks must hit static frame cache');
  } finally {
    stage.dispose();
  }
});

test('Issue #162: flush mini-crab stacking on large mascots, symmetric stage bounds, and grumpy wake-up on sleeping mascot click', async () => {
  // 1) Mini-crab stacking height aligns flush to host head (11px mini baseline + step === 27px clawd/cat/dragon, 24px whale)
  const hStack = createInteractiveStageHarness({ miniPileEnabled: true, reducedMotion: false });
  hStack.stage.setState({ mascot: 'quad-minis', camp: 'claude' });
  try {
    assert.equal(hStack.stage.stackOnto('cowboy', 'clawd'), true);
    assert.equal(hStack.stage.stackOnto('shades', 'whale'), true);
    const snap = hStack.stage.getLayoutSnapshot();
    const cowboy = snap.minis.find((m) => m.id === 'cowboy');
    const shades = snap.minis.find((m) => m.id === 'shades');
    assert.equal(cowboy.y, -16, 'Mini-crab on Clawd must sit flush at y=-16 (11+16=27px squashed head)');
    assert.equal(shades.y, -13, 'Mini-crab on Whale must sit flush at y=-13 (11+13=24px squashed head)');

    // Second mini-crab stacked on top of cowboy still steps by -16
    assert.equal(hStack.stage.stackOnto('wizard', 'cowboy'), true);
    const wizard = hStack.stage.getLayoutSnapshot().minis.find((m) => m.id === 'wizard');
    assert.equal(wizard.y, -32, 'Mini-crab stacked on mini-crab must step by -16 (-16-16=-32)');

    // Drag-drop mini-crab directly onto Whale head at y=-13 snaps cleanly
    hStack.stage.pullFromStack('shades', 'settle');
    const shadesFree = hStack.stage.getLayoutSnapshot().minis.find((m) => m.id === 'shades');
    const whaleSnap = hStack.stage.getLayoutSnapshot().actors.find((a) => a.id === 'whale');
    const shadesEl = hStack.findMiniEl('shades');
    shadesEl.dispatch('pointerdown', { clientX: shadesFree.worldCx, clientY: 100 });
    shadesEl.dispatch('pointermove', { clientX: whaleSnap.worldCx, clientY: 100 - 13 });
    await new Promise((r) => setTimeout(r, 40));
    shadesEl.dispatch('pointerup', { clientX: whaleSnap.worldCx, clientY: 100 - 13 });
    const afterDrop = hStack.stage.getLayoutSnapshot();
    assert.equal(afterDrop.minis.find((m) => m.id === 'shades').stackedOn, 'whale');
    assert.equal(afterDrop.minis.find((m) => m.id === 'shades').y, -13);
  } finally {
    hStack.stage.dispose();
  }

  // 2) Unified left & right boundaries between mini-crabs and main actors (including popoverRightWidth reserve)
  const hBounds = createInteractiveStageHarness({ mascot: 'dual-minis', camp: 'gemini', reducedMotion: false });
  try {
    const clawdEl = hBounds.findActorEl('clawd');
    const miniEl = hBounds.findMiniEl('cowboy');
    const snap0 = hBounds.stage.getLayoutSnapshot();
    const clawd0 = snap0.actors.find((a) => a.id === 'clawd');
    const mini0 = snap0.minis.find((m) => m.id === 'cowboy');

    clawdEl.dispatch('pointerdown', { clientX: clawd0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: clawd0.worldCx - 900, clientY: 100 });
    const clawdLeft = hBounds.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdLeft.worldCx - 22, 14, 'Main actor left outer bound must align to stageBoundsX().minX=14');
    clawdEl.dispatch('pointerup', { clientX: clawd0.worldCx - 900, clientY: 100 });

    miniEl.dispatch('pointerdown', { clientX: mini0.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: mini0.worldCx - 900, clientY: 100 });
    const miniLeft = hBounds.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(miniLeft.worldCx - 13, 14, 'Mini-crab left outer bound must align to stageBoundsX().minX=14');
    miniEl.dispatch('pointerup', { clientX: mini0.worldCx - 900, clientY: 100 });

    hBounds.stage.setState({ popoverRightWidth: 140 });
    const snapBeforeRight = hBounds.stage.getLayoutSnapshot();
    const cBR = snapBeforeRight.actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: cBR.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: cBR.worldCx + 900, clientY: 100 });
    const clawdRight = hBounds.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdRight.worldCx + 22, 550, 'Main actor right outer bound must align to stageBoundsX().maxX=550');
    clawdEl.dispatch('pointerup', { clientX: cBR.worldCx + 900, clientY: 100 });

    const mBR = hBounds.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    miniEl.dispatch('pointerdown', { clientX: mBR.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: mBR.worldCx + 900, clientY: 100 });
    const miniRight = hBounds.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(miniRight.worldCx + 13, 550, 'Mini-crab right outer bound must align to stageBoundsX().maxX=550');
    miniEl.dispatch('pointerup', { clientX: mBR.worldCx + 900, clientY: 100 });
  } finally {
    hBounds.stage.dispose();
  }

  // 3) Clicking a sleeping mascot wakes it up with grumpy reaction ("起床气") and keeps it awake instead of falling right back asleep
  const hSleep = createInteractiveStageHarness({ miniPileEnabled: false, reducedMotion: false });
  hSleep.stage.setState({ streaming: true });
  try {
    assert.equal(hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').pose, 'sleep');
    const clawdEl = hSleep.findActorEl('clawd');
    const clawd0 = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: clawd0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawd0.worldCx, clientY: 100 });

    const snapWaking = hSleep.stage.getLayoutSnapshot();
    const clawdWaking = snapWaking.actors.find((a) => a.id === 'clawd');
    assert.equal(clawdWaking.pose, 'sulk', 'Clicking a sleeping mascot must trigger grumpy wake-up pose');
    assert.equal(clawdWaking.sym, 'vein', 'Grumpy wake-up must display vein symbol');
    assert.equal(snapWaking.lastInteraction.type, 'sleepWakeGrumpy');

    await new Promise((r) => setTimeout(r, 1250));
    const clawdAwake = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdAwake.pose, 'idle', 'Woken mascot must stay awake instead of immediately returning to sleep');

    clawdEl.dispatch('pointerdown', { clientX: clawdAwake.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawdAwake.worldCx, clientY: 100 });
    const clawdPoke1 = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdPoke1.pokeCount, 1, 'Follow-up click while awake must advance normal pokeCount');
    assert.equal(clawdPoke1.sym, 'spark', 'Follow-up click while awake must emit poke-1 spark symbol');

    // Also verify dozing sleep click wakes with grumpy reaction and clears dozing
    hSleep.stage.setState({ streaming: false });
    hSleep.stage.triggerDemo('doze');
    assert.equal(hSleep.stage.getLayoutSnapshot().dozing, true);
    const clawdDoze = hSleep.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: clawdDoze.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawdDoze.worldCx, clientY: 100 });
    const snapDozeWake = hSleep.stage.getLayoutSnapshot();
    assert.equal(snapDozeWake.dozing, false, 'Clicking a dozing mascot must clear dozing state');
    assert.equal(snapDozeWake.actors.find((a) => a.id === 'clawd').pose, 'sulk');
    assert.equal(snapDozeWake.actors.find((a) => a.id === 'clawd').sym, 'vein');
    assert.equal(snapDozeWake.lastInteraction.type, 'sleepWakeGrumpy');
  } finally {
    hSleep.stage.dispose();
  }
});

test('PR #152: continuous write animation on user typing extends smoothly across camps without breaking rAF zero-redraw cache', async () => {
  // 1) Gemini camp (working actor = cat): Clawd plays & extends write animation on typing while non-clawd worker nods
  const h = createInteractiveStageHarness({ mascot: 'dual', camp: 'gemini', miniPileEnabled: false, reducedMotion: false });
  try {
    h.stage.onUserType('hello');
    h.stage.stepTick(1);
    const snap1 = h.stage.getLayoutSnapshot();
    const clawd1 = snap1.actors.find((a) => a.id === 'clawd');
    assert.equal(clawd1.pose, 'write', 'Clawd must enter write pose on typing even under gemini camp');
    assert.equal(clawd1.sym, 'note', 'Clawd typing write clip must display note symbol');

    // Extend continuously before 1200ms expires: after 800ms type again, at ~1450ms total Clawd must still be writing
    await new Promise((r) => setTimeout(r, 750));
    const drawsBeforeExtend = h.stage.getLayoutSnapshot().perf.canvasDraws;
    h.stage.onUserType(' world');
    assert.equal(
      h.stage.getLayoutSnapshot().perf.canvasDraws,
      drawsBeforeExtend,
      'Extending active write clip on typing must not force synchronous canvas redraw'
    );
    await new Promise((r) => setTimeout(r, 650));
    const clawdExtended = h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdExtended.pose, 'write', 'Continuous typing must extend write clip past initial 1200ms window');
    assert.equal(clawdExtended.sym, 'note', 'Continuous typing must also extend note symbol cleanly');

    // Stop typing > 1250ms: Clawd returns to idle cleanly
    await new Promise((r) => setTimeout(r, 1300));
    const clawdDone = h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(clawdDone.pose, 'idle', 'Clawd must return to idle after typing stops');

    // Stacked Clawd does not trigger write on typing
    assert.equal(h.stage.stackOnto('clawd', 'cat'), true);
    h.stage.onUserType('stacked');
    h.stage.stepTick(1);
    assert.notEqual(h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').pose, 'write');
  } finally {
    h.stage.dispose();
  }

  // 2) Punctuation ? / ! cancels pending type-write and triggers tilt / wow immediately
  const hPunct = createInteractiveStageHarness({ miniPileEnabled: false, reducedMotion: false });
  try {
    hPunct.stage.onUserType('abc');
    hPunct.stage.onUserType('abc?');
    hPunct.stage.stepTick(1);
    const snapQ = hPunct.stage.getLayoutSnapshot();
    const catQ = snapQ.actors.find((a) => a.id === 'cat');
    const clawdQ = snapQ.actors.find((a) => a.id === 'clawd');
    assert.equal(catQ.pose, 'tilt', 'Question mark must trigger tilt on working actor');
    assert.equal(catQ.sym, 'q');
    assert.notEqual(clawdQ.pose, 'write', 'Question mark must cancel pending write on Clawd');
  } finally {
    hPunct.stage.dispose();
  }
});

test('Issue #175: leftReserveWidth / rightReserveWidth keep main mascots, patrol, drag, and mini crabs inside unobstructed runway', () => {
  const { doc } = createRigMockDom(680);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);
  const stage = rig.mountDualMascotStage(hostEl, {
    mascot: 'quad-minis',
    camp: 'claude',
    reducedMotion: false,
    leftReserveWidth: 320,
  });
  try {
    const snap0 = stage.getLayoutSnapshot();
    assert.equal(snap0.leftReserveWidth, 320);
    assert.equal(snap0.rightReserveWidth, 0);
    for (const a of snap0.actors) {
      assert.ok(a.worldCx - 22 >= 320, `actor ${a.id} visual left (${a.worldCx - 22}) must stay clear of leftReserveWidth=320`);
    }
    for (const mc of snap0.minis) {
      assert.ok(mc.worldCx - 13 >= 320, `mini ${mc.id} visual left (${mc.worldCx - 13}) must spawn clear of leftReserveWidth=320`);
    }

    // Patrol ticks must turn around at leftReserveWidth instead of walking into the reserved toolbar zone
    stage.triggerDemo('walk');
    for (let i = 0; i < 60; i++) stage.stepTick(1);
    const snapWalk = stage.getLayoutSnapshot();
    for (const a of snapWalk.actors) {
      assert.ok(a.worldCx - 22 >= 320, `patrolling actor ${a.id} visual left (${a.worldCx - 22}) must stay >= 320`);
    }
    for (const mc of snapWalk.minis) {
      assert.ok(mc.worldCx - 13 >= 320, `patrolling mini ${mc.id} visual left (${mc.worldCx - 13}) must stay >= 320`);
    }

    // Expanding leftReserveWidth dynamically pushes actors & minis right out of newly occupied zone
    stage.setState({ leftReserveWidth: 420 });
    const snapExpanded = stage.getLayoutSnapshot();
    assert.equal(snapExpanded.leftReserveWidth, 420);
    for (const a of snapExpanded.actors) {
      assert.ok(a.worldCx - 22 >= 420, `actor ${a.id} visual left (${a.worldCx - 22}) must shift clear of leftReserveWidth=420`);
    }
    for (const mc of snapExpanded.minis) {
      assert.ok(mc.worldCx - 13 >= 420, `mini ${mc.id} visual left (${mc.worldCx - 13}) must shift clear of leftReserveWidth=420`);
    }

    // Dual-sided reserve constrains all actors & minis into the middle open runway [200, 680 - 180]
    stage.setState({ leftReserveWidth: 200, rightReserveWidth: 180 });
    const snapMid = stage.getLayoutSnapshot();
    assert.equal(snapMid.leftReserveWidth, 200);
    assert.equal(snapMid.rightReserveWidth, 180);
    for (const a of snapMid.actors) {
      assert.ok(a.worldCx - 22 >= 200 && a.worldCx + 22 <= 500, `actor ${a.id} [${a.worldCx - 22}, ${a.worldCx + 22}] must stay inside [200, 500]`);
    }
    for (const mc of snapMid.minis) {
      assert.ok(mc.worldCx - 13 >= 200 && mc.worldCx + 13 <= 500, `mini ${mc.id} [${mc.worldCx - 13}, ${mc.worldCx + 13}] must stay inside [200, 500]`);
    }

    // Malformed / negative values normalize safely to 0 without NaN corruption
    stage.setState({ leftReserveWidth: Number.NaN, rightReserveWidth: -40 });
    const snapCleared = stage.getLayoutSnapshot();
    assert.equal(snapCleared.leftReserveWidth, 0);
    assert.equal(snapCleared.rightReserveWidth, 0);
  } finally {
    stage.dispose();
  }

  // Interactive drag clamping respects leftReserveWidth and rightReserveWidth for both main actors and mini crabs
  const hDrag = createInteractiveStageHarness({ mascot: 'dual-minis', camp: 'claude', reducedMotion: false });
  try {
    hDrag.stage.setState({ leftReserveWidth: 320, rightReserveWidth: 0 });
    const c0 = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    const clawdEl = hDrag.findActorEl('clawd');
    clawdEl.dispatch('pointerdown', { clientX: c0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: c0.worldCx - 900, clientY: 100 });
    const cLeft = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(cLeft.worldCx - 22, 320, 'Dragging main actor left must clamp visual left to leftReserveWidth=320');
    clawdEl.dispatch('pointerup', { clientX: c0.worldCx - 900, clientY: 100 });

    const m0 = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    const miniEl = hDrag.findMiniEl('cowboy');
    miniEl.dispatch('pointerdown', { clientX: m0.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: m0.worldCx - 900, clientY: 100 });
    const mLeft = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(mLeft.worldCx - 13, 320, 'Dragging mini crab left must clamp visual left to leftReserveWidth=320');
    miniEl.dispatch('pointerup', { clientX: m0.worldCx - 900, clientY: 100 });

    hDrag.stage.setState({ leftReserveWidth: 0, rightReserveWidth: 300 });
    const c1 = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: c1.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: c1.worldCx + 900, clientY: 100 });
    const cRight = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(cRight.worldCx + 22, 420, 'Dragging main actor right must clamp visual right to w-rightReserveWidth=420');
    clawdEl.dispatch('pointerup', { clientX: c1.worldCx + 900, clientY: 100 });

    const m1 = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    miniEl.dispatch('pointerdown', { clientX: m1.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: m1.worldCx + 900, clientY: 100 });
    const mRight = hDrag.stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy');
    assert.equal(mRight.worldCx + 13, 420, 'Dragging mini crab right must clamp visual right to w-rightReserveWidth=420');
    miniEl.dispatch('pointerup', { clientX: m1.worldCx + 900, clientY: 100 });
  } finally {
    hDrag.stage.dispose();
  }
});

test('MRI Top 5: focused quiet-idle prunes redundant skeletal/lighting evals (evalSkips), halts timer after quiet sleep, and wakes in 0ms on pointer/type/stream/grumpy-click', async () => {
  const h = createInteractiveStageHarness({
    mascot: 'crab',
    camp: 'gemini',
    miniPileEnabled: false,
    reducedMotion: false,
    quietAfterMs: 420,
  });
  try {
    // 1) Active idle static ticks skip redundant skeletal + lighting evaluation before buildClipLayers / evalActorHabLight
    const s0 = h.stage.getLayoutSnapshot();
    assert.equal(s0.perf.timerIntervalMs, 100);
    const draws0 = s0.perf.canvasDraws;
    const evalSkips0 = s0.perf.evalSkips;
    h.stage.stepTick(1);
    h.stage.stepTick(1);
    const s1 = h.stage.getLayoutSnapshot();
    assert.ok(s1.perf.evalSkips > evalSkips0, `Unchanged idle ticks must prune skeletal/lighting evals (evalSkips ${evalSkips0} -> ${s1.perf.evalSkips})`);
    assert.equal(s1.perf.canvasDraws, draws0, 'Static idle ticks must cause 0 redundant canvasDraws');

    // 2) Entering doze keeps 400ms Zzz animation initially, then halts timer to 0Hz after quietAfterMs while preserving visible canvas (no VRAM wipe)
    h.stage.triggerDemo('doze');
    assert.equal(h.stage.getLayoutSnapshot().dozing, true);
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 400, 'Fresh doze keeps 400ms Zzz cadence');
    assert.equal(h.stage.getLayoutSnapshot().perf.quietPaused, false);

    // Wait past quietAfterMs (420ms) + 1 doze heartbeat (400ms) -> timer halts to 0Hz
    const deadline = Date.now() + 1800;
    while (Date.now() < deadline && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    const sQuiet = h.stage.getLayoutSnapshot();
    assert.equal(sQuiet.dozing, true, 'Quiet sleep preserves dozing state');
    assert.equal(sQuiet.perf.quietPaused, true, 'Quiet sleep sets quietPaused=true');
    assert.equal(sQuiet.perf.timerIntervalMs, 0, 'Quiet sleep must halt interval timer to 0Hz');
    assert.equal(sQuiet.perf.timerPaused, true);
    assert.equal(sQuiet.perf.vramReclaimed, false, 'Focused quiet sleep must keep visible sleeping canvas intact (no VRAM wipe)');
    const tickAtQuiet = sQuiet.actors[0].tick;
    await new Promise((r) => setTimeout(r, 240));
    assert.equal(h.stage.getLayoutSnapshot().actors[0].tick, tickAtQuiet, 'Zero ticks may fire during focused quiet sleep');

    // 3) Event wake-up #1: pointerenter wakes in 0ms
    h.host.dispatch('pointerenter');
    const sPointerWake = h.stage.getLayoutSnapshot();
    assert.equal(sPointerWake.dozing, false);
    assert.equal(sPointerWake.perf.quietPaused, false);
    assert.equal(sPointerWake.perf.timerIntervalMs, 100, 'pointerenter must wake from quiet sleep to 100ms in 0ms');

    // 4) Event wake-up #2: AI streaming setState({ streaming: true }) wakes from quiet sleep in 0ms
    h.stage.triggerDemo('doze');
    const d2 = Date.now() + 1800;
    while (Date.now() < d2 && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    h.stage.setState({ streaming: true });
    const sStreamWake = h.stage.getLayoutSnapshot();
    assert.equal(sStreamWake.dozing, false, 'AI streaming must exit dozing immediately');
    assert.equal(sStreamWake.perf.timerIntervalMs, 100, 'AI streaming must restore 100ms heartbeat in 0ms');
    assert.equal(sStreamWake.actors.find((a) => a.id === 'cat').pose, 'write');
    h.stage.setState({ streaming: false });

    // 5) Event wake-up #3: user typing wakes from quiet sleep in 0ms
    h.stage.triggerDemo('doze');
    const d3 = Date.now() + 1800;
    while (Date.now() < d3 && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    h.stage.onUserType('hello');
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 100, 'onUserType must restore 100ms heartbeat in 0ms');

    // 6) Event wake-up #4: clicking a quiet-sleeping mascot still preserves #162/#163 grumpy wake-up ("起床气")
    h.stage.triggerDemo('doze');
    const d4 = Date.now() + 1800;
    while (Date.now() < d4 && h.stage.getLayoutSnapshot().perf.timerIntervalMs !== 0) {
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(h.stage.getLayoutSnapshot().perf.timerIntervalMs, 0);
    const clawdQuiet = h.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    const clawdEl = h.findActorEl('clawd');
    clawdEl.dispatch('pointerdown', { clientX: clawdQuiet.worldCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: clawdQuiet.worldCx, clientY: 100 });
    const sGrumpy = h.stage.getLayoutSnapshot();
    assert.equal(sGrumpy.dozing, false);
    assert.equal(sGrumpy.perf.timerIntervalMs, 100, 'Grumpy wake-up click must restore 100ms heartbeat in 0ms');
    assert.equal(sGrumpy.actors.find((a) => a.id === 'clawd').pose, 'sulk', 'Quiet-sleeping mascot click must still trigger sulk pose');
    assert.equal(sGrumpy.actors.find((a) => a.id === 'clawd').sym, 'vein', 'Quiet-sleeping mascot click must still show vein symbol');
    assert.equal(sGrumpy.lastInteraction.type, 'sleepWakeGrumpy');
  } finally {
    h.stage.dispose();
  }
});

function createBoundaryDragHarness(opts = {}) {
  const winEntries = [];
  const docListeners = new Map();
  const rootAttrs = new Map();
  const isCapture = (opt) => (typeof opt === 'boolean' ? opt : Boolean(opt && opt.capture));
  const mockWin = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    addEventListener(type, fn, opt) {
      const cap = isCapture(opt);
      if (!winEntries.some((x) => x.type === type && x.fn === fn && x.cap === cap)) {
        winEntries.push({ type, fn, cap });
      }
    },
    removeEventListener(type, fn, opt) {
      const cap = isCapture(opt);
      const idx = winEntries.findIndex((x) => x.type === type && x.fn === fn && x.cap === cap);
      if (idx >= 0) winEntries.splice(idx, 1);
    },
    countListeners(type, cap = true) {
      return winEntries.filter((x) => x.type === type && x.cap === cap).length;
    },
    dispatch(type, evt = {}) {
      const payload = { type, preventDefault() {}, stopPropagation() {}, ...evt };
      for (const entry of [...winEntries]) {
        if (entry.type === type) entry.fn(payload);
      }
      return payload;
    },
  };
  const makeNode = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const children = [];
    const captures = { set: [], release: [], syncLostOnRelease: false };
    const node = {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      _captures: captures,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      setPointerCapture(id) { captures.set.push(id); },
      releasePointerCapture(id) {
        captures.release.push(id);
        if (captures.syncLostOnRelease) node.dispatch('lostpointercapture', { pointerId: id });
      },
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      dispatch(t, ev = {}) {
        const payload = { type: t, button: 0, preventDefault() {}, stopPropagation() {}, ...ev };
        for (const fn of [...(listeners.get(t) || [])]) fn(payload);
        return payload;
      },
      getContext: (k) => k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null,
    };
    return node;
  };
  const doc = {
    hidden: false,
    defaultView: mockWin,
    documentElement: {
      setAttribute(k, v) { rootAttrs.set(k, String(v)); },
      getAttribute(k) { return rootAttrs.get(k) ?? null; },
      removeAttribute(k) { rootAttrs.delete(k); },
    },
    createElement(tag) {
      const n = makeNode(tag);
      n.ownerDocument = doc;
      return n;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchDoc(type) {
      for (const fn of [...(docListeners.get(type) || [])]) fn({ type });
    },
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, {
    camp: 'gemini',
    miniPileEnabled: true,
    reducedMotion: opts.reducedMotion ?? true,
  });
  const findActorEl = (id) => hostEl.children.find((n) => n.getAttribute('data-mascot-id') === id);
  const findMiniEl = (id) => {
    const group = hostEl.children.find((n) => n.className === 'ag-v2-mini-pile');
    return group?.children.find((n) => n.dataset?.miniCrab === id) || null;
  };
  return { doc, mockWin, rootAttrs, hostEl, stage, findActorEl, findMiniEl };
}

test('PR #250: lostpointercapture, window pointerup, visibilitychange(hidden), and peek end drag with 0 window listener leaks and ground settle', () => {
  const { doc, mockWin, rootAttrs, stage, findActorEl, findMiniEl } = createBoundaryDragHarness({ reducedMotion: true });
  try {
    const baseMove = mockWin.countListeners('pointermove', true);
    const baseUp = mockWin.countListeners('pointerup', true);
    const baseCancel = mockWin.countListeners('pointercancel', true);
    assert.equal(baseMove, 0, 'Idle stage must hold 0 capture-phase window pointermove listeners');

    const assertNoWinLeak = (ctx) => {
      assert.equal(mockWin.countListeners('pointermove', true), baseMove, `${ctx}: pointermove capture listener leaked`);
      assert.equal(mockWin.countListeners('pointerup', true), baseUp, `${ctx}: pointerup capture listener leaked`);
      assert.equal(mockWin.countListeners('pointercancel', true), baseCancel, `${ctx}: pointercancel capture listener leaked`);
    };

    const catEl = findActorEl('cat');
    const clawdEl = findActorEl('clawd');
    const miniEl = findMiniEl('cowboy');

    // 1) lostpointercapture during active drag resets dragging, clears root attr, unbinds window listeners, and drops pet to ground
    catEl.dispatch('pointerdown', { pointerId: 11, buttons: 1, clientX: 500, clientY: 90 });
    assert.equal(mockWin.countListeners('pointermove', true), baseMove + 1, 'Active drag must attach window capture pointermove');
    assert.equal(mockWin.countListeners('pointerup', true), baseUp + 1, 'Active drag must attach window capture pointerup');
    assert.equal(mockWin.countListeners('pointercancel', true), baseCancel + 1, 'Active drag must attach window capture pointercancel');

    catEl.dispatch('pointermove', { pointerId: 11, buttons: 1, clientX: 450, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), '1');
    assert.equal(rootAttrs.get('data-ag-cs-mascot-drag'), '1');
    assert.ok(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').y < 0);

    catEl.dispatch('lostpointercapture', { pointerId: 11 });
    assert.equal(catEl.getAttribute('data-dragging'), null, 'lostpointercapture must clear data-dragging');
    assert.equal(rootAttrs.get('data-ag-cs-mascot-drag') ?? null, null, 'lostpointercapture must clear root drag attr');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0, 'lostpointercapture must settle mascot back to ground');
    assertNoWinLeak('after lostpointercapture');

    // 2) Cross-boundary release via window capture pointerup settles pet and unbinds window listeners
    catEl.dispatch('pointerdown', { pointerId: 12, buttons: 1, clientX: 460, clientY: 90 });
    mockWin.dispatch('pointermove', { pointerId: 12, buttons: 1, clientX: 390, clientY: 20 });
    assert.equal(catEl.getAttribute('data-dragging'), '1');
    mockWin.dispatch('pointerup', { pointerId: 12, buttons: 0, clientX: 390, clientY: 20 });
    assert.equal(catEl.getAttribute('data-dragging'), null, 'window pointerup must end active drag');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0, 'window pointerup must settle mascot to ground');
    assert.ok(catEl._captures.release.includes(12), 'pointerup must release pointer capture for active pointerId');
    assertNoWinLeak('after window pointerup');

    // 3) Synchronous lostpointercapture emitted inside releasePointerCapture must not interfere with pointerup poke/drag flow
    catEl._captures.syncLostOnRelease = true;
    const pokeBefore = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount;
    catEl.dispatch('pointerdown', { pointerId: 13, buttons: 1, clientX: 400, clientY: 90 });
    catEl.dispatch('pointerup', { pointerId: 13, buttons: 0, clientX: 400, clientY: 90 });
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, pokeBefore + 1, 'Sync lostpointercapture inside releasePointerCapture must not break click poke');
    catEl.dispatch('pointerdown', { pointerId: 14, buttons: 1, clientX: 400, clientY: 90 });
    catEl.dispatch('pointermove', { pointerId: 14, buttons: 1, clientX: 360, clientY: 40 });
    catEl.dispatch('pointerup', { pointerId: 14, buttons: 0, clientX: 360, clientY: 40 });
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, pokeBefore + 1, 'Sync lostpointercapture inside releasePointerCapture must not fall through to poke after drag');
    assertNoWinLeak('after sync lostpointercapture re-entrancy');
    catEl._captures.syncLostOnRelease = false;

    // 4) visibilitychange(hidden) & peek mode both route through releaseAllDrags()
    clawdEl.dispatch('pointerdown', { pointerId: 15, buttons: 1, clientX: 520, clientY: 90 });
    clawdEl.dispatch('pointermove', { pointerId: 15, buttons: 1, clientX: 480, clientY: 35 });
    assert.equal(clawdEl.getAttribute('data-dragging'), '1');
    doc.hidden = true;
    doc.dispatchDoc('visibilitychange');
    assert.equal(clawdEl.getAttribute('data-dragging'), null, 'visibilitychange(hidden) must release active drag');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').footY, 0);
    assertNoWinLeak('after visibilitychange(hidden)');
    doc.hidden = false;
    doc.dispatchDoc('visibilitychange');

    clawdEl.dispatch('pointerdown', { pointerId: 16, buttons: 1, clientX: 520, clientY: 90 });
    clawdEl.dispatch('pointermove', { pointerId: 16, buttons: 1, clientX: 470, clientY: 30 });
    assert.equal(clawdEl.getAttribute('data-dragging'), '1');
    stage.setState({ yieldMode: 'peek' });
    assert.equal(clawdEl.getAttribute('data-dragging'), null, 'peek mode must release active drag');
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd').footY, 0);
    assertNoWinLeak('after peek release');
    stage.setState({ yieldMode: 'none' });

    // 5) Mini-crab drag lostpointercapture also unbinds window listeners and settles to ground
    miniEl.dispatch('pointerdown', { pointerId: 17, buttons: 1, clientX: 200, clientY: 90 });
    miniEl.dispatch('pointermove', { pointerId: 17, buttons: 1, clientX: 240, clientY: 45 });
    assert.equal(miniEl.getAttribute('data-dragging'), '1');
    miniEl.dispatch('lostpointercapture', { pointerId: 17 });
    assert.equal(miniEl.getAttribute('data-dragging'), null, 'Mini-crab lostpointercapture must clear data-dragging');
    assert.equal(stage.getLayoutSnapshot().minis.find((m) => m.id === 'cowboy').y, 0);
    assertNoWinLeak('after mini lostpointercapture');
  } finally {
    stage.dispose();
  }
});

test('PR #250: pointermove with buttons=0 terminates orphan drag while synthetic events without pointerId/buttons stay functional', () => {
  const { mockWin, rootAttrs, stage, findActorEl } = createBoundaryDragHarness({ reducedMotion: true });
  try {
    const baseMove = mockWin.countListeners('pointermove', true);
    const baseUp = mockWin.countListeners('pointerup', true);
    const baseCancel = mockWin.countListeners('pointercancel', true);
    const catEl = findActorEl('cat');

    // 1) Active drag ignores mismatched pointerId and terminates cleanly on pointermove with buttons=0
    catEl.dispatch('pointerdown', { pointerId: 21, buttons: 1, clientX: 500, clientY: 90 });
    catEl.dispatch('pointermove', { pointerId: 21, buttons: 1, clientX: 430, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), '1');

    // Mismatched pointerId with buttons=0 must be ignored
    mockWin.dispatch('pointermove', { pointerId: 99, buttons: 0, clientX: 420, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), '1', 'Mismatched pointerId must not terminate active drag');

    // Matching pointerId with buttons=0 signals mouse button was already released outside window -> end orphan drag
    mockWin.dispatch('pointermove', { pointerId: 21, buttons: 0, clientX: 425, clientY: 30 });
    assert.equal(catEl.getAttribute('data-dragging'), null, 'pointermove with buttons=0 must terminate orphan drag');
    assert.equal(rootAttrs.get('data-ag-cs-mascot-drag') ?? null, null);
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0, 'Orphan drag termination must return mascot to ground');
    assert.equal(mockWin.countListeners('pointermove', true), baseMove);
    assert.equal(mockWin.countListeners('pointerup', true), baseUp);
    assert.equal(mockWin.countListeners('pointercancel', true), baseCancel);

    // 2) Synthetic events without pointerId (undefined) and without buttons (undefined) must not break click or drag
    const setCapBefore = catEl._captures.set.length;
    const pokeBefore = stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount;
    catEl.dispatch('pointerdown', { clientX: 450, clientY: 90 });
    assert.equal(catEl._captures.set.length, setCapBefore, 'Synthetic pointerdown without pointerId should not call setPointerCapture(null)');
    catEl.dispatch('pointerup', { clientX: 450, clientY: 90 });
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').pokeCount, pokeBefore + 1, 'Synthetic click without pointerId/buttons must still trigger poke');
    assert.equal(mockWin.countListeners('pointermove', true), baseMove);

    catEl.dispatch('pointerdown', { clientX: 450, clientY: 90 });
    const sharedMoveEvt = mockWin.dispatch('pointermove', { clientX: 390, clientY: 35 });
    // Dispatching the exact same event instance to element bubble listener is deduplicated via lastEv
    catEl.dispatch('pointermove', sharedMoveEvt);
    assert.equal(catEl.getAttribute('data-dragging'), '1', 'Synthetic pointermove without buttons must keep drag active');
    assert.ok(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').y < 0);
    catEl.dispatch('pointerup', { clientX: 390, clientY: 35 });
    assert.equal(catEl.getAttribute('data-dragging'), null);
    assert.equal(stage.getLayoutSnapshot().actors.find((a) => a.id === 'cat').footY, 0);
    assert.equal(mockWin.countListeners('pointermove', true), baseMove);
    assert.equal(mockWin.countListeners('pointerup', true), baseUp);
    assert.equal(mockWin.countListeners('pointercancel', true), baseCancel);
  } finally {
    stage.dispose();
  }
});

test('PR #204: lazy mascot-bond binding, interaction event hooks, state/flush API, and dispose cleanup', async () => {
  // 0) Browser VM mode (no CommonJS require): degrades safely to null before __agPrismMascotBond loads, then binds lazily once loaded
  const rigPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dual-mascot-rig.js');
  const vmDoc = createRigMockDom(760);
  const vmSandbox = {
    window: vmDoc.doc.defaultView,
    document: vmDoc.doc,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Math,
    Number,
    Date,
    Object,
    Array,
    Set,
    Map,
    String,
    Boolean,
  };
  vmSandbox.globalThis = vmSandbox;
  vm.runInNewContext(fs.readFileSync(rigPath, 'utf8'), vmSandbox);
  const vmHost = vmDoc.doc.createElement('div');
  vmDoc.doc.body.appendChild(vmHost);
  const vmStage = vmSandbox.__agDualMascotRig.mountDualMascotStage(vmHost, { mascot: 'crab', reducedMotion: true });
  try {
    assert.equal(vmStage.getBondState(), null);
    assert.equal(vmStage.flushBond(), false);
    vmStage.poke('cat');
    let lateMounts = 0;
    vmSandbox.window.__agPrismMascotBond = {
      mountRigBond() {
        lateMounts += 1;
        return { rb() {}, ri() {}, state: () => ({ late: true }), flush: () => true, dispose() {} };
      },
    };
    assert.deepEqual(vmStage.getBondState(), { late: true });
    assert.equal(lateMounts, 1);
  } finally {
    vmStage.dispose();
  }

  // 1) Node / full-hook verification with explicit mockWin.__agPrismMascotBond
  const { mockWin, stage, findActorEl, findMiniEl } = createBoundaryDragHarness({ reducedMotion: false });
  const prevGlobalBond = globalThis.__agPrismMascotBond;
  delete globalThis.__agPrismMascotBond;
  try {
    const rbCalls = [];
    const riCalls = [];
    let mountCount = 0;
    let disposeCount = 0;
    let flushCount = 0;
    let capturedCtx = null;

    mockWin.__agPrismMascotBond = {
      mountRigBond(winArg, ctx) {
        mountCount += 1;
        capturedCtx = { winArg, ctx };
        return {
          rb(key, arg, now) { rbCalls.push({ key, arg, now }); },
          ri(type, pair, now) { riCalls.push({ type, pair, now }); },
          state() { return { mounted: true, rbCount: rbCalls.length, riCount: riCalls.length }; },
          flush() { flushCount += 1; return true; },
          dispose() { disposeCount += 1; },
        };
      },
    };

    // Exercise core interaction hooks + recordInteraction passthrough
    stage.poke('cat');
    assert.equal(mountCount, 1, 'Bond bridge must lazily mount exactly once when __agPrismMascotBond arrives');
    assert.equal(capturedCtx.winArg, mockWin);
    assert.equal(typeof capturedCtx.ctx.nowFn, 'function');
    assert.equal(typeof capturedCtx.ctx.mains, 'function');
    assert.equal(typeof capturedCtx.ctx.workers, 'function');
    assert.equal(typeof capturedCtx.ctx.tower, 'function');
    assert.equal(typeof capturedCtx.ctx.ent, 'function');
    assert.equal(typeof capturedCtx.ctx.isMini, 'function');
    assert.ok(rbCalls.some((c) => c.key === 'poke' && c.arg === 'cat'));

    stage.stackOnto('cat', 'clawd');
    assert.ok(rbCalls.some((c) => c.key === 'tower_stack' && c.arg === 't:clawd'));

    // Mini-crab click -> mini_crabs hook
    const miniEl = findMiniEl('cowboy');
    miniEl.dispatch('pointerdown', { pointerId: 31, buttons: 1, clientX: 60, clientY: 80 });
    miniEl.dispatch('pointerup', { pointerId: 31, buttons: 0, clientX: 60, clientY: 80 });
    assert.ok(rbCalls.some((c) => c.key === 'mini_crabs'));

    // Long-press pet (>360ms) -> pet hook
    const catEl = findActorEl('cat');
    catEl.dispatch('pointerdown', { pointerId: 32, buttons: 1, clientX: 480, clientY: 80 });
    await new Promise((r) => setTimeout(r, 410));
    catEl.dispatch('pointerup', { pointerId: 32, buttons: 0, clientX: 480, clientY: 80 });
    assert.ok(rbCalls.some((c) => c.key === 'pet' && c.arg === 'cat'));

    // NOTIFY hooks & onUserType punctuation
    stage.notify('model-shift');
    stage.notify('code-copied');
    stage.notify('files-changed');
    stage.notify('complete');
    stage.notify('orchestrator', { on: true });
    stage.notify('streamDone', { error: false });
    stage.notify('ripple', { x: 240 });
    stage.notify('send');
    stage.onUserType('hello!');
    stage.feed('cat', 'donut');

    const keys = new Set(rbCalls.map((c) => c.key));
    for (const expected of ['poke', 'pet', 'tower_stack', 'mini_crabs', 'camp_handoff', 'code_copied', 'files_changed', 'task_complete', 'ripple_gaze', 'send_salute', 'typing_punct']) {
      assert.ok(keys.has(expected), `Expected bond hook '${expected}' to be invoked`);
    }
    assert.ok(riCalls.some((c) => c.type === 'feedDonut' && c.pair === 'cat'), 'recordInteraction must forward to bnd.ri');

    assert.equal(stage.getBondState()?.mounted, true);
    assert.equal(stage.flushBond(), true);
    assert.equal(flushCount, 1);
    assert.equal(mountCount, 1, 'Subsequent calls must reuse cached bond instance');

    // 3) dispose() cleans up bond and prevents re-mounting afterwards
    stage.dispose();
    assert.equal(disposeCount, 1);
    assert.equal(stage.getBondState(), null);
    assert.equal(stage.flushBond(), false);
    assert.equal(mountCount, 1);
  } finally {
    stage.dispose();
    if (prevGlobalBond === undefined) delete globalThis.__agPrismMascotBond;
    else globalThis.__agPrismMascotBond = prevGlobalBond;
  }
});

test('Issue #132 regression: single-pet (r:c1) hover under subtle/performance/dozing keeps actor.x and translate3d unchanged without left jump', () => {
  const { doc, html } = createRigMockDom(760);
  const hostEl = doc.createElement('div');
  doc.body.appendChild(hostEl);

  // Switch from full motion to subtle + performance mode while only single pet (r:c1) is active
  html.setAttribute('data-ag-cs-motion', 'standard');
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'r:c1', camp: 'claude', reducedMotion: false });
  try {
    html.setAttribute('data-ag-cs-motion', 'subtle');
    html.setAttribute('data-ag-cs-perf-mode', 'performance');

    const snap0 = stage.getLayoutSnapshot();
    assert.equal(snap0.actors.length, 1);
    const clawd0 = snap0.actors[0];
    assert.equal(clawd0.id, 'clawd');
    assert.ok(clawd0.x > 500, `Single pet resting x should remain on the right side (got ${clawd0.x})`);

    const actorEl = hostEl.querySelector('.ag-v2-mascot-actor');
    assert.ok(actorEl, 'Single pet actor element must exist');
    assert.equal(actorEl.getAttribute('data-no-press-spring'), '1', 'Actor must keep data-no-press-spring="1" exemption for subtle CSS');
    assert.equal(actorEl.getAttribute('role'), 'button');
    const initialTransform = actorEl.style.transform;
    assert.equal(initialTransform, `translate3d(${Math.round(clawd0.x)}px, 0px, 0)`);

    // Hover across stage and actor (pointerenter + pointermove without pointerdown)
    for (let i = 0; i < 4; i++) {
      hostEl.dispatchEvent({ type: 'pointerenter', clientX: clawd0.x + 48, clientY: 40 });
      hostEl.dispatchEvent({ type: 'pointermove', clientX: clawd0.x + 48 - i * 4, clientY: 40 });
      actorEl.dispatchEvent({ type: 'pointerenter', clientX: clawd0.x + 48, clientY: 40 });
      actorEl.dispatchEvent({ type: 'pointermove', clientX: clawd0.x + 48 - i * 4, clientY: 40 });
    }
    const snapAfterHover = stage.getLayoutSnapshot();
    assert.equal(snapAfterHover.actors[0].x, clawd0.x, 'Hovering single pet in subtle mode must never shift actor.x');
    assert.equal(actorEl.style.transform, initialTransform, 'Hovering single pet in subtle mode must preserve translate3d transform');

    // Also verify hover-wake from dozing state keeps actor.x and translate3d X pinned in place
    stage.triggerDemo('doze');
    assert.equal(stage.getLayoutSnapshot().dozing, true);
    hostEl.dispatchEvent({ type: 'pointerenter', clientX: clawd0.x + 48, clientY: 40 });
    hostEl.dispatchEvent({ type: 'pointermove', clientX: clawd0.x + 48, clientY: 40 });
    const snapAfterWake = stage.getLayoutSnapshot();
    assert.equal(snapAfterWake.dozing, false, 'Hovering should wake dozing single pet');
    assert.equal(snapAfterWake.actors[0].x, clawd0.x, 'Waking single pet on hover must keep actor.x unchanged');
    assert.equal(actorEl.style.transform, initialTransform, 'Waking single pet on hover must keep translate3d unchanged');
  } finally {
    stage.dispose();
  }
});

test('Issue #283: composer="off" unseals .surface-composer-card stacking context so mascot stage and pulse cards layer above holiday-snow-overlay', () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cssPack = require(path.join(rootDir, 'src', 'compiler', 'css-pack.cjs'));
  const cssFlatten = require(path.join(rootDir, 'src', 'compiler', 'css-flatten.cjs'));
  const cdp = require(path.join(rootDir, 'cdp.js'));

  const rawCss = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
  const flatMin = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(rawCss)));
  const buckets = cssPack.splitCssIntoBuckets(flatMin);
  const coreRules = cssPack.splitTopLevelCssRules(buckets.core);

  const expectedComposerIndependentRules = [
    'html[data-ag-cs-style] .z-10[data-ag-cs-input-layer="1"]{z-index:25!important}',
    'html[data-ag-cs-style] .surface-composer-card{z-index:auto!important}',
    'html[data-ag-cs-style] :is(.agy-composer-footer,[data-testid="input-box-bottom-toolbar"]){position:relative!important;z-index:32!important}',
    'html[data-ag-cs-style] [data-testid="input-box-bottom-toolbar"]{pointer-events:none!important}',
    'html[data-ag-cs-style] :is(#ag-prism-pulse-bar,[data-ag-prism-pulse-bar]):not([data-layout="blocked"]){z-index:36!important}',
  ];
  for (const rule of expectedComposerIndependentRules) {
    assert.ok(
      coreRules.includes(rule),
      `Expected core bucket rule independent of [data-ag-cs-composer="on"] so composer="off" unseals stacking context: ${rule}`
    );
  }
  assert.ok(
    coreRules.some(
      (r) =>
        r.startsWith('html[data-ag-cs-style] [data-ag-prism-hidden="1"],') &&
        r.includes('.agy-home:not(#_)') &&
        !r.includes('[data-ag-cs-composer="on"]')
    ),
    'Home pulse-bar hide rule must stay active when composer="off"'
  );
  assert.equal(
    flatMin.includes('[data-ag-cs-composer="on"] .surface-composer-card{z-index:auto'),
    false,
    '.surface-composer-card z-index:auto must NOT remain locked behind [data-ag-cs-composer="on"]'
  );

  // Mascot stage (z-index:22) and peek fallback (z-index:8) both sit strictly above host holiday-snow-overlay (z-index:2)
  assert.ok(
    /\.ag-cs-dual-stage\{[^}]*z-index:22/.test(flatMin),
    'Dual mascot stage must sit at z-index:22 above holiday-snow-overlay (z-index:2)'
  );
  assert.ok(
    /\.ag-cs-crab\[data-ag-mascot-peek="1"\][^{]*\{z-index:8!important/.test(flatMin),
    'Peek mascot stage must sit at z-index:8 above holiday-snow-overlay (z-index:2)'
  );

  // Runtime check with composerRestyle: false ("composer=off"), telemetryModule: 'on', mascot: 'crab'
  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const children = [];
    const styles = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      parentElement: null,
      parentNode: null,
      children,
      _offsetHeight: opts.offsetHeight ?? 96,
      _offsetWidth: opts.offsetWidth ?? 640,
      _rect: opts.rect || { left: 0, top: 200, width: 640, height: 96, right: 640, bottom: 296 },
      _text: opts.text || '',
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v || '')); },
      get hidden() { return attrs.has('hidden'); },
      set hidden(v) { if (v) attrs.set('hidden', ''); else attrs.delete('hidden'); },
      get childElementCount() { return children.length; },
      get firstChild() { return children[0] || null; },
      get firstElementChild() { return children[0] || null; },
      get offsetHeight() { return this._offsetHeight; },
      get offsetWidth() { return this._offsetWidth; },
      get textContent() { return this._text + children.map((c) => c.textContent).join(''); },
      set textContent(v) { this._text = String(v); children.length = 0; },
      get isConnected() {
        let cur = this;
        while (cur) { if (cur === html) return true; cur = cur.parentElement; }
        return false;
      },
      classList: {
        contains: (c) => (attrs.get('class') || '').split(/\s+/).filter(Boolean).includes(c),
        add: (...cs) => { const s = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean)); cs.forEach((c) => s.add(c)); attrs.set('class', [...s].join(' ')); },
        remove: (...cs) => { const s = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean)); cs.forEach((c) => s.delete(c)); attrs.set('class', [...s].join(' ')); },
      },
      style: {
        get display() { return styles.get('display') || ''; },
        set display(v) { if (v) styles.set('display', String(v)); else styles.delete('display'); },
        get visibility() { return styles.get('visibility') || ''; },
        set visibility(v) { if (v) styles.set('visibility', String(v)); else styles.delete('visibility'); },
        setProperty(k, v) { styles.set(String(k), String(v)); },
        getPropertyValue: (k) => styles.get(String(k)) || '',
        removeProperty(k) { styles.delete(String(k)); },
      },
      getBoundingClientRect() { return this._rect; },
      checkVisibility() { return !this.hidden && styles.get('display') !== 'none' && styles.get('visibility') !== 'hidden'; },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute(k, v) { attrs.set(k, String(v)); },
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { if (c.parentElement) c.remove(); c.parentElement = this; c.parentNode = this; children.push(c); return c; },
      insertBefore(c, ref) { if (c.parentElement) c.remove(); c.parentElement = this; c.parentNode = this; const i = children.indexOf(ref); if (i >= 0) children.splice(i, 0, c); else children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) { children.splice(i, 1); c.parentElement = null; c.parentNode = null; } return c; },
      remove() { if (!this.parentElement) return; const i = this.parentElement.children.indexOf(this); if (i >= 0) this.parentElement.children.splice(i, 1); this.parentElement = null; this.parentNode = null; },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((s) => {
          const leaf = s.split(/\s+/).pop();
          if (leaf.startsWith('#')) return this.id === leaf.slice(1).replace(/\\/g, '');
          if (leaf.startsWith('.')) return this.classList.contains(leaf.slice(1));
          const am = leaf.match(/^([a-zA-Z0-9_-]*)\[([^=\]]+)(?:="([^"]*)")?\]$/);
          if (am) {
            if (am[1] && this.tagName !== am[1].toUpperCase()) return false;
            return am[3] !== undefined ? this.getAttribute(am[2]) === am[3] : this.hasAttribute(am[2]);
          }
          return this.tagName === leaf.toUpperCase();
        });
      },
      closest(sel) { let c = this; while (c) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      addEventListener() {},
      removeEventListener() {},
    };
    return el;
  };

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  html.appendChild(head);
  html.appendChild(body);
  const convView = makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const inputBox = makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const zLayer = makeEl('div', { attrs: { class: 'z-10' } });
  const composerShell = makeEl('div', { attrs: { id: 'antigravity.agentSidePanelInputBox', class: 'surface-composer' } });
  const snowOverlay = makeEl('div', { attrs: { 'data-testid': 'holiday-snow-overlay' } });
  const card = makeEl('div', { attrs: { class: 'surface-composer-card' } });
  card.appendChild(makeEl('div', { attrs: { class: 'agy-composer-footer' } }));
  composerShell.appendChild(snowOverlay);
  composerShell.appendChild(card);
  zLayer.appendChild(inputBox);
  inputBox.appendChild(composerShell);
  convView.appendChild(zLayer);
  body.appendChild(convView);

  const timers = new Set();
  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    hasFocus: () => true,
    createElement: (t) => makeEl(t),
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };
  const sandbox = {
    console,
    document: doc,
    location: { pathname: '/conv' },
    navigator: { language: 'en-US' },
    performance: { now: () => Date.now() },
    CSS: { highlights: new Map() },
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame() {},
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', position: 'static', borderTopLeftRadius: '10px', getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false }),
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 0,
    clearInterval() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  try {
    const cfgOffComposer = { ...cdp.DEFAULT_CONFIG, composerRestyle: false, telemetryModule: 'on', mascot: 'crab' };
    const res = vm.runInNewContext(cdp.buildInjectExpression(cfgOffComposer, { bundleCachePath: '' }), sandbox);
    assert.equal(res.status, 'ok');
    assert.equal(html.getAttribute('data-ag-cs-composer'), 'off');
    assert.equal(zLayer.getAttribute('data-ag-cs-input-layer'), '1', 'z-10 layer must be marked even when composer="off"');
    assert.equal(card.getAttribute('data-ag-cs-crab-anchor'), 'composer');
    const stage = card.querySelector('.ag-cs-crab');
    assert.ok(stage && stage.classList.contains('ag-cs-dual-stage'), 'mascot stage must mount on .surface-composer-card when composer="off"');
  } finally {
    try { sandbox.__agPrism?.destroy?.(); } catch {}
    for (const id of timers) clearTimeout(id);
  }
});

test('global fractional-DPI CTM snapping keeps all mascot canvas paths seam-free across scales and transforms', () => {
  const mkTransformCtx = (initial) => {
    let cur = { ...initial };
    const stack = [];
    const ops = [];
    const ctx = {
      fillStyle: '',
      imageSmoothingEnabled: true,
      getTransform() { return { ...cur }; },
      setTransform(a, b, c, d, e, f) { cur = { a, b, c, d, e, f }; },
      translate(tx, ty) { cur = { ...cur, e: cur.e + cur.a * tx + cur.c * ty, f: cur.f + cur.b * tx + cur.d * ty }; },
      scale(sx, sy) { cur = { ...cur, a: cur.a * sx, b: cur.b * sx, c: cur.c * sy, d: cur.d * sy }; },
      rotate(rad) {
        const cs = Math.cos(rad), sn = Math.sin(rad);
        cur = { ...cur, a: cur.a * cs + cur.c * sn, b: cur.b * cs + cur.d * sn, c: cur.a * -sn + cur.c * cs, d: cur.b * -sn + cur.d * cs };
      },
      save() { stack.push({ ...cur }); },
      restore() { if (stack.length) cur = stack.pop(); },
      clearRect() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
      fillRect(x, y, w, h) { ops.push({ x, y, w, h, fill: this.fillStyle, m: { ...cur } }); },
    };
    return { ctx, ops };
  };

  const assertDeviceSnapped = (ops, label) => {
    assert.ok(ops.length > 0, `${label}: expected fillRect calls`);
    for (const o of ops) {
      for (const [lx, ly] of [[o.x, o.y], [o.x + o.w, o.y + o.h]]) {
        const dx = o.m.a * lx + o.m.c * ly + o.m.e;
        const dy = o.m.b * lx + o.m.d * ly + o.m.f;
        assert.ok(Math.abs(dx - Math.round(dx)) < 1e-9, `${label}: non-integer device X ${dx}`);
        assert.ok(Math.abs(dy - Math.round(dy)) < 1e-9, `${label}: non-integer device Y ${dy}`);
      }
    }
  };

  // 1) drawLayerSet + mascotArt.drawMainActor + mascotArt.drawMiniCrab across fractional DPIs, mirror & fractional translate
  const clawdLayers = rig.buildClipLayers('clawd', 'idle', 0);
  for (const dpr of [1.25, 1.5, 1.75]) {
    const { ctx, ops } = mkTransformCtx({ a: dpr, b: 0, c: 0, d: dpr, e: 0, f: -3.75 });
    rig.drawLayerSet(ctx, 8, 17, 3, rig.PALETTES.clawd, clawdLayers);
    assertDeviceSnapped(ops, `drawLayerSet@${dpr}`);

    const bodyRects = ops.filter((o) => o.fill === '#d97757');
    const devYRows = [...new Set(bodyRects.map((o) => Math.round(o.m.d * o.y + o.m.f)))].sort((a, b) => a - b);
    for (let i = 0; i < devYRows.length - 1; i++) {
      const rowOp = bodyRects.find((o) => Math.round(o.m.d * o.y + o.m.f) === devYRows[i]);
      const rowEnd = Math.round(rowOp.m.d * (rowOp.y + rowOp.h) + rowOp.m.f);
      assert.equal(rowEnd, devYRows[i + 1], `Contiguous device rows at dpr=${dpr}`);
    }

    const mir = mkTransformCtx({ a: -dpr, b: 0, c: 0, d: dpr, e: 120, f: 0 });
    rig.drawLayerSet(mir.ctx, 8, 17, 3, rig.PALETTES.clawd, clawdLayers);
    assertDeviceSnapped(mir.ops, `mirror@${dpr}`);

    const artMain = mkTransformCtx({ a: dpr, b: 0, c: 0, d: dpr, e: 0, f: 0 });
    rig.mascotArt.drawMainActor(artMain.ctx, 'whale', 'idle', 0, 10, 20, 4, { noShadow: true });
    assertDeviceSnapped(artMain.ops, `mascotArt.drawMainActor@${dpr}`);

    const artMini = mkTransformCtx({ a: dpr, b: 0, c: 0, d: dpr, e: 0, f: 0 });
    rig.mascotArt.drawMiniCrab(artMini.ctx, 'cowboy', 'idle', 5, 7, 2);
    assertDeviceSnapped(artMini.ops, `mascotArt.drawMiniCrab@${dpr}`);
  }

  // 2) renderPixelLayers with mirror + fractional tyPx at 1.25x
  const rpl = mkTransformCtx({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
  rig.renderPixelLayers({ width: 120, height: 105, getContext: () => rpl.ctx }, 1.25, 8, 17, 3, rig.PALETTES.dragon, rig.buildClipLayers('dragon', 'idle', 0), {
    mirror: true, tyPx: -3,
  });
  assertDeviceSnapped(rpl.ops, 'renderPixelLayers@1.25');

  // 3) Integer 2x and non-axis-aligned rotation keep exact unquantized coords
  const intCtx = mkTransformCtx({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 });
  rig.drawLayerSet(intCtx.ctx, 8, 17, 3, rig.PALETTES.clawd, clawdLayers);
  assert.ok(intCtx.ops.every((o) => Number.isInteger(o.x) && Number.isInteger(o.y) && o.h === 3));

  const rotCtx = mkTransformCtx({ a: 1.1, b: 0.4, c: -0.4, d: 1.1, e: 0, f: 0 });
  rig.drawLayerSet(rotCtx.ctx, 8, 17, 3, rig.PALETTES.clawd, clawdLayers);
  assert.ok(rotCtx.ops.every((o) => o.h === 3), 'Rotated CTM must skip axis-aligned snapping');
});

test('window blur during mid-air flight keeps transition active until grounded at y=0', async () => {
  const htmlAttrs = new Map();
  const mockHtml = {
    setAttribute(k, v) { htmlAttrs.set(k, String(v)); },
    getAttribute(k) { return htmlAttrs.get(k) ?? null; },
    hasAttribute(k) { return htmlAttrs.has(k); },
    removeAttribute(k) { htmlAttrs.delete(k); },
  };
  const mockWin = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
  const makeNode = (tag) => {
    const listeners = new Map(), attrs = new Map(), children = [];
    return {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      dispatch(t, ev = {}) { for (const fn of [...(listeners.get(t) || [])]) fn({ type: t, button: 0, preventDefault() {}, stopPropagation() {}, ...ev }); },
      getContext: (k) => k === '2d' ? { save() {}, restore() {}, setTransform() {}, clearRect() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, scale() {}, rotate() {}, fillRect() {}, drawImage() {} } : null,
    };
  };
  const doc = {
    hidden: false,
    documentElement: mockHtml,
    defaultView: mockWin,
    createElement(tag) { const n = makeNode(tag); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'quad', miniPileEnabled: false, reducedMotion: false });
  try {
    const whaleEl = hostEl.children.find((n) => n.getAttribute('data-mascot-id') === 'whale');
    assert.ok(whaleEl, 'Whale actor must mount in quad mode');
    whaleEl.dispatch('pointerdown', { clientX: 480, clientY: 70 });
    whaleEl.dispatch('pointermove', { clientX: 480, clientY: 15, buttons: 1 });
    whaleEl.dispatch('pointerup', { clientX: 480, clientY: 15 });
    const midAir = stage.getLayoutSnapshot().actors.find((a) => a.id === 'whale');
    assert.ok(midAir.footY < -10, `Expected whale airborne after release, got footY=${midAir.footY}`);

    // Apply window blur while airborne; gravity loop must finish landing whale to footY === 0
    mockHtml.setAttribute('data-ag-cs-win-blur', '1');
    const deadline = Date.now() + 1800;
    let landed = false;
    while (Date.now() < deadline) {
      const snap = stage.getLayoutSnapshot();
      const wNow = snap.actors.find((a) => a.id === 'whale');
      if (wNow.footY === 0 && snap.perf.timerPaused) {
        landed = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(landed, true, 'Airborne mascot must land to y=0 before win-blur pauses heartbeat');
  } finally {
    stage.dispose();
  }
});

test('superseded mid-air flight never leaves a stale ballistic flag that blocks airborne gravity recovery', async () => {
  const htmlAttrs = new Map();
  const mockHtml = {
    setAttribute(k, v) { htmlAttrs.set(k, String(v)); },
    getAttribute(k) { return htmlAttrs.get(k) ?? null; },
    hasAttribute(k) { return htmlAttrs.has(k); },
    removeAttribute(k) { htmlAttrs.delete(k); },
  };
  const mockWin = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
  const gradientStub = { addColorStop() {} };
  const mkCtx = () => new Proxy({}, {
    get: (o, p) => (p in o ? o[p] : () => gradientStub),
    set: (o, p, v) => { o[p] = v; return true; },
  });
  const makeNode = (tag) => {
    const listeners = new Map(), attrs = new Map(), children = [];
    return {
      tagName: tag.toUpperCase(),
      ownerDocument: null,
      clientWidth: 720,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 720, bottom: 84, width: 720, height: 84 }),
      addEventListener(t, f) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(f); },
      removeEventListener(t, f) { listeners.get(t)?.delete(f); },
      dispatch(t, ev = {}) { for (const fn of [...(listeners.get(t) || [])]) fn({ type: t, button: 0, preventDefault() {}, stopPropagation() {}, ...ev }); },
      getContext: (k) => (k === '2d' ? mkCtx() : null),
    };
  };
  const doc = {
    hidden: false,
    documentElement: mockHtml,
    defaultView: mockWin,
    createElement(tag) { const n = makeNode(tag); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  const hostEl = doc.createElement('div');
  const stage = rig.mountDualMascotStage(hostEl, { mascot: 'quad', miniPileEnabled: false, reducedMotion: false });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // clawd has no cat/whale "loaf" sleeping pose, so the poke path stays deterministic regardless of wall clock
  const snapC = () => stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
  const waitGround = async (ms) => {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      if (snapC().footY === 0) return true;
      await sleep(25);
    }
    return snapC().footY === 0;
  };
  try {
    const clawdEl = hostEl.children.find((n) => n.getAttribute('data-mascot-id') === 'clawd');
    assert.ok(clawdEl, 'Clawd actor must mount in quad mode');

    // 1) Poke #1 on the ground: anticipation hop, then land.
    clawdEl.dispatch('pointerdown', { clientX: 480, clientY: 70 });
    clawdEl.dispatch('pointerup', { clientX: 480, clientY: 70 });
    assert.equal(await waitGround(2500), true, 'Poke #1 hop must land');
    assert.equal(snapC().pokeCount, 1);

    // 2) Toss it high so the next press happens mid-air.
    clawdEl.dispatch('pointerdown', { clientX: 480, clientY: 70 });
    clawdEl.dispatch('pointermove', { clientX: 480, clientY: 15, buttons: 1 });
    clawdEl.dispatch('pointerup', { clientX: 480, clientY: 15 });
    await sleep(80);
    assert.ok(snapC().footY < -10, `Expected clawd airborne after toss, got footY=${snapC().footY}`);

    // 3) Press-and-release on the airborne pet. The press cancels the toss; while held (> 1 heartbeat tick)
    //    the airborne gravity safety net relaunches a fall; the release (poke #2) supersedes that fall.
    clawdEl.dispatch('pointerdown', { clientX: 480, clientY: 20 });
    await sleep(160);
    assert.ok(snapC().footY < -1, `Expected clawd still airborne during the press, got footY=${snapC().footY}`);
    clawdEl.dispatch('pointerup', { clientX: 480, clientY: 20 });
    assert.equal(snapC().pokeCount, 2);

    assert.equal(await waitGround(3000), true, `Superseded flight must not strand the pet mid-air (footY=${snapC().footY})`);
  } finally {
    stage.dispose();
  }
});

test('Resting mascots, patrol walk, and mini-crab corridor stay clear of right-corner habitat prop ([w-52, w-28]) while preserving manual drag', () => {
  for (const [w, mascot] of [[720, 'crab'], [720, 'dual'], [720, 'quad-minis'], [320, 'crab']]) {
    const { doc } = createRigMockDom(w);
    const hostEl = doc.createElement('div');
    doc.body.appendChild(hostEl);
    const stage = rig.mountDualMascotStage(hostEl, {
      mascot,
      camp: 'claude',
      reducedMotion: false,
    });
    try {
      const habLeft = w - 52;
      const snap = stage.getLayoutSnapshot();
      for (const a of snap.actors) {
        assert.ok(a.worldCx + 22 <= w - 56, `${mascot}@${w} actor ${a.id} visual right (${a.worldCx + 22}) must clear habitat left (${habLeft})`);
      }
      for (const mc of snap.minis) {
        assert.ok(mc.worldCx + 13 <= w - 56, `${mascot}@${w} mini ${mc.id} visual right (${mc.worldCx + 13}) must clear habitat left (${habLeft})`);
      }
    } finally {
      stage.dispose();
    }
  }

  const hWalk = createInteractiveStageHarness({ width: 420, mascot: 'quad-minis', camp: 'claude', reducedMotion: false });
  try {
    hWalk.stage.setState({ leftReserveWidth: 180 });
    hWalk.stage.triggerDemo('walk');
    for (let i = 0; i < 160; i++) {
      hWalk.stage.stepTick(1);
      const snap = hWalk.stage.getLayoutSnapshot();
      for (const a of snap.actors) {
        assert.ok(a.worldCx + 22 <= 420 - 56, `tick ${i}: patrolling actor ${a.id} visual right (${a.worldCx + 22}) overlapped habitat`);
      }
      for (const mc of snap.minis) {
        assert.ok(mc.worldCx + 13 <= 420 - 56, `tick ${i}: corridor mini ${mc.id} visual right (${mc.worldCx + 13}) overlapped habitat`);
      }
    }
  } finally {
    hWalk.stage.dispose();
  }

  const hDrag = createInteractiveStageHarness({ width: 360, mascot: 'r:c1', camp: 'claude', reducedMotion: false });
  try {
    const clawdEl = hDrag.findActorEl('clawd');
    const habEl = hDrag.host.children.find((el) => el.className === 'ag-v2-habitat-prop');
    assert.ok(habEl && Number(habEl.style?.zIndex) < Number(clawdEl.style?.zIndex || 24), 'Habitat prop must stay behind dragged/resting mascots');
    const c0 = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    clawdEl.dispatch('pointerdown', { clientX: c0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: c0.worldCx + 200, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: c0.worldCx + 200, clientY: 100 });
    const cDragged = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.equal(cDragged.worldCx + 22, 360 - 14, 'Manual drag must still reach full stage right edge (360-14)');

    for (let i = 0; i < 40; i++) hDrag.stage.stepTick(1);
    const cIdleAfter = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.ok(cIdleAfter.worldCx + 22 > 360 - 56, `Idle/physics ticks after drop must preserve prop-zone placement (${cIdleAfter.worldCx + 22} > ${360 - 56})`);

    hDrag.stage.triggerDemo('walk');
    hDrag.stage.stepTick(1);
    const cWalk1 = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.ok(cWalk1.worldCx < cDragged.worldCx && cDragged.worldCx - cWalk1.worldCx <= 4, 'Patrol from prop zone must smoothly step left without teleporting');
    for (let i = 0; i < 40; i++) hDrag.stage.stepTick(1);
    const cWalkEnd = hDrag.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    assert.ok(cWalkEnd.worldCx + 22 <= 360 - 56, `Patrol must exit habitat prop zone (${cWalkEnd.worldCx + 22} <= ${360 - 56})`);
  } finally {
    hDrag.stage.dispose();
  }

  // Dragging mini-crab or main actor explicitly to x = w - 24 and letting ballistic settle + idle ticks run keeps prop-zone placement
  const hStay = createInteractiveStageHarness({ width: 400, mascot: 'minis', camp: 'claude', reducedMotion: false });
  try {
    const clawdEl = hStay.findActorEl('clawd');
    const c0 = hStay.stage.getLayoutSnapshot().actors.find((a) => a.id === 'clawd');
    const targetCx = 400 - 24 - 22; // visual right edge near w-24 -> squarely inside [w-56, w-14]
    clawdEl.dispatch('pointerdown', { clientX: c0.worldCx, clientY: 100 });
    clawdEl.dispatch('pointermove', { clientX: targetCx, clientY: 100 });
    clawdEl.dispatch('pointerup', { clientX: targetCx, clientY: 100 });
    const miniEl = hStay.host.children.find((el) => el.className === 'ag-v2-mini-pile')?.children?.[0];
    const m0 = hStay.stage.getLayoutSnapshot().minis[0];
    assert.ok(miniEl && m0, 'mini-crab DOM must exist');
    assert.ok(Number(hStay.host.children.find((el) => el.className === 'ag-v2-habitat-prop')?.style?.zIndex) < Number(miniEl.style?.zIndex || 25));
    miniEl.dispatch('pointerdown', { clientX: m0.worldCx, clientY: 100 });
    miniEl.dispatch('pointermove', { clientX: 400 - 24 - 13, clientY: 100 });
    miniEl.dispatch('pointerup', { clientX: 400 - 24 - 13, clientY: 100 });
    for (let i = 0; i < 60; i++) hStay.stage.stepTick(1);
    const snapStay = hStay.stage.getLayoutSnapshot();
    const clawdAfter = snapStay.actors.find((a) => a.id === 'clawd');
    const miniAfter = snapStay.minis.find((m) => m.id === m0.id);
    assert.ok(clawdAfter.worldCx + 22 > 400 - 56, `Clawd placed near habitat prop must stay in prop zone after idle ticks (got ${clawdAfter.worldCx + 22})`);
    assert.ok(miniAfter.worldCx + 13 > 400 - 56, `Mini-crab placed near habitat prop must stay in prop zone after idle ticks (got ${miniAfter.worldCx + 13})`);
  } finally {
    hStay.stage.dispose();
  }
});

test('createActorDom suppresses initial CSS transition from x=0 and restores walk transition after first transform snap', () => {
  const offsetReads = [];
  const makeNode = (tag) => {
    const attrs = new Map(), children = [];
    const node = {
      tagName: tag.toUpperCase(),
      clientWidth: 800,
      width: 96,
      height: 84,
      className: '',
      dataset: {},
      style: {},
      children,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); return c; },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 84, right: 800, bottom: 84 }; },
      getContext() {
        return {
          imageSmoothingEnabled: false, fillStyle: '',
          setTransform() {}, clearRect() {}, fillRect() {},
          save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
          beginPath() {}, rect() {}, clip() {},
        };
      },
    };
    Object.defineProperty(node, 'offsetWidth', {
      get() {
        offsetReads.push(node.style?.transition || '');
        return 96;
      },
    });
    return node;
  };
  const doc = {
    documentElement: makeNode('html'),
    body: makeNode('body'),
    head: makeNode('head'),
    createElement: makeNode,
    addEventListener() {},
    removeEventListener() {},
  };
  const host = makeNode('div');
  host.ownerDocument = doc;
  const stage = rig.mountDualMascotStage(host, {
    mascot: 'crab',
    camp: 'claude',
    reducedMotion: false,
    window: {
      document: doc,
      addEventListener() {},
      removeEventListener() {},
      setTimeout,
      clearTimeout,
      requestAnimationFrame: (fn) => setTimeout(fn, 16),
      cancelAnimationFrame: clearTimeout,
      performance: { now: () => Date.now() },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    },
  });
  try {
    const actors = host.children.filter((el) => el.className === 'ag-v2-mascot-actor');
    assert.ok(actors.length >= 2, 'actors must mount');
    assert.ok(offsetReads.includes('none'), 'initial mount must flush transform while transition is none');
    for (const el of actors) {
      assert.equal(el.style.transition, '', 'normal walk transition is restored after initial snap');
      assert.ok(el.style.transform.startsWith('translate3d('), 'initial transform is snapped');
    }
  } finally {
    stage.dispose();
  }
});

test('hover back-and-forth rubbing triggers pet pose and bond hook across all 4 mascot species without false pass-over triggers', () => {
  const { mockWin, stage, findActorEl } = createBoundaryDragHarness({ reducedMotion: false });
  stage.setState({ mascot: 'quad' });
  const prevGlobalBond = globalThis.__agPrismMascotBond;
  delete globalThis.__agPrismMascotBond;
  const rbCalls = [];
  mockWin.__agPrismMascotBond = {
    mountRigBond() {
      return {
        rb(key, arg) { rbCalls.push({ key, arg }); },
        ri() {},
        state() { return { mounted: true }; },
        flush() { return true; },
        dispose() {},
      };
    },
  };
  try {
    const clawdEl = findActorEl('clawd');
    assert.ok(clawdEl, 'Expected clawd actor element');

    // 1) Single-direction pass-over must NOT trigger pet
    for (const x of [400, 415, 430, 445, 460]) {
      clawdEl.dispatch('pointermove', { buttons: 0, clientX: x, clientY: 60 });
    }
    assert.equal(rbCalls.length, 0, 'One-way cursor pass must not falsely trigger pet');

    // 2) Pointerleave resets partial rub state (one reversal before leaving must not carry over)
    clawdEl.dispatch('pointermove', { buttons: 0, clientX: 430, clientY: 60 });
    clawdEl.dispatch('pointerleave', { clientX: 390, clientY: 60 });
    clawdEl.dispatch('pointermove', { buttons: 0, clientX: 410, clientY: 60 });
    clawdEl.dispatch('pointermove', { buttons: 0, clientX: 430, clientY: 60 });
    assert.equal(rbCalls.length, 0, 'pointerleave must clear partial rub reversals');

    // 3) Held mouse button (buttons: 1) without pointerdown on actor must NOT trigger hover rub
    for (const x of [410, 435, 410, 435]) {
      clawdEl.dispatch('pointermove', { buttons: 1, clientX: x, clientY: 60 });
    }
    assert.equal(rbCalls.length, 0, 'Pressed pointermove over actor must not trigger hover rub');

    // 4) Back-and-forth cursor rub triggers pet pose, heart sym, and bond hook on all 4 species
    for (const id of ['clawd', 'cat', 'dragon', 'whale']) {
      const el = findActorEl(id);
      assert.ok(el, `Expected actor element for ${id}`);
      const beforeCount = rbCalls.filter((c) => c.key === 'pet' && c.arg === id).length;
      for (const x of [500, 524, 502, 528]) {
        el.dispatch('pointermove', { buttons: 0, clientX: x, clientY: 60 });
      }
      const afterCount = rbCalls.filter((c) => c.key === 'pet' && c.arg === id).length;
      assert.equal(afterCount, beforeCount + 1, `Back-and-forth hover rub must trigger pet bond hook for ${id}`);
      const actorSnap = stage.getLayoutSnapshot().actors.find((a) => a.id === id);
      assert.equal(actorSnap.pose, 'pet', `Expected ${id} pose to become 'pet'`);
      assert.equal(actorSnap.sym, 'heart', `Expected ${id} symbol to become 'heart'`);

      // Immediate follow-up rub within 1200ms cooldown must not double-fire
      for (const x of [500, 524, 502, 528]) {
        el.dispatch('pointermove', { buttons: 0, clientX: x, clientY: 60 });
      }
      assert.equal(rbCalls.filter((c) => c.key === 'pet' && c.arg === id).length, afterCount, `Cooldown must throttle repeated pet triggers for ${id}`);
    }
  } finally {
    stage.dispose();
    if (prevGlobalBond === undefined) delete globalThis.__agPrismMascotBond;
    else globalThis.__agPrismMascotBond = prevGlobalBond;
  }
});
