const SERVER_URL = 'https://cfchen58.synology.me:3443';
let mpConnected = false;
let lastSentMoveTime = 0;

let prevMouseX = 0;
let prevMouseY = 0;
let pressMouseX = 0;
let pressMouseY = 0;
let isDraggingCamera = false;

let p5Canvas;
let nameInput;
let shirtPicker;
let hairPicker;
let hatCheckbox;
let backpackCheckbox;
let petCheckbox;
let startButton;
let reEditButton;

let quizOptionButtons = [];
let quizCloseButton;
let quizFeedbackState = 'none';
let celebrationDismissed = false;
let closeCelebrationBtn;

function initMultiplayer() {
  if (!window.MP || mpConnected) return;
  mpConnected = true;

  try {
    if (typeof MP.connect === 'function') {
      MP.connect(SERVER_URL);
    }

    if (typeof MP.on === 'function') {
      MP.on('players', (players) => {
        if (typeof syncRemotePlayers === 'function') {
          syncRemotePlayers(players);
        }
      });
    }

    if (typeof MP.onMessage === 'function') {
      MP.onMessage((msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'stamp_solved' && typeof msg.stampId === 'number') {
          const targetSpot = stampSpots.find((s) => s.id === msg.stampId);
          if (targetSpot && !targetSpot.solved && typeof markStampAsSolved === 'function') {
            markStampAsSolved(targetSpot);
          }
        }
      });
    }
  } catch (err) {
    console.warn('多人連線初始化發生例外：', err);
  }
}

function broadcastPlayerState(force = false) {
  if (!gameStarted || !playerObj || !window.MP) return;
  const nowMs = millis();
  if (!force && nowMs - lastSentMoveTime < 100) return;
  lastSentMoveTime = nowMs;

  const payload = {
    x: Number(playerObj.pos.x.toFixed(2)),
    z: Number(playerObj.pos.z.toFixed(2)),
    isMoving: Boolean(playerObj.isMoving),
    config: playerObj.config
  };

  try {
    if (typeof MP.move === 'function') {
      MP.move(payload);
    } else if (typeof MP.send === 'function') {
      MP.send({ type: 'move', ...payload });
    }
  } catch (err) {
    console.warn('同步玩家狀態失敗：', err);
  }
}

function broadcastStampSolved(stampId) {
  if (!window.MP) return;
  const info = getStampProgressInfo();
  try {
    if (typeof MP.progress === 'function') {
      MP.progress({ solvedCount: info.solvedCount, totalCount: info.totalCount });
    }
    if (typeof MP.send === 'function') {
      MP.send({ type: 'stamp_solved', stampId: stampId });
    }
  } catch (err) {
    console.warn('同步集章進度失敗：', err);
  }
}

function setup() {
  p5Canvas = createCanvas(windowWidth, windowHeight);
  p5Canvas.position(0, 0);
  p5Canvas.style('z-index', '10');
  p5Canvas.style('pointer-events', 'none');

  initThreeScene();
  createSetupBoxWidgets();
  createQuizWidgets();
  initMultiplayer();
}

