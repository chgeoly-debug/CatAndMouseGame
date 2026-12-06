// ===== 고등어 냥이의 쥐잡기 =====
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
// 게임 세계 크기 (화면 비율에 맞춰 resize()가 정해요. 그리기는 모두 이 좌표로 해요)
let W = 800;
let H = 560;
let viewScale = 1; // 화면(CSS px) / 게임 세계 좌표
let uiScale = 1; // 작은 화면에서 캔버스 글자를 조금 키우는 비율

const stageEl = document.querySelector(".stage");
const wrapEl = document.querySelector(".wrap");
const helpEl = document.getElementById("help");
const isTouch = window.matchMedia("(pointer: coarse)").matches;

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const timeEl = document.getElementById("time");
const bestEl = document.getElementById("best");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const startBtn = document.getElementById("start-btn");
const pauseBtn = document.getElementById("pause-btn");
const difficultySelect = document.getElementById("difficulty");

// ---------- 설정 ----------
const GAME_TIME = 60;
const CAT_SPEED = 270;
const CAT_RADIUS = 26;
const MOUSE_RADIUS = 12;
const POINTS_PER_MOUSE = 10;
const LEVEL_UP_SCORE = 50; // 이 점수마다 레벨업
const LEVEL_SPEED_UP = 0.1; // 레벨업마다 쥐 속도 +10%
const MOUSE_SPEED_CAP = 380;

// 난이도별 쥐 기본 속도 (px/초)
const DIFFICULTIES = {
  easy: { label: "쉬움", mouseSpeed: 120 },
  normal: { label: "보통", mouseSpeed: 160 },
  hard: { label: "어려움", mouseSpeed: 205 },
  insane: { label: "매우 어려움", mouseSpeed: 250 },
};

// 아이템
const SPEED_BOOST = 1.6;
const SPEED_DURATION = 10;
const SWARM_COUNT = 5;
const SWARM_DURATION = 5;
const PARTNER_DURATION = 5;
const PARTNER_SPEED = 240;
const FREEZE_DURATION = 5;
const ITEM_LIFETIME = 8; // 바닥에 놓인 아이템이 사라지기까지
const ITEM_MAX_ON_FIELD = 2;
const ITEM_TYPES = {
  speed: { icon: "⚡", color: "#ffd23f", name: "스피드 업!" },
  swarm: { icon: "🐭", color: "#ff8fab", name: "생쥐 떼!" },
  partner: { icon: "🐾", color: "#b48cff", name: "파트너 출동!" },
  freeze: { icon: "❄️", color: "#8fdcff", name: "얼음!" },
};

// 고양이 털 무늬
const PAL_MACKEREL = {
  fur: "#8c8378", stripe: "#4a443e", white: "#fbf7f0", eye: "#8fd14f",
  earIn: "#e8a0a8", nose: "#e07a8a", mouth: "#5a4a44", whisker: "rgba(255,255,255,0.85)",
};
const PAL_CHEESE = {
  fur: "#f2a74b", stripe: "#cf7426", white: "#fff8ec", eye: "#7cc444",
  earIn: "#f3b0a8", nose: "#e07a8a", mouth: "#8a5a3a", whisker: "rgba(255,255,255,0.9)",
};
const PAL_BLACK = {
  fur: "#2a2626", stripe: "#2a2626", white: "#2a2626", eye: "#f2d14a",
  earIn: "#6b4a52", nose: "#b0606e", mouth: "#888", whisker: "rgba(255,255,255,0.8)",
};

const BEST_KEY = "mackerel-cat-best-v2";
const OLD_BEST_KEY = "mackerel-cat-best"; // 예전엔 1마리 = 1점이었음

// ---------- 상태 ----------
let state = "ready"; // ready | playing | paused | over
let score = 0;
let level = 1;
let caught = 0;
let timeLeft = GAME_TIME;
let difficulty = DIFFICULTIES.normal;
let best = Number(localStorage.getItem(BEST_KEY)) || (Number(localStorage.getItem(OLD_BEST_KEY)) || 0) * POINTS_PER_MOUSE;
bestEl.textContent = best;

const keys = { ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false };

const cat = { x: W / 2, y: H / 2, facing: 1, walk: 0, moving: false, tail: 0 };
let mice = [];
let partners = [];
let items = [];
let particles = [];
let popups = [];
let effects = { speed: 0, freeze: 0, partner: 0 };
let itemTimer = 0;
let levelBanner = 0;

// ---------- 화면 크기 맞추기 ----------
const WORLD_SHORT = 560; // 게임 세계의 짧은 변
const WORLD_LONG_MAX = 1000; // 게임 세계의 긴 변 최대값

