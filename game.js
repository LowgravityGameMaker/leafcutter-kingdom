let state = null;
let selectedCaste = "gardener";
let tickTimer = null;
const SAVE_KEY = "leafcutter_kingdom_save_v1";

function createNewColony(bonusAnts = 0) {
  const totalCells = GAME_CONFIG.GRID_COLS * GAME_CONFIG.GRID_ROWS;
  const grid = Array.from({ length: totalCells }, (_, i) => ({
    index: i,
    status: "unopened",
    type: "empty",
    stock: 0
  }));

  INITIAL_COLONY.initialRooms.forEach((r) => {
    grid[r.index] = {
      index: r.index,
      status: "open",
      type: r.type,
      stock: r.stock
    };
  });

  const ants = JSON.parse(JSON.stringify(INITIAL_COLONY.ants));
  ants.gardener += bonusAnts;
  ants.minor += bonusAnts;

  return {
    generation: 1,
    day: INITIAL_COLONY.day,
    season: INITIAL_COLONY.season,
    temp: INITIAL_COLONY.temp,
    humid: INITIAL_COLONY.humid,
    leaves: INITIAL_COLONY.leaves,
    processedLeaves: INITIAL_COLONY.processedLeaves,
    fungus: INITIAL_COLONY.fungus,
    trash: INITIAL_COLONY.trash,
    ants: ants,
    allocations: JSON.parse(JSON.stringify(INITIAL_COLONY.allocations)),
    grid: grid,
    expandedCount: 0,
    matingDoneThisWet: false,
    isGameOver: false
  };
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return createNewColony(0);
}

function getTotalAnts() {
  const a = state.ants;
  return (
    a.queen + a.gardener + a.minor + a.media + a.soldier +
    a.princess + a.male + a.egg + a.larva + a.pupa + a.newborn
  );
}

function getIdlePct(caste) {
  const alloc = state.allocations[caste];
  const used = Object.values(alloc).reduce((sum, v) => sum + v, 0);
  return Math.max(0, 100 - used);
}

function adjustAllocation(caste, taskId, delta) {
  if (state.isGameOver) return;
  const current = state.allocations[caste][taskId];
  const idle = getIdlePct(caste);
  if (delta > 0 && idle >= delta) {
    state.allocations[caste][taskId] = current + delta;
  } else if (delta < 0 && current + delta >= 0) {
    state.allocations[caste][taskId] = current + delta;
  }
  renderControls();
  renderGrid();
  saveGame();
}
function countRooms(type) {
  return state.grid.filter((c) => c.status === "open" && c.type === type).length;
}

function getEffectiveWorkers(caste, taskId) {
  const count = state.ants[caste] || 0;
  const pct = (state.allocations[caste][taskId] || 0) / 100;
  return count * pct;
}

function logEvent(msg) {
  const el = document.getElementById("event-log");
  if (el) el.textContent = "[" + state.day + "일차] " + msg;
}