function createSetupBoxWidgets() {
  nameInput = createInput('小島探險家');
  nameInput.attribute('maxlength', '12');
  nameInput.style('font-family', '"Microsoft JhengHei", sans-serif');
  nameInput.style('font-size', '14px');
  nameInput.style('padding', '6px 10px');
  nameInput.style('border', '2px solid #cbd5e1');
  nameInput.style('border-radius', '8px');
  nameInput.style('outline', 'none');
  nameInput.style('z-index', '20');

  shirtPicker = createColorPicker('#ff6b6b');
  shirtPicker.style('border', 'none');
  shirtPicker.style('background', 'transparent');
  shirtPicker.style('cursor', 'pointer');
  shirtPicker.style('z-index', '20');

  hairPicker = createColorPicker('#3b2f2f');
  hairPicker.style('border', 'none');
  hairPicker.style('background', 'transparent');
  hairPicker.style('cursor', 'pointer');
  hairPicker.style('z-index', '20');

  hatCheckbox = createCheckbox(' 戴遮陽帽', true);
  hatCheckbox.style('font-family', '"Microsoft JhengHei", sans-serif');
  hatCheckbox.style('font-size', '14px');
  hatCheckbox.style('color', '#1e293b');
  hatCheckbox.style('cursor', 'pointer');
  hatCheckbox.style('z-index', '20');

  backpackCheckbox = createCheckbox(' 背小背包', true);
  backpackCheckbox.style('font-family', '"Microsoft JhengHei", sans-serif');
  backpackCheckbox.style('font-size', '14px');
  backpackCheckbox.style('color', '#1e293b');
  backpackCheckbox.style('cursor', 'pointer');
  backpackCheckbox.style('z-index', '20');

  petCheckbox = createCheckbox(' 帶小寵物', true);
  petCheckbox.style('font-family', '"Microsoft JhengHei", sans-serif');
  petCheckbox.style('font-size', '14px');
  petCheckbox.style('color', '#1e293b');
  petCheckbox.style('cursor', 'pointer');
  petCheckbox.style('z-index', '20');

  startButton = createButton('開始玩');
  startButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  startButton.style('font-size', '16px');
  startButton.style('font-weight', 'bold');
  startButton.style('color', '#ffffff');
  startButton.style('background', '#0284c7');
  startButton.style('border', 'none');
  startButton.style('border-radius', '12px');
  startButton.style('cursor', 'pointer');
  startButton.style('box-shadow', '0 4px 10px rgba(2, 132, 199, 0.35)');
  startButton.style('z-index', '20');
  startButton.mousePressed(onStartPlayClicked);

  reEditButton = createButton('重新設定角色');
  reEditButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  reEditButton.style('font-size', '12px');
  reEditButton.style('font-weight', 'bold');
  reEditButton.style('color', '#0284c7');
  reEditButton.style('background', '#e0f2fe');
  reEditButton.style('border', '1px solid #7dd3fc');
  reEditButton.style('border-radius', '8px');
  reEditButton.style('padding', '4px 10px');
  reEditButton.style('cursor', 'pointer');
  reEditButton.style('z-index', '20');
  reEditButton.hide();
  reEditButton.mousePressed(onReEditClicked);

  layoutAllWidgets();
}

function createQuizWidgets() {
  for (let i = 0; i < 4; i++) {
    const btn = createButton('');
    btn.style('font-family', '"Microsoft JhengHei", sans-serif');
    btn.style('font-size', '15px');
    btn.style('font-weight', 'bold');
    btn.style('color', '#1e293b');
    btn.style('background', '#f8fafc');
    btn.style('border', '2px solid #cbd5e1');
    btn.style('border-radius', '12px');
    btn.style('cursor', 'pointer');
    btn.style('text-align', 'left');
    btn.style('padding', '0 16px');
    btn.style('z-index', '30');
    btn.hide();
    btn.mousePressed(() => onSelectQuizOption(i));
    quizOptionButtons.push(btn);
  }

  quizCloseButton = createButton('繼續探索');
  quizCloseButton.style('font-family', '"Microsoft JhengHei", sans-serif');
  quizCloseButton.style('font-size', '14px');
  quizCloseButton.style('font-weight', 'bold');
  quizCloseButton.style('color', '#ffffff');
  quizCloseButton.style('background', '#64748b');
  quizCloseButton.style('border', 'none');
  quizCloseButton.style('border-radius', '10px');
  quizCloseButton.style('cursor', 'pointer');
  quizCloseButton.style('z-index', '30');
  quizCloseButton.hide();
  quizCloseButton.mousePressed(closeMathQuizModal);

  closeCelebrationBtn = createButton('太棒了！繼續逛逛');
  closeCelebrationBtn.style('font-family', '"Microsoft JhengHei", sans-serif');
  closeCelebrationBtn.style('font-size', '15px');
  closeCelebrationBtn.style('font-weight', 'bold');
  closeCelebrationBtn.style('color', '#ffffff');
  closeCelebrationBtn.style('background', '#f97316');
  closeCelebrationBtn.style('border', 'none');
  closeCelebrationBtn.style('border-radius', '12px');
  closeCelebrationBtn.style('cursor', 'pointer');
  closeCelebrationBtn.style('z-index', '35');
  closeCelebrationBtn.hide();
  closeCelebrationBtn.mousePressed(() => {
    celebrationDismissed = true;
    closeCelebrationBtn.hide();
  });
}