function resize() {
  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const bodyStyle = getComputedStyle(document.body);
  const wrapStyle = getComputedStyle(wrapEl);
  const px = (v) => parseFloat(v) || 0;
  // 게임판 말고 다른 것들(제목, 점수판, 여백 등)이 차지하는 공간
  const usedW = px(bodyStyle.paddingLeft) + px(bodyStyle.paddingRight) + px(wrapStyle.paddingLeft) + px(wrapStyle.paddingRight);
  const usedH = px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom) + wrapEl.offsetHeight - stageEl.offsetHeight;
  const availW = Math.max(200, vw - usedW);
  const availH = Math.max(160, vh - usedH);
  const border = px(getComputedStyle(canvas).borderLeftWidth);

  // 게임 세계 크기: 데스크톱은 원래대로 800×560, 터치 기기는 화면 비율에 맞춰요
  let newW = 800;
  let newH = 560;
  if (isTouch) {
    const aspect = (availW - border * 2) / (availH - border * 2);
    if (aspect >= 1) {
      newH = WORLD_SHORT;
      newW = Math.round(clamp(WORLD_SHORT * aspect, WORLD_SHORT, WORLD_LONG_MAX));
    } else {
      newW = WORLD_SHORT;
      newH = Math.round(clamp(WORLD_SHORT / aspect, WORLD_SHORT, WORLD_LONG_MAX));
    }
  }

  // 화면에 보이는 크기: 남은 공간에 꽉 맞게 (데스크톱은 원래 크기보다 커지지 않게)
  let scale = Math.min((availW - border * 2) / newW, (availH - border * 2) / newH);
  if (!isTouch) scale = Math.min(scale, 1);
  const contentW = Math.floor(newW * scale);
  const contentH = Math.floor(newH * scale);
  stageEl.style.width = contentW + border * 2 + "px";
  stageEl.style.height = contentH + border * 2 + "px";

  // 선명하게: 화면 픽셀 밀도만큼 캔버스 해상도를 올려요
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(contentW * dpr);
  canvas.height = Math.round(contentH * dpr);
  ctx.setTransform(canvas.width / newW, 0, 0, canvas.height / newH, 0, 0);

  // 게임 중에 크기가 바뀌면(폰 회전) 모든 위치를 새 크기 비율로 옮겨요
  if (newW !== W || newH !== H) {
    const rx = newW / W;
    const ry = newH / H;
    for (const o of [cat, ...mice, ...partners, ...items, ...particles, ...popups]) {
      o.x *= rx;
      o.y *= ry;
    }
    W = newW;
    H = newH;
    if (state === "ready" || state === "over") {
      cat.x = W / 2;
      cat.y = H / 2;
    }
    cat.x = clamp(cat.x, CAT_RADIUS + 6, W - CAT_RADIUS - 6);
    cat.y = clamp(cat.y, CAT_RADIUS + 10, H - CAT_RADIUS - 4);
    for (const p of partners) {
      p.x = clamp(p.x, CAT_RADIUS + 6, W - CAT_RADIUS - 6);
      p.y = clamp(p.y, CAT_RADIUS + 10, H - CAT_RADIUS - 4);
    }
    for (const m of mice) {
      m.x = clamp(m.x, MOUSE_RADIUS, W - MOUSE_RADIUS);
      m.y = clamp(m.y, MOUSE_RADIUS, H - MOUSE_RADIUS);
    }
  }
  viewScale = contentW / W;
  uiScale = clamp(0.85 / viewScale, 1, 1.5);
  releaseStick();
}

let resizeQueued = false;
function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resize();
  });
}
window.addEventListener("resize", queueResize);
window.addEventListener("orientationchange", queueResize);
if (window.visualViewport) window.visualViewport.addEventListener("resize", queueResize);

// ---------- 입력: 터치 스틱 ----------
// 화면 아무 곳에나 손가락을 대면 그 자리가 스틱 중심이 되고, 끄는 방향으로 고양이가 움직여요
const STICK_RADIUS = 55; // 이만큼(CSS px) 끌면 최고 속도
const STICK_DEADZONE = 8; // 살짝 닿은 정도는 무시
const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 }; // 캔버스 안쪽 기준 CSS px

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left - canvas.clientLeft, y: e.clientY - r.top - canvas.clientTop };
}

function releaseStick() {
  stick.active = false;
  stick.id = null;
}

