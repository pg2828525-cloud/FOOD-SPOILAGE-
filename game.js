// Phase 12: Dynamic Hazards
// Adds moving hazards (buzzing pests & rolling mold spores) that patrol the playing area
// and reduce player energy on collision with a brief invulnerability cooldown.

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const consumeBtn = document.getElementById("consumeBtn");
const storeBtn = document.getElementById("storeBtn");
const levelBtn = document.getElementById("levelBtn");
const restartBtn = document.getElementById("restartBtn");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

const LEVEL_GOALS = {
  1: { consumeTarget: 2, storeTarget: 2, minEnergyTarget: 40, timeLimit: 90 },
  2: { consumeTarget: 3, storeTarget: 4, minEnergyTarget: 50, timeLimit: 110 },
};

const gameState = {
  phase: 17,
  level: 1,
  screen: "playing", // "playing" | "levelComplete" | "gameover"
  gameoverReason: "energy", // "energy" | "time"
  time: 0,
  lastTimestamp: 0,
  timeRemaining: 90,
  collected: 0,
  inventoryCapacity: 3,
  consumedCount: 0,
  storedCount: 0,
  score: 0,
  energy: 75,
  maxEnergy: 100,
  energyDrainRate: 2.5, // energy lost per second
  inventoryFullPopupCooldown: 0,
};

// Active storage areas (Level 1 has 1 fridge; Level 2 adds a second Chiller on the left)
const storageAreas = [
  { id: "fridge-right", label: "STORAGE", x: 805, y: 255, width: 130, height: 155, interactRadius: 110, stored: 0 },
];
const level2LeftStorage = {
  id: "chiller-left",
  label: "CHILLER",
  x: 25,
  y: 255,
  width: 120,
  height: 155,
  interactRadius: 110,
  stored: 0,
};

function getActiveStorages() {
  return gameState.level === 2 ? [level2LeftStorage, storageAreas[0]] : [storageAreas[0]];
}

function getLevelGoals() {
  return LEVEL_GOALS[gameState.level] || LEVEL_GOALS[1];
}

// Static obstacles (carefully placed so there is a clear path to every food item and Storage)
const obstacles = [
  { id: "crate-1", kind: "crate", x: 215, y: 405, width: 56, height: 42 },
  { id: "wall-1", kind: "wall", x: 405, y: 382, width: 110, height: 30 },
  { id: "box-1", kind: "box", x: 600, y: 465, width: 64, height: 40 },
];

// Storage area (cooling pantry / fridge on the right side of the countertop)
const storageArea = {
  x: 805,
  y: 255,
  width: 130,
  height: 155,
  interactRadius: 110,
};

const pickupPopups = [];
const particles = [];