function layoutAllWidgets() {
  const boxW = 360;
  const boxH = 385;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2;

  if (nameInput) { nameInput.position(boxX + 125, boxY + 74); nameInput.size(195, 24); }
  if (shirtPicker) { shirtPicker.position(boxX + 125, boxY + 124); shirtPicker.size(65, 32); }
  if (hairPicker) { hairPicker.position(boxX + 255, boxY + 124); hairPicker.size(65, 32); }
  if (hatCheckbox) hatCheckbox.position(boxX + 36, boxY + 185);
  if (backpackCheckbox) backpackCheckbox.position(boxX + 142, boxY + 185);
  if (petCheckbox) petCheckbox.position(boxX + 248, boxY + 185);
  if (startButton) { startButton.position(boxX + 36, boxY + 312); startButton.size(boxW - 72, 44); }

  if (reEditButton) {
    const hudW = 285;
    const hudX = width - hudW - 20;
    const hudY = 20;
    reEditButton.position(hudX + hudW - 110, hudY + 14);
  }

  const qW = 420;
  const qH = 420;
  const qX = (width - qW) / 2;
  const qY = (height - qH) / 2;

  for (let i = 0; i < quizOptionButtons.length; i++) {
    const btn = quizOptionButtons[i];
    btn.position(qX + 32, qY + 150 + i * 48);
    btn.size(qW - 64, 40);
  }

  if (quizCloseButton) {
    quizCloseButton.position(qX + (qW - 140) / 2, qY + 362);
    quizCloseButton.size(140, 38);
  }

  if (closeCelebrationBtn) {
    const cW = 360;
    const cH = 220;
    const cX = (width - cW) / 2;
    const cY = (height - cH) / 2;
    closeCelebrationBtn.position(cX + (cW - 180) / 2, cY + 156);
    closeCelebrationBtn.size(180, 42);
  }
}

function openMathQuizModal(spot) {
  activeStamp = spot;
  quizFeedbackState = 'none';
  layoutAllWidgets();

  const optionPrefixes = ['A. ', 'B. ', 'C. ', 'D. '];
  for (let i = 0; i < 4; i++) {
    const btn = quizOptionButtons[i];
    btn.html(optionPrefixes[i] + spot.options[i]);
    btn.style('background', '#f8fafc');
    btn.style('border', '2px solid #cbd5e1');
    btn.style('color', '#1e293b');
    btn.removeAttribute('disabled');
    btn.show();
  }

  quizCloseButton.html('稍後再答');
  quizCloseButton.style('background', '#64748b');
  quizCloseButton.show();
}

function onSelectQuizOption(selectedIndex) {
  if (!activeStamp || quizFeedbackState === 'correct') return;

  if (selectedIndex === activeStamp.correctIndex) {
    quizFeedbackState = 'correct';
    markStampAsSolved(activeStamp);
    broadcastStampSolved(activeStamp.id);

    for (let i = 0; i < 4; i++) {
      const btn = quizOptionButtons[i];
      btn.attribute('disabled', '');
      if (i === selectedIndex) {
        btn.style('background', '#dcfce7');
        btn.style('border', '2px solid #16a34a');
        btn.style('color', '#15803d');
      }
    }

    quizCloseButton.html('完成集章！繼續前進');
    quizCloseButton.style('background', '#16a34a');
  } else {
    quizFeedbackState = 'wrong';
    const wrongBtn = quizOptionButtons[selectedIndex];
    wrongBtn.style('background', '#fee2e2');
    wrongBtn.style('border', '2px solid #dc2626');
    wrongBtn.style('color', '#b91c1c');
  }
}

function closeMathQuizModal() {
  if (activeStamp) {
    activeStamp.cooldown = true;
  }
  activeStamp = null;
  quizFeedbackState = 'none';

  for (let btn of quizOptionButtons) {
    btn.hide();
  }
  if (quizCloseButton) quizCloseButton.hide();

  const progressInfo = getStampProgressInfo();
  if (progressInfo.allCompleted && !celebrationDismissed && closeCelebrationBtn) {
    layoutAllWidgets();
    closeCelebrationBtn.show();
  }
}