function stepDay() {
  if (state.isGameOver) return;

  state.day += 1;
  const seasonCycle = Math.floor((state.day - 1) / GAME_CONFIG.DAYS_PER_SEASON) % 2;
  const newSeason = seasonCycle === 0 ? "건기" : "우기";

  if (newSeason !== state.season) {
    state.season = newSeason;
    if (newSeason === "우기") {
      state.matingDoneThisWet = false;
      logEvent("우기가 시작되었습니다. 공주개미와 수개미의 결혼비행이 가능합니다.");
    } else {
      logEvent("건기가 시작되었습니다. 온도와 습도 관리에 주의하세요.");
    }
  }

  const sanitizePower = getEffectiveWorkers("gardener", "sanitize");
  const targetTemp = state.season === "우기" ? 24.5 : 26.5;
  const targetHumid = state.season === "우기" ? 94 : 86;
  const controlRatio = Math.min(1, sanitizePower / 15);

  state.temp = Number((targetTemp * (1 - controlRatio) + GAME_CONFIG.OPTIMAL_TEMP * controlRatio).toFixed(1));
  state.humid = Math.round(targetHumid * (1 - controlRatio) + 92 * controlRatio);

  const envPenalty = Math.abs(state.temp - 25) > 2 || state.humid < 88 ? 0.6 : 1.0;

  const foragers = getEffectiveWorkers("minor", "forage_small") * 0.6 + getEffectiveWorkers("media", "forage_main") * 1.4;
  const escortBonus = 1 + Math.min(0.4, getEffectiveWorkers("soldier", "escort") * 0.05);
  const storageCap = Math.max(20, countRooms("storage") * 60 + 20);
  const gathered = Math.floor(foragers * escortBonus);
  state.leaves = Math.min(storageCap, state.leaves + gathered);

  const processors = getEffectiveWorkers("media", "process");
  const workshopBonus = countRooms("workshop") > 0 ? 1.5 : 0.7;
  const processed = Math.min(state.leaves, Math.floor(processors * 1.5 * workshopBonus));
  state.leaves -= processed;
  state.processedLeaves += processed;

  const farmers = getEffectiveWorkers("gardener", "fungus");
  const fungusRooms = Math.max(1, countRooms("fungus"));
  const usedLeaves = Math.min(state.processedLeaves, Math.floor(farmers * 1.2 * fungusRooms));
  state.processedLeaves -= usedLeaves;
  state.fungus += Math.floor(usedLeaves * 1.4 * envPenalty);

  const totalAnts = getTotalAnts();
  const foodNeed = Math.max(1, Math.floor(totalAnts * 0.25));
  if (state.fungus >= foodNeed) {
    state.fungus -= foodNeed;
  } else {
    state.fungus = 0;
    const starved = Math.max(1, Math.floor(totalAnts * 0.05));
    reduceRandomWorkers(starved);
    logEvent("버섯 식량이 부족하여 일개미 " + starved + "마리가 굶주림으로 쓰러졌습니다.");
  }

  processLifeCycle();
  redistributeRoomStocks();
  maybeTriggerThreat();
  updateUI();
  saveGame();
}
function reduceRandomWorkers(amount) {
  const castes = ["gardener", "minor", "media", "soldier"];
  for (let i = 0; i < amount; i++) {
    const available = castes.filter((c) => state.ants[c] > 0);
    if (available.length === 0) break;
    const pick = available[Math.floor(Math.random() * available.length)];
    state.ants[pick] -= 1;
    state.trash += 1;
  }
}

function processLifeCycle() {
  const nursePower = getEffectiveWorkers("gardener", "nursery");
  const nurseBonus = Math.min(2.0, 0.5 + nursePower * 0.1);

  if (state.ants.queen > 0 && state.fungus > 10) {
    state.ants.egg += Math.max(1, Math.floor(2 * nurseBonus));
  }

  const hatched = Math.floor(state.ants.egg * 0.35 * nurseBonus);
  state.ants.egg = Math.max(0, state.ants.egg - hatched);
  state.ants.larva += hatched;

  const pupated = Math.floor(state.ants.larva * 0.3 * nurseBonus);
  state.ants.larva = Math.max(0, state.ants.larva - pupated);
  state.ants.pupa += pupated;

  const emerged = Math.floor(state.ants.pupa * 0.35 * nurseBonus);
  state.ants.pupa = Math.max(0, state.ants.pupa - emerged);
  state.ants.newborn += emerged;

  const matured = Math.floor(state.ants.newborn * 0.5);
  state.ants.newborn = Math.max(0, state.ants.newborn - matured);

  for (let i = 0; i < matured; i++) {
    const roll = Math.random();
    if (state.season === "우기" && roll < 0.08 && countRooms("princess") > 0) {
      state.ants.princess += 1;
    } else if (state.season === "우기" && roll < 0.16 && countRooms("male") > 0) {
      state.ants.male += 1;
    } else if (roll < 0.45) {
      state.ants.gardener += 1;
    } else if (roll < 0.72) {
      state.ants.minor += 1;
    } else if (roll < 0.90) {
      state.ants.media += 1;
    } else {
      state.ants.soldier += 1;
    }
  }

  if (state.day % 5 === 0) {
    reduceRandomWorkers(1);
  }

  const trashWorkers = getEffectiveWorkers("minor", "trash");
  const trashRooms = countRooms("trash");
  if (trashRooms > 0 && trashWorkers > 0) {
    state.trash = Math.max(0, state.trash - Math.ceil(trashWorkers * 1.5));
  }
  if (state.trash > (trashRooms + 1) * 15) {
    reduceRandomWorkers(1);
    logEvent("쓰레기와 시체가 쌓여 전염병으로 개미 1마리가 희생되었습니다.");
  }
}

