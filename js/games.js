(function (global) {
  "use strict";

  const canvas = document.getElementById("coinCanvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const scoreEl = document.getElementById("coinScore");
  const startBtn = document.getElementById("btnStartCoinGame");
  const luckyDisplay = document.getElementById("luckyDisplay");
  const spinBtn = document.getElementById("btnSpinLucky");

  const Storage = global.LumiStorage || null;

  let animId = null;
  let spawnTimer = null;
  let isPlaying = false;
  let score = 0;
  let lives = 3;
  let items = [];

  const player = {
    x: 120,
    y: 186,
    width: 60,
    height: 16,
    speed: 6
  };

  function logEvent(level, action, message, detail) {
    if (Storage && typeof Storage.writeLog === "function") {
      Storage.writeLog(level, action, message, detail);
    }
  }

  function updateScoreUI() {
    if (scoreEl) {
      scoreEl.textContent = isPlaying
        ? `Score: ${score} | Lives: ${lives}`
        : `Score: ${score}`;
    }
  }

  function spawnItem() {
    if (!canvas) {
      return;
    }
    const isTrap = Math.random() < 0.28;
    items.push({
      x: 18 + Math.random() * (canvas.width - 36),
      y: -16,
      radius: isTrap ? 12 : 11,
      speed: 2.2 + Math.random() * 2.1 + Math.min(score * 0.04, 2.2),
      type: isTrap ? "trap" : "coin"
    });
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawScene() {
    if (!ctx || !canvas) {
      return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, "rgba(15, 23, 42, 0.92)");
    bgGrad.addColorStop(1, "rgba(7, 11, 20, 0.96)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    items.forEach((item) => {
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
      if (item.type === "coin") {
        const coinGrad = ctx.createRadialGradient(
          item.x - 3,
          item.y - 3,
          2,
          item.x,
          item.y,
          item.radius
        );
        coinGrad.addColorStop(0, "#fef08a");
        coinGrad.addColorStop(1, "#eab308");
        ctx.fillStyle = coinGrad;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
        ctx.stroke();

        ctx.fillStyle = "#713f12";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", item.x, item.y + 0.5);
      } else {
        const trapGrad = ctx.createRadialGradient(
          item.x - 3,
          item.y - 3,
          2,
          item.x,
          item.y,
          item.radius
        );
        trapGrad.addColorStop(0, "#fda4af");
        trapGrad.addColorStop(1, "#e11d48");
        ctx.fillStyle = trapGrad;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("X", item.x, item.y + 0.5);
      }
    });

    const padGrad = ctx.createLinearGradient(player.x, player.y, player.x, player.y + player.height);
    padGrad.addColorStop(0, "rgba(56, 189, 248, 0.92)");
    padGrad.addColorStop(1, "rgba(129, 140, 248, 0.92)");
    ctx.fillStyle = padGrad;
    drawRoundedRect(player.x, player.y, player.width, player.height, 8);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.stroke();

    if (!isPlaying) {
      ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
      ctx.font = "600 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        score > 0 ? `Game Over! Score: ${score}` : "Tap Play to Catch Coins",
        canvas.width / 2,
        canvas.height / 2
      );
    }
  }

  function stopCoinGame() {
    isPlaying = false;
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
    if (spawnTimer) {
      clearInterval(spawnTimer);
      spawnTimer = null;
    }
    if (startBtn) {
      startBtn.textContent = "Play Again";
      startBtn.disabled = false;
    }
    updateScoreUI();
    drawScene();
    logEvent("INFO", "GAME_COIN_END", "Coin Catcher ended", `score=${score}`);
  }

  function updateGame() {
    if (!isPlaying || !canvas) {
      return;
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      item.y += item.speed;

      const hitX =
        item.x + item.radius >= player.x &&
        item.x - item.radius <= player.x + player.width;
      const hitY =
        item.y + item.radius >= player.y &&
        item.y - item.radius <= player.y + player.height;

      if (hitX && hitY) {
        if (item.type === "coin") {
          score += 10;
        } else {
          lives -= 1;
        }
        items.splice(i, 1);
        updateScoreUI();
        if (lives <= 0) {
          stopCoinGame();
          return;
        }
        continue;
      }

      if (item.y - item.radius > canvas.height) {
        if (item.type === "coin") {
          lives -= 1;
          updateScoreUI();
          if (lives <= 0) {
            items.splice(i, 1);
            stopCoinGame();
            return;
          }
        }
        items.splice(i, 1);
      }
    }

    drawScene();
    animId = requestAnimationFrame(updateGame);
  }

  function startCoinGame() {
    if (!canvas || !ctx) {
      return;
    }
    if (animId) {
      cancelAnimationFrame(animId);
    }
    if (spawnTimer) {
      clearInterval(spawnTimer);
    }

    isPlaying = true;
    score = 0;
    lives = 3;
    items = [];
    player.x = (canvas.width - player.width) / 2;

    if (startBtn) {
      startBtn.textContent = "Playing...";
      startBtn.disabled = true;
    }

    updateScoreUI();
    spawnItem();
    spawnTimer = setInterval(spawnItem, 900);
    animId = requestAnimationFrame(updateGame);
    logEvent("INFO", "GAME_COIN_START", "Coin Catcher started");
  }

  function movePlayerToClientX(clientX) {
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) {
      return;
    }
    const scaleX = canvas.width / rect.width;
    const targetX = (clientX - rect.left) * scaleX - player.width / 2;
    player.x = Math.max(4, Math.min(canvas.width - player.width - 4, targetX));
  }

  if (canvas) {
    canvas.addEventListener("pointermove", (event) => {
      if (isPlaying) {
        movePlayerToClientX(event.clientX);
      }
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (isPlaying) {
        movePlayerToClientX(event.clientX);
      }
    });

    canvas.addEventListener(
      "touchmove",
      (event) => {
        if (isPlaying && event.touches.length > 0) {
          event.preventDefault();
          movePlayerToClientX(event.touches[0].clientX);
        }
      },
      { passive: false }
    );
  }

  if (startBtn) {
    startBtn.addEventListener("click", startCoinGame);
  }

  const luckyChallenges = [
    "Save Rp 2.000 today",
    "Save Rp 5.000 today",
    "Save Rp 10.000 today",
    "Save spare coins in your pocket",
    "Skip 1 sweet drink & save the money",
    "Round up your wallet & save the rest",
    "Double yesterday's small saving",
    "No impulse snack today!"
  ];

  let isSpinning = false;

  function spinLuckyDrop() {
    if (!luckyDisplay || isSpinning) {
      return;
    }
    isSpinning = true;
    if (spinBtn) {
      spinBtn.disabled = true;
      spinBtn.textContent = "Spinning...";
    }

    let ticks = 0;
    const maxTicks = 14;
    const interval = setInterval(() => {
      const randomIdx = Math.floor(Math.random() * luckyChallenges.length);
      luckyDisplay.textContent = luckyChallenges[randomIdx];
      ticks += 1;

      if (ticks >= maxTicks) {
        clearInterval(interval);
        const finalChoice =
          luckyChallenges[Math.floor(Math.random() * luckyChallenges.length)];
        luckyDisplay.textContent = finalChoice;
        isSpinning = false;
        if (spinBtn) {
          spinBtn.disabled = false;
          spinBtn.textContent = "Spin";
        }
        logEvent("INFO", "GAME_LUCKY_SPIN", "Lucky Drop result", finalChoice);
      }
    }, 85);
  }

  if (spinBtn) {
    spinBtn.addEventListener("click", spinLuckyDrop);
  }

  if (canvas && ctx) {
    drawScene();
  }

  global.LumiGames = Object.freeze({
    startCoinGame,
    stopCoinGame,
    spinLuckyDrop
  });
})(window);