function onStartPlayClicked() {
  const nicknameVal = nameInput.value().trim() || '小島探險家';
  const shirtVal = shirtPicker.value();
  const hairVal = hairPicker.value();
  const hatVal = hatCheckbox.checked();
  const backpackVal = backpackCheckbox.checked();
  const petVal = petCheckbox.checked();

  spawnPlayer({
    nickname: nicknameVal,
    shirtColor: shirtVal,
    hairColor: hairVal,
    hasHat: hatVal,
    hasBackpack: backpackVal,
    hasPet: petVal
  });

  if (window.MP && playerObj) {
    try {
      if (typeof MP.progress === 'function') {
        MP.progress({
          config: playerObj.config,
          solvedCount: getStampProgressInfo().solvedCount,
          totalCount: stampSpots.length
        });
      }
    } catch (err) {
      console.warn('初始化進度同步失敗：', err);
    }
    broadcastPlayerState(true);
  }

  nameInput.hide();
  shirtPicker.hide();
  hairPicker.hide();
  hatCheckbox.hide();
  backpackCheckbox.hide();
  petCheckbox.hide();
  startButton.hide();

  layoutAllWidgets();
  reEditButton.show();
}

function onReEditClicked() {
  if (activeStamp !== null) closeMathQuizModal();
  gameStarted = false;
  if (playerObj) playerObj.isMoving = false;

  nameInput.show();
  shirtPicker.show();
  hairPicker.show();
  hatCheckbox.show();
  backpackCheckbox.show();
  petCheckbox.show();
  startButton.show();
  reEditButton.hide();
}

function draw() {
  const timeSec = millis() / 1000.0;
  updateSceneAnimation(timeSec);
  broadcastPlayerState(false);
  renderThreeScene();

  clear();

  if (!gameStarted) {
    drawInitialSetupBox();
  } else {
    drawTopLeftStampProgressBox();
    drawTopRightPlayerInfoBox();

    if (activeStamp !== null) {
      drawMathQuizBox();
    } else {
      const progressInfo = getStampProgressInfo();
      if (progressInfo.allCompleted && !celebrationDismissed) {
        drawAllCompletedCelebrationBox();
      }
    }
  }
}

function drawTopLeftStampProgressBox() {
  const progressInfo = getStampProgressInfo();
  const boxW = 285;
  const boxH = 128;
  const boxX = 20;
  const boxY = 20;
  const r = 18;

  noStroke();
  fill(15, 23, 42, 45);
  rect(boxX + 3, boxY + 5, boxW, boxH, r);

  stroke(progressInfo.allCompleted ? color(249, 115, 22) : color(253, 186, 116));
  strokeWeight(2);
  fill(255, 255, 255, 236);
  rect(boxX, boxY, boxW, boxH, r);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(15);
  textStyle(BOLD);
  text('小島集章挑戰進度', boxX + 16, boxY + 24);

  fill(progressInfo.allCompleted ? color(22, 163, 74) : color(234, 88, 12));
  textAlign(RIGHT, CENTER);
  textSize(14);
  text(`${progressInfo.solvedCount} / ${progressInfo.totalCount}`, boxX + boxW - 16, boxY + 24);

  const startX = boxX + 40;
  const circleY = boxY + 66;
  const gap = 51;

  stampSpots.forEach((spot, idx) => {
    const cx = startX + idx * gap;

    if (spot.solved) {
      noStroke();
      fill(249, 115, 22);
      ellipse(cx, circleY, 34, 34);

      stroke(255, 255, 255);
      strokeWeight(3.2);
      noFill();
      beginShape();
      vertex(cx - 8, circleY);
      vertex(cx - 2, circleY + 6);
      vertex(cx + 9, circleY - 6);
      endShape();
    } else {
      stroke(249, 115, 22);
      strokeWeight(2.5);
      fill(255, 247, 237);
      ellipse(cx, circleY, 34, 34);

      noStroke();
      fill(234, 88, 12);
      textAlign(CENTER, CENTER);
      textSize(13);
      textStyle(BOLD);
      text(spot.id, cx, circleY + 1);
    }
  });

  noStroke();
  textAlign(CENTER, CENTER);
  textSize(12.5);
  if (progressInfo.allCompleted) {
    fill(22, 163, 74);
    textStyle(BOLD);
    text('🎉 恭喜全部答對！所有集章已完成！', boxX + boxW / 2, boxY + 106);
  } else {
    fill(100, 116, 139);
    textStyle(NORMAL);
    text('走進地圖上的空心橘色圓圈即可挑戰數學題！', boxX + boxW / 2, boxY + 106);
  }
}

