(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root, require('./vendor/pulse-dashboard/capsule-skin.js'));
  } else {
    root.__agVialCore = factory(root, null);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G, cjsSkin) {
  'use strict';

  const WAVE_NODES = 24, TUBE_X = 48, TUBE_OUT_R = 19.2, TUBE_IN_R = 17.3, LIP_Y = 18.5;
  const TOP_OUT = 18.5, TOP_IN = 20.5, RC_TOP_OUT = 14.5, RC_TOP_IN = 12.5, HEM_Y = 175.0;
  const FLOOR_OUT = 198.0, FLOOR_IN = 195.0, RC_OUT = 14.5, RC_IN = 12.5;
  const FIXED_DT = 1 / 120, MAX_FRAME_DT = 0.05, MAX_SUBSTEPS = 8, GRAVITY = 460.0, SETTLE_MIN_AGE_SEC = 1.1;
  const WP_OFF = Object.freeze({ on: false, sig: 'off', base: null, glow: null, hex: null, f32: null });
  const WP_ZERO3 = new Float32Array(3);
  const M = Math, mn = M.min, mx = M.max, ab = M.abs, R = M.round, B = Boolean, R0 = M.random, P2 = M.PI * 2, cl = (v, a, b) => mx(a, mn(b, v));
  const gA = (e, k) => e?.getAttribute?.(k), CS = 'data-ag-cs-', nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  const clampFillVal = (v) => cl(Number.isFinite(+v) ? +v : 0.46, 0.06, 0.95);
  const rgbaArr = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const scaleRgb = (c, s) => [mn(255, R(c[0] * s)), mn(255, R(c[1] * s)), mn(255, R(c[2] * s))];
  const mixRgb = (a, b, t) => [R(a[0] + (b[0] - a[0]) * t), R(a[1] + (b[1] - a[1]) * t), R(a[2] + (b[2] - a[2]) * t)];

  function createWaterVialPhysics(initialOptions = {}) {
    const waveH = new Float32Array(WAVE_NODES), waveV = new Float32Array(WAVE_NODES);
    let fill = clampFillVal(initialOptions.fill ?? 0.46), targetFill = fill, streaming = initialOptions.streaming !== false;
    let critBoost = Boolean(initialOptions.critBoost);
    let tiltAngle = 0, tiltVel = 0, wetLeft = 0, wetRight = 0;
    let pendantProgress = 0, dropCooldown = 0, streamClock = 0, dustCooldown = 0.42, accumulator = 0, tiltAcc = 0;
    const fallingDrops = [], bubbles = [], dropPool = [], bubblePool = [];

    const getSurfaceYNormalized = () => 1 - fill;
    const getSurfacePixelY = () => (HEM_Y + 14) - fill * ((HEM_Y + 14) - (LIP_Y + 8));
    const sampleWaveAt = (nx) => {
      const t = cl((nx + 1) * 0.5, 0, 1) * (WAVE_NODES - 1), i0 = mn(WAVE_NODES - 2, M.floor(t)), f = t - i0;
      return waveH[i0] * (1 - f) + waveH[i0 + 1] * f;
    };
    const lSY = (xPx) => getSurfacePixelY() + M.tan(tiltAngle) * xPx + sampleWaveAt(xPx / TUBE_IN_R);
    const bHw = (yPx) => {
      if (yPx <= TOP_IN || yPx >= FLOOR_IN) return 0;
      const cyTop = TOP_IN + RC_TOP_IN;
      if (yPx < cyTop) { const dt = cyTop - yPx; return TUBE_IN_R - RC_TOP_IN + M.sqrt(mx(0, RC_TOP_IN * RC_TOP_IN - dt * dt)); }
      const db = yPx - (FLOOR_IN - RC_IN);
      return db <= 0 ? TUBE_IN_R : db >= RC_IN ? TUBE_IN_R - RC_IN : TUBE_IN_R - RC_IN + M.sqrt(mx(0, RC_IN * RC_IN - db * db));
    };
    const spBub = (normX, count, gentle = false) => {
      const surfY = getSurfacePixelY(), vyMul = critBoost ? 1.65 : 1.0;
      for (let i = 0; i < count; i++) {
        if (bubbles.length >= 10) bubblePool.push(bubbles.shift());
        const b = bubblePool.pop() || {}, jx = (R0() - 0.5) * 8.0;
        b.y = gentle ? mn(HEM_Y + 10, mx(surfY + 14, FLOOR_IN - 12 - R0() * 18)) : mn(HEM_Y + 11, surfY + 5 + R0() * 14);
        b.r = gentle ? (critBoost ? 1.15 : 0.95) + R0() * 0.7 : 1.3 + R0() * 1.45;
        const maxX = mx(2, bHw(b.y) - b.r - 1.2);
        b.x = cl(normX * (TUBE_IN_R - 4) + jx, -maxX, maxX);
        b.vx = (R0() - 0.5) * (gentle ? (critBoost ? 5.8 : 3.5) : 9.0);
        b.vy = (gentle ? -(14 + R0() * 9) : -(22 + R0() * 24)) * vyMul;
        b.phase = R0() * P2; b.aspect = 1.0; b.alpha = gentle ? (critBoost ? 0.86 : 0.72) : 0.92; b.gentle = gentle;
        bubbles.push(b);
      }
    };
    const injW = (cN, wN, aV) => {
      const idxF = cl(((cN + 1) * 0.5) * (WAVE_NODES - 1), 0, WAVE_NODES - 1);
      for (let i = 0; i < WAVE_NODES; i++) {
        const d = ab(i - idxF);
        if (d <= wN) waveV[i] = cl(waveV[i] + aV * 0.5 * (1 + M.cos((d / mx(1, wN)) * M.PI)), -65, 65);
      }
    };
    const injectSlosh = (impulse = 1.6) => {
      const s = cl(Number(impulse) || 0, -3.8, 3.8);
      tiltVel += s * 1.85;
      for (let i = 0; i < WAVE_NODES; i++) { const nm = (i / (WAVE_NODES - 1)) * 2 - 1; waveV[i] += nm * s * 18.0 + M.sin(nm * 4.2) * ab(s) * 4.2; }
      if (ab(s) > 0.85) spBub(s > 0 ? 0.25 : -0.25, 2, false);
    };
    const injectTilt = (angleOrImpulse = 0.18) => {
      const s = cl(Number(angleOrImpulse) || 0, -1.6, 1.6);
      tiltAngle = cl(tiltAngle + s * 0.45, -0.48, 0.48); tiltVel += s * 2.2;
      for (let i = 0; i < WAVE_NODES; i++) waveV[i] += ((i / (WAVE_NODES - 1)) * 2 - 1) * s * 12.0;
    };
    const injectFingerPoke = (normX = 0, normY = 0.5, vx = 0, vy = 0) => {
      const nx = cl(normX, -1, 1), pushX = cl(vx * 0.14, -2.6, 2.6);
      if (ab(normY - getSurfaceYNormalized()) < 0.22) {
        injW(nx, 4.5, -24 + vy * 1.4); tiltVel += pushX * 0.62;
        if (nx < -0.35) wetLeft = mn(0.42, wetLeft + 0.16);
        if (nx > 0.35) wetRight = mn(0.42, wetRight + 0.16);
        spBub(nx * 0.7, 2, false);
      } else { injW(nx, 3.2, -11.5); tiltVel += (pushX !== 0 ? pushX : nx * 0.4) * 0.44; }
    };
    const spawnDropletNow = () => {
      if (fallingDrops.length >= 4) return;
      pendantProgress = 0; dropCooldown = 0.72;
      const d = dropPool.pop() || {};
      d.x = (R0() - 0.5) * 1.8; d.y = LIP_Y + 5.0; d.vx = 0; d.vy = 38.0; d.r = 2.55;
      fallingDrops.push(d);
    };
    const computeEnergy = () => { let e = 0; for (let i = 0; i < WAVE_NODES; i++) e += ab(waveH[i]) + ab(waveV[i]) * 0.05; return e; };

    const subStep = (dt) => {
      const diffFill = targetFill - fill;
      if (ab(diffFill) < 0.00018) fill = targetFill;
      else fill += diffFill * mn(1, dt * 6.0);

      const omegaT = 7.2, zetaT = 0.40;
      let streamTorque = 0;
      if (streaming || critBoost) {
        streamClock += dt * (critBoost ? 1.45 : 1.0);
        streamTorque = (M.sin(streamClock * 1.55) * 0.22 + M.sin(streamClock * 2.7 + 1.1) * 0.09) * (streaming ? 1.0 : 0.48);
      }
      const accT = -2 * zetaT * omegaT * tiltVel - omegaT * omegaT * tiltAngle + streamTorque;
      tiltAcc = accT; tiltVel += accT * dt; tiltAngle = cl(tiltAngle + tiltVel * dt, -0.48, 0.48);
      if (!streaming && !critBoost && ab(tiltAngle) < 0.00035 && ab(tiltVel) < 0.0012) { tiltAngle = tiltVel = tiltAcc = 0; }
      const sinT = M.sin(tiltAngle), cosT = M.cos(tiltAngle);

      if (tiltAngle < -0.11) wetLeft = mx(wetLeft, mn(0.42, (-tiltAngle - 0.08) * 1.15));
      if (tiltAngle > 0.11) wetRight = mx(wetRight, mn(0.42, (tiltAngle - 0.08) * 1.15));

      const c2 = 380.0, damp = 2.65, restore = 26.0, tiltPump = -tiltAcc * 0.30;
      for (let i = 0; i < WAVE_NODES; i++) {
        const hL = i > 0 ? waveH[i - 1] : waveH[0], hR = i < WAVE_NODES - 1 ? waveH[i + 1] : waveH[WAVE_NODES - 1];
        waveV[i] += (c2 * (hL + hR - 2 * waveH[i]) - damp * waveV[i] - restore * waveH[i] + tiltPump * ((i / (WAVE_NODES - 1)) * 2 - 1)) * dt;
      }
      let sumH = 0;
      for (let i = 0; i < WAVE_NODES; i++) { waveH[i] = cl(waveH[i] + waveV[i] * dt, -10, 10); sumH += waveH[i]; }
      const meanFix = (sumH / WAVE_NODES) * 0.025;
      let restEnergy = 0;
      for (let i = 0; i < WAVE_NODES; i++) { waveH[i] -= meanFix; restEnergy += ab(waveH[i]) + ab(waveV[i]) * 0.05; }
      if (!streaming && !critBoost && tiltAngle === 0 && tiltVel === 0 && restEnergy < 0.05) { waveH.fill(0); waveV.fill(0); }

      const runL = -waveH[0] - 1.2, runR = -waveH[WAVE_NODES - 1] - 1.2;
      if (runL > 0) wetLeft = mx(wetLeft, mn(0.42, runL * 0.035));
      if (runR > 0) wetRight = mx(wetRight, mn(0.42, runR * 0.035));
      wetLeft = mx(0, wetLeft - dt * 0.14); wetRight = mx(0, wetRight - dt * 0.14);

      pendantProgress = mx(0, pendantProgress - dt * 2.0);
      if (dropCooldown > 0) dropCooldown = mx(0, dropCooldown - dt);
      if ((streaming || critBoost) && fill > 0.14 && !fallingDrops.length) {
        dustCooldown -= dt;
        if (dustCooldown <= 0 && bubbles.length < (critBoost ? 8 : 4)) {
          dustCooldown = critBoost ? (0.17 + R0() * 0.16) : (0.62 + R0() * 0.45);
          spBub((R0() - 0.5) * 1.15, 1, true);
        }
      }
      for (let i = fallingDrops.length - 1; i >= 0; i--) {
        const d = fallingDrops[i];
        d.vx += -GRAVITY * sinT * dt; d.vy += GRAVITY * cosT * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        const limD = mx(0, bHw(d.y) - d.r - 0.6);
        if (d.x < -limD) { d.x = -limD; d.vx = ab(d.vx) * 0.12; wetLeft = mx(wetLeft, 0.12); }
        else if (d.x > limD) { d.x = limD; d.vx = -ab(d.vx) * 0.12; wetRight = mx(wetRight, 0.12); }
        if (d.y >= lSY(d.x) - 1.5) {
          const nx = d.x / TUBE_IN_R; injW(nx, 4.2, -32.0); spBub(nx, 3, false);
          dropPool.push(d); fallingDrops.splice(i, 1);
        }
      }
      const speedMul = critBoost ? 1.85 : 1.0, phaseMul = critBoost ? 1.65 : 1.0, wobMul = critBoost ? 1.35 : 1.0;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.phase += dt * (b.gentle ? 3.8 : 5.8 + 2.0 / b.r) * phaseMul;
        const rise = (b.gentle ? 16 + b.r * 5 : 25 + b.r * 8) * speedMul, relax = mn(1, dt * 3.0);
        b.vx += (sinT * rise - b.vx) * relax; b.vy += (-cosT * rise - b.vy) * relax;
        const wob = M.sin(b.phase) * (b.gentle ? 3.2 : 5.6 + b.r * 2.2) * wobMul;
        b.x += (b.vx + cosT * wob) * dt; b.y += (b.vy + sinT * wob) * dt;
        b.aspect = 1 + (b.gentle ? 0.10 : 0.18) * M.sin(b.phase * 2 + 0.6);
        const limB = mx(0, bHw(b.y) - b.r - 1.0);
        b.x = cl(b.x, -limB, limB); b.y = mn(HEM_Y + 11, b.y);
        if (b.y <= lSY(b.x) + 2.5) {
          injW(b.x / TUBE_IN_R, 2.0, b.gentle ? (critBoost ? -1.4 : -0.6) : -4.4);
          bubblePool.push(b); bubbles.splice(i, 1);
        }
      }
    };

    const step = (dtRaw) => {
      accumulator += cl(Number(dtRaw || 0.016), 0.001, MAX_FRAME_DT);
      let n = 0;
      while (accumulator >= FIXED_DT && n < MAX_SUBSTEPS) { subStep(FIXED_DT); accumulator -= FIXED_DT; n++; }
      if (n >= MAX_SUBSTEPS) accumulator = 0;
    };
    const isSettled = () => !streaming && !critBoost && !fallingDrops.length && !bubbles.length && ab(targetFill - fill) < 0.001 && ab(tiltAngle) < 0.005 && ab(tiltVel) < 0.015 && computeEnergy() < 0.24 && wetLeft < 0.06 && wetRight < 0.06;
    const readSnapshotInto = (out) => Object.assign(out, { fill, targetFill, fillError: ab(targetFill - fill), tiltAngle, tiltVel, waveEnergy: computeEnergy(), pendantSize: pendantProgress, fallingCount: fallingDrops.length, bubbleCount: bubbles.length, wetLeft, wetRight, streaming, critBoost });
    const getSnapshot = () => { const s = readSnapshotInto({}); s.waveEnergy = Number(s.waveEnergy.toFixed(3)); return s; };
    return {
      waveH, fallingDrops, bubbles, readSnapshotInto,
      setTargetFill(next) { targetFill = clampFillVal(next ?? 0.46); },
      snapFillNow(next) { targetFill = fill = clampFillVal(next ?? targetFill); },
      setStreaming(on) { streaming = Boolean(on); },
      setCriticalBoost(on) { critBoost = Boolean(on); },
      injectSlosh, injectTilt, injectFingerPoke, spawnDropletNow, getSurfacePixelY, isSettled, step, getSnapshot,
    };
  }

  const VERT_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;out highp vec2 v_uv;