canvas.addEventListener("pointerdown", (e) => {
  if (state !== "playing" || stick.active) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  e.preventDefault();
  const p = pointerPos(e);
  stick.active = true;
  stick.id = e.pointerId;
  stick.ox = stick.x = p.x;
  stick.oy = stick.y = p.y;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!stick.active || e.pointerId !== stick.id) return;
  e.preventDefault();
  const p = pointerPos(e);
  stick.x = p.x;
  stick.y = p.y;
  // 반경 밖으로 끌면 중심이 손가락을 따라와요 (방향 바꾸기가 쉬워져요)
  const dx = stick.x - stick.ox;
  const dy = stick.y - stick.oy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_RADIUS) {
    stick.ox = stick.x - (dx / d) * STICK_RADIUS;
    stick.oy = stick.y - (dy / d) * STICK_RADIUS;
  }
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(type, (e) => {
    if (e.pointerId === stick.id) releaseStick();
  });
}
// 길게 눌렀을 때 메뉴가 뜨지 않도록
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// 키보드나 스틱으로 정한 이동 방향 (길이 0~1)
function getMoveVector() {
  const kx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  const ky = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
  if (kx || ky) {
    const len = Math.hypot(kx, ky);
    return { x: kx / len, y: ky / len };
  }
  if (stick.active) {
    const dx = stick.x - stick.ox;
    const dy = stick.y - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > STICK_DEADZONE) {
      const power = Math.min(1, d / STICK_RADIUS);
      return { x: (dx / d) * power, y: (dy / d) * power };
    }
  }
  return { x: 0, y: 0 };
}

// ---------- 입력: 키보드 ----------
window.addEventListener("keydown", (e) => {
  if (e.key in keys) {
    keys[e.key] = true;
    e.preventDefault();
  }
  if (e.key === " ") {
    e.preventDefault();
    if (state === "playing" || state === "paused") togglePause();
    else startGame();
  }
  if (e.key === "Enter" && (state === "ready" || state === "over")) {
    e.preventDefault();
    startGame();
  }
});
window.addEventListener("keyup", (e) => {
  if (e.key in keys) keys[e.key] = false;
});
window.addEventListener("blur", () => {
  for (const k in keys) keys[k] = false;
  releaseStick();
  if (state === "playing") togglePause(); // 창을 벗어나면 자동 일시정지
});
document.addEventListener("visibilitychange", () => {
  // 폰에서 다른 앱으로 전환하면 자동 일시정지
  if (document.hidden) {
    releaseStick();
    if (state === "playing") togglePause();
  }
});
startBtn.addEventListener("click", () => {
  startBtn.blur();
  startGame();
});
difficultySelect.addEventListener("change", () => difficultySelect.blur()); // 방향키가 난이도를 바꾸지 않도록
pauseBtn.addEventListener("click", () => {
  pauseBtn.blur(); // 스페이스바가 버튼을 다시 누르지 않도록
  togglePause();
});

// ---------- 게임 흐름 ----------
function startGame() {
  difficulty = DIFFICULTIES[difficultySelect.value] || DIFFICULTIES.normal;
  score = 0;
  level = 1;
  caught = 0;
  timeLeft = GAME_TIME;
  cat.x = W / 2;
  cat.y = H / 2;
  mice = [];
  partners = [];
  items = [];
  particles = [];
  popups = [];
  effects = { speed: 0, freeze: 0, partner: 0 };
  itemTimer = 4;
  levelBanner = 0;
  releaseStick();
  syncMice();
  state = "playing";
  overlay.classList.add("hidden");
  difficultySelect.disabled = true;
  pauseBtn.disabled = false;
  pauseBtn.textContent = "⏸ 일시정지";
  updateHud();
}

function togglePause() {
  if (state === "playing") {
    state = "paused";
    pauseBtn.textContent = "▶ 재개";
  } else if (state === "paused") {
    state = "playing";
    pauseBtn.textContent = "⏸ 일시정지";
  }
}

function endGame() {
  state = "over";
  difficultySelect.disabled = false;
  pauseBtn.disabled = true;
  pauseBtn.textContent = "⏸ 일시정지";
  let msg = `쥐를 <b>${caught}</b>마리 잡았어요! (${score}점 · Lv.${level} · ${difficulty.label})`;
  if (score > best) {
    best = score;
    localStorage.setItem(BEST_KEY, best);
    msg += "<br />🎉 새로운 최고 기록!";
  }
  overlayTitle.textContent = "게임 끝! 냐옹~";
  overlayText.innerHTML = msg;
  startBtn.textContent = isTouch ? "다시하기" : "다시하기 (Enter)";
  overlay.classList.remove("hidden");
  updateHud();
}

function updateHud() {
  scoreEl.textContent = score;
  levelEl.textContent = level;
  timeEl.textContent = Math.ceil(timeLeft);
  bestEl.textContent = best;
}

function addScore(points) {
  score += points;
  const newLevel = Math.floor(score / LEVEL_UP_SCORE) + 1;
  if (newLevel > level) {
    level = newLevel;
    levelBanner = 1.5;
  }
}

// 기본 쥐 수 (아이템으로 늘어난 쥐는 제외)
function wantedMice() {
  return Math.min(3, 1 + Math.floor(caught / 5));
}

function mouseSpeed() {
  return Math.min(MOUSE_SPEED_CAP, difficulty.mouseSpeed * (1 + (level - 1) * LEVEL_SPEED_UP));
}

function syncMice() {
  while (mice.filter((m) => !m.temp).length < wantedMice()) mice.push(spawnMouse());
}