// --- Phase 19: Web Audio Sound Effects (zero external files) ---
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = "sine", volume = 0.08, delay = 0, slideTo = null) {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;

  const now = ctxAudio.currentTime + delay;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctxAudio.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playSound(kind) {
  switch (kind) {
    case "collect":
      playTone(520, 0.09, "triangle", 0.09, 0, 740);
      playTone(780, 0.12, "sine", 0.07, 0.06);
      break;
    case "consume":
      playTone(380, 0.09, "sine", 0.09, 0, 520);
      playTone(540, 0.16, "triangle", 0.08, 0.08, 720);
      break;
    case "store":
      playTone(440, 0.08, "square", 0.05, 0);
      playTone(660, 0.14, "sine", 0.08, 0.06, 880);
      break;
    case "spoil":
      playTone(210, 0.22, "sawtooth", 0.05, 0, 110);
      break;
    case "hit":
      playTone(160, 0.18, "sawtooth", 0.08, 0, 70);
      break;
    case "win":
      playTone(523, 0.12, "triangle", 0.08, 0);
      playTone(659, 0.12, "triangle", 0.08, 0.1);
      playTone(784, 0.22, "triangle", 0.09, 0.2);
      break;
    case "lose":
      playTone(320, 0.18, "sawtooth", 0.06, 0, 220);
      playTone(220, 0.28, "sawtooth", 0.06, 0.16, 130);
      break;
  }
}

function spawnParticles(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 45 + Math.random() * 90;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 35,
      size: 3 + Math.random() * 3.5,
      color,
      life: 0.55 + Math.random() * 0.35,
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

function drawParticles() {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Movement boundaries (keep player within the canvas and on the countertop area)
const BOUNDS = {
  minX: 20,
  maxX: GAME_WIDTH - 20,
  minY: 365,
  maxY: GAME_HEIGHT - 20,
};

// Dynamic hazards that patrol across the countertop playing area
const hazards = [
  { id: "fly-1", kind: "fly", x: 180, y: 405, vx: 135, vy: 0, radius: 14, minX: 120, maxX: 780, minY: 385, maxY: 500 },
  { id: "spore-1", kind: "spore", x: 520, y: 465, vx: 0, vy: 95, radius: 15, minX: 120, maxX: 780, minY: 385, maxY: 505 },
  { id: "fly-2", kind: "fly", x: 700, y: 490, vx: -155, vy: 0, radius: 14, minX: 120, maxX: 780, minY: 385, maxY: 505, minLevel: 2 },
];

// Player character (kitchen keeper / chef)
const player = {
  x: GAME_WIDTH / 2,
  y: 455,
  width: 48,
  height: 76,
  speed: 280, // pixels per second
  facing: 1, // 1 = right, -1 = left
  isMoving: false,
  walkCycle: 0,
  hitCooldown: 0,
};

// Keyboard input state
const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
};

function handleKeyChange(event, isPressed) {
  switch (event.key) {
    case "ArrowLeft":
    case "a":
    case "A":
      keys.left = isPressed;
      if (event.key.startsWith("Arrow")) event.preventDefault();
      break;
    case "ArrowRight":
    case "d":
    case "D":
      keys.right = isPressed;
      if (event.key.startsWith("Arrow")) event.preventDefault();
      break;
    case "ArrowUp":
    case "w":
    case "W":
      keys.up = isPressed;
      if (event.key.startsWith("Arrow")) event.preventDefault();
      break;
    case "ArrowDown":
    case "s":
    case "S":
      keys.down = isPressed;
      if (event.key.startsWith("Arrow")) event.preventDefault();
      break;
  }
}

function consumeFood() {
  if (gameState.screen !== "playing") return;

  if (gameState.collected <= 0) {
    pickupPopups.push({
      x: player.x,
      y: player.y - 86,
      text: "No food to eat!",
      life: 0.9,
    });
    return;
  }

  if (gameState.energy >= gameState.maxEnergy) {
    pickupPopups.push({
      x: player.x,
      y: player.y - 86,
      text: "Energy is full!",
      life: 0.9,
    });
    return;
  }

  gameState.collected -= 1;
  gameState.consumedCount += 1;
  const gain = 20;
  gameState.energy = Math.min(gameState.maxEnergy, gameState.energy + gain);

  playSound("consume");
  spawnParticles(player.x, player.y - 45, "#7be37d", 12);

  pickupPopups.push({
    x: player.x,
    y: player.y - 86,
    text: `+${gain} Energy!`,
    life: 1.0,
  });

  checkLevelCompletion();
}

function getNearestStorage() {
  for (const unit of getActiveStorages()) {
    const centerX = unit.x + unit.width / 2;
    const frontY = unit.y + unit.height;
    if (Math.hypot(player.x - centerX, player.y - frontY) <= unit.interactRadius) {
      return unit;
    }
  }
  return null;
}

function isNearStorage() {
  return getNearestStorage() !== null;
}

function storeFood() {
  if (gameState.screen !== "playing") return;

  const targetStorage = getNearestStorage();
  if (!targetStorage) {
    pickupPopups.push({
      x: player.x,
      y: player.y - 86,
      text: "Move closer to Storage!",
      life: 0.9,
    });
    return;
  }

  if (gameState.collected <= 0) {
    pickupPopups.push({
      x: player.x,
      y: player.y - 86,
      text: "No food to store!",
      life: 0.9,
    });
    return;
  }

  gameState.collected -= 1;
  gameState.storedCount += 1;
  targetStorage.stored += 1;
  gameState.score += 25;

  playSound("store");
  spawnParticles(targetStorage.x + targetStorage.width / 2, targetStorage.y + 80, "#8bc8ff", 14);

  pickupPopups.push({
    x: targetStorage.x + targetStorage.width / 2,
    y: targetStorage.y - 8,
    text: `Stored! +25 pts`,
    life: 1.0,
  });

  checkLevelCompletion();
}

function checkLevelCompletion() {
  const goals = getLevelGoals();
  const target1Met = gameState.storedCount >= goals.storeTarget;
  const target2Met = gameState.energy >= goals.minEnergyTarget;
  if (gameState.screen === "playing" && target1Met && target2Met) {
    gameState.screen = "levelComplete";
  }
}

function loadLevel(levelNumber) {
  gameState.level = levelNumber;
  if (levelBtn) {
    levelBtn.textContent = levelNumber === 1 ? "Switch to Level 2" : "Switch to Level 1";
  }
  resetLevel();
}

function resetLevel() {
  const goals = getLevelGoals();
  gameState.screen = "playing";
  gameState.gameoverReason = "energy";
  gameState.timeRemaining = goals.timeLimit;
  gameState.collected = 0;
  gameState.consumedCount = 0;
  gameState.storedCount = 0;
  gameState.score = 0;
  gameState.energy = 75;
  pickupPopups.length = 0;
  particles.length = 0;

  storageAreas[0].stored = 0;
  level2LeftStorage.stored = 0;

  player.x = GAME_WIDTH / 2;
  player.y = 455;
  player.facing = 1;
  player.walkCycle = 0;
  player.hitCooldown = 0;

  for (const food of allFoods) {
    food.collected = false;
    food.freshness = 100;
    food.spoiled = false;
    food.spoilPenalized = false;
  }
}

function drawStorageArea() {
  const nearest = getNearestStorage();

  for (const unit of getActiveStorages()) {
    const { x, y, width, height, label, stored } = unit;
    const near = nearest && nearest.id === unit.id;

    ctx.save();

    // Drop shadow on countertop/wall
    ctx.fillStyle = "rgba(35, 20, 10, 0.25)";
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 6, width, height, 14);
    ctx.fill();

    // Highlight ring when player is near
    if (near) {
      ctx.strokeStyle = "#8bc8ff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x - 4, y - 4, width + 8, height + 8, 16);
      ctx.stroke();
    }

    // Fridge / chiller body
    const bodyGrad = ctx.createLinearGradient(x, y, x + width, y);
    if (unit.id === "chiller-left") {
      bodyGrad.addColorStop(0, "#d7eef7");
      bodyGrad.addColorStop(1, "#a9d2e3");
    } else {
      bodyGrad.addColorStop(0, "#e6f0f7");
      bodyGrad.addColorStop(1, "#c8dce9");
    }
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "#6a8ba1";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 12);
    ctx.fill();
    ctx.stroke();

    // Freezer / upper door line
    ctx.strokeStyle = "#8faabf";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 50);
    ctx.lineTo(x + width - 6, y + 50);
    ctx.stroke();

    // Door handles
    ctx.fillStyle = "#5c7a8f";
    ctx.beginPath();
    ctx.roundRect(x + 14, y + 18, 8, 22, 4);
    ctx.roundRect(x + 14, y + 64, 8, 38, 4);
    ctx.fill();

    // Header label
    ctx.fillStyle = "#2b4659";
    ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + width / 2 + 6, y + 32);

    // Stored quantity badge
    ctx.fillStyle = unit.id === "chiller-left" ? "#1c7a91" : "#2a6db0";
    ctx.beginPath();
    ctx.roundRect(x + 32, y + 72, width - 50, 46, 10);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${stored}`, x + 32 + (width - 50) / 2, y + 102);

    ctx.fillStyle = "#dceeff";
    ctx.font = "600 10px system-ui, -apple-system, sans-serif";
    ctx.fillText("STORED", x + 32 + (width - 50) / 2, y + 134);

    // Context prompt when near
    if (near) {
      ctx.fillStyle = "rgba(44, 32, 22, 0.85)";
      ctx.beginPath();
      ctx.roundRect(x + 4, y - 30, width - 8, 24, 6);
      ctx.fill();
      ctx.fillStyle = "#fff6e5";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.fillText("Press F to Store", x + width / 2, y - 14);
    }

    ctx.restore();
  }
}

if (consumeBtn) {
  consumeBtn.addEventListener("click", consumeFood);
}
if (storeBtn) {
  storeBtn.addEventListener("click", storeFood);
}
if (levelBtn) {
  levelBtn.addEventListener("click", () => {
    loadLevel(gameState.level === 1 ? 2 : 1);
  });
}
if (restartBtn) {
  restartBtn.addEventListener("click", resetLevel);
}

window.addEventListener("keydown", (e) => {
  handleKeyChange(e, true);
  if (!e.repeat && (e.key === "e" || e.key === "E" || e.key === " ")) {
    if (e.key === " ") e.preventDefault();
    consumeFood();
  }
  if (!e.repeat && (e.key === "f" || e.key === "F")) {
    storeFood();
  }
  if (!e.repeat && (e.key === "r" || e.key === "R") && gameState.screen !== "playing") {
    resetLevel();
  }
});
window.addEventListener("keyup", (e) => handleKeyChange(e, false));

function isHazardActive(hazard) {
  return !hazard.minLevel || hazard.minLevel <= gameState.level;
}

function updateHazards(dt) {
  if (player.hitCooldown > 0) {
    player.hitCooldown = Math.max(0, player.hitCooldown - dt);
  }

  for (const h of hazards) {
    if (!isHazardActive(h)) continue;

    h.x += h.vx * dt;
    h.y += h.vy * dt;

    if (h.x - h.radius < h.minX) {
      h.x = h.minX + h.radius;
      h.vx = Math.abs(h.vx);
    } else if (h.x + h.radius > h.maxX) {
      h.x = h.maxX - h.radius;
      h.vx = -Math.abs(h.vx);
    }

    if (h.y - h.radius < h.minY) {
      h.y = h.minY + h.radius;
      h.vy = Math.abs(h.vy);
    } else if (h.y + h.radius > h.maxY) {
      h.y = h.maxY - h.radius;
      h.vy = -Math.abs(h.vy);
    }

    // Player vs Hazard collision check
    const dist = Math.hypot(player.x - h.x, (player.y - 24) - h.y);
    if (dist < h.radius + 20 && player.hitCooldown <= 0) {
      const damage = 15;
      gameState.energy = Math.max(0, gameState.energy - damage);
      player.hitCooldown = 1.2;

      playSound("hit");
      spawnParticles(player.x, player.y - 30, "#ff6b6b", 12);

      pickupPopups.push({
        x: player.x,
        y: player.y - 86,
        text: `-${damage} Energy!`,
        life: 1.0,
      });

      if (gameState.energy <= 0 && gameState.screen === "playing") {
        playSound("lose");
        gameState.gameoverReason = "energy";
        gameState.screen = "gameover";
      }
    }
  }
}

function drawHazard(h) {
  ctx.save();
  ctx.translate(h.x, h.y);

  // Ground shadow
  ctx.fillStyle = "rgba(35, 20, 10, 0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 10, h.radius * 0.9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (h.kind === "fly") {
    const bob = Math.sin(gameState.time * 18 + h.x * 0.1) * 3;
    ctx.translate(0, bob);

    // Flapping wings
    const wingSpread = Math.abs(Math.sin(gameState.time * 28)) * 7 + 5;
    ctx.fillStyle = "rgba(235, 245, 255, 0.85)";
    ctx.beginPath();
    ctx.ellipse(-8, -8, wingSpread, 5, -0.5, 0, Math.PI * 2);
    ctx.ellipse(8, -8, wingSpread, 5, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = "#2b2623";
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Red eyes
    ctx.fillStyle = "#e03c3c";
    const dir = h.vx >= 0 ? 1 : -1;
    ctx.beginPath();
    ctx.arc(dir * 9, -2, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Pulsing mold spore hazard
    const pulse = 1 + Math.sin(gameState.time * 6) * 0.08;
    ctx.scale(pulse, pulse);

    ctx.fillStyle = "rgba(110, 168, 48, 0.35)";
    ctx.beginPath();
    ctx.arc(0, 0, h.radius + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#5b8a2a";
    ctx.strokeStyle = "#345215";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spore dots
    ctx.fillStyle = "#a3d95b";
    ctx.beginPath();
    ctx.arc(-5, -4, 3.5, 0, Math.PI * 2);
    ctx.arc(5, 3, 3, 0, Math.PI * 2);
    ctx.arc(2, -7, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function updateTimer(dt) {
  gameState.timeRemaining = Math.max(0, gameState.timeRemaining - dt);
  if (gameState.timeRemaining <= 0 && gameState.screen === "playing") {
    gameState.gameoverReason = "time";
    gameState.screen = "gameover";
  }
}

function updateEnergy(dt) {
  gameState.energy = Math.max(0, gameState.energy - gameState.energyDrainRate * dt);
  if (gameState.energy <= 0 && gameState.screen === "playing") {
    gameState.gameoverReason = "energy";
    gameState.screen = "gameover";
  }
}

function drawObstacle(obs) {
  ctx.save();

  // Ground shadow
  ctx.fillStyle = "rgba(35, 20, 10, 0.28)";
  ctx.beginPath();
  ctx.roundRect(obs.x + 4, obs.y + 4, obs.width, obs.height, 6);
  ctx.fill();

  if (obs.kind === "crate") {
    ctx.fillStyle = "#b37c42";
    ctx.strokeStyle = "#6e4620";
    ctx.lineWidth = 2;
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
    ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
    // Cross slats
    ctx.beginPath();
    ctx.moveTo(obs.x, obs.y);
    ctx.lineTo(obs.x + obs.width, obs.y + obs.height);
    ctx.moveTo(obs.x + obs.width, obs.y);
    ctx.lineTo(obs.x, obs.y + obs.height);
    ctx.stroke();
  } else if (obs.kind === "wall") {
    ctx.fillStyle = "#7a6f66";
    ctx.strokeStyle = "#4d443d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y, obs.width, obs.height, 5);
    ctx.fill();
    ctx.stroke();
    // Top highlight
    ctx.fillStyle = "#9e9186";
    ctx.fillRect(obs.x + 4, obs.y + 3, obs.width - 8, 7);
  } else {
    // Cardboard pantry box
    ctx.fillStyle = "#c99b63";
    ctx.strokeStyle = "#8a6234";
    ctx.lineWidth = 2;
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
    ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);
    // Tape stripe
    ctx.fillStyle = "#e5c89e";
    ctx.fillRect(obs.x + obs.width / 2 - 5, obs.y, 10, obs.height);
  }

  ctx.restore();
}

function resolveObstacleCollision(prevX, prevY) {
  const halfW = player.width * 0.42;
  const footH = 14; // collision footprint at player's feet

  for (const obs of obstacles) {
    const pLeft = player.x - halfW;
    const pRight = player.x + halfW;
    const pTop = player.y - footH;
    const pBottom = player.y;

    const overlaps =
      pRight > obs.x &&
      pLeft < obs.x + obs.width &&
      pBottom > obs.y &&
      pTop < obs.y + obs.height;

    if (!overlaps) continue;

    // Resolve along X or Y depending on previous position so player slides smoothly
    const prevLeft = prevX - halfW;
    const prevRight = prevX + halfW;
    const prevTop = prevY - footH;
    const prevBottom = prevY;

    const wasLeft = prevRight <= obs.x;
    const wasRight = prevLeft >= obs.x + obs.width;
    const wasAbove = prevBottom <= obs.y;
    const wasBelow = prevTop >= obs.y + obs.height;

    if (wasLeft) {
      player.x = obs.x - halfW;
    } else if (wasRight) {
      player.x = obs.x + obs.width + halfW;
    } else if (wasAbove) {
      player.y = obs.y;
    } else if (wasBelow) {
      player.y = obs.y + obs.height + footH;
    }
  }
}

function updatePlayer(dt) {
  let dx = 0;
  let dy = 0;

  if (keys.left) dx -= 1;
  if (keys.right) dx += 1;
  if (keys.up) dy -= 1;
  if (keys.down) dy += 1;

  // Normalize diagonal movement so it isn't faster
  if (dx !== 0 && dy !== 0) {
    const invLen = 1 / Math.SQRT2;
    dx *= invLen;
    dy *= invLen;
  }

  player.isMoving = dx !== 0 || dy !== 0;

  if (dx !== 0) {
    player.facing = dx > 0 ? 1 : -1;
  }

  const prevX = player.x;
  const prevY = player.y;

  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;

  // Prevent passing through static obstacles
  resolveObstacleCollision(prevX, prevY);

  // Clamp player position to movement boundaries
  const halfW = player.width / 2;
  player.x = Math.max(BOUNDS.minX + halfW, Math.min(BOUNDS.maxX - halfW, player.x));
  player.y = Math.max(BOUNDS.minY, Math.min(BOUNDS.maxY, player.y));

  if (player.isMoving) {
    player.walkCycle += dt * 12;
  } else {
    player.walkCycle = 0;
  }
}

function drawPlayer() {
  const { x, y, facing, isMoving, walkCycle } = player;
  const bob = isMoving ? Math.abs(Math.sin(walkCycle)) * 4 : 0;
  const footSwing = isMoving ? Math.sin(walkCycle) * 6 : 0;

  ctx.save();
  ctx.translate(x, y);

  // Ground shadow
  ctx.fillStyle = "rgba(35, 20, 10, 0.32)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Slight bobbing animation when walking
  ctx.translate(0, -bob);

  // Shoes / feet
  ctx.fillStyle = "#3b2a1e";
  ctx.beginPath();
  ctx.roundRect(-16 - footSwing * 0.4, -10, 14, 10, 4);
  ctx.roundRect(2 + footSwing * 0.4, -10, 14, 10, 4);
  ctx.fill();

  // Body (shirt)
  ctx.fillStyle = "#3f7d6e";
  ctx.beginPath();
  ctx.roundRect(-18, -46, 36, 38, 10);
  ctx.fill();

  // Apron
  ctx.fillStyle = "#f7f0e1";
  ctx.beginPath();
  ctx.roundRect(-13, -38, 26, 28, 6);
  ctx.fill();
  ctx.strokeStyle = "#d9cbb3";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Apron pocket
  ctx.fillStyle = "#e7d8be";
  ctx.fillRect(-7, -24, 14, 8);

  // Head
  ctx.fillStyle = "#f1c29b";
  ctx.beginPath();
  ctx.arc(0, -56, 16, 0, Math.PI * 2);
  ctx.fill();

  // Eyes (shifted slightly toward facing direction)
  const eyeOffsetX = facing * 4;
  ctx.fillStyle = "#2b1f17";
  ctx.beginPath();
  ctx.arc(-5 + eyeOffsetX, -57, 2.3, 0, Math.PI * 2);
  ctx.arc(5 + eyeOffsetX, -57, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Smile
  ctx.strokeStyle = "#8a563c";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(eyeOffsetX * 0.6, -53, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Chef hat
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(-7, -75, 9, 0, Math.PI * 2);
  ctx.arc(0, -79, 10, 0, Math.PI * 2);
  ctx.arc(7, -75, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-14, -74, 28, 10);
  ctx.strokeStyle = "#dfd5c3";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-14, -74, 28, 10);

  ctx.restore();
}

function isFoodActive(food) {
  return !food.minLevel || food.minLevel <= gameState.level;
}

function checkFoodCollection() {
  const collectRadius = 42;
  for (const food of allFoods) {
    if (!isFoodActive(food) || food.collected || food.y < 300) continue; // only collect reachable countertop/ground food
    const dx = player.x - food.x;
    const dy = (player.y - 12) - food.y;
    const distance = Math.hypot(dx, dy);

    if (distance <= collectRadius) {
      if (gameState.collected >= gameState.inventoryCapacity) {
        if (gameState.inventoryFullPopupCooldown <= 0) {
          pickupPopups.push({
            x: player.x,
            y: player.y - 86,
            text: `Inventory Full! (${gameState.collected}/${gameState.inventoryCapacity})`,
            life: 0.9,
          });
          gameState.inventoryFullPopupCooldown = 1.0;
        }
        continue;
      }

      food.collected = true;
      gameState.collected += 1;
      const pts = food.spoiled ? -10 : 10;
      gameState.score = Math.max(0, gameState.score + pts);
      playSound(food.spoiled ? "spoil" : "collect");
      spawnParticles(food.x, food.y - 12, food.spoiled ? "#86a84e" : "#ffe082", 10);
      pickupPopups.push({
        x: food.x,
        y: food.y - 24,
        text: pts > 0 ? `+${pts} pts (${food.name})` : `${pts} pts (Spoiled!)`,
        life: 1.0,
      });
    }
  }
}

function updatePopups(dt) {
  for (let i = pickupPopups.length - 1; i >= 0; i--) {
    const popup = pickupPopups[i];
    popup.y -= 42 * dt;
    popup.life -= dt * 1.1;
    if (popup.life <= 0) {
      pickupPopups.splice(i, 1);
    }
  }
}

function drawPopups() {
  ctx.save();
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  for (const popup of pickupPopups) {
    ctx.globalAlpha = Math.max(0, popup.life);
    ctx.fillStyle = "#2c2016";
    ctx.fillText(popup.text, popup.x + 1, popup.y + 1);
    ctx.fillStyle = "#fff6a8";
    ctx.fillText(popup.text, popup.x, popup.y);
  }
  ctx.restore();
}

function drawHUD() {
  const remainingFresh = freshFoods.filter((f) => !f.collected).length;
  const remainingStored = storedFoods.filter((f) => !f.collected).length;

  if (consumeBtn) {
    consumeBtn.disabled = gameState.collected <= 0 || gameState.energy >= gameState.maxEnergy;
  }
  if (storeBtn) {
    storeBtn.disabled = gameState.collected <= 0 || !isNearStorage();
  }

  ctx.save();
  ctx.fillStyle = "rgba(44, 32, 22, 0.78)";
  ctx.strokeStyle = "#d9b382";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(16, 16, 330, 124, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fff6e5";
  ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
  ctx.fillText(`FOOD SPOILAGE — Lvl ${gameState.level}`, 30, 38);

  ctx.fillStyle = "#ffe082";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`Score: ${gameState.score}`, 332, 38);
  ctx.textAlign = "left";

  // Energy bar
  const energyRatio = gameState.energy / gameState.maxEnergy;
  ctx.fillStyle = "#e5c290";
  ctx.font = "600 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Energy: ${Math.round(gameState.energy)} / ${gameState.maxEnergy}`, 30, 60);

  const barX = 148;
  const barY = 48;
  const barW = 180;
  const barH = 14;
  ctx.fillStyle = "#241a12";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 6);
  ctx.fill();

  const fillColor = energyRatio > 0.5 ? "#57c25b" : energyRatio > 0.25 ? "#f0b429" : "#e05252";
  ctx.fillStyle = fillColor;
  if (energyRatio > 0) {
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * energyRatio, barH, 6);
    ctx.fill();
  }
  ctx.strokeStyle = "#d9b382";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 6);
  ctx.stroke();

  ctx.fillStyle = "#ffe082";
  ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Available: ${gameState.collected}/${gameState.inventoryCapacity}`, 30, 86);

  // Inventory slot indicator boxes
  for (let i = 0; i < gameState.inventoryCapacity; i++) {
    const sx = 152 + i * 20;
    const sy = 75;
    ctx.fillStyle = i < gameState.collected ? "#ffe082" : "#241a12";
    ctx.strokeStyle = "#d9b382";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx, sy, 14, 14, 3);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = "#9be28d";
  ctx.font = "600 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(`● Consumed: ${gameState.consumedCount}`, 30, 110);
  ctx.fillStyle = "#8bc8ff";
  ctx.fillText(`● Stored: ${gameState.storedCount}`, 150, 110);

  // Average freshness of remaining uncollected countertop food
  const activeCounterFoods = allFoods.filter((f) => isFoodActive(f) && !f.collected && f.y >= 300);
  const avgFreshness =
    activeCounterFoods.length > 0
      ? activeCounterFoods.reduce((sum, f) => sum + f.freshness, 0) / activeCounterFoods.length
      : 0;

  ctx.fillStyle = "#e5c290";
  ctx.font = "600 12px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Avg Freshness: ${Math.round(avgFreshness)}%`, 30, 128);

  // Top-center Countdown Timer pill
  const mins = Math.floor(gameState.timeRemaining / 60);
  const secs = Math.floor(gameState.timeRemaining % 60);
  const timeText = `${mins}:${secs.toString().padStart(2, "0")}`;
  const isLow = gameState.timeRemaining <= 10;
  const isWarn = gameState.timeRemaining <= 20;

  ctx.fillStyle = isLow
    ? "rgba(168, 36, 36, 0.9)"
    : isWarn
      ? "rgba(168, 110, 20, 0.88)"
      : "rgba(44, 32, 22, 0.82)";
  ctx.strokeStyle = isLow ? "#ff8a8a" : isWarn ? "#ffe082" : "#d9b382";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(GAME_WIDTH / 2 - 62, 16, 124, 48, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#e5c290";
  ctx.font = "600 10px system-ui, -apple-system, sans-serif";
  ctx.fillText("TIME LEFT", GAME_WIDTH / 2, 32);
  ctx.fillStyle = "#fff6e5";
  ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(timeText, GAME_WIDTH / 2, 54);
  ctx.textAlign = "left";

  // Top-right Objectives panel
  const goals = getLevelGoals();
  const objW = 290;
  const objX = GAME_WIDTH - objW - 16;
  const objY = 16;
  ctx.fillStyle = "rgba(44, 32, 22, 0.78)";
  ctx.strokeStyle = "#d9b382";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(objX, objY, objW, 88, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fff6e5";
  ctx.font = "bold 14px system-ui, -apple-system, sans-serif";
  ctx.fillText(`DUAL TARGETS — LEVEL ${gameState.level}`, objX + 16, objY + 26);

  const storeDone = gameState.storedCount >= goals.storeTarget;
  const energyDone = gameState.energy >= goals.minEnergyTarget;

  ctx.font = "600 13px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = storeDone ? "#9be28d" : "#8bc8ff";
  ctx.fillText(
    `${storeDone ? "✓" : "1."} Collect & Store: ${gameState.storedCount} / ${goals.storeTarget}`,
    objX + 16,
    objY + 52
  );

  ctx.fillStyle = energyDone ? "#9be28d" : "#ffe082";
  ctx.fillText(
    `${energyDone ? "✓" : "2."} Keep Energy ≥ ${goals.minEnergyTarget} (${Math.round(gameState.energy)})`,
    objX + 16,
    objY + 74
  );

  ctx.restore();
}

function drawEndOverlay() {
  const goals = getLevelGoals();
  const isWin = gameState.screen === "levelComplete";
  const cardW = 460;
  const cardH = 190;
  const cardX = (GAME_WIDTH - cardW) / 2;
  const cardY = (GAME_HEIGHT - cardH) / 2 - 20;

  ctx.save();
  ctx.fillStyle = "rgba(20, 14, 10, 0.55)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "rgba(44, 32, 22, 0.94)";
  ctx.strokeStyle = isWin ? "#9be28d" : "#e05252";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = isWin ? "#9be28d" : "#ff8a8a";
  ctx.font = "bold 34px system-ui, -apple-system, sans-serif";
  const headline = isWin
    ? `VICTORY! — LEVEL ${gameState.level}`
    : gameState.gameoverReason === "time"
      ? "GAME OVER — TIME'S UP!"
      : gameState.gameoverReason === "spoiled"
        ? "GAME OVER — FOOD SPOILED!"
        : "GAME OVER — NO ENERGY!";
  ctx.fillText(headline, GAME_WIDTH / 2, cardY + 58);

  ctx.fillStyle = "#fff6e5";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Score: ${gameState.score}   •   Consumed: ${gameState.consumedCount}   •   Stored: ${gameState.storedCount}`,
    GAME_WIDTH / 2,
    cardY + 105
  );

  ctx.fillStyle = "#ffe082";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    isWin && gameState.level === 1
      ? "Press R to Restart  •  Click 'Switch to Level 2'"
      : `Press R to Restart Level ${gameState.level}`,
    GAME_WIDTH / 2,
    cardY + 150
  );
  ctx.restore();
}

// --- Phase 3: Food Objects (Fresh & Stored) ---

const freshFoods = [
  { id: "apple-1", type: "apple", name: "Fresh Apple", category: "fresh", x: 150, y: 425, freshness: 100 },
  { id: "tomato-1", type: "tomato", name: "Fresh Tomato", category: "fresh", x: 310, y: 475, freshness: 100 },
  { id: "bread-1", type: "bread", name: "Fresh Bread", category: "fresh", x: 640, y: 420, freshness: 100 },
  { id: "cheese-1", type: "cheese", name: "Fresh Cheese", category: "fresh", x: 810, y: 485, freshness: 100 },
  { id: "fish-1", type: "fish", name: "Fresh Fish", category: "fresh", x: 520, y: 495, freshness: 100 },
  // Extra food items available in Level 2
  { id: "apple-2", type: "apple", name: "Crisp Apple", category: "fresh", x: 270, y: 420, freshness: 100, minLevel: 2 },
  { id: "bread-2", type: "bread", name: "Warm Loaf", category: "fresh", x: 430, y: 495, freshness: 100, minLevel: 2 },
  { id: "tomato-2", type: "tomato", name: "Ripe Tomato", category: "fresh", x: 705, y: 495, freshness: 100, minLevel: 2 },
];

const storedFoods = [
  { id: "milk-1", type: "milk", name: "Stored Milk", category: "stored", x: 190, y: 150, freshness: 100 },
  { id: "jar-1", type: "jar", name: "Pickled Jar", category: "stored", x: 360, y: 150, freshness: 100 },
  { id: "can-1", type: "can", name: "Canned Soup", category: "stored", x: 540, y: 150, freshness: 100 },
  { id: "cereal-1", type: "box", name: "Grain Box", category: "stored", x: 720, y: 150, freshness: 100 },
  { id: "milk-2", type: "milk", name: "Stored Milk", category: "stored", x: 735, y: 415, freshness: 100 },
];

const allFoods = [...freshFoods, ...storedFoods];

function getFreshnessInfo(food) {
  if (food.spoiled || food.freshness <= 0) {
    return { label: "SPOILED", color: "#d94343", textColor: "#a82424" };
  }
  if (food.freshness < 25) {
    return { label: "STALE", color: "#e67e22", textColor: "#a8520b" };
  }
  if (food.freshness < 50) {
    return { label: "AGING", color: "#f0b429", textColor: "#8f650a" };
  }
  if (food.freshness < 75) {
    return { label: "GOOD", color: "#8bc34a", textColor: "#3d6e17" };
  }
  return { label: food.category === "fresh" ? "FRESH" : "STORED", color: "#45b84b", textColor: "#246e28" };
}

function checkCriticalFailure() {
  if (gameState.screen !== "playing") return;
  const goals = getLevelGoals();
  const unspoiledOnCounter = allFoods.filter(
    (f) => isFoodActive(f) && !f.collected && !f.spoiled && f.y >= 300
  ).length;
  const maxPossibleStored = gameState.storedCount + gameState.collected + unspoiledOnCounter;

  if (maxPossibleStored < goals.storeTarget) {
    gameState.gameoverReason = "spoiled";
    gameState.screen = "gameover";
  }
}

function updateSpoilage(dt) {
  for (const food of allFoods) {
    if (!isFoodActive(food) || food.collected) continue;

    // Food left outside storage (countertop) spoils much faster than shelf/stored food
    const isOutsideStorage = food.y >= 300;
    const decayRate = isOutsideStorage ? 8.0 : 1.2;
    food.freshness = Math.max(0, food.freshness - decayRate * dt);
    if (food.freshness <= 0 && !food.spoiled) {
      food.spoiled = true;
      if (!food.spoilPenalized) {
        food.spoilPenalized = true;
        gameState.score = Math.max(0, gameState.score - 15);
        playSound("spoil");
        spawnParticles(food.x, food.y - 16, "#7a9e3a", 8);
        pickupPopups.push({
          x: food.x,
          y: food.y - 36,
          text: "Spoiled! -15 pts",
          life: 1.1,
        });
      }
      checkCriticalFailure();
    }
  }
}

function drawFoodShape(food) {
  ctx.save();
  ctx.translate(food.x, food.y);

  // Subtle shadow under each item
  ctx.fillStyle = "rgba(35, 20, 10, 0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dim slightly as food loses freshness
  if (food.spoiled) {
    ctx.globalAlpha = 0.72;
  } else if (food.freshness < 50) {
    ctx.globalAlpha = 0.88;
  }

  switch (food.type) {
    case "apple":
      // Stem & leaf
      ctx.strokeStyle = "#5c3a1e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(2, -33);
      ctx.stroke();
      ctx.fillStyle = "#4fa84d";
      ctx.beginPath();
      ctx.ellipse(8, -29, 7, 4, -0.4, 0, Math.PI * 2);
      ctx.fill();
      // Body
      ctx.fillStyle = "#d93b3b";
      ctx.beginPath();
      ctx.arc(-6, -14, 12, 0, Math.PI * 2);
      ctx.arc(6, -14, 12, 0, Math.PI * 2);
      ctx.fill();
      // Shine
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.beginPath();
      ctx.ellipse(-8, -19, 3, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;

    case "tomato":
      ctx.fillStyle = "#e84c2f";
      ctx.beginPath();
      ctx.ellipse(0, -13, 17, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3f8c3a";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(i * 8, -28);
        ctx.lineTo(i * 3, -21);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.ellipse(-6, -17, 4, 2.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      break;

    case "bread":
      ctx.fillStyle = "#c9853b";
      ctx.beginPath();
      ctx.roundRect(-22, -22, 44, 22, 10);
      ctx.fill();
      ctx.fillStyle = "#e0a55a";
      ctx.beginPath();
      ctx.roundRect(-18, -20, 36, 12, 6);
      ctx.fill();
      // Score marks
      ctx.strokeStyle = "#8a5320";
      ctx.lineWidth = 2;
      for (let sx = -10; sx <= 10; sx += 10) {
        ctx.beginPath();
        ctx.moveTo(sx - 3, -18);
        ctx.lineTo(sx + 3, -11);
        ctx.stroke();
      }
      break;

    case "cheese":
      ctx.fillStyle = "#f4c842";
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.lineTo(14, -22);
      ctx.lineTo(-20, -12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#c99b1e";
      ctx.lineWidth = 2;
      ctx.stroke();
      // Holes
      ctx.fillStyle = "#d9a923";
      ctx.beginPath();
      ctx.arc(-6, -6, 3.5, 0, Math.PI * 2);
      ctx.arc(6, -10, 2.5, 0, Math.PI * 2);
      ctx.arc(10, -4, 3, 0, Math.PI * 2);
      ctx.fill();
      break;

    case "fish":
      // Tail
      ctx.fillStyle = "#5c8eb8";
      ctx.beginPath();
      ctx.moveTo(14, -12);
      ctx.lineTo(26, -22);
      ctx.lineTo(26, -2);
      ctx.closePath();
      ctx.fill();
      // Body
      ctx.fillStyle = "#7fb2d9";
      ctx.beginPath();
      ctx.ellipse(-2, -12, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eye
      ctx.fillStyle = "#1c2b38";
      ctx.beginPath();
      ctx.arc(-13, -14, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;

    case "milk":
      // Carton body
      ctx.fillStyle = "#f2f6fa";
      ctx.strokeStyle = "#b8cce0";
      ctx.lineWidth = 1.5;
      ctx.fillRect(-13, -38, 26, 38);
      ctx.strokeRect(-13, -38, 26, 38);
      // Blue stripe
      ctx.fillStyle = "#4d94d6";
      ctx.fillRect(-13, -24, 26, 12);
      // Top flap
      ctx.fillStyle = "#dce8f2";
      ctx.beginPath();
      ctx.moveTo(-13, -38);
      ctx.lineTo(0, -48);
      ctx.lineTo(13, -38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;

    case "jar":
      // Glass jar
      ctx.fillStyle = "rgba(180, 224, 235, 0.72)";
      ctx.strokeStyle = "#7fa8b5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-13, -34, 26, 34, 6);
      ctx.fill();
      ctx.stroke();
      // Contents
      ctx.fillStyle = "#6e9e4a";
      ctx.beginPath();
      ctx.roundRect(-10, -24, 20, 21, 4);
      ctx.fill();
      // Lid
      ctx.fillStyle = "#c95b42";
      ctx.beginPath();
      ctx.roundRect(-14, -40, 28, 7, 2);
      ctx.fill();
      break;

    case "can":
      ctx.fillStyle = "#c4ccd4";
      ctx.strokeStyle = "#7e8891";
      ctx.lineWidth = 1.5;
      ctx.fillRect(-13, -30, 26, 30);
      ctx.strokeRect(-13, -30, 26, 30);
      // Label
      ctx.fillStyle = "#d95b43";
      ctx.fillRect(-13, -22, 26, 15);
      ctx.fillStyle = "#fff6e5";
      ctx.fillRect(-8, -17, 16, 4);
      // Top rim
      ctx.fillStyle = "#dfe5eb";
      ctx.beginPath();
      ctx.ellipse(0, -30, 13, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;

    case "box":
      ctx.fillStyle = "#d9a441";
      ctx.strokeStyle = "#9c6f1f";
      ctx.lineWidth = 1.5;
      ctx.fillRect(-16, -42, 32, 42);
      ctx.strokeRect(-16, -42, 32, 42);
      // Label band
      ctx.fillStyle = "#fff3d6";
      ctx.fillRect(-12, -28, 24, 14);
      ctx.fillStyle = "#9c6f1f";
      ctx.fillRect(-8, -23, 16, 4);
      break;
  }

  ctx.globalAlpha = 1;

  // Mold spots & wavy stink lines when spoiled
  if (food.spoiled) {
    ctx.fillStyle = "rgba(86, 118, 48, 0.85)";
    ctx.beginPath();
    ctx.arc(-8, -14, 3.5, 0, Math.PI * 2);
    ctx.arc(6, -10, 4, 0, Math.PI * 2);
    ctx.arc(1, -20, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Animated stink lines
    const wave = Math.sin(gameState.time * 5 + food.x) * 3;
    ctx.strokeStyle = "rgba(104, 138, 52, 0.75)";
    ctx.lineWidth = 2;
    for (const sx of [-7, 0, 7]) {
      ctx.beginPath();
      ctx.moveTo(sx, -34);
      ctx.quadraticCurveTo(sx + wave, -42, sx - wave, -50);
      ctx.stroke();
    }
  }

  // Freshness bar
  const freshnessInfo = getFreshnessInfo(food);
  const barW = 40;
  const barH = 5;
  const ratio = Math.max(0, Math.min(1, food.freshness / 100));
  ctx.fillStyle = "rgba(30, 20, 12, 0.78)";
  ctx.fillRect(-barW / 2, 4, barW, barH);
  ctx.fillStyle = freshnessInfo.color;
  ctx.fillRect(-barW / 2, 4, barW * ratio, barH);

  // Freshness indicator dot
  ctx.fillStyle = freshnessInfo.color;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(16, -34, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Level label + percentage beneath the freshness bar
  ctx.font = "600 10px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = freshnessInfo.textColor;
  ctx.fillText(
    food.spoiled ? "SPOILED" : `${freshnessInfo.label} ${Math.round(food.freshness)}%`,
    0,
    20
  );

  ctx.restore();
}

function drawWall() {
  // Warm cream pantry wall in Level 1; cool slate night-pantry wall in Level 2
  const wallGradient = ctx.createLinearGradient(0, 0, 0, 380);
  if (gameState.level === 2) {
    wallGradient.addColorStop(0, "#d7e1ea");
    wallGradient.addColorStop(1, "#b4c5d4");
  } else {
    wallGradient.addColorStop(0, "#f7f0e1");
    wallGradient.addColorStop(1, "#e7d8be");
  }
  ctx.fillStyle = wallGradient;
  ctx.fillRect(0, 0, GAME_WIDTH, 380);

  // Subtle tile grid on the backsplash area
  ctx.strokeStyle = "rgba(130, 105, 78, 0.14)";
  ctx.lineWidth = 1;
  const tileW = 60;
  const tileH = 36;
  const backsplashTop = 250;

  for (let y = backsplashTop; y < 380; y += tileH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();

    const rowOffset = ((y - backsplashTop) / tileH) % 2 === 0 ? 0 : tileW / 2;
    for (let x = -tileW; x < GAME_WIDTH + tileW; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x + rowOffset, y);
      ctx.lineTo(x + rowOffset, Math.min(y + tileH, 380));
      ctx.stroke();
    }
  }
}

function drawShelf() {
  // Simple wall shelf for visual depth
  ctx.fillStyle = "#b98d5c";
  ctx.fillRect(100, 150, 760, 16);
  ctx.fillStyle = "#8a6239";
  ctx.fillRect(100, 166, 760, 6);

  // Shelf brackets
  ctx.fillStyle = "#6e4e2e";
  ctx.fillRect(170, 172, 16, 28);
  ctx.fillRect(774, 172, 16, 28);
}

function drawCountertop() {
  // Countertop surface (warm wood in Level 1, dark slate oak in Level 2)
  const counterGradient = ctx.createLinearGradient(0, 380, 0, GAME_HEIGHT);
  if (gameState.level === 2) {
    counterGradient.addColorStop(0, "#5c6b78");
    counterGradient.addColorStop(0.18, "#43515c");
    counterGradient.addColorStop(1, "#2a333b");
  } else {
    counterGradient.addColorStop(0, "#a87444");
    counterGradient.addColorStop(0.18, "#8f5e34");
    counterGradient.addColorStop(1, "#5c3a1e");
  }
  ctx.fillStyle = counterGradient;
  ctx.fillRect(0, 380, GAME_WIDTH, GAME_HEIGHT - 380);

  // Top edge highlight
  ctx.fillStyle = gameState.level === 2 ? "#7f92a3" : "#c99663";
  ctx.fillRect(0, 380, GAME_WIDTH, 10);

  // Subtle wood grain lines
  ctx.strokeStyle = "rgba(60, 35, 15, 0.22)";
  ctx.lineWidth = 2;
  for (let y = 415; y < GAME_HEIGHT; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(GAME_WIDTH, y);
    ctx.stroke();
  }
}

function drawBasicGameScreen() {
  // Center banner card
  const cardW = 460;
  const cardH = 170;
  const cardX = (GAME_WIDTH - cardW) / 2;
  const cardY = (GAME_HEIGHT - cardH) / 2 - 40;

  ctx.save();
  ctx.fillStyle = "rgba(44, 32, 22, 0.78)";
  ctx.strokeStyle = "#d9b382";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.stroke();

  // Title text
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff6e5";
  ctx.font = "bold 44px system-ui, -apple-system, sans-serif";
  ctx.fillText("FOOD SPOILAGE", GAME_WIDTH / 2, cardY + 62);

  // Subtitle
  ctx.fillStyle = "#e5c290";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("Phase 1 — Game Setup Ready", GAME_WIDTH / 2, cardY + 112);

  // Soft pulsing prompt
  const alpha = 0.6 + 0.4 * Math.sin(gameState.time * 3);
  ctx.fillStyle = `rgba(255, 246, 229, ${alpha.toFixed(2)})`;
  ctx.font = "500 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("2D Canvas initialized (960 × 540)", GAME_WIDTH / 2, cardY + 144);
  ctx.restore();
}

function render(timestamp) {
  if (!gameState.lastTimestamp) {
    gameState.lastTimestamp = timestamp;
  }
  const dt = Math.min((timestamp - gameState.lastTimestamp) * 0.001, 0.05);
  gameState.lastTimestamp = timestamp;
  gameState.time = timestamp * 0.001;

  if (gameState.screen === "playing") {
    if (gameState.inventoryFullPopupCooldown > 0) {
      gameState.inventoryFullPopupCooldown = Math.max(0, gameState.inventoryFullPopupCooldown - dt);
    }
    updatePlayer(dt);
    updateTimer(dt);
    updateEnergy(dt);
    updateSpoilage(dt);
    updateHazards(dt);
    checkFoodCollection();
    updateParticles(dt);
    updatePopups(dt);
  }

  ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawWall();
  drawShelf();
  drawCountertop();

  if (gameState.screen === "title") {
    drawBasicGameScreen();
  } else {
    // Draw shelf foods (behind the player)
    const shelfFoods = allFoods.filter((f) => !f.collected && f.y < 300);
    for (const food of shelfFoods) {
      drawFoodShape(food);
    }

    // Draw storage area (fridge / pantry)
    drawStorageArea();

    // Depth-sort countertop foods, static obstacles, moving hazards, and the player by y coordinate
    const counterFoods = allFoods.filter((f) => isFoodActive(f) && !f.collected && f.y >= 300);
    const activeHazards = hazards.filter((h) => isHazardActive(h));
    const drawables = [
      ...counterFoods.map((food) => ({ y: food.y, draw: () => drawFoodShape(food) })),
      ...obstacles.map((obs) => ({ y: obs.y + obs.height, draw: () => drawObstacle(obs) })),
      ...activeHazards.map((h) => ({ y: h.y, draw: () => drawHazard(h) })),
      { y: player.y, draw: () => drawPlayer() },
    ];
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) {
      item.draw();
    }

    drawParticles();
    drawPopups();
    drawHUD();

    if (gameState.screen === "levelComplete" || gameState.screen === "gameover") {
      drawEndOverlay();
    }
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