function drawMathQuizBox() {
  if (!activeStamp) return;

  noStroke();
  fill(15, 23, 42, 110);
  rect(0, 0, width, height);

  const qW = 420;
  const qH = 420;
  const qX = (width - qW) / 2;
  const qY = (height - qH) / 2;
  const r = 24;

  fill(0, 0, 0, 55);
  rect(qX + 4, qY + 8, qW, qH, r);

  if (quizFeedbackState === 'correct') {
    stroke(22, 163, 74);
  } else if (quizFeedbackState === 'wrong') {
    stroke(220, 38, 38);
  } else {
    stroke(249, 115, 22);
  }
  strokeWeight(3);
  fill(255, 255, 255, 252);
  rect(qX, qY, qW, qH, r);

  noStroke();
  fill(234, 88, 12);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(16);
  textStyle(BOLD);
  text(`📍 ${activeStamp.title} — 數學挑戰`, qX + 28, qY + 30);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(qX + 24, qY + 52, qX + qW - 24, qY + 52);

  noStroke();
  fill(30, 41, 59);
  textAlign(LEFT, TOP);
  textSize(15.5);
  textStyle(BOLD);
  text(activeStamp.question, qX + 32, qY + 66, qW - 64, 76);

  if (quizFeedbackState === 'correct') {
    const iconX = qX + qW - 44;
    const iconY = qY + 30;
    noStroke();
    fill(22, 163, 74);
    ellipse(iconX, iconY, 32, 32);

    stroke(255, 255, 255);
    strokeWeight(3.5);
    noFill();
    beginShape();
    vertex(iconX - 8, iconY);
    vertex(iconX - 2, iconY + 6);
    vertex(iconX + 8, iconY - 6);
    endShape();

    noStroke();
    fill(22, 163, 74);
    textAlign(CENTER, CENTER);
    textSize(13.5);
    text('✓ 答對了！地點已蓋上實心橘色印章！', qX + qW / 2, qY + 346);
  } else if (quizFeedbackState === 'wrong') {
    const iconX = qX + qW - 44;
    const iconY = qY + 30;
    noStroke();
    fill(220, 38, 38);
    ellipse(iconX, iconY, 32, 32);

    stroke(255, 255, 255);
    strokeWeight(3.5);
    line(iconX - 6, iconY - 6, iconX + 6, iconY + 6);
    line(iconX + 6, iconY - 6, iconX - 6, iconY + 6);

    noStroke();
    fill(220, 38, 38);
    textAlign(CENTER, CENTER);
    textSize(13.5);
    text('✗ 答錯囉！請再算算看其他選項！', qX + qW / 2, qY + 346);
  }
}

function drawAllCompletedCelebrationBox() {
  noStroke();
  fill(15, 23, 42, 110);
  rect(0, 0, width, height);

  const cW = 360;
  const cH = 220;
  const cX = (width - cW) / 2;
  const cY = (height - cH) / 2;
  const r = 24;

  fill(0, 0, 0, 50);
  rect(cX + 4, cY + 8, cW, cH, r);

  stroke(249, 115, 22);
  strokeWeight(3);
  fill(255, 255, 255, 250);
  rect(cX, cY, cW, cH, r);

  noStroke();
  fill(22, 163, 74);
  ellipse(cX + cW / 2, cY + 46, 46, 46);
  stroke(255, 255, 255);
  strokeWeight(4);
  noFill();
  beginShape();
  vertex(cX + cW / 2 - 11, cY + 46);
  vertex(cX + cW / 2 - 3, cY + 54);
  vertex(cX + cW / 2 + 12, cY + 38);
  endShape();

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(CENTER, CENTER);
  textSize(20);
  textStyle(BOLD);
  text('恭喜完成全部 5 個集章挑戰！', cX + cW / 2, cY + 94);

  fill(71, 85, 105);
  textSize(13.5);
  textStyle(NORMAL);
  text('所有集章點都已蓋上實心橘色印章，\n你真是太厲害了！', cX + cW / 2, cY + 128);
}

