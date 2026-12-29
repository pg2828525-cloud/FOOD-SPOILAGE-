// Phase 2: Player Creation
// 2D Canvas setup, kitchen/pantry background, player character, keyboard movement, and boundaries.

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

const gameState = {
  phase: 2,
  screen: "playing",
  time: 0,
  lastTimestamp: 0,
};

// Movement boundaries (keep player within the canvas and on the countertop area)
const BOUNDS = {
  minX: 20,
  maxX: GAME_WIDTH - 20,
  minY: 365,
  maxY: GAME_HEIGHT - 20,
};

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

window.addEventListener("keydown", (e) => handleKeyChange(e, true));
window.addEventListener("keyup", (e) => handleKeyChange(e, false));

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

  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;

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

function drawHUD() {
  ctx.save();
  ctx.fillStyle = "rgba(44, 32, 22, 0.72)";
  ctx.strokeStyle = "#d9b382";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(16, 16, 260, 56, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fff6e5";
  ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("FOOD SPOILAGE — Phase 2", 30, 39);

  ctx.fillStyle = "#e5c290";
  ctx.font = "500 13px system-ui, -apple-system, sans-serif";
  ctx.fillText("Move: Arrow Keys or WASD", 30, 58);
  ctx.restore();
}

function drawWall() {
  // Warm cream pantry wall
  const wallGradient = ctx.createLinearGradient(0, 0, 0, 380);
  wallGradient.addColorStop(0, "#f7f0e1");
  wallGradient.addColorStop(1, "#e7d8be");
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
  // Countertop surface
  const counterGradient = ctx.createLinearGradient(0, 380, 0, GAME_HEIGHT);
  counterGradient.addColorStop(0, "#a87444");
  counterGradient.addColorStop(0.18, "#8f5e34");
  counterGradient.addColorStop(1, "#5c3a1e");
  ctx.fillStyle = counterGradient;
  ctx.fillRect(0, 380, GAME_WIDTH, GAME_HEIGHT - 380);

  // Top edge highlight
  ctx.fillStyle = "#c99663";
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
    updatePlayer(dt);
  }

  ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawWall();
  drawShelf();
  drawCountertop();

  if (gameState.screen === "title") {
    drawBasicGameScreen();
  } else {
    drawPlayer();
    drawHUD();
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