void main(){v_uv=a_pos*.5+.5;gl_Position=vec4(a_pos,0.,1.);}`;

  const FRAG_SRC = `#version 300 es
precision mediump float;
in highp vec2 v_uv;out vec4 outColor;
uniform highp vec2 u_res;uniform highp float u_time;
uniform float u_dark,u_fill,u_tilt,u_camp,u_accent,u_critical,u_pendant,u_wetL,u_wetR,u_hoverSlice,u_wpOn;
uniform vec3 u_tiltTrig;uniform vec3 u_tint,u_ratios,u_wpBase,u_wpG0,u_wpG1,u_wpG2;
uniform sampler2D u_waveTex;uniform sampler2D u_scaleTex;
uniform vec4 u_drops[4],u_bubbles[8];uniform vec2 u_bubShape[8];
const highp float CX=48.0,R_OUT=19.2,R_IN=17.3,TOP_OUT=18.5,TOP_IN=20.5,LIP_Y=18.5,HEM_Y=175.,FLOOR_OUT=198.,FLOOR_IN=195.,RC_OUT = 14.5,RC_IN=12.5,H_BO=89.75,Y_MO=108.25,H_BI=87.25,Y_MI=107.75;
const vec3 ION_DEEP=vec3(.059,.090,.227),ION_SYS=vec3(.106,.286,.698),ION_CONV=vec3(.192,.525,1.),ION_TOOL=vec3(.361,.776,.988),ION_HAZE=vec3(.690,.875,1.);
const vec3 DAY_AIR = vec3(0.880, 0.920, 0.980);
const vec3 DAY_RIM_REF = vec3(0.118, 0.251, 0.686);
const vec3 DAY_ROYAL = vec3(0.114, 0.306, 0.847);
const vec3 DAY_COBALT=vec3(.145,.388,.922),DAY_CROWN=vec3(.055,.600,.885),DAY_MENISCUS=vec3(.016,.275,.635);
const vec3 DAY_SKY = vec3(0.008, 0.518, 0.780);
const vec3 DAY_VIOLET = vec3(0.486, 0.227, 0.929);
const vec3 DAY_AMBER_RED = vec3(0.918, 0.345, 0.047);
const vec3 CLD_CONV=vec3(.82,.49,.28),CAMP_IND=vec3(.165,.275,.725),CAMP_AST=vec3(.395,.545,.98),CRIT_D=vec3(.36,.145,.035),CRIT_S=vec3(.74,.33,.075),CRIT_C=vec3(.945,.6,.07),CRIT_T=vec3(.995,.835,.31);
void layerOver(inout vec3 col,inout float alpha,vec3 sC,float sA){float a=clamp(sA,0.,1.);if(a<=1e-4)return;float oA=a+alpha*(1.-a);col=(sC*a+col*alpha*(1.-a))/max(oA,1e-4);alpha=oA;}
highp float rBox(highp vec2 p,highp vec2 h,highp float r){highp vec2 d=abs(p)-(h-vec2(r));return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float wAt(int i){vec2 rg=texelFetch(u_waveTex,ivec2(i,0),0).rg;return(rg.r*65280.+rg.g*255.)*(32./65535.)-16.;}
float sampleWave(float u){float t=clamp((u+1.)*.5,0.,1.)*23.;int i=int(clamp(floor(t),0.,22.));float f=t-float(i),f2=f*f,p0=wAt(max(i-1,0)),p1=wAt(i),p2=wAt(i+1),p3=wAt(min(i+2,23));return .5*(2.*p1+(-p0+p2)*f+(2.*p0-5.*p1+4.*p2-p3)*f2+(-p0+3.*p1-3.*p2+p3)*f2*f);}
float fastAsin(float x){float a=abs(x),r=1.5707963-sqrt(max(0.,1.-a))*(1.5707288+a*(-.2121144+a*(.074261-.0187293*a)));return x<0.?-r:r;}
float hash12(highp vec2 p){highp vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vNoise(highp vec2 p){highp vec2 i=floor(p);vec2 f=fract(p),u=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1.,0.)),u.x),mix(hash12(i+vec2(0.,1.)),hash12(i+vec2(1.,1.)),u.x),u.y);}
float fbm3(highp vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*vNoise(p);p=p*2.04+vec2(11.3,7.9);a*=.5;}return v;}
highp float capHW(highp float y,highp float tY,highp float bY,highp float rS,highp float rc){if(y<tY||y>bY)return 0.;highp float cT=tY+rc;if(y<cT){highp float d=cT-y;return rS-rc+sqrt(max(0.,rc*rc-d*d));}highp float cB=bY-rc;if(y>cB){highp float d=y-cB;return rS-rc+sqrt(max(0.,rc*rc-d*d));}return rS;}
vec3 wpPrismRamp(float t){float c=clamp(t,0.,1.);return c<.5?mix(u_wpG0,u_wpG1,c*2.):mix(u_wpG1,u_wpG2,(c-.5)*2.);}
vec3 evalSpec(float hF){
float h=clamp(hF,0.,1.);
if(u_wpOn>.5){vec3 c=mix(mix(u_wpBase*.24,vec3(.024,.028,.044),.24),u_wpBase*.72,smoothstep(0.,.48,h));return mix(c,mix(u_wpBase,vec3(1.),.16),smoothstep(.42,1.,h));}
if(u_dark>.5){
vec3 cr=mix(mix(mix(CRIT_D,CRIT_S,smoothstep(0.,.36,h)),CRIT_C,smoothstep(.30,.76,h)),CRIT_T,smoothstep(.68,1.,h));
if(u_accent>2.5){vec3 s=mix(mix(mix(vec3(.11,.115,.128),vec3(.31,.32,.345),smoothstep(0.,.4,h)),vec3(.58,.595,.625),smoothstep(.34,.78,h)),vec3(.865,.875,.895),smoothstep(.7,1.,h));return mix(s,cr,u_critical);}
if(u_accent>1.5){vec3 s=mix(mix(mix(vec3(.215,.095,.025),vec3(.58,.27,.055),smoothstep(0.,.4,h)),vec3(.851,.467,.024),smoothstep(.34,.78,h)),vec3(.984,.749,.141),smoothstep(.7,1.,h));return mix(s,cr,u_critical);}
if(u_accent>.5){vec3 s=mix(mix(mix(vec3(.11,.055,.255),vec3(.31,.165,.72),smoothstep(0.,.4,h)),vec3(.545,.361,.965),smoothstep(.34,.78,h)),vec3(.768,.62,.992),smoothstep(.7,1.,h));return mix(s,cr,u_critical);}
vec3 s=mix(mix(mix(ION_DEEP,ION_SYS,smoothstep(0.,.38,h)),ION_CONV,smoothstep(.3,.78,h)),ION_TOOL,smoothstep(.68,1.,h));
return mix(mix(s,mix(CAMP_IND,CAMP_AST,smoothstep(.22,.96,h)),u_camp*.22),cr,u_critical);}
vec3 dc=mix(mix(mix(DAY_VIOLET*.86,DAY_VIOLET,smoothstep(0.,.34,h)),DAY_AMBER_RED,smoothstep(.28,.8,h)),vec3(.96,.56,.065),smoothstep(.76,1.,h));
if(u_accent>2.5)return mix(mix(mix(vec3(.153,.153,.165),vec3(.322,.322,.357),smoothstep(0.,.5,h)),vec3(.455,.455,.49),smoothstep(.45,1.,h)),dc,u_critical);
if(u_accent>1.5)return mix(mix(mix(vec3(.706,.325,.035),vec3(.851,.467,.024),smoothstep(0.,.5,h)),vec3(.961,.62,.043),smoothstep(.45,1.,h)),dc,u_critical);
if(u_accent>.5)return mix(mix(mix(vec3(.357,.129,.714),vec3(.486,.227,.929),smoothstep(0.,.5,h)),vec3(.659,.333,.969),smoothstep(.45,1.,h)),dc,u_critical);
vec3 ds=mix(mix(mix(DAY_ROYAL,DAY_COBALT,smoothstep(0.,.48,h)),DAY_SKY,smoothstep(.42,.88,h)),DAY_CROWN,smoothstep(.82,1.,h));
ds=mix(ds,mix(DAY_VIOLET,CLD_CONV,.32*h),u_camp*.2);
ds=mix(ds,mix(DAY_ROYAL,DAY_VIOLET,smoothstep(.1,.78,h)),smoothstep(.68,.85,u_fill)*.68);
return mix(ds,dc,u_critical);}
void drawDrop(inout vec3 col,inout float alpha,highp vec2 px,highp vec2 c,float r,vec3 dC,float dM){
vec2 p=px-c;float rL=r*2.2+2.;if(dot(p,p)>rL*rL)return;
float rn=length(vec2(p.x*1.15,(p.y+.35*r)*.68))/max(.7,r),hl=exp(-rn*rn*2.4),cD=length(vec2(p.x*1.05,p.y*.92))/max(.6,r),co=1.-smoothstep(.35,.88,cD);
vec3 bT=u_wpOn>.5?mix(dC,vec3(.96,.98,1.),.32):(dM>.5?mix(dC,ION_HAZE,.45):mix(DAY_ROYAL,DAY_SKY,.55));
layerOver(col,alpha,bT,hl*mix(.68,.62,max(dM,u_wpOn)));
if(dM<=.5&&u_wpOn<.5)layerOver(col,alpha,DAY_MENISCUS,(1.-smoothstep(.62,1.02,cD))*smoothstep(.32,.68,cD)*.82);
layerOver(col,alpha,mix(vec3(.96,.99,1.),dC,.28),co*.92);}
void main(){
highp vec2 sUv=vec2(v_uv.x,1.-v_uv.y),px=vec2(v_uv.x*96.,sUv.y*220.);highp float dx=px.x-CX;
highp float dOut=-rBox(vec2(dx,px.y-Y_MO),vec2(R_OUT,H_BO),RC_OUT);
if(dOut<=-.8){outColor=texture(u_scaleTex,sUv);return;}
highp float dIn=-rBox(vec2(dx,px.y-Y_MI),vec2(R_IN,H_BI),RC_IN);
highp float rOY=capHW(px.y,TOP_OUT,FLOOR_OUT,R_OUT,RC_OUT),rIY=capHW(px.y,TOP_IN,FLOOR_IN,R_IN,RC_IN);
bool inB=dIn>-.6;float wpOn=step(.5,u_wpOn),wpCrit=wpOn*step(.5,u_critical),cw=.5+.5*sin(u_time*4.4),cB=wpCrit*(.45+.55*cw*cw),eDk=max(u_dark,wpOn);
vec3 col=vec3(0.);float alpha=0.;
highp float tCh=LIP_Y+8.,bCh=HEM_Y+14.,bSY=bCh-u_fill*(bCh-tCh);
float uIn=rIY>.5?clamp(dx/rIY,-1.,1.):clamp(dx/R_IN,-1.,1.),au=abs(uIn),slT=u_tiltTrig.z*dx,wD=sampleWave(uIn);
highp float sCY=bSY+slT+wD-1.55*(au*au*au);
float pA=rIY>0.?(.205*rIY*sqrt(max(0.,1.-uIn*uIn))):0.;highp float sBY=sCY-pA,sFY=sCY+pA;
float sumR=max(1e-3,u_ratios.x+u_ratios.y+u_ratios.z),colH=max(12.,FLOOR_IN-bSY),hF=clamp((FLOOR_IN-(px.y-slT*.72-wD*.45))/colH,0.,1.);
vec3 iBase=evalSpec(hF),sTint=evalSpec(.96),wpMen=wpPrismRamp(clamp((uIn+1.)*.5,0.,1.));
float bAA=smoothstep(-.55,.45,dOut),uOut=clamp(dx/max(1.,rOY),-1.,1.),aO=abs(uOut),aO2=aO*aO,aOS=sqrt(aO);
vec3 aCol=wpOn>.5?mix(vec3(.036,.044,.066),u_wpBase*.26,.44):(u_dark>.5?vec3(.045,.068,.125):DAY_AIR);
layerOver(col,alpha,aCol,(eDk>.5?.11*(.3+.7*aO2*aO*aOS):mix(.26,.42,aO2*aOS))*bAA);
if(eDk<=.5){float rM=clamp(max(smoothstep(3.4,.8,dOut)*.85,smoothstep(.66,.98,aO)*.92)+(smoothstep(TOP_OUT+6.5,TOP_OUT+1.2,px.y)+smoothstep(FLOOR_OUT-7.5,FLOOR_OUT-1.2,px.y))*.42,0.,1.);layerOver(col,alpha,DAY_RIM_REF,rM*bAA*.28);}
if(px.y<TOP_OUT+RC_OUT){float dDy=(px.y-(TOP_OUT+2.8))/2.2,dDx=(dx+5.)/10.5;vec3 dC=wpOn>.5?mix(u_wpG0,vec3(1.),.56):(u_dark>.5?mix(ION_HAZE,vec3(1.),.5):mix(DAY_COBALT,DAY_SKY,.45));layerOver(col,alpha,dC,exp(-dDy*dDy-dDx*dDx)*bAA*mix(.26,.32,eDk));}
if(inB&&px.y>=sBY-.6){
float bM=smoothstep(-.45,.55,dIn)*smoothstep(-.5,.5,px.y-sBY),dep=max(0.,px.y-sCY),nz=sqrt(max(0.,1.-uIn*uIn));
float fld=smoothstep(.18,.84,fbm3(vec2(dx/25.,(px.y+u_time*(10.5+5.5*wpCrit))/38.)+vec2(sin(u_time*.38)*.22,0.)))*(.42+.58*nz);
vec3 iB;
if(wpOn>.5){
iB=mix(mix(u_wpBase*.24,vec3(.024,.026,.042),.28),iBase,.38+.6*nz)*(.76+.24*nz)*(.88+.18*fld);
iB+=mix(u_wpG0,wpMen,.5)*exp(-dep/6.8)*(.38+.62*nz)*(.32+.28*cB);
float sR=smoothstep(2.4,.35,dIn)*smoothstep(-.2,.5,dIn);
iB=mix(iB,mix(mix(u_wpBase,wpMen,.45+.4*cB),vec3(1.),.18+.36*cB),sR*(.3+.32*cB));
float bx=dx/11.,by=(px.y-(FLOOR_IN-3.))/3.6;iB+=mix(u_wpBase,u_wpG0,.22+.45*cB)*exp(-bx*bx-by*by)*(.22+.12*cB);
if(wpCrit>.01){
highp float dCd=(dx*.88+(px.y-sCY)*.88-u_time*9.)*.58;float sw=fract(dCd);
float dB=smoothstep(.06,.14,sw)*(1.-smoothstep(.46,.54,sw))*smoothstep(1.2,4.,dep)*smoothstep(.5,2.4,dIn)*(.48+.52*nz);
iB=mix(iB,mix(vec3(.024,.028,.046),u_wpBase*.14,.35),dB*.46*wpCrit);
float eH=(1.-smoothstep(0.,.075,abs(sw-.1)))*smoothstep(2.,5.,dep)*nz;
iB+=mix(u_wpG0,u_wpG1,.5+.5*uIn)*eH*(.16+.18*cB)*wpCrit;}
}else if(u_dark>.5){
iB=mix(mix(ION_DEEP*.84,CRIT_D,u_critical),iBase,.28+.66*nz)*(.72+.26*nz)*(.88+.18*fld)+sTint*exp(-dep/7.5)*(.35+.65*nz)*.15;
iB=mix(iB,mix(sTint,ION_HAZE,.3),smoothstep(2.4,.35,dIn)*smoothstep(-.2,.5,dIn)*.38);
float bx=dx/11.,by=(px.y-(FLOOR_IN-3.))/3.6;iB+=mix(ION_CONV,CRIT_C,u_critical)*exp(-bx*bx-by*by)*.16;
}else{
iB=mix(mix(DAY_ROYAL*.72,DAY_VIOLET*.68,u_critical),iBase,.32+.68*nz)*(.88+.16*nz)*(.92+.14*fld);
iB=mix(iB,mix(sTint,vec3(.75,.92,1.),.36),exp(-dep/8.5)*(.4+.6*nz)*.28);
iB=mix(iB,mix(DAY_RIM_REF,DAY_MENISCUS,.45),smoothstep(2.6,.35,dIn)*smoothstep(-.2,.5,dIn)*.42);
float bx=dx/11.5,by=(px.y-(FLOOR_IN-3.2))/3.8;iB+=mix(DAY_COBALT,DAY_AMBER_RED,u_critical)*exp(-bx*bx-by*by)*.18;}
layerOver(col,alpha,clamp(iB,0.,1.),bM*mix(.93,.91,eDk));
if(dep>1.8){
highp vec2 sUv2=vec2(fastAsin(clamp(uIn,-.96,.96))*R_IN/6.,(px.y-slT*.85-wD*.75+u_time*(6.2+4.5*wpCrit))/6.);
float rnd=hash12(floor(sUv2)+vec2(3.7,9.1)),dR=mix(.09,.2,smoothstep(.18,.95,rnd));
vec2 sOff=fract(sUv2)-.5-vec2((rnd-.5)*.28,sin(rnd*6.283+u_time*1.2)*.12);
float sV=(1.-smoothstep(dR-.07,dR+.03,length(sOff)))*step(.36,rnd)*(.32+.68*exp(-dep/54.))*(.65+.35*sin(u_time*(2.1+1.5*wpCrit)+rnd*12.566))*nz*smoothstep(.6,2.5,dIn)*bM;
vec3 sC=wpOn>.5?mix(wpPrismRamp(rnd),vec3(.98,.99,1.),.3+.18*cB):mix(mix(u_dark>.5?mix(ION_TOOL,ION_HAZE,.62):vec3(.92,.98,1.),vec3(.68,.75,1.),u_camp*.42),CRIT_T,u_critical);
layerOver(col,alpha,min(sC*1.22,1.),sV*mix(.62,.7,eDk));}
if(px.y>=sCY+1.){
float ca=u_tiltTrig.x,sa=u_tiltTrig.y;
for(int i=0;i<8;i++){vec4 b=u_bubbles[i];if(b.w<=0.)continue;float bR=b.z,bL=bR*2.2+1.4;vec2 bp0=px-vec2(CX+b.x,b.y);if(dot(bp0,bp0)>bL*bL)continue;
float asp=max(.65,u_bubShape[i].x);vec2 bpr=vec2(ca*bp0.x+sa*bp0.y,-sa*bp0.x+ca*bp0.y);float bd=length(vec2(bpr.x/asp,bpr.y*asp))/max(.6,bR);
vec3 bhC=wpOn>.5?mix(mix(u_wpG0,u_wpG1,fract(float(i)*.37+.15)),vec3(1.),.24):mix(sTint,ION_HAZE,.45);
layerOver(col,alpha,bhC,exp(-bd*bd*1.55)*b.w*bM*(wpOn>.5?.48+.18*cB:.4));
if(eDk<=.5)layerOver(col,alpha,mix(DAY_MENISCUS,DAY_VIOLET,u_critical),(1.-smoothstep(.72,1.08,bd))*smoothstep(.42,.76,bd)*b.w*bM*.85);
layerOver(col,alpha,vec3(.95,.99,1.),(1.-smoothstep(.22,.76,bd))*b.w*bM*.88);}}}
if(inB){
float bM=smoothstep(-.35,.55,dIn),dF=abs(px.y-sFY);bool inD=px.y>=sBY-.5&&px.y<=sFY+.5;
float wS=0.,wC=0.;if(inD||(eDk>.5&&dF<5.)){float wR=sampleWave(min(1.,uIn+.06)),wL=sampleWave(max(-1.,uIn-.06));wS=abs(wR-wL);wC=abs(wL+wR-2.*wD);}
if(inD){
float dV=clamp((px.y-sBY)/max(.8,sFY-sBY),0.,1.),ex=smoothstep(.08,.4,wS+wC*.5+abs(u_tilt)*.6);
vec3 dC=wpOn>.5?mix(mix(u_wpBase*.62,wpMen,.65),mix(wpMen,vec3(.96,.98,1.),.38+.18*cB),.3+.7*dV):(u_dark>.5?mix(sTint*.78,mix(sTint,ION_HAZE,.42),.32+.68*dV):mix(mix(DAY_ROYAL,DAY_SKY,.58),mix(DAY_SKY,vec3(.76,.93,1.),.52),.28+.72*dV));
layerOver(col,alpha,mix(dC,vec3(.9,.96,1.),ex*.28),smoothstep(-.45,.45,px.y-sBY)*smoothstep(-.45,.45,sFY-px.y)*bM*mix(.68,.56,eDk));}
layerOver(col,alpha,wpOn>.5?mix(wpMen,vec3(1.),.44):(u_dark>.5?mix(sTint,ION_HAZE,.55):mix(DAY_MENISCUS,DAY_SKY,.45)),(1.-smoothstep(.18,.82,abs(px.y-sBY)))*bM*mix(.64,.52,eDk));
layerOver(col,alpha,wpOn>.5?mix(u_wpBase*.22,vec3(.02,.03,.05),.45):(u_dark>.5?ION_DEEP:DAY_ROYAL*.58),(1.-smoothstep(.2,.92,abs(px.y-(sFY+1.2))))*bM*step(px.y,FLOOR_IN-.5)*mix(.52,.46,eDk));
float dfS=dF/2.1,lH=exp(-dfS*dfS)*bM,lB=(1.-smoothstep(.32,.95,dF))*bM;
if(wpOn>.5){vec3 wB=mix(mix(u_wpG0,u_wpG1,clamp((uIn+1.)*.5,0.,1.)),vec3(1.,.99,.97),.22+.42*cB);layerOver(col,alpha,wB,lH*(.44+.28*cB));layerOver(col,alpha,mix(wB,vec3(.99,.99,1.),.42+.22*cB),lB*.95);}
else if(u_dark>.5){vec3 bB=mix(mix(ION_TOOL,ION_HAZE,.68),vec3(.74,.82,1.),u_camp*.24),pB=mix(ION_CONV,mix(CAMP_AST,ION_TOOL,.5+.5*uIn),clamp((uIn+1.)*.5,0.,1.));vec3 lC=u_critical>.5?mix(CRIT_T,vec3(1.,.97,.86),.48):mix(bB,pB,smoothstep(.05,.32,wS+abs(u_tilt)*.7)*.58);layerOver(col,alpha,lC,lH*.36);layerOver(col,alpha,mix(lC,vec3(.97,.99,1.),.44),lB*.92);}
else{vec3 dB=u_critical>.5?mix(vec3(.76,.25,.04),DAY_AMBER_RED,.5):DAY_MENISCUS;layerOver(col,alpha,dB,lH*.38);layerOver(col,alpha,dB,lB*.95);layerOver(col,alpha,vec3(.94,.99,1.),(1.-smoothstep(.15,.58,abs(px.y-(sFY-.55))))*bM*(1.-.45*au)*.72);}}
if(inB&&px.y<sCY){vec3 wC=wpOn>.5?mix(u_wpG0,u_wpG1,.5):(u_dark>.5?mix(sTint,ION_HAZE,.48):mix(DAY_COBALT,DAY_SKY,.5));float wM=smoothstep(2.,.3,dIn)*smoothstep(-.2,.3,dIn);
if(dx<0.&&u_wetL>.01&&px.y>sCY-u_wetL*54.)layerOver(col,alpha,wC,wM*(1.-clamp((sCY-px.y)/(u_wetL*54.),0.,1.))*.56);
if(dx>0.&&u_wetR>.01&&px.y>sCY-u_wetR*54.)layerOver(col,alpha,wC,wM*(1.-clamp((sCY-px.y)/(u_wetR*54.),0.,1.))*.56);}
for(int i=0;i<4;i++){vec4 dr=u_drops[i];if(dr.w>0.)drawDrop(col,alpha,px,vec2(CX+dr.x,dr.y),dr.z,wpOn>.5?mix(u_wpG0,u_wpG1,.45):sTint,eDk);}
if(px.y>TOP_OUT+9.&&px.y<FLOOR_OUT-9.){bool sub=px.y>=sCY;float fT=(1.-smoothstep(.18,.85,abs(px.x-(CX-R_OUT*.72+(sub?1.:0.)))))*smoothstep(TOP_OUT+9.,TOP_OUT+22.,px.y)*(1.-smoothstep(FLOOR_OUT-22.,FLOOR_OUT-9.,px.y))*smoothstep(.8,1.8,dOut);
vec3 tC=wpOn>.5?mix(vec3(.9,.94,1.),u_wpG0,.38):(u_dark>.5?vec3(.78,.89,1.):(sub?vec3(.95,.99,1.):mix(DAY_RIM_REF,DAY_COBALT,.42)));layerOver(col,alpha,tC,fT*(eDk>.5?.32+.14*cB:(sub?.56:.34)));}
if(u_hoverSlice>-.5){float mF=u_hoverSlice<.5?(u_ratios.x*.5)/sumR:(u_hoverSlice<1.5?(u_ratios.x+u_ratios.y*.5)/sumR:(u_ratios.x+u_ratios.y+u_ratios.z*.5)/sumR);
layerOver(col,alpha,wpOn>.5?mix(u_wpG0,vec3(1.),.48):(u_dark>.5?ION_HAZE:vec3(1.)),(1.-smoothstep(.25,1.15,abs(px.y-(FLOOR_IN-colH*mF+.14*max(0.,rOY-abs(dx))))))*bAA*.84);}
float rM=smoothstep(1.65,.95,dOut)*smoothstep(-.35,.35,dOut),pG=.5+.5*sin(px.y*.032-u_time*.4+dx*.04);vec3 rC;
if(wpOn>.5){vec3 wRS=wpPrismRamp(pG);rC=mix(mix(vec3(.86,.91,.98),mix(u_wpBase,wRS,.45),.56),mix(u_wpBase*.46,vec3(.18,.22,.3),.48),smoothstep(-.6,.7,uOut));rC=mix(rC,mix(wRS,vec3(1.),.5),cB*.64);}
else{vec3 dRL=mix(vec3(.72,.85,.98),mix(vec3(.22,.48,.92),vec3(.48,.56,.92),pG),.3);rC=u_dark>.5?mix(dRL,vec3(.2,.3,.46),smoothstep(-.6,.7,uOut)):mix(DAY_RIM_REF,vec3(.118,.161,.231),.52+.25*smoothstep(-.6,.7,uOut));}
layerOver(col,alpha,rC,rM*(mix(.82,.84,eDk)+.14*cB));
if(wpOn<.5){if(u_accent>2.5&&u_critical<.5){float l=dot(col,vec3(.299,.587,.114));col=mix(col,vec3(l*.99,l,l*1.01),.94);}else if(u_accent>.5&&u_dark<=.5&&u_critical<.5){float l=dot(col,vec3(.299,.587,.114));col=mix(col,clamp(u_accent>1.5?vec3(l*1.24,l*.88,l*.52):vec3(l*.96,l*.78,l*1.28),0.,1.),.24*(1.-step(sBY,px.y)));}}
float dith=(hash12(gl_FragCoord.xy+fract(u_time*7.)*31.)+hash12(gl_FragCoord.xy+vec2(17.31,41.7))-1.)/255.;
vec3 vC=clamp(col+vec3(dith),0.,1.);float vA=clamp(alpha+dith*step(.01,alpha),0.,1.);vec4 sc=texture(u_scaleTex,sUv);
outColor=clamp(vec4(sc.rgb+vC*vA*(1.-sc.a),sc.a+vA*(1.-sc.a)),0.,1.);}`;

  function compileProgram(gl, vSrc, fSrc) {
    const compile = (type, src) => {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh) || 'shader error'; gl.deleteShader(sh); throw new Error(log); }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vSrc), fs = compile(gl.FRAGMENT_SHADER, fSrc), prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link error');
    return prog;
  }

  function trCap(ctx, cx, rSide, topY, botY, rTop, rBot) {
    const rt = cl(rTop, 0, rSide), rb = cl(rBot, 0, rSide), lX = cx - rSide, rX = cx + rSide;
    ctx.beginPath(); ctx.moveTo(lX + rt, topY); ctx.lineTo(rX - rt, topY);
    ctx.arcTo(rX, topY, rX, topY + rt, rt); ctx.lineTo(rX, botY - rb);
    ctx.arcTo(rX, botY, rX - rb, botY, rb); ctx.lineTo(lX + rb, botY);
    ctx.arcTo(lX, botY, lX, botY - rb, rb); ctx.lineTo(lX, topY + rt);
    ctx.arcTo(lX, topY, lX + rt, topY, rt); ctx.closePath();
  }

  function trCol(ctx, cx, rSide, topLeftY, topRightY, floorY, rCorner) {
    const rc = cl(rCorner, 0, rSide), lX = cx - rSide, rX = cx + rSide;
    ctx.beginPath(); ctx.moveTo(lX, topLeftY); ctx.lineTo(lX, mx(topLeftY, floorY - rc));
    ctx.arcTo(lX, floorY, lX + rc, floorY, rc); ctx.lineTo(rX - rc, floorY);
    ctx.arcTo(rX, floorY, rX, mx(topRightY, floorY - rc), rc); ctx.lineTo(rX, topRightY); ctx.closePath();
  }

  function formatTickTokens(v) {
    if (v >= 1e6) { const m = v / 1e6; return `${Number.isInteger(m) ? m : m.toFixed(1).replace(/\.0$/, '')}M`; }
    if (v >= 1e3) { const k = R(v / 100) / 10; return `${Number.isInteger(k) ? k : k.toFixed(1)}k`; }
    return String(R(v));
  }

  function mountPhysicalWaterVial(canvas, options = {}) {
    const cssW = 96, cssH = 220, reduceMotion = B(options.reduceMotion);
    let ctx2d = null, manualFill = clampFillVal(options.fill ?? 0.46), useManualFill = false;
    let manualDark = options.isDark !== undefined ? B(options.isDark) : true;
    let manualStreaming = options.streaming !== undefined ? B(options.streaming) : false;

    const getSkin = () => (G && G.__agPrismCapsuleSkin) || (typeof window !== 'undefined' && window.__agPrismCapsuleSkin) || cjsSkin;
    const getDoc = () => options.doc || canvas?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const getWin = () => options.win || getDoc()?.defaultView || (typeof window !== 'undefined' ? window : null);
    const readWpState = () => { const sk = getSkin(); return sk?.readWpVialState ? sk.readWpVialState(getDoc(), getWin()) : WP_OFF; };

    const phys = createWaterVialPhysics({ fill: manualFill, streaming: manualStreaming });
    const userGetState = typeof options.getState === 'function' ? options.getState : null;
    const readExternalState = () =>
      userGetState ? userGetState() : { isDark: manualDark, camp: 'gemini', critical: manualFill >= 0.85, fill: manualFill, maxTokens: Number(options.maxTokens) > 0 ? Number(options.maxTokens) : 512000, hoveredSlice: -1, streaming: manualStreaming };

    let lastExtFill = clampFillVal(readExternalState().fill ?? manualFill), lastDom = null, lastDomAt = -1, lastRaw = null;
    const RK = 'isDark fill critical hoveredSlice accentTone palette motion'.split(' ');
    const resSt = (forceDom) => {
      const raw = readExternalState() || {}, extFill = clampFillVal(raw.fill ?? manualFill);
      if (ab(extFill - lastExtFill) > 1e-6) { lastExtFill = extFill; useManualFill = false; }
      const effFill = useManualFill ? manualFill : extFill, now = nowMs();
      let d = !forceDom && lastDom && now >= lastDomAt && now - lastDomAt < 12 && (!userGetState || (lastRaw && RK.every((k) => raw[k] === lastRaw[k]))) ? lastDom : null;
      if (!d) {
        const docEl = getDoc()?.documentElement || null, mMode = raw.motion || gA(docEl, CS + 'motion') || gA(canvas?.getRootNode?.()?.host, 'data-pv-motion') || '';
        const rm = reduceMotion || mMode === 'off' || B(docEl && gA(docEl, CS + 'ignore-rm') !== '1' && getWin()?.matchMedia?.('(prefers-reduced-motion:reduce)')?.matches);
        d = lastDom = { rm: B(rm), subtle: mMode === 'subtle', tone: gA(docEl, CS + 'accent') || 'follow', pal: gA(docEl, CS + 'palette') || 'obsidian', wp: readWpState() };
        lastDomAt = now; lastRaw = raw;
      }
      const rt = raw.accentTone || d.tone, rp = raw.palette || d.pal;
      return {
        isDark: raw.isDark !== undefined ? B(raw.isDark) : manualDark, lightPreset: raw.lightPreset || 'crystal',
        accentTone: rt === 'iris' || rt === 'amber' || rt === 'mono' || rt === 'cobalt' ? rt : rp === 'warm' ? 'amber' : 'cobalt',
        camp: raw.camp === 'claude' ? 'claude' : 'gemini', critical: raw.critical !== undefined ? B(raw.critical) : effFill >= 0.85, fill: effFill,
        maxTokens: Number(raw.maxTokens) > 0 ? Number(raw.maxTokens) : 512000, hoveredSlice: typeof raw.hoveredSlice === 'number' ? raw.hoveredSlice : -1,
        streaming: raw.streaming !== undefined ? B(raw.streaming) : manualStreaming, rm: d.rm, subtle: d.subtle,
        ratios: Array.isArray(raw.ratios) ? raw.ratios : [0.08, 0.27, 0.12], wp: d.wp,
      };
    };

    let glState = null, glContextLost = false, lastScaleSig = '', lastWpGradSig = '';
    let scaleCanvas = null, scaleCtx = null, fbCanvas = null, ptrToggle = null;
    let cr = null, crDirty = true, ro = null;
    const glCanvas = canvas;
    const readVialPerf = () => {
      const rw = typeof globalThis !== 'undefined' && globalThis.__agPrismRippleWorker;
      if (rw && typeof rw.getPerfMode === 'function') return rw.getPerfMode();
      const h = getDoc()?.documentElement;
      const v = String((h && ((h.dataset && h.dataset.agCsPerfMode) || gA(h, CS + 'perf-mode'))) || '').trim().toLowerCase();
      return v === 'performance' || v === 'quality' || v === 'balanced' ? v : 'balanced';
    };
    const glOpts = () => ({ alpha: true, antialias: readVialPerf() === 'quality', premultipliedAlpha: true, preserveDrawingBuffer: false });

    const makeTex = (gl, unit, filter) => {
      if (typeof gl.createTexture !== 'function') return null;
      const tex = gl.createTexture(), T2D = gl.TEXTURE_2D || 0x0de1;
      gl.activeTexture?.((gl.TEXTURE0 || 0x84c0) + unit); gl.bindTexture?.(T2D, tex);
      gl.texParameteri?.(T2D, gl.TEXTURE_MIN_FILTER || 0x2801, filter);
      gl.texParameteri?.(T2D, gl.TEXTURE_MAG_FILTER || 0x2800, filter);
      gl.texParameteri?.(T2D, gl.TEXTURE_WRAP_S || 0x2802, gl.CLAMP_TO_EDGE || 0x812f);
      gl.texParameteri?.(T2D, gl.TEXTURE_WRAP_T || 0x2803, gl.CLAMP_TO_EDGE || 0x812f);
      return tex;
    };

    const buildGlState = (gl) => {
      const prog = compileProgram(gl, VERT_SRC, FRAG_SRC), buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const locPos = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(locPos); gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0); gl.useProgram(prog);
      const waveTex = makeTex(gl, 0, gl.NEAREST || 0x2600), scaleTex = makeTex(gl, 1, gl.LINEAR || 0x2601);
      const T2D = gl.TEXTURE_2D || 0x0de1, RGBA = gl.RGBA || 0x1908, UB = gl.UNSIGNED_BYTE || 0x1401;
      if (waveTex && typeof gl.texImage2D === 'function') {
        gl.activeTexture?.(gl.TEXTURE0 || 0x84c0); gl.bindTexture?.(T2D, waveTex);
        gl.texImage2D(T2D, 0, RGBA, WAVE_NODES, 1, 0, RGBA, UB, new Uint8Array(WAVE_NODES * 4));
      }
      if (scaleTex && typeof gl.texImage2D === 'function') {
        gl.activeTexture?.((gl.TEXTURE0 || 0x84c0) + 1); gl.bindTexture?.(T2D, scaleTex);
        gl.texImage2D(T2D, 0, RGBA, 1, 1, 0, RGBA, UB, new Uint8Array(4));
      }
      const ul = (n) => gl.getUniformLocation(prog, n), uWT = ul('u_waveTex'), uST = ul('u_scaleTex');
      if (uWT != null && typeof gl.uniform1i === 'function') gl.uniform1i(uWT, 0);
      if (uST != null && typeof gl.uniform1i === 'function') gl.uniform1i(uST, 1);
      const u = {};
      for (const k of 'res,time,dark,fill,tilt,tiltTrig,tint,camp,accent,critical,pendant,wetL,wetR,hoverSlice,drops[0],bubbles[0],bubShape[0],ratios,wpOn,wpBase,wpG0,wpG1,wpG2'.split(',')) u[k.replace('[0]', '')] = ul('u_' + k);
      return { gl, prog, buf, waveTex, scaleTex, u };
    };

    const swapCanvasFor2D = () => {
      const docRef = getDoc(), par = canvas?.parentNode;
      if (!docRef?.createElement || !par?.replaceChild) return null;
      try {
        const cv = docRef.createElement('canvas'), c2 = cv?.getContext?.('2d');
        if (!c2) return null;
        cv.width = canvas.width || 0; cv.height = canvas.height || 0;
        if (typeof canvas.className === 'string') cv.className = canvas.className;
        if (canvas.style && cv.style && typeof canvas.style.cssText === 'string') cv.style.cssText = canvas.style.cssText;
        ptrToggle?.(canvas, false); ro?.unobserve?.(canvas); par.replaceChild(cv, canvas);
        fbCanvas = canvas = cv; cr = null; crDirty = true; ptrToggle?.(canvas, true); ro?.observe?.(canvas);
        return c2;
      } catch { return null; }
    };
    const restoreGlCanvas = () => {
      if (!fbCanvas || !glCanvas) return;
      try { ptrToggle?.(fbCanvas, false); ro?.unobserve?.(fbCanvas); fbCanvas.parentNode?.replaceChild?.(glCanvas, fbCanvas); fbCanvas.width = fbCanvas.height = 0; } catch {}
      fbCanvas = ctx2d = null; canvas = glCanvas; cr = null; crDirty = true; ptrToggle?.(canvas, true); ro?.observe?.(canvas);
    };
    const ensure2dFallback = () => {
      if (!ctx2d && canvas?.getContext) {
        try { ctx2d = canvas.getContext('2d'); } catch { ctx2d = null; }
        if (!ctx2d && glContextLost) ctx2d = swapCanvasFor2D();
      }
      return ctx2d;
    };

    const onWake = () => { if (typeof options.onWake === 'function') try { options.onWake(); } catch {} };
    const onGlLost = (ev) => {
      ev?.preventDefault?.(); glContextLost = true; glState = null; dR = true; lastScaleSig = '';
      ensure2dFallback(); onWake();
    };
    const onGlRestored = () => {
      if (!glCanvas) return;
      try {
        const gl = glCanvas.getContext('webgl2', glOpts());
        if (gl) { restoreGlCanvas(); glState = buildGlState(gl); glContextLost = false; dR = true; lastScaleSig = ''; onWake(); }
      } catch { glState = null; }
    };

    if (canvas && typeof canvas.getContext === 'function') {
      try {
        const gl = canvas.getContext('webgl2', glOpts());
        if (gl) {
          glState = buildGlState(gl);
          canvas.addEventListener?.('webglcontextlost', onGlLost);
          canvas.addEventListener?.('webglcontextrestored', onGlRestored);
          const docRef = getDoc();
          if (docRef?.createElement) { scaleCanvas = docRef.createElement('canvas'); scaleCtx = scaleCanvas?.getContext?.('2d') || null; }
        }
      } catch (err) {
        if (typeof console !== 'undefined') console.warn('[vial-core] WebGL2 unavailable, falling back to 2D:', err && err.message);
        glState = null;
      }
      if (!glState) ensure2dFallback();
    }

    const getRendererMode = () => (glState && !glContextLost ? 'webgl2' : '2d');
    let lPt = null, eT = 0, sCk = 0, dR = false, rSig = '', lastWpOn = false, lastWpCrit = false;
    const TINT_HORIZON = new Float32Array([0.192, 0.525, 1.0]), TINT_ASTRAL = new Float32Array([0.325, 0.515, 0.98]), TINT_CRITICAL = new Float32Array([0.96, 0.62, 0.07]);
    const dropArr = new Float32Array(16), bubArr = new Float32Array(32), bubShapeArr = new Float32Array(16), waveTexBuf = new Uint8Array(WAVE_NODES * 4), snapBuf = {}, gradCache = new Map();

    const buildVisualSig = (st) =>
      `${st.isDark ? 1 : 0}|${st.lightPreset}|${st.camp}|${st.critical ? 1 : 0}|${st.hoveredSlice}|${st.maxTokens}|${st.fill.toFixed(4)}|${st.accentTone}|${st.rm ? 1 : 0}${st.subtle ? 1 : 0}|${st.wp.sig}`;
    const notifyWake = () => { dR = true; lastDom = null; onWake(); };

    const wpWin = getWin();
    const onWpVars = () => { getSkin()?.invalidateWpCache?.(getDoc()); gradCache.clear(); lastScaleSig = ''; notifyWake(); };
    wpWin?.addEventListener?.('ag-prism-wp-vars-updated', onWpVars);

    const markRectDirty = () => { crDirty = true; };
    const readRect = () => {
      if (!cr || crDirty) {
        const r = canvas?.getBoundingClientRect?.();
        if (r?.width > 0 && r?.height > 0) { cr = r; crDirty = false; }
        else return r || null;
      }
      return cr;
    };
    const RoCtor = wpWin?.ResizeObserver || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
    if (RoCtor && canvas) { try { ro = new RoCtor(markRectDirty); ro.observe?.(canvas); } catch { ro = null; } }
    wpWin?.addEventListener?.('resize', markRectDirty, { passive: true });
    wpWin?.addEventListener?.('scroll', markRectDirty, { capture: true, passive: true });
    const onPointerMove = (evt) => {
      const r = readRect(); if (!r?.width || !r.height) return;
      const rx = evt.clientX - r.left, ry = evt.clientY - r.top;
      if (lPt) {
        phys.injectFingerPoke((rx - TUBE_X) / TUBE_IN_R, (ry - (LIP_Y + 8)) / (HEM_Y - LIP_Y + 6), cl(evt.clientX - lPt.cx, -24, 24), cl(evt.clientY - lPt.cy, -24, 24));
        notifyWake();
      }
      lPt = { x: rx, y: ry, cx: evt.clientX, cy: evt.clientY };
    };
    const onPointerDown = (evt) => {
      const r = readRect(); if (!r?.width || !r.height) return;
      const rx = evt.clientX - r.left, ry = evt.clientY - r.top, nx = (rx - TUBE_X) / TUBE_IN_R;
      phys.injectFingerPoke(nx, (ry - (LIP_Y + 8)) / (HEM_Y - LIP_Y + 6), (R0() - 0.5) * 8, -4);
      phys.injectSlosh(nx >= 0 ? 1.25 : -1.25); notifyWake();
    };
    const onPointerLeave = () => { lPt = null; crDirty = true; };
    ptrToggle = (el, on) => {
      const m = on ? 'addEventListener' : 'removeEventListener';
      if (!el || typeof el[m] !== 'function') return;
      el[m]('pointermove', onPointerMove); el[m]('pointerdown', onPointerDown); el[m]('pointerleave', onPointerLeave);
    };
    ptrToggle(canvas, true);

    const T_IDX = { mono: 0, amber: 1, iris: 2, cobalt: 3 };
    const tIx = (t) => T_IDX[t] ?? 3;
    const addG = (g, s) => { for (let i = 0; i < s.length; i += 2) g.addColorStop(s[i], s[i + 1]); return g; };
    const rgT = (s, a) => `rgba(${s}, ${a})`;
    const D_TICK_HEX = [['#71717A', '#A1A1AA', '#E4E4E7'], ['#B45309', '#D97706', '#FBBF24'], ['#6D28D9', '#8B5CF6', '#C4B5FD'], ['#2A6EE8', '#3186FF', '#5CC6FC']];
    const L_TICK_HEX = [['#3F3F46', '#52525B', '#71717A'], ['#92400E', '#B45309', '#D97706'], ['#5B21B6', '#7C3AED', '#9333EA'], ['#1D4ED8', '#2563EB', '#0284C7']];
    const L_RIM = ['82, 82, 91', '146, 64, 14', '91, 33, 182', '30, 64, 175'];
    const L_MID = ['63, 63, 70', '180, 83, 9', '109, 40, 217', '29, 78, 216'];
    const L_TOP = ['82, 82, 91', '217, 119, 6', '124, 58, 237', '2, 132, 199'];
    const D_TOP = ['212, 212, 216', '251, 191, 36', '196, 181, 253', '92, 198, 252'];
    const D_BLD = ['244, 244, 245', '253, 224, 71', '221, 214, 254', '176, 224, 255'];

    const dSc = (ctx, st, curFill) => {
      const wp = st.wp, dk = wp.on ? true : B(st.isDark), maxTok = Number(st.maxTokens) > 0 ? Number(st.maxTokens) : 512000;
      const tickX = TUBE_X + TUBE_OUT_R + 1.8, topCh = LIP_Y + 8, botCh = HEM_Y + 14, hCh = botCh - topCh, ti = tIx(st.accentTone);
      ctx.save(); ctx.font = '500 9px Inter, system-ui, "Segoe UI", sans-serif'; ctx.textBaseline = 'middle';
      for (const sf of [0.125, 0.375, 0.625, 0.875]) {
        ctx.fillStyle = dk ? 'rgba(168, 190, 224, 0.18)' : 'rgba(30, 41, 59, 0.24)';
        ctx.fillRect(tickX, R(botCh - sf * hCh) - 0.4, 1.8, 0.85);
      }
      const activeCols = wp.on ? wp.hex : (dk ? D_TICK_HEX : L_TICK_HEX)[ti];
      const glowCols = ['161, 161, 170, 0.20', '217, 119, 6, 0.18', '139, 92, 246, 0.18', dk ? '92, 198, 252, 0.18' : '37, 99, 235, 0.16'];
      for (let i = 0; i < 3; i++) {
        const frac = [0.25, 0.5, 0.75][i], ty = R(botCh - frac * hCh), reached = curFill >= frac - 0.012;
        if (reached) {
          ctx.fillStyle = wp.on ? rgbaArr(i < 2 ? wp.base : wp.glow[0], st.critical ? 0.34 : 0.22) : `rgba(${st.critical ? '234, 88, 12, 0.20' : glowCols[ti]})`;
          ctx.fillRect(tickX - 0.5, ty - 1.1, 4.0, 2.2);
        }
        ctx.fillStyle = reached ? (st.critical && !wp.on ? (dk ? '#F59E0B' : '#EA580C') : activeCols[i]) : (dk ? 'rgba(172, 194, 228, 0.28)' : 'rgba(30, 41, 59, 0.38)');
        ctx.fillRect(tickX, ty - 0.5, 3.0, 1.0);
        ctx.fillStyle = reached ? (dk ? 'rgba(222, 236, 252, 0.88)' : 'rgba(15, 23, 42, 0.90)') : (dk ? 'rgba(140, 154, 178, 0.58)' : 'rgba(30, 41, 59, 0.62)');
        ctx.fillText(formatTickTokens(maxTok * frac), tickX + 4.2, ty + 0.3);
      }
      ctx.restore();
    };

    const getIonCylGrad = (ctx, dk, tone = 'cobalt', wp = WP_OFF) => {
      if (wp.on && wp.sig !== lastWpGradSig) { gradCache.clear(); lastWpGradSig = wp.sig; }
      const key = wp.on ? `wp:${wp.sig}` : `${dk ? 'd' : 'l'}:${tone}`;
      let g = gradCache.get(key);
      if (g) return g;
      g = ctx.createLinearGradient(TUBE_X - TUBE_IN_R, 0, TUBE_X + TUBE_IN_R, 0);
      if (wp.on) {
        const b24 = scaleRgb(wp.base, 0.24);
        addG(g, [0, rgbaArr(b24, '0.60'), 0.24, 'rgba(255, 255, 255, 0.09)', 0.5, rgbaArr(wp.base, 0.16), 0.82, rgbaArr(b24, '0.40'), 1, rgbaArr(scaleRgb(wp.base, 0.20), 0.64)]);
      } else {
        const ti = tIx(tone), eD = ti === 0 ? '24, 24, 27' : '15, 23, 58';
        const eL = rgT(ti === 0 ? '63, 63, 70' : L_RIM[ti], ti === 3 ? 0.32 : '0.30');
        addG(g, [0, dk ? rgT(eD, 0.58) : eL, 0.24, 'rgba(255, 255, 255, 0.08)', 0.5, dk ? (ti === 0 ? 'rgba(228, 228, 231, 0.14)' : 'rgba(168, 220, 255, 0.14)') : 'rgba(255, 255, 255, 0.22)', 0.82, dk ? rgT(eD, 0.38) : (ti === 3 ? 'rgba(30, 64, 175, 0.20)' : eL), 1, dk ? rgT(eD, 0.64) : (ti === 3 ? 'rgba(30, 64, 175, 0.34)' : eL)]);
      }
      gradCache.set(key, g); return g;
    };

    const getAirGlassGrad2D = (ctx, tone = 'cobalt') => {
      const key = `airL:${tone}`; let g = gradCache.get(key); if (g) return g;
      const ti = tIx(tone), rim = rgT(L_RIM[ti], ti === 0 || ti === 3 ? 0.28 : 0.26);
      const mid = ti === 0 ? 'rgba(244, 244, 245, 0.34)' : ti === 1 ? 'rgba(254, 243, 199, 0.32)' : 'rgba(224, 235, 250, 0.36)';
      g = addG(ctx.createLinearGradient(TUBE_X - TUBE_OUT_R, 0, TUBE_X + TUBE_OUT_R, 0), [0, rim, 0.14, mid, 0.5, ti === 0 ? 'rgba(244, 244, 245, 0.26)' : 'rgba(224, 235, 250, 0.28)', 0.86, mid, 1, rim]);
      gradCache.set(key, g); return g;
    };

    const d2D = (ctx, st) => {
      const wp = st.wp, wpOn = wp.on, dk = wpOn ? true : B(st.isDark), W = [255, 255, 255];
      const tone = st.accentTone || 'cobalt', ti = tIx(tone), snap = phys.readSnapshotInto(snapBuf), surfY = phys.getSurfacePixelY();
      const tilt = snap.tiltAngle, slope = M.tan(tilt) * TUBE_IN_R, isCl = st.camp === 'claude', isCrit = B(st.critical), wpCrit = wpOn && isCrit, calm = B(st.rm || st.subtle);
      const cw = 0.5 + 0.5 * M.sin(eT * 4.4), cB = (wpCrit && !calm) ? (0.45 + 0.55 * cw * cw) : 0;
      const wMix = (i, t, a) => rgbaArr(mixRgb(wp.glow[i], W, t), a);
      const bladeCol = wpOn ? wMix(0, 0.28 + 0.36 * cB, 0.96) : isCrit ? (dk ? 'rgba(255, 236, 168, 0.94)' : 'rgba(234, 88, 12, 0.96)') : (dk ? rgT(D_BLD[ti], 0.94) : rgT(['39, 39, 42', '180, 83, 9', '109, 40, 217', '3, 105, 161'][ti], 0.96));

      ctx.save();
      trCap(ctx, TUBE_X, TUBE_OUT_R, TOP_OUT, FLOOR_OUT, RC_OUT, RC_OUT);
      ctx.fillStyle = wpOn ? rgbaArr(scaleRgb(wp.base, 0.24), 0.16) : (dk ? (ti === 0 ? 'rgba(24, 24, 27, 0.14)' : 'rgba(11, 16, 30, 0.12)') : getAirGlassGrad2D(ctx, tone));
      ctx.fill();

      if (surfY < FLOOR_IN - 0.5) {
        const lG = ctx.createLinearGradient(TUBE_X, FLOOR_IN, TUBE_X, mn(FLOOR_IN - 6, surfY));
        const dBase = ['24, 24, 27', '69, 26, 3', '46, 16, 101', '15, 23, 58'][ti];
        const lBase = ['39, 39, 42', '146, 64, 14', '91, 33, 182', '29, 78, 216'][ti];
        const stops = wpOn
          ? [0, rgbaArr(scaleRgb(wp.base, 0.28), 0.94), 0.48, rgbaArr(scaleRgb(wp.base, 0.76), 0.92), 1, rgbaArr(mixRgb(wp.base, W, 0.16), 0.92)]
          : isCrit ? (dk ? [0, 'rgba(92, 37, 9, 0.92)', 0.38, 'rgba(189, 84, 19, 0.90)', 0.75, 'rgba(241, 153, 18, 0.90)', 1, 'rgba(254, 213, 79, 0.90)'] : [0, 'rgba(124, 58, 237, 0.94)', 0.52, 'rgba(234, 88, 12, 0.93)', 1, 'rgba(245, 158, 11, 0.94)'])
          : ti < 3 ? (dk ? [0, rgT(dBase, 0.92), 0.45, rgT(['82, 82, 91', '180, 83, 9', '109, 40, 217'][ti], '0.90'), 1, rgT(D_TOP[ti], '0.90')] : [0, rgT(lBase, 0.94), 0.52, rgT(L_TOP[ti], 0.93), 1, rgT(['113, 113, 122', '245, 158, 11', '168, 85, 247'][ti], 0.94)])
          : dk ? [0, rgT(dBase, 0.92), 0.36, isCl ? 'rgba(32, 72, 180, 0.90)' : 'rgba(27, 73, 178, 0.90)', 0.74, isCl ? 'rgba(64, 132, 252, 0.90)' : 'rgba(49, 134, 255, 0.90)', 1, 'rgba(92, 198, 252, 0.90)']
          : snap.fill >= 0.72 ? [0, '#1D4ED8', 0.55, '#4F46E5', 1, '#7C3AED']
          : [0, rgT(lBase, 0.94), 0.52, isCl ? 'rgba(59, 102, 228, 0.93)' : 'rgba(37, 99, 235, 0.93)', 1, rgT(L_TOP[3], 0.94)];
        addG(lG, stops);
        const colPath = () => trCol(ctx, TUBE_X, TUBE_IN_R, surfY - slope, surfY + slope, FLOOR_IN, RC_IN);
        colPath(); ctx.fillStyle = lG; ctx.fill();
        colPath(); ctx.fillStyle = getIonCylGrad(ctx, dk, tone, wp); ctx.fill();

        if (wpCrit) {
          ctx.save();
          colPath();
          ctx.clip?.();
          const stP = 11.5, dr = calm ? 0 : (eT * 11.0) % stP, xL = TUBE_X - TUBE_IN_R - 4, xR = TUBE_X + TUBE_IN_R + 4;
          for (const [cs, lw, dy] of [[rgbaArr(scaleRgb(wp.base, 0.16), 0.44), 4.2, 0], [rgbaArr(wp.glow[0], +(0.22 + 0.18 * cB).toFixed(2)), 0.85, -2]]) {
            ctx.strokeStyle = cs; ctx.lineWidth = lw;
            for (let y = surfY - 26 + dy + dr; y < FLOOR_IN + 44; y += stP) { ctx.beginPath(); ctx.moveTo(xL, y); ctx.lineTo(xR, y - 34); ctx.stroke(); }
          }
          ctx.restore();
        }
      }

      const fDot = (x, y, rx, ry = rx) => { ctx.beginPath(); ctx.ellipse(TUBE_X + x, y, rx, ry, 0, 0, P2); ctx.fill(); };
      if (!wpOn) ctx.fillStyle = dk ? (isCl ? 'rgba(182, 198, 255, 0.50)' : 'rgba(176, 224, 255, 0.50)') : 'rgba(255, 255, 255, 0.68)';
      let dI = 0;
      for (let sy = surfY + 7; sy < FLOOR_IN - 6; sy += 7.5) {
        const half = mx(4, TUBE_IN_R - 4);
        for (let sx = -half + 3; sx <= half - 3; sx += 6.2) {
          if (((R(sx + sy) * 37) & 3) === 0) continue;
          if (wpOn) ctx.fillStyle = wMix(dI++ % 3, 0.35, '0.60');
          fDot(sx, sy, 0.7);
        }
      }
      for (let i = 0; i < mn(8, phys.bubbles.length); i++) {
        const b = phys.bubbles[i]; if (b.y <= surfY + 2) continue;
        ctx.fillStyle = wpOn ? wMix(i % 3, 0.52, '0.90') : (dk ? 'rgba(220, 242, 255, 0.84)' : 'rgba(240, 249, 255, 0.92)');
        fDot(b.x, b.y, mx(0.85, b.r * 0.7));
        if (!dk) { ctx.strokeStyle = isCrit ? 'rgba(194, 65, 12, 0.72)' : rgT(L_MID[ti], 0.68); ctx.lineWidth = 0.65; ctx.stroke(); }
      }
      for (let i = 0; i < mn(4, phys.fallingDrops.length); i++) {
        const d = phys.fallingDrops[i]; ctx.fillStyle = bladeCol; fDot(d.x, d.y, d.r * 0.75, d.r * 1.15);
      }

      ctx.save(); ctx.translate(TUBE_X, surfY); ctx.rotate(tilt);
      const eArc = (a, b, f) => { ctx.beginPath(); ctx.ellipse(0, 0, TUBE_IN_R - 0.3, 4, 0, a, b); f ? ctx.fill() : ctx.stroke(); };
      if (wpOn) {
        ctx.fillStyle = addG(ctx.createLinearGradient(-TUBE_IN_R, 0, TUBE_IN_R, 0), [0, rgbaArr(wp.glow[0], 0.54), 0.5, rgbaArr(wp.glow[1], 0.58), 1, rgbaArr(wp.glow[2], 0.54)]);
        eArc(0, P2, 1);
        ctx.strokeStyle = wMix(2, 0.45, 0.56); ctx.lineWidth = 0.75; eArc(M.PI, P2);
        ctx.strokeStyle = addG(ctx.createLinearGradient(-TUBE_IN_R, 0, TUBE_IN_R, 0), [0, wMix(0, 0.25 + 0.35 * cB, 0.96), 0.5, wMix(1, 0.35 + 0.40 * cB, 0.98), 1, wMix(2, 0.25 + 0.35 * cB, 0.96)]);
        ctx.lineWidth = wpCrit ? 1.45 + 0.45 * cB : 1.2; eArc(0, M.PI);
      } else {
        ctx.fillStyle = isCrit ? 'rgba(234, 88, 12, 0.44)' : (dk ? rgT(D_TOP[ti], ti === 0 ? 0.32 : 0.36) : rgT(L_TOP[ti], ti === 0 ? 0.48 : ti === 3 ? 0.56 : '0.50'));
        eArc(0, P2, 1);
        ctx.strokeStyle = dk ? rgT(ti === 0 ? '228, 228, 231' : D_BLD[ti], ti < 2 ? 0.42 : 0.44) : rgT(L_MID[ti], ti === 3 ? 0.58 : 0.56);
        ctx.lineWidth = 0.75; eArc(M.PI, P2);
        ctx.strokeStyle = bladeCol; ctx.lineWidth = 1.15; eArc(0, M.PI);
      }
      ctx.restore();

      if (typeof st.hoveredSlice === 'number' && st.hoveredSlice >= 0 && surfY < FLOOR_IN - 2) {
        const rt = Array.isArray(st.ratios) ? st.ratios : [0.08, 0.27, 0.12], r0 = Number(rt[0]) || 0, r1 = Number(rt[1]) || 0, r2 = Number(rt[2]) || 0;
        const sumR = mx(1e-3, r0 + r1 + r2), midF = st.hoveredSlice < 0.5 ? (r0 * 0.5) / sumR : st.hoveredSlice < 1.5 ? (r0 + r1 * 0.5) / sumR : (r0 + r1 + r2 * 0.5) / sumR;
        ctx.save(); ctx.strokeStyle = wpOn ? wMix(1, 0.45, '0.90') : (dk ? 'rgba(176, 224, 255, 0.85)' : 'rgba(255, 255, 255, 0.92)');
        ctx.lineWidth = 1.1; ctx.beginPath(); ctx.ellipse(TUBE_X, FLOOR_IN - mx(12, FLOOR_IN - surfY) * midF, TUBE_IN_R - 0.8, 2.8, 0, 0, M.PI); ctx.stroke(); ctx.restore();
      }

      const tx = TUBE_X - TUBE_OUT_R * 0.72, topTY = TOP_OUT + 16, botTY = FLOOR_OUT - 16;
      if (dk) {
        ctx.fillStyle = wpOn ? wMix(2, 0.62, 0.34 + 0.14 * cB) : 'rgba(200, 226, 255, 0.32)';
        ctx.fillRect(tx, topTY, 0.8, botTY - topTY);
      } else {
        const spY = cl(surfY, topTY, botTY);
        if (spY > topTY) { ctx.fillStyle = rgT(['82, 82, 91', '180, 83, 9', '109, 40, 217', '30, 64, 175'][ti], ti === 0 || ti === 3 ? 0.34 : 0.32); ctx.fillRect(tx, topTY, 0.85, spY - topTY); }
        if (botTY > spY) { ctx.fillStyle = 'rgba(255, 255, 255, 0.58)'; ctx.fillRect(tx + 1.0, spY, 0.85, botTY - spY); }
      }

      trCap(ctx, TUBE_X, TUBE_OUT_R, TOP_OUT, FLOOR_OUT, RC_OUT, RC_OUT);
      ctx.strokeStyle = wpOn ? rgbaArr(mixRgb(wpCrit ? wp.glow[0] : mixRgb(wp.base, wp.glow[0], 0.45), W, 0.3 + 0.42 * cB), +(0.74 + 0.2 * cB).toFixed(2)) : (dk ? rgT(ti === 3 ? '172, 204, 248' : D_TOP[ti], ti === 1 ? 0.62 : ti === 2 ? 0.64 : 0.68) : rgT(L_RIM[ti], 0.68));
      ctx.lineWidth = wpCrit ? 1.25 : (dk ? 1.0 : 1.15); ctx.stroke(); ctx.restore();
    };

    const stepInternal = (dtSec, isInitBoot) => {
      if (!glState && !ctx2d) return;
      const dt = cl(Number(dtSec || 0.016), 0.001, MAX_FRAME_DT), st = resSt(!isInitBoot), wp = st.wp;
      const wpCrit = B(wp.on && st.critical && !st.rm && !st.subtle);
      lastWpOn = wp.on; lastWpCrit = B(wp.on && st.critical);
      phys.setStreaming(B(st.streaming)); phys.setCriticalBoost(wpCrit);
      if (st.rm) phys.snapFillNow(st.fill);
      else { phys.setTargetFill(st.fill); if (!isInitBoot) { eT += dt; sCk += dt; phys.step(dt); } }

      const pm = readVialPerf(), maxDpr = pm === 'performance' ? 1 : pm === 'quality' ? 2 : 1.5;
      const dpr = mn(getWin()?.devicePixelRatio || 1, maxDpr);
      const targetW = R(cssW * dpr), targetH = R(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) { canvas.width = targetW; canvas.height = targetH; lastScaleSig = ''; }

      const snap = phys.readSnapshotInto(snapBuf);
      const glAlive = B(glState && !glContextLost) && (typeof glState.gl.isContextLost !== 'function' || !glState.gl.isContextLost());
      if (glState && !glAlive) { glContextLost = true; glState = null; lastScaleSig = ''; ensure2dFallback(); }

      if (glAlive && glState) {
        const { gl, prog, u, waveTex, scaleTex } = glState, T2D = gl.TEXTURE_2D || 0x0de1, RGBA = gl.RGBA || 0x1908, UB = gl.UNSIGNED_BYTE || 0x1401;
        gl.viewport(0, 0, targetW, targetH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(prog);
        const tintVec = wp.on ? wp.f32.base : (st.critical ? TINT_CRITICAL : st.camp === 'claude' ? TINT_ASTRAL : TINT_HORIZON);
        dropArr.fill(0);
        for (let i = 0; i < mn(4, phys.fallingDrops.length); i++) { const d = phys.fallingDrops[i]; dropArr[i * 4] = d.x; dropArr[i * 4 + 1] = d.y; dropArr[i * 4 + 2] = d.r; dropArr[i * 4 + 3] = 1.0; }
        bubArr.fill(0);
        for (let i = 0; i < mn(8, phys.bubbles.length); i++) { const b = phys.bubbles[i]; bubArr[i * 4] = b.x; bubArr[i * 4 + 1] = b.y; bubArr[i * 4 + 2] = b.r; bubArr[i * 4 + 3] = b.alpha; bubShapeArr[i * 2] = b.aspect || 1.0; bubShapeArr[i * 2 + 1] = 0; }
        for (let j = 0; j < WAVE_NODES; j++) { const q = (cl((phys.waveH[j] + 16) * (1 / 32), 0, 1) * 65535 + 0.5) | 0, o = j << 2; waveTexBuf[o] = (q >> 8) & 255; waveTexBuf[o + 1] = q & 255; waveTexBuf[o + 2] = 0; waveTexBuf[o + 3] = 255; }
        if (waveTex) {
          gl.activeTexture?.(gl.TEXTURE0 || 0x84c0); gl.bindTexture?.(T2D, waveTex);
          if (typeof gl.texSubImage2D === 'function') gl.texSubImage2D(T2D, 0, 0, 0, WAVE_NODES, 1, RGBA, UB, waveTexBuf);
          else if (typeof gl.texImage2D === 'function') gl.texImage2D(T2D, 0, RGBA, WAVE_NODES, 1, 0, RGBA, UB, waveTexBuf);
        }
        const sSig = `${st.isDark ? 1 : 0}|${st.accentTone}|${st.critical ? 1 : 0}|${st.maxTokens}|${snap.fill >= 0.238 ? 1 : 0}${snap.fill >= 0.488 ? 1 : 0}${snap.fill >= 0.738 ? 1 : 0}|${targetW}x${targetH}|${wp.sig}`;
        if (sSig !== lastScaleSig && scaleTex && scaleCanvas && scaleCtx) {
          if (scaleCanvas.width !== targetW || scaleCanvas.height !== targetH) { scaleCanvas.width = targetW; scaleCanvas.height = targetH; }
          scaleCtx.setTransform(dpr, 0, 0, dpr, 0, 0); scaleCtx.clearRect(0, 0, cssW, cssH); dSc(scaleCtx, st, snap.fill);
          gl.activeTexture?.((gl.TEXTURE0 || 0x84c0) + 1); gl.bindTexture?.(T2D, scaleTex);
          gl.pixelStorei?.(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL || 0x9241, true);
          gl.texImage2D?.(T2D, 0, RGBA, RGBA, UB, scaleCanvas);
          gl.pixelStorei?.(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL || 0x9241, false);
          lastScaleSig = sSig;
        }
        gl.uniform2f(u.res, targetW, targetH);
        if (u.tiltTrig != null) gl.uniform3f(u.tiltTrig, M.cos(snap.tiltAngle), M.sin(snap.tiltAngle), M.tan(snap.tiltAngle));
        gl.uniform3f(u.ratios, Number(st.ratios[0]) || 0, Number(st.ratios[1]) || 0, Number(st.ratios[2]) || 0);
        gl.uniform3fv(u.tint, tintVec); gl.uniform4fv(u.drops, dropArr); gl.uniform4fv(u.bubbles, bubArr); gl.uniform2fv(u.bubShape, bubShapeArr);
        for (const [k, v] of [['time', eT], ['dark', st.isDark ? 1 : 0], ['fill', snap.fill], ['tilt', snap.tiltAngle], ['camp', st.camp === 'claude' ? 1 : 0], ['accent', st.accentTone === 'mono' ? 3 : st.accentTone === 'amber' ? 2 : st.accentTone === 'iris' ? 1 : 0], ['critical', st.critical ? 1 : 0], ['pendant', snap.streaming ? snap.pendantSize : 0], ['wetL', snap.wetLeft], ['wetR', snap.wetRight], ['hoverSlice', st.hoveredSlice], ['wpOn', wp.on ? 1 : 0]]) if (u[k] != null) gl.uniform1f(u[k], v);
        for (const [k, p] of [['wpBase', 'base'], ['wpG0', 'g0'], ['wpG1', 'g1'], ['wpG2', 'g2']]) if (u[k] != null) gl.uniform3fv(u[k], wp.on ? wp.f32[p] : WP_ZERO3);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (ctx2d) {
        lastScaleSig = ''; ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0); ctx2d.clearRect(0, 0, cssW, cssH);
        d2D(ctx2d, st); dSc(ctx2d, st, snap.fill);
      }
      rSig = buildVisualSig(st); dR = false;
    };

    const step = (dtSec) => stepInternal(dtSec, false);
    const isSettled = () => {
      if (dR) return false;
      const st = resSt();
      if (buildVisualSig(st) !== rSig) return false;
      if (st.rm) return true;
      if (st.streaming || (st.wp.on && st.critical && !st.subtle)) return false;
      if (sCk < SETTLE_MIN_AGE_SEC) return false;
      const snap = phys.readSnapshotInto(snapBuf);
      return ab(st.fill - snap.fill) < 0.001 && phys.isSettled();
    };

    stepInternal(0.016, true);
    return {
      step, isSettled,
      setLevel(nextFill) { manualFill = clampFillVal(nextFill); useManualFill = true; phys.setTargetFill(manualFill); notifyWake(); },
      agitate(s = 1.6) { phys.injectSlosh(s); notifyWake(); },
      impulse(s = 1.6) { phys.injectSlosh(s); notifyWake(); },
      tilt(a = 0.18) { phys.injectTilt(a); notifyWake(); },
      setTheme(isDark) { manualDark = Boolean(isDark); notifyWake(); },
      wake() { notifyWake(); },
      spawnDroplet() { phys.spawnDropletNow(); notifyWake(); },
      getDebugState() {
        return {
          rendererMode: getRendererMode(), zeroCopy: Boolean(glState && !glContextLost), singleCanvas: true,
          wallpaperActive: lastWpOn, wallpaperCritical: lastWpCrit,
          settled: isSettled(), settleClock: Number(sCk.toFixed(3)), ...phys.getSnapshot(),
        };
      },
      dispose() {
        wpWin?.removeEventListener?.('ag-prism-wp-vars-updated', onWpVars);
        wpWin?.removeEventListener?.('resize', markRectDirty);
        wpWin?.removeEventListener?.('scroll', markRectDirty, { capture: true });
        try { ro?.disconnect?.(); } catch {}
        ro = null;
        if (ptrToggle) { ptrToggle(canvas, false); if (glCanvas && glCanvas !== canvas) ptrToggle(glCanvas, false); }
        glCanvas?.removeEventListener?.('webglcontextlost', onGlLost);
        glCanvas?.removeEventListener?.('webglcontextrestored', onGlRestored);
        if (fbCanvas) { try { fbCanvas.width = fbCanvas.height = 0; } catch {} fbCanvas = null; }
        if (glState) {
          const { gl, prog, buf, waveTex, scaleTex } = glState;
          try { if (waveTex) gl.deleteTexture?.(waveTex); if (scaleTex) gl.deleteTexture?.(scaleTex); gl.deleteProgram(prog); gl.deleteBuffer(buf); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
          glState = null;
        }
        if (scaleCanvas) { try { scaleCanvas.width = scaleCanvas.height = 0; } catch {} scaleCanvas = scaleCtx = null; }
        ctx2d = null;
      },
    };
  }

  return { WAVE_NODES, TUBE_X, TUBE_OUT_R, TUBE_IN_R, RC_OUT, RC_IN, SETTLE_MIN_AGE_SEC, createWaterVialPhysics, mountPhysicalWaterVial };
});