function redistributeRoomStocks() {
  state.grid.forEach((cell) => {
    if (cell.status !== "open") return;
    if (cell.type === "storage") cell.stock = state.leaves;
    else if (cell.type === "workshop") cell.stock = state.processedLeaves;
    else if (cell.type === "fungus") cell.stock = state.fungus;
    else if (cell.type === "trash") cell.stock = state.trash;
    else if (cell.type === "egg") cell.stock = state.ants.egg;
    else if (cell.type === "larva") cell.stock = state.ants.larva;
    else if (cell.type === "pupa") cell.stock = state.ants.pupa;
    else if (cell.type === "newborn") cell.stock = state.ants.newborn;
    else if (cell.type === "princess") cell.stock = state.ants.princess;
    else if (cell.type === "male") cell.stock = state.ants.male;
    else cell.stock = 0;
  });
}

function maybeTriggerThreat() {
  if (state.day < 8 || Math.random() > 0.08) return;
  const keys = Object.keys(THREAT_EVENTS);
  const pick = THREAT_EVENTS[keys[Math.floor(Math.random() * keys.length)]];

  if (pick.id === "phorid_fly") {
    state.leaves = Math.floor(state.leaves * 0.6);
    const loss = Math.max(1, Math.floor((state.ants.minor + state.ants.media) * 0.15));
    reduceRandomWorkers(loss);
    logEvent("기생 파리 습격! 이파리가 줄고 일개미 " + loss + "마리가 희생되었습니다.");
  } else if (pick.id === "anteater") {
    const openCells = state.grid.filter((c) => c.status === "open" && c.type !== "queen");
    if (openCells.length > 0) {
      const target = openCells[Math.floor(Math.random() * openCells.length)];
      target.status = "unopened";
      target.type = "empty";
      target.stock = 0;
    }
    const loss = Math.max(2, Math.floor(getTotalAnts() * 0.2));
    reduceRandomWorkers(loss);
    logEvent("개미핥기 출현! 방 1개가 붕괴되고 개미 " + loss + "마리가 희생되었습니다.");
  } else if (pick.id === "parasitic_fungus") {
    state.fungus = Math.floor(state.fungus * 0.7);
    const gLoss = Math.max(1, Math.floor(state.ants.gardener * 0.12));
    state.ants.gardener = Math.max(0, state.ants.gardener - gLoss);
    state.trash += gLoss;
    logEvent("기생 곰팡이 발생! 정원사개미 " + gLoss + "마리가 방역 중 희생되었습니다.");
  } else if (pick.id === "army_ants") {
    state.leaves = Math.floor(state.leaves * 0.5);
    openArmyAntModal();
  }
}
function openModal(title, bodyHtml, footerHtml) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = bodyHtml;
  document.getElementById("modal-footer").innerHTML = footerHtml || "";
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

function openArmyAntModal() {
  const maxS = state.ants.soldier;
  const enemyPower = Math.max(2, Math.floor(state.day * 0.18));
  const body =
    "<p>" + THREAT_EVENTS.army_ants.desc + "</p>" +
    "<p>추정 적 규모: <strong>" + enemyPower + "</strong> / 보유 병정개미: <strong>" + maxS + "</strong></p>" +
    "<label>파병 수: <input id='deploy-input' type='number' min='0' max='" + maxS + "' value='" + maxS + "' /></label>";
  const footer = "<button type='button' id='btn-fight'>[출격]</button>";
  openModal("군대개미 침공", body, footer);

  document.getElementById("btn-fight").onclick = function () {
    const sent = Math.min(maxS, Math.max(0, Number(document.getElementById("deploy-input").value) || 0));
    const guardBonus = 1 + (state.allocations.soldier.guard || 0) / 100;
    const myPower = sent * guardBonus + Math.random() * 2;
    state.ants.soldier -= Math.min(sent, Math.ceil(enemyPower * 0.5));
    if (myPower >= enemyPower) {
      closeModal();
      logEvent("군대개미 침공을 성공적으로 막아냈습니다!");
    } else {
      state.isGameOver = true;
      openModal("왕국 멸망", "<p>방어선이 무너져 군대개미에게 왕국이 점령당했습니다.</p>", "<button type='button' onclick='resetColony()'>[새로 시작]</button>");
    }
    updateUI();
    saveGame();
  };
}