function spawnMouse(minDist = 250) {
  let x, y;
  do {
    x = 40 + Math.random() * (W - 80);
    y = 40 + Math.random() * (H - 80);
  } while (Math.hypot(x - cat.x, y - cat.y) < minDist);
  const a = Math.random() * Math.PI * 2;
  return { x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, wanderA: a, wanderT: 0, phase: Math.random() * 10 };
}

// ---------- 아이템 ----------
function spawnItem() {
  const types = Object.keys(ITEM_TYPES);
  const type = types[Math.floor(Math.random() * types.length)];
  let x, y;
  do {
    x = 50 + Math.random() * (W - 100);
    y = 60 + Math.random() * (H - 110);
  } while (Math.hypot(x - cat.x, y - cat.y) < 150);
  items.push({ type, x, y, life: ITEM_LIFETIME, bob: Math.random() * 10 });
}

function activateItem(type) {
  popups.push({ x: cat.x, y: cat.y - 40, life: 1.2, text: ITEM_TYPES[type].name });
  if (type === "speed") {
    effects.speed = SPEED_DURATION;
  } else if (type === "swarm") {
    for (let i = 0; i < SWARM_COUNT; i++) {
      const m = spawnMouse(150);
      m.temp = true;
      m.ttl = SWARM_DURATION;
      mice.push(m);
      puff(m.x, m.y);
    }
  } else if (type === "partner") {
    effects.partner = PARTNER_DURATION;
    if (partners.length === 0) {
      partners = [
        makePartner("치즈냥", PAL_CHEESE, cat.x - 90),
        makePartner("까망이", PAL_BLACK, cat.x + 90),
      ];
    }
  } else if (type === "freeze") {
    effects.freeze = FREEZE_DURATION;
  }
}

function makePartner(name, pal, x) {
  const p = {
    name, pal,
    x: clamp(x, CAT_RADIUS + 6, W - CAT_RADIUS - 6),
    y: clamp(cat.y + 40, CAT_RADIUS + 10, H - CAT_RADIUS - 4),
    vx: 0, vy: 0, facing: x < cat.x ? -1 : 1, walk: 0, moving: false, tail: Math.random() * 6,
  };
  puff(p.x, p.y);
  return p;
}

// ---------- 업데이트 ----------
function update(dt) {
  cat.tail += dt * 4;
  updateParticles(dt);
  if (state !== "playing") return;
  if (levelBanner > 0) levelBanner -= dt;

  timeLeft -= dt;
  if (timeLeft <= 0) {
    timeLeft = 0;
    endGame();
    return;
  }

  // 효과 시간 감소
  for (const k in effects) effects[k] = Math.max(0, effects[k] - dt);
  if (partners.length && effects.partner <= 0) {
    for (const p of partners) puff(p.x, p.y);
    partners = [];
  }

  // 아이템 생성 / 소멸
  itemTimer -= dt;
  if (itemTimer <= 0) {
    if (items.length < ITEM_MAX_ON_FIELD) spawnItem();
    itemTimer = 6 + Math.random() * 3;
  }
  for (const it of items) {
    it.life -= dt;
    it.bob += dt * 4;
  }
  items = items.filter((it) => it.life > 0);

  // 고양이 이동
  const move = getMoveVector();
  const power = Math.hypot(move.x, move.y);
  cat.moving = power > 0;
  const catSpeed = CAT_SPEED * (effects.speed > 0 ? SPEED_BOOST : 1);
  if (cat.moving) {
    cat.x += move.x * catSpeed * dt;
    cat.y += move.y * catSpeed * dt;
    if (Math.abs(move.x) > 0.05) cat.facing = Math.sign(move.x);
    cat.walk += dt * (effects.speed > 0 ? 20 : 14) * Math.max(0.5, power);
  }
  cat.x = clamp(cat.x, CAT_RADIUS + 6, W - CAT_RADIUS - 6);
  cat.y = clamp(cat.y, CAT_RADIUS + 10, H - CAT_RADIUS - 4);

  // 아이템 줍기
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (Math.hypot(it.x - cat.x, it.y - cat.y) < CAT_RADIUS + 18) {
      items.splice(i, 1);
      burst(it.x, it.y);
      activateItem(it.type);
    }
  }

  // 파트너 고양이: 가장 가까운 쥐를 쫓아감
  for (const p of partners) {
    p.tail += dt * 4;
    let target = null;
    let bestD = Infinity;
    for (const m of mice) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < bestD) { bestD = d; target = m; }
    }
    let tx = 0, ty = 0;
    if (target && bestD > 1) {
      tx = ((target.x - p.x) / bestD) * PARTNER_SPEED;
      ty = ((target.y - p.y) / bestD) * PARTNER_SPEED;
    }
    const steer = Math.min(1, dt * 5);
    p.vx += (tx - p.vx) * steer;
    p.vy += (ty - p.vy) * steer;
    p.x = clamp(p.x + p.vx * dt, CAT_RADIUS + 6, W - CAT_RADIUS - 6);
    p.y = clamp(p.y + p.vy * dt, CAT_RADIUS + 10, H - CAT_RADIUS - 4);
    p.moving = Math.hypot(p.vx, p.vy) > 20;
    if (p.moving) p.walk += dt * 14;
    if (Math.abs(p.vx) > 10) p.facing = Math.sign(p.vx);
  }

  const hunters = [cat, ...partners];

  // 늘어난 쥐: 시간이 지나면 사라짐
  for (const m of mice) if (m.temp) m.ttl -= dt;
  for (const m of mice) if (m.temp && m.ttl <= 0) puff(m.x, m.y);
  mice = mice.filter((m) => !m.temp || m.ttl > 0);

  // 쥐 이동 (멈춤 아이템 중에는 제자리)
  const speed = mouseSpeed();
  if (effects.freeze <= 0) {
    for (const m of mice) moveMouse(m, dt, speed, hunters);
  }

  // 잡기 판정 (고양이 + 파트너)
  for (let i = mice.length - 1; i >= 0; i--) {
    const m = mice[i];
    const hunter = hunters.find((h) => Math.hypot(m.x - h.x, m.y - h.y) < CAT_RADIUS + MOUSE_RADIUS);
    if (hunter) {
      mice.splice(i, 1);
      caught++;
      addScore(POINTS_PER_MOUSE);
      burst(m.x, m.y);
      const who = hunter === cat ? "냥!" : `${hunter.name}!`;
      popups.push({ x: m.x, y: m.y, life: 1, text: `${who} +${POINTS_PER_MOUSE}` });
    }
  }
  syncMice();

  updateHud();
}