function drawInitialSetupBox() {
  noStroke();
  fill(15, 23, 42, 120);
  rect(0, 0, width, height);

  const boxW = 360;
  const boxH = 385;
  const boxX = (width - boxW) / 2;
  const boxY = (height - boxH) / 2;
  const cornerRadius = 24;

  fill(0, 0, 0, 50);
  rect(boxX + 4, boxY + 8, boxW, boxH, cornerRadius);

  stroke(226, 232, 240);
  strokeWeight(2);
  fill(255, 255, 255, 248);
  rect(boxX, boxY, boxW, boxH, cornerRadius);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(CENTER, TOP);
  textSize(21);
  textStyle(BOLD);
  text('玩家角色設定', boxX + boxW / 2, boxY + 22);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(boxX + 28, boxY + 56, boxX + boxW - 28, boxY + 56);

  noStroke();
  fill(51, 65, 85);
  textAlign(LEFT, CENTER);
  textSize(14);
  textStyle(BOLD);
  text('玩家暱稱：', boxX + 36, boxY + 90);
  text('上衣顏色：', boxX + 36, boxY + 140);
  text('頭髮顏色：', boxX + 195, boxY + 140);

  fill(241, 245, 249);
  rect(boxX + 26, boxY + 174, boxW - 52, 42, 12);

  fill(224, 242, 254);
  rect(boxX + 26, boxY + 230, boxW - 52, 66, 12);
  fill(3, 105, 161);
  textSize(12);
  textStyle(NORMAL);
  textAlign(LEFT, TOP);
  text('• 按下「開始玩」後即可進入場景移動玩家\n• 走進地圖上的 5 個空心橘色圓圈答題集章\n• 按住左鍵拖曳旋轉視角，滾輪縮放場景', boxX + 38, boxY + 240);
}

function drawTopRightPlayerInfoBox() {
  if (!playerObj || !playerObj.config) return;

  const cfg = playerObj.config;
  const hudW = 285;
  const hudH = 265;
  const hudX = width - hudW - 20;
  const hudY = 20;
  const r = 18;

  noStroke();
  fill(15, 23, 42, 45);
  rect(hudX + 3, hudY + 5, hudW, hudH, r);

  stroke(125, 211, 252, 200);
  strokeWeight(2);
  fill(255, 255, 255, 232);
  rect(hudX, hudY, hudW, hudH, r);

  noStroke();
  fill(15, 23, 42);
  textFont('Microsoft JhengHei');
  textAlign(LEFT, CENTER);
  textSize(15);
  textStyle(BOLD);
  text('玩家角色設定與即時資訊', hudX + 16, hudY + 25);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(hudX + 14, hudY + 46, hudX + hudW - 14, hudY + 46);

  noStroke();
  textSize(13);
  textStyle(BOLD);
  fill(51, 65, 85);

  text('角色暱稱：', hudX + 16, hudY + 66);
  fill(2, 132, 199);
  text(cfg.nickname, hudX + 86, hudY + 66);

  fill(51, 65, 85);
  text('上衣顏色：', hudX + 16, hudY + 92);
  fill(cfg.shirtColor);
  stroke(148, 163, 184);
  strokeWeight(1);
  ellipse(hudX + 95, hudY + 92, 14, 14);
  noStroke();
  fill(71, 85, 105);
  textStyle(NORMAL);
  text(cfg.shirtColor.toUpperCase(), hudX + 108, hudY + 92);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('頭髮顏色：', hudX + 16, hudY + 116);
  fill(cfg.hairColor);
  stroke(148, 163, 184);
  strokeWeight(1);
  ellipse(hudX + 95, hudY + 116, 14, 14);
  noStroke();
  fill(71, 85, 105);
  textStyle(NORMAL);
  text(cfg.hairColor.toUpperCase(), hudX + 108, hudY + 116);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('穿戴配件：', hudX + 16, hudY + 140);
  const gearList = [];
  if (cfg.hasHat) gearList.push('遮陽帽');
  if (cfg.hasBackpack) gearList.push('小背包');
  if (cfg.hasPet) gearList.push('小寵物');
  const gearText = gearList.length > 0 ? gearList.join('、') : '無配件';
  textStyle(NORMAL);
  fill(15, 118, 110);
  text(gearText, hudX + 86, hudY + 140);

  stroke(226, 232, 240);
  strokeWeight(1.5);
  line(hudX + 14, hudY + 158, hudX + hudW - 14, hudY + 158);

  noStroke();
  textStyle(BOLD);
  fill(51, 65, 85);
  text('目前位置：', hudX + 16, hudY + 178);
  textStyle(NORMAL);
  fill(30, 41, 59);
  text(getPlayerCurrentAreaName(), hudX + 86, hudY + 178);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('即時座標：', hudX + 16, hudY + 202);
  textStyle(NORMAL);
  fill(30, 41, 59);
  const coordStr = `X: ${playerObj.pos.x.toFixed(1)} , Z: ${playerObj.pos.z.toFixed(1)}`;
  text(coordStr, hudX + 86, hudY + 202);

  textStyle(BOLD);
  fill(51, 65, 85);
  text('行動狀態：', hudX + 16, hudY + 226);
  textStyle(NORMAL);
  fill(playerObj.isMoving ? color(2, 132, 199) : color(22, 163, 74));
  text(playerObj.isMoving ? '正在前往目標點...' : '站立待機中（點擊地面移動）', hudX + 86, hudY + 226);

  fill(100, 116, 139);
  textSize(11.5);
  const fovVal = threeCamera ? threeCamera.fov.toFixed(0) : 45;
  text(`攝影機視角: ${fovVal}°  ｜  縮放倍率: ${viewSize.toFixed(2)}x`, hudX + 16, hudY + 248);
}