function openRoomModal(idx) {
  const cell = state.grid[idx];
  const canExpand = getTotalAnts() >= GAME_CONFIG.EXPAND_BASE_ANTS + state.expandedCount * GAME_CONFIG.EXPAND_STEP_ANTS;

  if (cell.status === "unopened") {
    if (!canExpand) {
      logEvent("방을 넓히려면 개미 수가 더 필요합니다.");
      return;
    }
    cell.status = "open";
    cell.type = "empty";
    state.expandedCount += 1;
    logEvent("새로운 빈 방을 개척했습니다.");
    updateUI();
    saveGame();
    return;
  }
  if (cell.status !== "open") return;

  let btns = "<div class='room-select-grid'>";
  Object.values(ROOM_TYPES).forEach((rt) => {
    btns += "<button type='button' class='room-pick-btn' data-type='" + rt.id + "'>" + rt.name + "</button>";
  });
  btns += "</div>";

  const sealBtn = cell.type !== "queen" ? "<button type='button' id='btn-seal-room'>[방 영구 폐쇄]</button>" : "";
  openModal("방 관리: " + ROOM_TYPES[cell.type].name, "<p>" + ROOM_TYPES[cell.type].desc + "</p>" + btns, sealBtn);

  document.querySelectorAll(".room-pick-btn").forEach((b) => {
    b.onclick = function () {
      if (cell.type === "queen" && this.dataset.type !== "queen" && countRooms("queen") <= 1) {
        logEvent("여왕의 방은 최소 1개 유지해야 합니다.");
        return;
      }
      cell.type = this.dataset.type;
      redistributeRoomStocks();
      closeModal();
      updateUI();
      saveGame();
    };
  });

  const sealEl = document.getElementById("btn-seal-room");
  if (sealEl) {
    sealEl.onclick = function () {
      cell.status = "sealed";
      cell.stock = 0;
      state.leaves = Math.floor(state.leaves * 0.85);
      state.fungus = Math.floor(state.fungus * 0.85);
      closeModal();
      logEvent("방을 영구적으로 매몰했습니다. 일부 자원이 함께 묻혔습니다.");
      updateUI();
      saveGame();
    };
  }
}

function triggerMatingFlight() {
  if (state.season !== "우기" || state.matingDoneThisWet || (state.ants.princess < 1 && state.ants.male < 1)) return;
  const pairs = Math.max(1, state.ants.princess + state.ants.male);
  state.ants.princess = 0;
  state.ants.male = 0;
  state.matingDoneThisWet = true;

  let succeeded = false;
  for (let i = 0; i < pairs; i++) {
    if (Math.random() < GAME_CONFIG.MATING_SUCCESS_CHANCE) {
      succeeded = true;
      break;
    }
  }

  if (succeeded) {
    openModal(
      "새 왕국 건국 성공",
      "<p>수천 분의 일의 확률을 뚫고 공주개미가 짝짓기와 초기 굴 건설에 성공했습니다! 새로운 왕국으로 이주하시겠습니까?</p>",
      "<button type='button' id='btn-migrate'>[새 굴로 이주]</button><button type='button' onclick='closeModal()'>[현재 굴 유지]</button>"
    );
    document.getElementById("btn-migrate").onclick = function () {
      const nextGen = (state.generation || 1) + 1;
      state = createNewColony(nextGen * 2);
      state.generation = nextGen;
      closeModal();
      logEvent(nextGen + "세대 공주개미의 새로운 개미굴이 시작되었습니다.");
      updateUI();
      saveGame();
    };
  } else {
    logEvent("결혼비행을 떠났으나 천적과 환경을 이겨내고 정착한 개체가 없었습니다.");
    updateUI();
    saveGame();
  }
}

function getDensityLabel(cell) {
  if (cell.type === "queen") return "[***] 많음";
  const rt = ROOM_TYPES[cell.type];
  if (!rt || rt.caste === "none") return "[ . ] 적음";
  const count = state.ants[rt.caste] || 0;
  if (count <= 0) return "[   ] 없음";
  if (count < 15) return "[ * ] 적음";
  return "[***] 많음";
}