function moveMouse(m, dt, speed, hunters) {
  m.phase += dt * 20;
  // 가장 가까운 고양이에게서 도망
  let near = hunters[0];
  let dist = Infinity;
  for (const h of hunters) {
    const d = Math.hypot(m.x - h.x, m.y - h.y);
    if (d < dist) { dist = d; near = h; }
  }
  let tx, ty, s;
  if (dist < 190) {
    tx = (m.x - near.x) / (dist || 1);
    ty = (m.y - near.y) / (dist || 1);
    s = speed;
  } else {
    // 어슬렁거리기
    m.wanderT -= dt;
    if (m.wanderT <= 0) {
      m.wanderA += (Math.random() - 0.5) * 2.5;
      m.wanderT = 0.6 + Math.random() * 1.2;
    }
    tx = Math.cos(m.wanderA);
    ty = Math.sin(m.wanderA);
    s = speed * 0.45;
  }
  // 벽 피하기
  const margin = 70;
  if (m.x < margin) tx += (margin - m.x) / margin * 1.5;
  if (m.x > W - margin) tx -= (m.x - (W - margin)) / margin * 1.5;
  if (m.y < margin) ty += (margin - m.y) / margin * 1.5;
  if (m.y > H - margin) ty -= (m.y - (H - margin)) / margin * 1.5;
  const tl = Math.hypot(tx, ty) || 1;
  tx = (tx / tl) * s;
  ty = (ty / tl) * s;
  // 부드럽게 방향 전환
  const steer = Math.min(1, dt * 6);
  m.vx += (tx - m.vx) * steer;
  m.vy += (ty - m.vy) * steer;
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  // 벽에서 튕기기
  if (m.x < MOUSE_RADIUS) { m.x = MOUSE_RADIUS; m.vx = Math.abs(m.vx); m.wanderA = Math.PI - m.wanderA; }
  if (m.x > W - MOUSE_RADIUS) { m.x = W - MOUSE_RADIUS; m.vx = -Math.abs(m.vx); m.wanderA = Math.PI - m.wanderA; }
  if (m.y < MOUSE_RADIUS) { m.y = MOUSE_RADIUS; m.vy = Math.abs(m.vy); m.wanderA = -m.wanderA; }
  if (m.y > H - MOUSE_RADIUS) { m.y = H - MOUSE_RADIUS; m.vy = -Math.abs(m.vy); m.wanderA = -m.wanderA; }
}

function burst(x, y) {
  const colors = ["#ffcf6e", "#ff9f43", "#ffffff", "#ff7aa2"];
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 180;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.6 + Math.random() * 0.4,
      color: colors[i % colors.length],
      size: 3 + Math.random() * 3,
    });
  }
}

// 나타나거나 사라질 때의 연기
function puff(x, y) {
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 70;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.3,
      color: "rgba(255,255,255,0.8)",
      size: 5 + Math.random() * 4,
    });
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const t of popups) {
    t.y -= 40 * dt;
    t.life -= dt;
  }
  popups = popups.filter((t) => t.life > 0);
}