function mouseMoved() {
  if (!gameStarted || activeStamp !== null) return;
  if (threeCamera) {
    const newFov = constrain(map(mouseY, 0, windowHeight, 50, 20), 20, 50);
    threeCamera.fov = newFov;
    threeCamera.updateProjectionMatrix();
  }
}

function mousePressed() {
  if (!gameStarted || activeStamp !== null) return;
  if (mouseButton === LEFT) {
    prevMouseX = mouseX;
    prevMouseY = mouseY;
    pressMouseX = mouseX;
    pressMouseY = mouseY;
    isDraggingCamera = false;
  }
}

function mouseDragged() {
  if (!gameStarted || activeStamp !== null) return;
  if (mouseButton === LEFT) {
    const moveDist = dist(pressMouseX, pressMouseY, mouseX, mouseY);
    if (moveDist > 5) {
      isDraggingCamera = true;
    }

    if (isDraggingCamera) {
      const deltaX = mouseX - prevMouseX;
      const deltaY = mouseY - prevMouseY;

      cameraYaw -= deltaX * 0.008;
      cameraPitch = constrain(cameraPitch + deltaY * 0.008, 0.15, Math.PI / 2 - 0.05);

      updateCameraPosition();
    }

    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
}

function mouseReleased() {
  if (!gameStarted || activeStamp !== null) return;
  if (mouseButton === LEFT && !isDraggingCamera) {
    const isClickOnTopLeft = (mouseX >= 20 && mouseX <= 305 && mouseY >= 20 && mouseY <= 148);
    const isClickOnTopRight = (mouseX >= width - 305 && mouseX <= width - 20 && mouseY >= 20 && mouseY <= 285);

    if (!isClickOnTopLeft && !isClickOnTopRight) {
      handleSceneClick(mouseX, mouseY);
    }
  }
  isDraggingCamera = false;
}

function mouseWheel(event) {
  if (!gameStarted || activeStamp !== null) return;
  viewSize = constrain(viewSize - event.delta * 0.001, 0.4, 3.0);
  updateCameraPosition();
  return false;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layoutAllWidgets();

  if (threeCamera && renderer) {
    threeCamera.aspect = window.innerWidth / window.innerHeight;
    threeCamera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
}