function renderGrid() {
  const gridEl = document.getElementById("nest-grid");
  const canExpand = getTotalAnts() >= GAME_CONFIG.EXPAND_BASE_ANTS + state.expandedCount * GAME_CONFIG.EXPAND_STEP_ANTS;
  gridEl.innerHTML = "";

  state.grid.forEach((cell, idx) => {
    const div = document.createElement("div");
    div.className = "grid-cell " + cell.status + (cell.status === "unopened" && canExpand ? " expandable" : "");
    if (cell.status === "unopened") {
      div.innerHTML = "<span>" + (canExpand ? "[+ 확장]" : "[미개척]") + "</span>";
    } else if (cell.status === "sealed") {
      div.innerHTML = "<span>[폐쇄됨]</span>";
    } else {
      const rt = ROOM_TYPES[cell.type];
      div.innerHTML =
        "<div class='cell-title'>" + rt.name + "</div>" +
        "<div class='cell-ants'>" + getDensityLabel(cell) + "</div>" +
        "<div class='cell-info'>" + (cell.stock > 0 ? cell.stock : "-") + "</div>";
    }
    div.onclick = function () { openRoomModal(idx); };
    gridEl.appendChild(div);
  });
}

function renderControls() {
  const container = document.getElementById("task-controls");
  const info = CASTE_TASKS[selectedCaste];
  const idle = getIdlePct(selectedCaste);
  let html = "<div class='task-row'><span>" + info.label + " 대기 비율</span><strong>" + idle + "%</strong></div>";

  info.tasks.forEach((t) => {
    const val = state.allocations[selectedCaste][t.id] || 0;
    html +=
      "<div class='task-row'><span>" + t.name + "</span><div class='task-btns'>" +
      "<button type='button' onclick=\"adjustAllocation('" + selectedCaste + "','" + t.id + "',-5)\">-5%</button>" +
      "<span class='task-pct'>" + val + "%</span>" +
      "<button type='button' onclick=\"adjustAllocation('" + selectedCaste + "','" + t.id + "',5)\">+5%</button>" +
      "</div></div>";
  });
  container.innerHTML = html;
}

function updateUI() {
  document.getElementById("stat-leaves").textContent = state.leaves + "(가공:" + state.processedLeaves + ")";
  document.getElementById("stat-fungus").textContent = state.fungus;
  document.getElementById("stat-ants").textContent = getTotalAnts();
  document.getElementById("stat-temp").textContent = state.temp.toFixed(1);
  document.getElementById("stat-humid").textContent = state.humid;
  document.getElementById("stat-season").textContent = state.season;
  document.getElementById("stat-day").textContent = state.day;

  const canExpand = getTotalAnts() >= GAME_CONFIG.EXPAND_BASE_ANTS + state.expandedCount * GAME_CONFIG.EXPAND_STEP_ANTS;
  document.getElementById("btn-expand").disabled = !canExpand;

  const canMate = state.season === "우기" && !state.matingDoneThisWet && (state.ants.princess > 0 || state.ants.male > 0);
  const mateBtn = document.getElementById("btn-mating");
  mateBtn.disabled = !canMate;
  mateBtn.textContent = canMate ? "[짝짓기 실행]" : "[짝짓기 대기]";

  renderGrid();
  renderControls();
}

function resetColony() {
  localStorage.removeItem(SAVE_KEY);
  state = createNewColony(0);
  closeModal();
  logEvent("새로운 여왕개미가 굴을 다시 시작합니다.");
  updateUI();
}

document.addEventListener("DOMContentLoaded", function () {
  state = loadGame();
  document.getElementById("modal-close").onclick = closeModal;
  document.getElementById("btn-mating").onclick = triggerMatingFlight;
  document.getElementById("btn-expand").onclick = function () {
    logEvent("확장할 [미개척] 격자를 직접 터치하세요.");
  };
  document.getElementById("btn-pop-ants").onclick = function () {
    const a = state.ants;
    const html =
      "<p>여왕개미: " + a.queen + " | 정원사: " + a.gardener + "</p>" +
      "<p>소형일개미: " + a.minor + " | 중형일개미: " + a.media + "</p>" +
      "<p>병정개미: " + a.soldier + " | 공주: " + a.princess + " | 수개미: " + a.male + "</p>" +
      "<p>알: " + a.egg + " | 애벌레: " + a.larva + " | 번데기: " + a.pupa + " | 신생: " + a.newborn + "</p>";
    openModal("계급별 개체 수 (" + (state.generation || 1) + "세대)", html, "<button type='button' onclick='resetColony()'>[초기화]</button>");
  };

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.onclick = function () {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      this.classList.add("active");
      selectedCaste = this.dataset.caste;
      renderControls();
    };
  });

  updateUI();
  tickTimer = setInterval(stepDay, GAME_CONFIG.TICK_MS);
});

