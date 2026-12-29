// Phase 1: Game Setup
// 2D Canvas setup, basic game screen, and kitchen/pantry background.

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const GAME_WIDTH = canvas.width;
const GAME_HEIGHT = canvas.height;

const gameState = {
  phase: 1,
  screen: "title", // ready for future phases: "playing", "paused", "gameover"
  time: 0,
};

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
  gameState.time = timestamp * 0.001;

  ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawWall();
  drawShelf();
  drawCountertop();

  if (gameState.screen === "title") {
    drawBasicGameScreen();
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);
