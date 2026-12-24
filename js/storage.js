(function (global) {
  "use strict";

  const STORAGE_KEY = "lumivault_data_v1";
  const BACKUP_KEY = "lumivault_data_backup_v1";
  const LOG_KEY = "lumivault_logs_v1";
  const MAX_LOGS = 200;
  const MAX_HISTORY = 500;
  const SCHEMA_VERSION = 1;

  function createDefaultData() {
    return {
      version: SCHEMA_VERSION,
      goals: [],
      routine: {
        totalSaldo: 0,
        riwayat: []
      },
      history: [],
      settings: {
        currency: "IDR",
        theme: "liquid-dark",
        sound: true
      },
      meta: {
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    };
  }

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function toSafeNumber(value, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num) || Number.isNaN(num)) {
      return fallback;
    }
    return Math.max(0, Math.floor(num));
  }

  function toSafeString(value, fallback, maxLen) {
    if (typeof value !== "string") {
      return fallback;
    }
    const cleaned = value.trim();
    if (!cleaned) {
      return fallback;
    }
    return maxLen ? cleaned.slice(0, maxLen) : cleaned;
  }

  function generateId(prefix) {
    const timePart = Date.now().toString(36);
    const randPart = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${timePart}_${randPart}`;
  }

  function isLocalStorageAvailable() {
    try {
      const testKey = "__lv_test__";
      global.localStorage.setItem(testKey, "1");
      global.localStorage.removeItem(testKey);
      return true;
    } catch (error) {
      return false;
    }
  }

  const hasStorage = isLocalStorageAvailable();
  let memoryFallback = createDefaultData();
  let memoryLogs = [];

  function writeLog(level, action, message, detail) {
    const entry = {
      id: generateId("log"),
      timestamp: new Date().toISOString(),
      level: toSafeString(level, "INFO", 10).toUpperCase(),
      action: toSafeString(action, "SYSTEM", 40),
      message: toSafeString(message, "", 200),
      detail: detail !== undefined ? String(detail).slice(0, 300) : null
    };

    try {
      const logs = readLogs();
      logs.unshift(entry);
      if (logs.length > MAX_LOGS) {
        logs.length = MAX_LOGS;
      }
      if (hasStorage) {
        global.localStorage.setItem(LOG_KEY, JSON.stringify(logs));
      } else {
        memoryLogs = logs;
      }
    } catch (error) {
      memoryLogs.unshift(entry);
      if (memoryLogs.length > MAX_LOGS) {
        memoryLogs.length = MAX_LOGS;
      }
    }

    return entry;
  }

  function readLogs() {
    if (!hasStorage) {
      return Array.isArray(memoryLogs) ? memoryLogs.slice() : [];
    }
    try {
      const raw = global.localStorage.getItem(LOG_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function clearLogs() {
    try {
      if (hasStorage) {
        global.localStorage.removeItem(LOG_KEY);
      }
      memoryLogs = [];
      return true;
    } catch (error) {
      return false;
    }
  }

  function sanitizeGoal(item) {
    if (!isPlainObject(item)) {
      return null;
    }
    const name = toSafeString(item.name || item.nama, "", 60);
    if (!name) {
      return null;
    }
    const target = toSafeNumber(item.target, 0);
    if (target <= 0) {
      return null;
    }
    const saved = Math.min(toSafeNumber(item.saved ?? item.terkumpul, 0), Number.MAX_SAFE_INTEGER);
    return {
      id: toSafeString(String(item.id || ""), generateId("goal"), 48),
      name: name,
      target: target,
      saved: saved,
      deadline: toSafeString(item.deadline, "", 20),
      createdAt: toSafeString(item.createdAt, new Date().toISOString(), 40),
      updatedAt: toSafeString(item.updatedAt, new Date().toISOString(), 40)
    };
  }

  function sanitizeHistoryItem(item) {
    if (!isPlainObject(item)) {
      return null;
    }
    const amount = toSafeNumber(item.amount ?? item.nominal, 0);
    if (amount <= 0) {
      return null;
    }
    return {
      id: toSafeString(String(item.id || ""), generateId("tx"), 48),
      type: toSafeString(item.type, "routine", 24),
      title: toSafeString(item.title || item.catatan, "Deposit", 80),
      amount: amount,
      goalId: item.goalId ? toSafeString(String(item.goalId), "", 48) : null,
      date: toSafeString(item.date || item.tanggal, new Date().toISOString(), 40)
    };
  }

  function normalizeData(rawData) {
    const base = createDefaultData();
    if (!isPlainObject(rawData)) {
      return base;
    }

    const goals = Array.isArray(rawData.goals)
      ? rawData.goals.map(sanitizeGoal).filter(Boolean)
      : [];

    const rawRoutine = isPlainObject(rawData.routine) ? rawData.routine : {};
    const routineHistory = Array.isArray(rawRoutine.riwayat)
      ? rawRoutine.riwayat.map(sanitizeHistoryItem).filter(Boolean)
      : [];

    let history = Array.isArray(rawData.history)
      ? rawData.history.map(sanitizeHistoryItem).filter(Boolean)
      : [];

    if (history.length > MAX_HISTORY) {
      history = history.slice(0, MAX_HISTORY);
    }

    const rawSettings = isPlainObject(rawData.settings) ? rawData.settings : {};

    return {
      version: SCHEMA_VERSION,
      goals: goals,
      routine: {
        totalSaldo: toSafeNumber(rawRoutine.totalSaldo, 0),
        riwayat: routineHistory
      },
      history: history,
      settings: {
        currency: toSafeString(rawSettings.currency, "IDR", 10),
        theme: toSafeString(rawSettings.theme, "liquid-dark", 24),
        sound: typeof rawSettings.sound === "boolean" ? rawSettings.sound : true
      },
      meta: {
        createdAt: isPlainObject(rawData.meta)
          ? toSafeString(rawData.meta.createdAt, base.meta.createdAt, 40)
          : base.meta.createdAt,
        updatedAt: new Date().toISOString()
      }
    };
  }

  function loadData() {
    if (!hasStorage) {
      writeLog("WARN", "LOAD_FALLBACK", "localStorage unavailable, using memory");
      return normalizeData(memoryFallback);
    }

    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createDefaultData();
        saveData(fresh, { silent: true });
        writeLog("INFO", "INIT", "Initialized fresh LumiVault storage");
        return fresh;
      }
      const parsed = JSON.parse(raw);
      return normalizeData(parsed);
    } catch (error) {
      writeLog("ERROR", "LOAD_CORRUPT", "Primary storage corrupted, trying backup", error.message);
      try {
        const backupRaw = global.localStorage.getItem(BACKUP_KEY);
        if (backupRaw) {
          const backupParsed = JSON.parse(backupRaw);
          const recovered = normalizeData(backupParsed);
          saveData(recovered, { silent: true });
          writeLog("INFO", "RECOVER_BACKUP", "Recovered data from backup key");
          return recovered;
        }
      } catch (backupError) {
        writeLog("ERROR", "BACKUP_CORRUPT", "Backup storage also corrupted", backupError.message);
      }
      const resetData = createDefaultData();
      saveData(resetData, { silent: true });
      return resetData;
    }
  }

  function saveData(data, options) {
    const opts = isPlainObject(options) ? options : {};
    const safeData = normalizeData(data);
    safeData.meta.updatedAt = new Date().toISOString();

    if (!hasStorage) {
      memoryFallback = safeData;
      return { ok: true, data: safeData, storage: "memory" };
    }

    try {
      const serialized = JSON.stringify(safeData);
      const currentRaw = global.localStorage.getItem(STORAGE_KEY);
      if (currentRaw) {
        global.localStorage.setItem(BACKUP_KEY, currentRaw);
      }
      global.localStorage.setItem(STORAGE_KEY, serialized);
      if (!opts.silent) {
        writeLog("INFO", "SAVE", "Data saved successfully");
      }
      return { ok: true, data: safeData, storage: "localStorage" };
    } catch (error) {
      writeLog("ERROR", "SAVE_FAIL", "Failed to save data", error.message);
      return { ok: false, error: error.message, data: safeData };
    }
  }

  function addGoal(name, target, deadline) {
    const safeName = toSafeString(name, "", 60);
    const safeTarget = toSafeNumber(target, 0);
    const safeDeadline = toSafeString(deadline, "", 20);

    if (!safeName || safeTarget <= 0) {
      writeLog("WARN", "ADD_GOAL_INVALID", "Invalid goal input");
      return { ok: false, error: "Invalid goal name or target" };
    }

    const data = loadData();
    const goal = {
      id: generateId("goal"),
      name: safeName,
      target: safeTarget,
      saved: 0,
      deadline: safeDeadline,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    data.goals.unshift(goal);
    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("INFO", "ADD_GOAL", `Added goal: ${safeName}`, `target=${safeTarget}, deadline=${safeDeadline || "none"}`);
    }
    return { ok: savedResult.ok, goal: goal, data: savedResult.data };
  }

  function updateGoalDeadline(goalId, deadline) {
    if (!goalId) {
      return { ok: false, error: "Missing goal ID" };
    }
    const safeDeadline = toSafeString(deadline, "", 20);
    const data = loadData();
    const index = data.goals.findIndex((g) => g.id === goalId);
    if (index === -1) {
      writeLog("WARN", "UPDATE_DEADLINE_NOT_FOUND", `Goal not found: ${goalId}`);
      return { ok: false, error: "Goal not found" };
    }

    data.goals[index].deadline = safeDeadline;
    data.goals[index].updatedAt = new Date().toISOString();

    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("INFO", "UPDATE_DEADLINE", `Updated deadline: ${data.goals[index].name}`, `deadline=${safeDeadline || "none"}`);
    }
    return { ok: savedResult.ok, goal: data.goals[index], data: savedResult.data };
  }

  function depositToGoal(goalId, amount) {
    const safeAmount = toSafeNumber(amount, 0);
    if (!goalId || safeAmount <= 0) {
      writeLog("WARN", "DEPOSIT_GOAL_INVALID", "Invalid goal deposit input");
      return { ok: false, error: "Invalid goal ID or amount" };
    }

    const data = loadData();
    const index = data.goals.findIndex((g) => g.id === goalId);
    if (index === -1) {
      writeLog("WARN", "DEPOSIT_GOAL_NOT_FOUND", `Goal not found: ${goalId}`);
      return { ok: false, error: "Goal not found" };
    }

    const goal = data.goals[index];
    goal.saved = Math.min(goal.saved + safeAmount, Number.MAX_SAFE_INTEGER);
    goal.updatedAt = new Date().toISOString();

    const tx = {
      id: generateId("tx"),
      type: "goal",
      title: `Goal: ${goal.name}`,
      amount: safeAmount,
      goalId: goal.id,
      date: new Date().toISOString()
    };

    data.history.unshift(tx);
    if (data.history.length > MAX_HISTORY) {
      data.history.length = MAX_HISTORY;
    }

    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("INFO", "DEPOSIT_GOAL", `Deposited to ${goal.name}`, `amount=${safeAmount}`);
    }
    return { ok: savedResult.ok, goal: goal, transaction: tx, data: savedResult.data };
  }

  function deleteGoal(goalId) {
    if (!goalId) {
      return { ok: false, error: "Missing goal ID" };
    }
    const data = loadData();
    const before = data.goals.length;
    data.goals = data.goals.filter((g) => g.id !== goalId);

    if (data.goals.length === before) {
      writeLog("WARN", "DELETE_GOAL_NOT_FOUND", `Goal not found: ${goalId}`);
      return { ok: false, error: "Goal not found" };
    }

    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("INFO", "DELETE_GOAL", `Deleted goal: ${goalId}`);
    }
    return { ok: savedResult.ok, data: savedResult.data };
  }

  function deleteHistoryItem(txId) {
    if (!txId) {
      return { ok: false, error: "Missing transaction ID" };
    }
    const data = loadData();
    const before = data.history.length;
    const removed = data.history.find((tx) => tx.id === txId) || null;
    data.history = data.history.filter((tx) => tx.id !== txId);
    data.routine.riwayat = data.routine.riwayat.filter((tx) => tx.id !== txId);

    if (data.history.length === before && !removed) {
      writeLog("WARN", "DELETE_HISTORY_NOT_FOUND", `History item not found: ${txId}`);
      return { ok: false, error: "History item not found" };
    }

    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("INFO", "DELETE_HISTORY", `Deleted history: ${removed ? removed.title : txId}`);
    }
    return { ok: savedResult.ok, removed: removed, data: savedResult.data };
  }

  function clearHistory() {
    const data = loadData();
    data.history = [];
    data.routine.riwayat = [];
    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("WARN", "CLEAR_HISTORY", "Cleared all savings history");
    }
    return { ok: savedResult.ok, data: savedResult.data };
  }

  function addRoutineDeposit(amount, note) {
    const safeAmount = toSafeNumber(amount, 0);
    if (safeAmount <= 0) {
      writeLog("WARN", "DEPOSIT_ROUTINE_INVALID", "Invalid routine deposit amount");
      return { ok: false, error: "Invalid amount" };
    }

    const safeNote = toSafeString(note, "Routine deposit", 80);
    const data = loadData();
    data.routine.totalSaldo = Math.min(data.routine.totalSaldo + safeAmount, Number.MAX_SAFE_INTEGER);

    const tx = {
      id: generateId("tx"),
      type: "routine",
      title: safeNote,
      amount: safeAmount,
      goalId: null,
      date: new Date().toISOString()
    };

    data.routine.riwayat.unshift(tx);
    if (data.routine.riwayat.length > MAX_HISTORY) {
      data.routine.riwayat.length = MAX_HISTORY;
    }

    data.history.unshift(tx);
    if (data.history.length > MAX_HISTORY) {
      data.history.length = MAX_HISTORY;
    }

    const savedResult = saveData(data, { silent: true });
    if (savedResult.ok) {
      writeLog("INFO", "DEPOSIT_ROUTINE", safeNote, `amount=${safeAmount}`);
    }
    return { ok: savedResult.ok, transaction: tx, data: savedResult.data };
  }

  function getTotalBalance(dataInput) {
    const data = dataInput ? normalizeData(dataInput) : loadData();
    const goalsTotal = data.goals.reduce((sum, goal) => sum + toSafeNumber(goal.saved, 0), 0);
    const routineTotal = toSafeNumber(data.routine.totalSaldo, 0);
    return goalsTotal + routineTotal;
  }

  function exportAll() {
    const data = loadData();
    const logs = readLogs();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        data: data,
        logs: logs
      },
      null,
      2
    );
  }

  function importData(jsonString) {
    try {
      const parsed = JSON.parse(jsonString);
      const targetData = isPlainObject(parsed) && isPlainObject(parsed.data) ? parsed.data : parsed;
      const normalized = normalizeData(targetData);
      const result = saveData(normalized, { silent: true });
      if (result.ok) {
        writeLog("INFO", "IMPORT", "Imported data successfully");
      }
      return result;
    } catch (error) {
      writeLog("ERROR", "IMPORT_FAIL", "Failed to import JSON", error.message);
      return { ok: false, error: "Invalid JSON format" };
    }
  }

  function resetAll() {
    try {
      const fresh = createDefaultData();
      if (hasStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        global.localStorage.setItem(BACKUP_KEY, JSON.stringify(fresh));
      } else {
        memoryFallback = fresh;
      }
      writeLog("WARN", "RESET_ALL", "All savings data has been reset");
      return { ok: true, data: fresh };
    } catch (error) {
      writeLog("ERROR", "RESET_FAIL", "Failed to reset data", error.message);
      return { ok: false, error: error.message };
    }
  }

  global.LumiStorage = Object.freeze({
    STORAGE_KEY,
    BACKUP_KEY,
    LOG_KEY,
    loadData,
    saveData,
    addGoal,
    updateGoalDeadline,
    depositToGoal,
    deleteGoal,
    deleteHistoryItem,
    clearHistory,
    addRoutineDeposit,
    getTotalBalance,
    writeLog,
    readLogs,
    clearLogs,
    exportAll,
    importData,
    resetAll
  });
})(window);