// ---------- 그리기 ----------
function drawFloor() {
  const plankH = 56;
  for (let i = 0; i * plankH < H; i++) {
    ctx.fillStyle = i % 2 ? "#c89a6a" : "#d1a575";
    ctx.fillRect(0, i * plankH, W, plankH);
    ctx.strokeStyle = "rgba(90, 60, 35, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, i * plankH);
    ctx.lineTo(W, i * plankH);
    const off = (i * 173) % 260;
    for (let x = off; x < W; x += 260) {
      ctx.moveTo(x, i * plankH);
      ctx.lineTo(x, (i + 1) * plankH);
    }
    ctx.stroke();
  }
  // 러그 (세로로 긴 방에서는 러그도 세로로)
  const rugAngle = H > W ? Math.PI / 2 : 0;
  ctx.save();
  ctx.fillStyle = "#b5545c";
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2, 210, 130, rugAngle, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f2d6a2";
  ctx.lineWidth = 6;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.ellipse(W / 2, H / 2, 185, 108, rugAngle, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawShadow(x, y, rx) {
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

// 고양이 (오른쪽을 바라보는 옆모습 기준). pal = 털 무늬 색
function drawCat(c, pal) {
  const FUR = pal.fur;
  const STRIPE = pal.stripe;
  const WHITE = pal.white;
  const bob = c.moving ? Math.sin(c.walk) * 1.5 : 0;

  drawShadow(c.x, c.y + 24, 34);

  ctx.save();
  ctx.translate(c.x, c.y + bob);
  ctx.scale(c.facing, 1);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 꼬리 (줄무늬)
  const wag = Math.sin(c.tail) * 0.35;
  ctx.save();
  ctx.translate(-26, -2);
  ctx.rotate(-0.9 + wag);
  ctx.strokeStyle = FUR;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-10, -18, -4, -34);
  ctx.stroke();
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 8;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-10, -18, -4, -34);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = STRIPE;
  ctx.beginPath();
  ctx.arc(-4, -34, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 다리 (양말)
  const legSwing = c.moving ? Math.sin(c.walk) * 5 : 0;
  const legs = [
    [-17, legSwing], [-7, -legSwing], [12, -legSwing], [22, legSwing],
  ];
  for (const [lx, sw] of legs) {
    ctx.fillStyle = FUR;
    ctx.fillRect(lx - 4 + sw * 0.3, 8, 8, 12);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.ellipse(lx + sw * 0.5, 21, 5.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 몸통
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // 줄무늬
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 15, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 3.5;
  for (let sx = -22; sx <= 14; sx += 8) {
    ctx.beginPath();
    ctx.moveTo(sx - 2, -16);
    ctx.quadraticCurveTo(sx + 3, -4, sx - 1, 8);
    ctx.stroke();
  }
  // 등줄기
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-28, -12);
  ctx.quadraticCurveTo(0, -18, 26, -12);
  ctx.stroke();
  // 배
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(8, 12, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 머리
  const hx = 28, hy = -14;
  // 귀
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.moveTo(hx - 13, hy - 6);
  ctx.lineTo(hx - 10, hy - 24);
  ctx.lineTo(hx - 1, hy - 12);
  ctx.closePath();
  ctx.moveTo(hx + 3, hy - 12);
  ctx.lineTo(hx + 12, hy - 24);
  ctx.lineTo(hx + 15, hy - 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.earIn;
  ctx.beginPath();
  ctx.moveTo(hx - 10, hy - 9);
  ctx.lineTo(hx - 9, hy - 19);
  ctx.lineTo(hx - 4, hy - 12);
  ctx.closePath();
  ctx.moveTo(hx + 6, hy - 12);
  ctx.lineTo(hx + 11, hy - 19);
  ctx.lineTo(hx + 12, hy - 8);
  ctx.closePath();
  ctx.fill();

  // 얼굴
  ctx.fillStyle = FUR;
  ctx.beginPath();
  ctx.arc(hx, hy, 15, 0, Math.PI * 2);
  ctx.fill();

  // 이마의 M자 무늬
  ctx.strokeStyle = STRIPE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(hx - 7, hy - 4);
  ctx.lineTo(hx - 5, hy - 12);
  ctx.lineTo(hx, hy - 6);
  ctx.lineTo(hx + 5, hy - 12);
  ctx.lineTo(hx + 7, hy - 4);
  ctx.stroke();
  // 볼 줄무늬
  ctx.beginPath();
  ctx.moveTo(hx - 15, hy);
  ctx.lineTo(hx - 9, hy + 1);
  ctx.moveTo(hx - 14, hy + 4);
  ctx.lineTo(hx - 9, hy + 4);
  ctx.stroke();

  // 주둥이
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.ellipse(hx + 3, hy + 7, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // 눈
  for (const ex of [hx - 4, hx + 7]) {
    ctx.fillStyle = pal.eye;
    ctx.beginPath();
    ctx.ellipse(ex, hy - 1, 3.6, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1d1d1d";
    ctx.beginPath();
    ctx.ellipse(ex + 0.5, hy - 1, 1.3, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(ex + 1.4, hy - 2.6, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 코와 입
  ctx.fillStyle = pal.nose;
  ctx.beginPath();
  ctx.moveTo(hx + 1, hy + 4);
  ctx.lineTo(hx + 6, hy + 4);
  ctx.lineTo(hx + 3.5, hy + 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.mouth;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(hx + 3.5, hy + 7);
  ctx.quadraticCurveTo(hx + 1, hy + 10, hx - 1, hy + 9);
  ctx.moveTo(hx + 3.5, hy + 7);
  ctx.quadraticCurveTo(hx + 6, hy + 10, hx + 8, hy + 9);
  ctx.stroke();

  // 수염
  ctx.strokeStyle = pal.whisker;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [y1, y2] of [[6, 3], [8, 8], [10, 13]]) {
    ctx.moveTo(hx + 9, hy + y1);
    ctx.lineTo(hx + 24, hy + y2);
    ctx.moveTo(hx - 3, hy + y1);
    ctx.lineTo(hx - 16, hy + y2);
  }
  ctx.stroke();

  ctx.restore();
}

function drawPlayerCat() {
  if (effects.speed > 0) {
    // 스피드 효과: 노란 빛 + 이동 잔상
    ctx.save();
    ctx.fillStyle = "rgba(255, 210, 63, 0.35)";
    ctx.beginPath();
    ctx.ellipse(cat.x, cat.y + 6, 46, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    if (cat.moving) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const oy of [-10, 2, 14]) {
        const sx = cat.x - cat.facing * 42;
        ctx.moveTo(sx, cat.y + oy);
        ctx.lineTo(sx - cat.facing * (16 + Math.random() * 10), cat.y + oy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  drawCat(cat, PAL_MACKEREL);
}

function drawPartner(p) {
  // 사라지기 1초 전부터 깜빡임
  const fading = effects.partner < 1 && Math.floor(effects.partner * 10) % 2 === 0;
  ctx.globalAlpha = fading ? 0.35 : 1;
  drawCat(p, p.pal);
  ctx.font = "bold 14px 'Apple SD Gothic Neo', sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#3a2a1e";
  ctx.strokeText(p.name, p.x, p.y - 46);
  ctx.fillStyle = "#fff6ea";
  ctx.fillText(p.name, p.x, p.y - 46);
  ctx.globalAlpha = 1;
}

function drawMouse(m) {
  // 사라지기 직전의 늘어난 쥐는 깜빡임
  if (m.temp && m.ttl < 1.2 && Math.floor(m.ttl * 10) % 2 === 0) ctx.globalAlpha = 0.35;

  const angle = Math.atan2(m.vy, m.vx);
  const moving = Math.hypot(m.vx, m.vy) > 20 && effects.freeze <= 0;
  drawShadow(m.x, m.y + 9, 14);

  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(angle);
  ctx.lineCap = "round";

  // 꼬리
  const wig = moving ? Math.sin(m.phase) * 5 : 0;
  ctx.strokeStyle = "#e3a3ad";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.quadraticCurveTo(-22, wig, -32, -wig * 0.6);
  ctx.stroke();

  // 몸통
  ctx.fillStyle = "#9a9aa3";
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // 머리 (뾰족)
  ctx.beginPath();
  ctx.moveTo(6, -6.5);
  ctx.quadraticCurveTo(20, -2, 19, 0);
  ctx.quadraticCurveTo(20, 2, 6, 6.5);
  ctx.closePath();
  ctx.fill();
  // 귀
  for (const ey of [-7, 7]) {
    ctx.fillStyle = "#9a9aa3";
    ctx.beginPath();
    ctx.arc(5, ey, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2b8c2";
    ctx.beginPath();
    ctx.arc(5, ey, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 눈, 코
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(12, -3, 1.5, 0, Math.PI * 2);
  ctx.arc(12, 3, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e07a8a";
  ctx.beginPath();
  ctx.arc(19.5, 0, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // 수염
  ctx.strokeStyle = "rgba(60,60,60,0.6)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(17, -1); ctx.lineTo(24, -5);
  ctx.moveTo(17, 1); ctx.lineTo(24, 5);
  ctx.stroke();

  ctx.restore();

  // 얼음 효과
  if (effects.freeze > 0) {
    ctx.fillStyle = "rgba(160, 220, 255, 0.4)";
    ctx.strokeStyle = "rgba(220, 245, 255, 0.95)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawItem(it) {
  // 사라지기 2초 전부터 깜빡임
  if (it.life < 2 && Math.floor(it.life * 8) % 2 === 0) return;
  const t = ITEM_TYPES[it.type];
  const y = it.y + Math.sin(it.bob) * 4;
  drawShadow(it.x, it.y + 20, 14);
  ctx.fillStyle = t.color;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(it.x, y, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = "20px 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t.icon, it.x, y + 1);
  ctx.textBaseline = "alphabetic";
}

function drawEffects() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center";
  ctx.font = "bold 26px 'Apple SD Gothic Neo', sans-serif";
  for (const t of popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life));
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#5a3a20";
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = "#ffcf6e";
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

// 왼쪽 위: 지금 걸린 아이템 효과와 남은 시간
function drawActiveEffects() {
  const list = [];
  if (effects.speed > 0) list.push(["⚡ 스피드", effects.speed]);
  const swarm = mice.filter((m) => m.temp);
  if (swarm.length) list.push([`🐭 생쥐 떼 ×${swarm.length}`, Math.max(...swarm.map((m) => m.ttl))]);
  if (effects.partner > 0) list.push(["🐾 파트너", effects.partner]);
  if (effects.freeze > 0) list.push(["❄️ 멈춤", effects.freeze]);

  const u = uiScale;
  ctx.font = `bold ${Math.round(15 * u)}px 'Apple SD Gothic Neo', sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  list.forEach(([label, sec], i) => {
    const y = 14 + i * 32 * u;
    ctx.fillStyle = "rgba(30, 22, 16, 0.7)";
    ctx.beginPath();
    ctx.roundRect(12, y, 176 * u, 26 * u, 13 * u);
    ctx.fill();
    ctx.fillStyle = "#fff6ea";
    ctx.fillText(`${label}  ${sec.toFixed(1)}초`, 12 + 12 * u, y + 13 * u);
  });
  ctx.textBaseline = "alphabetic";
}

function drawCenterText(text, sub, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.font = "bold 52px 'Apple SD Gothic Neo', sans-serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#5a3a20";
  ctx.strokeText(text, W / 2, H / 2);
  ctx.fillStyle = "#ffcf6e";
  ctx.fillText(text, W / 2, H / 2);
  if (sub) {
    ctx.font = "bold 20px 'Apple SD Gothic Neo', sans-serif";
    ctx.lineWidth = 5;
    ctx.strokeText(sub, W / 2, H / 2 + 40);
    ctx.fillStyle = "#fff6ea";
    ctx.fillText(sub, W / 2, H / 2 + 40);
  }
  ctx.globalAlpha = 1;
}

function draw() {
  drawFloor();
  for (const it of items) drawItem(it);
  // 아래쪽에 있는 것이 앞에 오도록 y 순서로 그리기
  const actors = [
    ...mice.map((m) => ({ y: m.y, draw: () => drawMouse(m) })),
    ...partners.map((p) => ({ y: p.y, draw: () => drawPartner(p) })),
    { y: cat.y, draw: drawPlayerCat },
  ];
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw();
  drawEffects();
  if (state === "playing" || state === "paused") drawActiveEffects();

  if (levelBanner > 0) {
    drawCenterText(`LEVEL UP! Lv.${level}`, "쥐들이 더 빨라졌어요!", Math.min(1, levelBanner));
  }

  if (state === "paused") {
    ctx.fillStyle = "rgba(30, 22, 16, 0.6)";
    ctx.fillRect(0, 0, W, H);
    drawCenterText("일시정지", isTouch ? "▶ 재개 버튼을 눌러 계속하기" : "Space 또는 ▶ 재개 버튼으로 계속하기");
  }

  if (state === "playing" && stick.active) drawStick();
}

// 터치 스틱: 처음 닿은 곳에 큰 링, 손가락 쪽에 작은 손잡이
function drawStick() {
  const k = 1 / viewScale; // CSS px → 게임 세계 좌표
  const ox = stick.ox * k;
  const oy = stick.oy * k;
  let dx = stick.x - stick.ox;
  let dy = stick.y - stick.oy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_RADIUS) {
    dx = (dx / d) * STICK_RADIUS;
    dy = (dy / d) * STICK_RADIUS;
  }
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#1e1610";
  ctx.beginPath();
  ctx.arc(ox, oy, STICK_RADIUS * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = "#fff6ea";
  ctx.lineWidth = 3 * k;
  ctx.stroke();
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = "#fff6ea";
  ctx.beginPath();
  ctx.arc(ox + dx * k, oy + dy * k, 24 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------- 유틸 & 루프 ----------
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// 터치 기기에서는 안내 문구를 터치용으로
if (isTouch) {
  overlayText.innerHTML = "화면 아무 곳에나 손가락을 대고 끌어서<br />고양이를 움직여 60초 동안 쥐를 잡아보세요!";
  helpEl.textContent = "화면을 끌어서 이동 · 쥐 1마리 10점 · 50점마다 레벨업";
  startBtn.textContent = "시작하기";
}

resize();
// 시작 화면에서도 쥐 한 마리가 보이도록
mice.push(spawnMouse());
requestAnimationFrame(loop);
