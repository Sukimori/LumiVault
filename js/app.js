(function (global) {
  "use strict";

  if (!global.LumiStorage) {
    console.error("LumiStorage must be loaded before app.js");
    return;
  }

  const Storage = global.LumiStorage;
  let currentLangDict = null;

  const dom = {
    totalBalance: document.getElementById("totalBalance"),
    header: document.querySelector(".header"),
    routineBalance: document.getElementById("routineBalance"),
    goalsList: document.getElementById("goalsList"),
    routineHistory: document.getElementById("routineHistory"),
    routineForm: document.getElementById("routineForm"),
    routineAmount: document.getElementById("routineAmount"),
    routineNote: document.getElementById("routineNote"),
    btnOpenGoalModal: document.getElementById("btnOpenGoalModal"),
    btnCloseGoalModal: document.getElementById("btnCloseGoalModal"),
    goalModal: document.getElementById("goalModal"),
    goalForm: document.getElementById("goalForm"),
    goalName: document.getElementById("goalName"),
    goalTarget: document.getElementById("goalTarget"),
    goalDeadline: document.getElementById("goalDeadline"),
    depositGoalModal: document.getElementById("depositGoalModal"),
    btnCloseDepositModal: document.getElementById("btnCloseDepositModal"),
    depositGoalForm: document.getElementById("depositGoalForm"),
    depositGoalId: document.getElementById("depositGoalId"),
    depositGoalAmount: document.getElementById("depositGoalAmount"),
    bottomNav: document.getElementById("bottomNav"),
    navBubble: document.getElementById("navBubble"),
    navItems: Array.from(document.querySelectorAll(".nav-item")),
    tabPanels: Array.from(document.querySelectorAll(".tab-panel")),
    statGoalsCount: document.getElementById("statGoalsCount"),
    statTxCount: document.getElementById("statTxCount"),
    statLogsCount: document.getElementById("statLogsCount"),
    btnExportData: document.getElementById("btnExportData"),
    btnImportData: document.getElementById("btnImportData"),
    importFileInput: document.getElementById("importFileInput"),
    btnResetData: document.getElementById("btnResetData"),
    btnClearLogs: document.getElementById("btnClearLogs"),
    activityLogsList: document.getElementById("activityLogsList")
  };

  function t(key, fallback) {
    return (currentLangDict && currentLangDict[key]) || fallback;
  }

  function formatRupiah(amount) {
    const num = Math.max(0, Number(amount) || 0);
    const lang = localStorage.getItem("lumivault_lang") || "id";
    const currencyMap = {
      id: { symbol: "Rp ", locale: "id-ID" },
      en: { symbol: "£", locale: "en-GB" },
      ko: { symbol: "₩", locale: "ko-KR" },
      ja: { symbol: "¥", locale: "ja-JP" }
    };
    const curr = currencyMap[lang] || currencyMap.id;
    return (
      curr.symbol +
      num.toLocaleString(curr.locale, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      })
    );
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateShort(isoString) {
    try {
      const date = new Date(isoString);
      if (Number.isNaN(date.getTime())) {
        return "-";
      }
      const lang = localStorage.getItem("lumivault_lang") || "id";
      const localeMap = {
        id: "id-ID",
        en: "en-GB",
        ko: "ko-KR",
        ja: "ja-JP"
      };
      return date.toLocaleDateString(localeMap[lang] || "id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
    } catch (error) {
      return "-";
    }
  }

  function calculateAverageDailySaving(goal, history) {
    const saved = Math.max(0, Number(goal.saved) || 0);
    if (saved <= 0) {
      return 0;
    }

    const goalTxs = (Array.isArray(history) ? history : []).filter(
      (tx) => tx && tx.type === "goal" && tx.goalId === goal.id
    );

    const createdMs = new Date(goal.createdAt).getTime();
    const nowMs = Date.now();
    const elapsedDays = Number.isFinite(createdMs)
      ? Math.max(1, Math.ceil((nowMs - createdMs) / 86400000))
      : 1;

    if (goalTxs.length > 0) {
      const oldestTxMs = goalTxs.reduce((min, tx) => {
        const ms = new Date(tx.date).getTime();
        return Number.isFinite(ms) && ms < min ? ms : min;
      }, nowMs);
      const spanDays = Math.max(1, Math.ceil((nowMs - oldestTxMs) / 86400000));
      return saved / Math.max(elapsedDays, spanDays);
    }

    return saved / elapsedDays;
  }

  function calculateGoalStats(goal, history) {
    const target = Math.max(1, Number(goal.target) || 1);
    const saved = Math.max(0, Number(goal.saved) || 0);
    const remaining = Math.max(0, target - saved);
    const percent = Math.min(100, Math.round((saved / target) * 100));
    const isCompleted = remaining === 0;

    let daysLeftText = t("goal_no_deadline", "Belum ada deadline");
    let dailyNeededText = "";

    if (isCompleted) {
      daysLeftText = t("goal_completed", "Target tercapai!");
    } else if (goal.deadline) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const due = new Date(goal.deadline + "T00:00:00");
      const diffMs = due.getTime() - today.getTime();
      const daysLeft = Math.ceil(diffMs / 86400000);

      if (daysLeft > 0) {
        const perDay = Math.ceil(remaining / daysLeft);
        daysLeftText = t("goal_days_left", "Sisa {d} hari (s.d. {date})")
          .replace("{d}", daysLeft)
          .replace("{date}", formatDateShort(goal.deadline));
        dailyNeededText = t("goal_per_day", "Wajib {a}/hari").replace("{a}", formatRupiah(perDay));
      } else if (daysLeft === 0) {
        daysLeftText = t("goal_due_today", "Deadline hari ini!");
        dailyNeededText = t("goal_short", "Kurang {a}").replace("{a}", formatRupiah(remaining));
      } else {
        daysLeftText = t("goal_overdue", "Lewat {d} hari").replace("{d}", Math.abs(daysLeft));
        dailyNeededText = t("goal_short", "Kurang {a}").replace("{a}", formatRupiah(remaining));
      }
    } else {
      const avgDaily = calculateAverageDailySaving(goal, history);
      if (avgDaily > 0) {
        const estDays = Math.ceil(remaining / avgDaily);
        daysLeftText = t("goal_est_days", "Estimasi ~{d} hari lagi").replace("{d}", estDays);
        dailyNeededText = t("goal_avg_day", "Rata-rata {a}/hari").replace("{a}", formatRupiah(avgDaily));
      } else {
        daysLeftText = t("goal_no_deposit", "Belum ada setoran");
      }
    }

    return {
      target,
      saved,
      remaining,
      percent,
      isCompleted,
      daysLeftText,
      dailyNeededText
    };
  }

  function createGoalCardElement(goal, history) {
    const stats = calculateGoalStats(goal, history);
    const card = document.createElement("div");
    card.className = "glass-card";
    card.style.padding = "16px";
    card.style.display = "flex";
    card.style.flexDirection = "column";
    card.style.gap = "10px";

    card.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
        <div>
          <div style="font-weight:700;font-size:1rem;">${escapeHtml(goal.name)}</div>
          <div style="font-size:0.78rem;color:rgba(248,250,252,0.65);margin-top:2px;">
            ${escapeHtml(stats.daysLeftText)}
          </div>
        </div>
        <span style="font-size:0.78rem;font-weight:700;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.2);">
          ${stats.percent}%
        </span>
      </div>

      <div style="width:100%;height:8px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;">
        <div style="width:${stats.percent}%;height:100%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#818cf8,#34d399);transition:width 0.4s cubic-bezier(0.22,1,0.36,1);"></div>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:0.82rem;color:rgba(248,250,252,0.85);">
        <span>${t("goal_saved", "Terkumpul")}: <strong>${formatRupiah(stats.saved)}</strong></span>
        <span>${t("goal_target", "Target")}: <strong>${formatRupiah(stats.target)}</strong></span>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.76rem;color:rgba(248,250,252,0.6);">
        <span>${t("goal_remaining", "Sisa")}: ${formatRupiah(stats.remaining)}</span>
        <span>${escapeHtml(stats.dailyNeededText)}</span>
      </div>

      <div style="display:flex;align-items:center;gap:8px;margin-top:2px;">
        <label style="font-size:0.74rem;color:rgba(248,250,252,0.65);white-space:nowrap;">${t("goal_deadline_label", "Deadline")}:</label>
        <input
          type="date"
          data-action="edit-deadline"
          data-id="${escapeHtml(goal.id)}"
          value="${escapeHtml(goal.deadline || "")}"
          style="padding:6px 10px;font-size:0.76rem;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#f8fafc;width:auto;flex:1;"
        >
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
        <button type="button" class="btn-glass-secondary" data-action="delete-goal" data-id="${escapeHtml(goal.id)}" style="padding:7px 12px;font-size:0.78rem;">
          ${t("btn_delete", "Hapus")}
        </button>
        <button type="button" class="btn-glass-primary" data-action="deposit-goal" data-id="${escapeHtml(goal.id)}" style="padding:7px 14px;font-size:0.78rem;">
          ${t("btn_add_saving", "+ Nabung")}
        </button>
      </div>
    `;

    return card;
  }

  function createHistoryItemElement(tx) {
    const item = document.createElement("div");
    item.className = "glass-card";
    item.style.padding = "14px 16px";
    item.style.display = "flex";
    item.style.alignItems = "center";
    item.style.justifyContent = "space-between";
    item.style.gap = "10px";

    const badgeLabel = tx.type === "goal" ? t("badge_goal", "Goal") : t("badge_routine", "Rutin");

    item.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div style="font-weight:600;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${escapeHtml(tx.title)}
        </div>
        <div style="font-size:0.75rem;color:rgba(248,250,252,0.58);margin-top:2px;">
          ${escapeHtml(formatDateShort(tx.date))} • ${badgeLabel}
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
        <div style="font-weight:700;font-size:0.92rem;color:#34d399;white-space:nowrap;">
          +${formatRupiah(tx.amount)}
        </div>
        <button
          type="button"
          class="btn-glass-secondary"
          data-action="delete-history"
          data-id="${escapeHtml(tx.id)}"
          style="padding:5px 10px;font-size:0.72rem;"
          aria-label="${t("btn_delete", "Hapus")}"
        >
          ${t("btn_delete", "Hapus")}
        </button>
      </div>
    `;

    return item;
  }

  function renderSettings() {
    const data = Storage.loadData();
    const logs = Storage.readLogs();

    if (dom.statGoalsCount) {
      dom.statGoalsCount.textContent = String(data.goals.length);
    }
    if (dom.statTxCount) {
      dom.statTxCount.textContent = String(data.history.length);
    }
    if (dom.statLogsCount) {
      dom.statLogsCount.textContent = String(logs.length);
    }

    if (dom.activityLogsList) {
      dom.activityLogsList.innerHTML = "";
      if (logs.length === 0) {
        const empty = document.createElement("div");
        empty.style.fontSize = "0.8rem";
        empty.style.color = "rgba(248,250,252,0.58)";
        empty.style.textAlign = "center";
        empty.style.padding = "10px 0";
        empty.textContent = t("empty_logs", "Belum ada log aktivitas.");
        dom.activityLogsList.appendChild(empty);
      } else {
        logs.slice(0, 20).forEach((entry) => {
          const row = document.createElement("div");
          row.style.padding = "8px 10px";
          row.style.borderRadius = "12px";
          row.style.background = "rgba(255,255,255,0.06)";
          row.style.fontSize = "0.75rem";
          row.innerHTML = `
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <strong style="color:#38bdf8;">${escapeHtml(entry.action)}</strong>
              <span style="color:rgba(248,250,252,0.5);">${escapeHtml(formatDateShort(entry.timestamp))}</span>
            </div>
            <div style="color:rgba(248,250,252,0.82);margin-top:2px;">${escapeHtml(entry.message)}</div>
          `;
          dom.activityLogsList.appendChild(row);
        });
      }
    }
  }

  function render() {
    const data = Storage.loadData();
    const total = Storage.getTotalBalance(data);

    if (dom.totalBalance) {
      dom.totalBalance.textContent = formatRupiah(total);
    }

    if (dom.routineBalance) {
      dom.routineBalance.textContent = formatRupiah(data.routine.totalSaldo);
    }

    if (dom.goalsList) {
      dom.goalsList.innerHTML = "";
      if (data.goals.length === 0) {
        const empty = document.createElement("div");
        empty.className = "glass-card";
        empty.style.padding = "22px";
        empty.style.textAlign = "center";
        empty.style.color = "rgba(248,250,252,0.65)";
        empty.style.fontSize = "0.9rem";
        empty.textContent = t("empty_goals", "Belum ada target tabungan. Yuk buat goal pertamamu!");
        dom.goalsList.appendChild(empty);
      } else {
        data.goals.forEach((goal) => {
          dom.goalsList.appendChild(createGoalCardElement(goal, data.history));
        });
      }
    }

    if (dom.routineHistory) {
      dom.routineHistory.innerHTML = "";
      const list = data.history.length > 0 ? data.history : data.routine.riwayat;
      if (list.length === 0) {
        const empty = document.createElement("div");
        empty.className = "glass-card";
        empty.style.padding = "20px";
        empty.style.textAlign = "center";
        empty.style.color = "rgba(248,250,252,0.65)";
        empty.style.fontSize = "0.88rem";
        empty.textContent = t("empty_history", "Belum ada riwayat setoran.");
        dom.routineHistory.appendChild(empty);
      } else {
        const toolbar = document.createElement("div");
        toolbar.style.display = "flex";
        toolbar.style.justifyContent = "flex-end";
        toolbar.style.marginBottom = "6px";
        toolbar.innerHTML = `
          <button type="button" class="btn-glass-secondary" data-action="clear-history" style="padding:6px 12px;font-size:0.74rem;">
            ${t("btn_clear_history", "Hapus Semua Riwayat")}
          </button>
        `;
        dom.routineHistory.appendChild(toolbar);

        list.slice(0, 50).forEach((tx) => {
          dom.routineHistory.appendChild(createHistoryItemElement(tx));
        });
      }
    }

    renderSettings();
  }

  function openModal(modalEl) {
    if (!modalEl) {
      return;
    }
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    if (!modalEl) {
      return;
    }
    modalEl.hidden = true;
  }

  function setActiveTab(index) {
    if (!dom.navItems.length) {
      return;
    }
    const safeIndex = Math.max(0, Math.min(dom.navItems.length - 1, index));

    dom.navItems.forEach((btn, i) => {
      const active = i === safeIndex;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (dom.navBubble) {
      dom.navBubble.style.setProperty("--active-index", String(safeIndex));
      dom.navBubble.style.transform = "";
    }

    const activeBtn = dom.navItems[safeIndex];
    const targetId = activeBtn ? activeBtn.getAttribute("data-target") : null;

    dom.tabPanels.forEach((panel) => {
      const match = panel.id === targetId;
      panel.classList.toggle("active", match);
      panel.hidden = !match;
    });

    if (dom.header) {
      const showHeader = targetId === "tab-nabung" || targetId === "tab-history";
      dom.header.hidden = !showHeader;
      dom.header.style.display = showHeader ? "" : "none";
    }
  }

  function setupLiquidNav() {
    const nav = dom.bottomNav;
    const bubble = dom.navBubble;
    if (!nav || !bubble || !dom.navItems.length) {
      return;
    }

    const count = dom.navItems.length;
    let isPointerDown = false;
    let isDragging = false;
    let holdTimer = null;
    let startX = 0;
    let currentIndex = 0;

    function getIndexFromClientX(clientX) {
      const rect = nav.getBoundingClientRect();
      const innerWidth = rect.width - 12;
      const relX = Math.max(0, Math.min(innerWidth, clientX - rect.left - 6));
      return Math.min(count - 1, Math.floor((relX / innerWidth) * count));
    }

    function moveBubbleSmoothly(clientX) {
      const rect = nav.getBoundingClientRect();
      const innerWidth = rect.width - 12;
      const itemWidth = innerWidth / count;
      const rawX = clientX - rect.left - 6 - itemWidth / 2;
      const clampedX = Math.max(0, Math.min(innerWidth - itemWidth, rawX));
      bubble.style.transform = `translate3d(${clampedX}px, 0, 0)`;

      const hoverIndex = getIndexFromClientX(clientX);
      if (hoverIndex !== currentIndex) {
        currentIndex = hoverIndex;
        dom.navItems.forEach((btn, i) => {
          btn.classList.toggle("active", i === currentIndex);
        });
      }
    }

    function endInteraction() {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      isPointerDown = false;
      isDragging = false;
      nav.classList.remove("is-holding", "is-sliding");
      bubble.style.transform = "";
      setActiveTab(currentIndex);
    }

    nav.addEventListener("pointerdown", (event) => {
      isPointerDown = true;
      isDragging = false;
      startX = event.clientX;
      currentIndex = getIndexFromClientX(event.clientX);
      nav.setPointerCapture(event.pointerId);

      holdTimer = setTimeout(() => {
        if (isPointerDown) {
          nav.classList.add("is-holding");
        }
      }, 110);
    });

    nav.addEventListener("pointermove", (event) => {
      if (!isPointerDown) {
        return;
      }
      const deltaX = Math.abs(event.clientX - startX);
      if (deltaX > 6) {
        isDragging = true;
        nav.classList.add("is-holding", "is-sliding");
      }
      if (isDragging || nav.classList.contains("is-holding")) {
        moveBubbleSmoothly(event.clientX);
      }
    });

    nav.addEventListener("pointerup", () => {
      if (!isPointerDown) {
        return;
      }
      endInteraction();
    });

    nav.addEventListener("pointercancel", () => {
      endInteraction();
    });

    dom.navItems.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        currentIndex = idx;
        setActiveTab(idx);
      });
    });

    setActiveTab(0);
  }

  function setupEvents() {
    if (dom.btnOpenGoalModal) {
      dom.btnOpenGoalModal.addEventListener("click", () => openModal(dom.goalModal));
    }

    if (dom.btnCloseGoalModal) {
      dom.btnCloseGoalModal.addEventListener("click", () => closeModal(dom.goalModal));
    }

    if (dom.btnCloseDepositModal) {
      dom.btnCloseDepositModal.addEventListener("click", () => closeModal(dom.depositGoalModal));
    }

    if (dom.goalModal) {
      dom.goalModal.addEventListener("click", (event) => {
        if (event.target === dom.goalModal) {
          closeModal(dom.goalModal);
        }
      });
    }

    if (dom.depositGoalModal) {
      dom.depositGoalModal.addEventListener("click", (event) => {
        if (event.target === dom.depositGoalModal) {
          closeModal(dom.depositGoalModal);
        }
      });
    }

    if (dom.goalForm) {
      dom.goalForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const name = dom.goalName ? dom.goalName.value : "";
        const target = dom.goalTarget ? dom.goalTarget.value : 0;
        const deadline = dom.goalDeadline ? dom.goalDeadline.value : "";
        const result = Storage.addGoal(name, target, deadline);
        if (result.ok) {
          dom.goalForm.reset();
          closeModal(dom.goalModal);
          render();
        }
      });
    }

    if (dom.depositGoalForm) {
      dom.depositGoalForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const goalId = dom.depositGoalId ? dom.depositGoalId.value : "";
        const amount = dom.depositGoalAmount ? dom.depositGoalAmount.value : 0;
        const result = Storage.depositToGoal(goalId, amount);
        if (result.ok) {
          dom.depositGoalForm.reset();
          closeModal(dom.depositGoalModal);
          render();
        }
      });
    }

    if (dom.goalsList) {
      dom.goalsList.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-action]");
        if (!btn) {
          return;
        }
        const action = btn.getAttribute("data-action");
        const id = btn.getAttribute("data-id");

        if (action === "deposit-goal") {
          if (dom.depositGoalId) {
            dom.depositGoalId.value = id;
          }
          if (dom.depositGoalAmount) {
            dom.depositGoalAmount.value = "";
          }
          openModal(dom.depositGoalModal);
        } else if (action === "delete-goal") {
          if (global.confirm(t("confirm_delete_goal", "Hapus target tabungan ini?"))) {
            Storage.deleteGoal(id);
            render();
          }
        }
      });

      dom.goalsList.addEventListener("change", (event) => {
        const input = event.target.closest("input[data-action='edit-deadline']");
        if (!input) {
          return;
        }
        const id = input.getAttribute("data-id");
        const newDeadline = input.value || "";
        const result = Storage.updateGoalDeadline(id, newDeadline);
        if (result.ok) {
          render();
        }
      });
    }

    if (dom.routineHistory) {
      dom.routineHistory.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-action]");
        if (!btn) {
          return;
        }
        const action = btn.getAttribute("data-action");
        const id = btn.getAttribute("data-id");

        if (action === "delete-history") {
          if (global.confirm(t("confirm_delete_history", "Hapus riwayat transaksi ini?"))) {
            Storage.deleteHistoryItem(id);
            render();
          }
        } else if (action === "clear-history") {
          if (global.confirm(t("confirm_clear_history", "Hapus semua riwayat tabungan?"))) {
            Storage.clearHistory();
            render();
          }
        }
      });
    }

    if (dom.routineForm) {
      dom.routineForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const amount = dom.routineAmount ? dom.routineAmount.value : 0;
        const note = dom.routineNote ? dom.routineNote.value : "";
        const result = Storage.addRoutineDeposit(amount, note);
        if (result.ok) {
          dom.routineForm.reset();
          render();
        }
      });
    }

    if (dom.btnExportData) {
      dom.btnExportData.addEventListener("click", () => {
        const json = Storage.exportAll();
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `lumivault-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        renderSettings();
      });
    }

    if (dom.btnImportData && dom.importFileInput) {
      dom.btnImportData.addEventListener("click", () => {
        dom.importFileInput.click();
      });

      dom.importFileInput.addEventListener("change", (event) => {
        const file = event.target.files && event.target.files[0];
        if (!file) {
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const result = Storage.importData(String(reader.result || ""));
          if (result.ok) {
            alert(t("alert_import_ok", "Backup berhasil dipulihkan!"));
            render();
          } else {
            alert(t("alert_import_fail", "File backup tidak valid."));
          }
          dom.importFileInput.value = "";
        };
        reader.readAsText(file);
      });
    }

    if (dom.btnResetData) {
      dom.btnResetData.addEventListener("click", () => {
        if (global.confirm(t("confirm_reset", "Yakin reset semua data tabungan?"))) {
          Storage.resetAll();
          render();
        }
      });
    }

    if (dom.btnClearLogs) {
      dom.btnClearLogs.addEventListener("click", () => {
        if (global.confirm(t("confirm_clear_logs", "Bersihkan semua log aktivitas?"))) {
          Storage.clearLogs();
          renderSettings();
        }
      });
    }
  }

  function setupLanguageSwitcher() {
    const slider = document.getElementById("langSlider");
    const buttons = document.querySelectorAll(".lang-btn");
    const pill = document.getElementById("langPill");
    if (!slider || !buttons.length || !pill) return;

    const translations = {
      id: {
        total_balance_label: "Total Saldo Tabungan",
        routine_label: "Tabung Harian / Rutin",
        ph_amount: "Nominal setor (Rp)",
        ph_note: "Catatan (misal: Nabung harian)",
        btn_deposit_daily: "+ Setor Harian",
        target_section_title: "Tabung Target",
        btn_new_goal: "+ New Goal",
        history_title: "Riwayat Tabungan",
        games_title: "Savings Minigames",
        coin_desc: "Tangkap koin yang jatuh dan hindari jebakan boros.",
        lucky_desc: "Putar untuk dapat tantangan nabung harian acak.",
        tap_spin: "Tap Spin",
        btn_spin: "Spin",
        settings_title: "Settings",
        vault_summary: "Ringkasan Vault",
        stat_tx: "Transaksi",
        lang_title: "Bahasa / Language",
        lang_desc: "Pilih bahasa tampilan aplikasi.",
        backup_title: "Data & Backup",
        backup_desc: "Simpan cadangan file JSON, pulihkan data, atau reset seluruh tabungan.",
        nav_nabung: "Nabung",
        nav_history: "History",
        nav_games: "Games",
        nav_settings: "Settings",
        modal_goal_title: "Buat Target Tabungan",
        ph_goal_name: "Nama target",
        ph_goal_target: "Nominal target (Rp)",
        label_deadline: "Target selesai (opsional)",
        modal_deposit_title: "Tambah Tabungan",
        ph_deposit_amount: "Nominal (Rp)",
        btn_cancel: "Batal",
        btn_save: "Simpan",
        btn_add: "Tambah",
        empty_goals: "Belum ada target tabungan. Yuk buat goal pertamamu!",
        empty_history: "Belum ada riwayat setoran.",
        empty_logs: "Belum ada log aktivitas.",
        goal_saved: "Terkumpul",
        goal_target: "Target",
        goal_remaining: "Sisa",
        goal_deadline_label: "Deadline",
        btn_delete: "Hapus",
        btn_add_saving: "+ Nabung",
        btn_clear_history: "Hapus Semua Riwayat",
        badge_goal: "Goal",
        badge_routine: "Rutin",
        goal_no_deadline: "Belum ada deadline",
        goal_completed: "Target tercapai!",
        goal_days_left: "Sisa {d} hari (s.d. {date})",
        goal_per_day: "Wajib {a}/hari",
        goal_due_today: "Deadline hari ini!",
        goal_short: "Kurang {a}",
        goal_overdue: "Lewat {d} hari",
        goal_est_days: "Estimasi ~{d} hari lagi",
        goal_avg_day: "Rata-rata {a}/hari",
        goal_no_deposit: "Belum ada setoran",
        confirm_delete_goal: "Hapus target tabungan ini?",
        confirm_delete_history: "Hapus riwayat transaksi ini?",
        confirm_clear_history: "Hapus semua riwayat tabungan?",
        confirm_reset: "Yakin reset semua data tabungan?",
        confirm_clear_logs: "Bersihkan semua log aktivitas?",
        alert_import_ok: "Backup berhasil dipulihkan!",
        alert_import_fail: "File backup tidak valid."
      },
      en: {
        total_balance_label: "Total Savings Balance",
        routine_label: "Daily / Routine Savings",
        ph_amount: "Deposit amount (£)",
        ph_note: "Note (e.g., Daily saving)",
        btn_deposit_daily: "+ Add Daily",
        target_section_title: "Savings Goals",
        btn_new_goal: "+ New Goal",
        history_title: "Savings History",
        games_title: "Savings Minigames",
        coin_desc: "Catch falling coins and avoid spending traps.",
        lucky_desc: "Spin for a random daily savings challenge.",
        tap_spin: "Tap Spin",
        btn_spin: "Spin",
        settings_title: "Settings",
        vault_summary: "Vault Summary",
        stat_tx: "Transactions",
        lang_title: "Language",
        lang_desc: "Choose your preferred display language.",
        backup_title: "Data & Backup",
        backup_desc: "Back up as JSON, restore data, or reset all savings.",
        nav_nabung: "Save",
        nav_history: "History",
        nav_games: "Games",
        nav_settings: "Settings",
        modal_goal_title: "Create Saving Goal",
        ph_goal_name: "Goal name",
        ph_goal_target: "Target amount (£)",
        label_deadline: "Target date (optional)",
        modal_deposit_title: "Add Savings",
        ph_deposit_amount: "Amount (£)",
        btn_cancel: "Cancel",
        btn_save: "Save",
        btn_add: "Add",
        empty_goals: "No savings goals yet. Create your first goal!",
        empty_history: "No deposit history yet.",
        empty_logs: "No activity logs yet.",
        goal_saved: "Saved",
        goal_target: "Target",
        goal_remaining: "Left",
        goal_deadline_label: "Deadline",
        btn_delete: "Delete",
        btn_add_saving: "+ Save",
        btn_clear_history: "Clear All History",
        badge_goal: "Goal",
        badge_routine: "Daily",
        goal_no_deadline: "No deadline yet",
        goal_completed: "Goal reached!",
        goal_days_left: "{d} days left (until {date})",
        goal_per_day: "Need {a}/day",
        goal_due_today: "Due today!",
        goal_short: "Short {a}",
        goal_overdue: "Overdue by {d} days",
        goal_est_days: "Est. ~{d} days left",
        goal_avg_day: "Avg {a}/day",
        goal_no_deposit: "No deposits yet",
        confirm_delete_goal: "Delete this savings goal?",
        confirm_delete_history: "Delete this transaction history?",
        confirm_clear_history: "Clear all savings history?",
        confirm_reset: "Are you sure you want to reset all savings data?",
        confirm_clear_logs: "Clear all activity logs?",
        alert_import_ok: "Backup restored successfully!",
        alert_import_fail: "Invalid backup file."
      },
      ko: {
        total_balance_label: "총 저축 잔액",
        routine_label: "일일 / 정기 저축",
        ph_amount: "입금액 (₩)",
        ph_note: "메모 (예: 매일 저축)",
        btn_deposit_daily: "+ 일일 입금",
        target_section_title: "목표 저축",
        btn_new_goal: "+ 새 목표",
        history_title: "저축 기록",
        games_title: "저축 미니게임",
        coin_desc: "떨어지는 동전을 잡고 과소비 함정을 피하세요.",
        lucky_desc: "돌려서 랜덤 일일 저축 챌린지를 받아보세요.",
        tap_spin: "탭하여 돌리기",
        btn_spin: "돌리기",
        settings_title: "설정",
        vault_summary: "금고 요약",
        stat_tx: "거래",
        lang_title: "언어 (Language)",
        lang_desc: "앱 표시 언어를 선택하세요.",
        backup_title: "데이터 및 백업",
        backup_desc: "JSON 파일로 백업하거나 데이터를 복원 및 초기화합니다.",
        nav_nabung: "저축",
        nav_history: "기록",
        nav_games: "게임",
        nav_settings: "설정",
        modal_goal_title: "저축 목표 만들기",
        ph_goal_name: "목표 이름",
        ph_goal_target: "목표 금액 (₩)",
        label_deadline: "목표 날짜 (선택)",
        modal_deposit_title: "저축 추가",
        ph_deposit_amount: "금액 (₩)",
        btn_cancel: "취소",
        btn_save: "저장",
        btn_add: "추가",
        empty_goals: "아직 저축 목표가 없습니다. 첫 목표를 만들어보세요!",
        empty_history: "저축 기록이 없습니다.",
        empty_logs: "활동 기록이 없습니다.",
        goal_saved: "모은 금액",
        goal_target: "목표",
        goal_remaining: "남은 금액",
        goal_deadline_label: "마감일",
        btn_delete: "삭제",
        btn_add_saving: "+ 저축",
        btn_clear_history: "모든 기록 삭제",
        badge_goal: "목표",
        badge_routine: "정기",
        goal_no_deadline: "마감일 없음",
        goal_completed: "목표 달성!",
        goal_days_left: "{d}일 남음 ({date}까지)",
        goal_per_day: "하루 {a} 필요",
        goal_due_today: "오늘 마감!",
        goal_short: "{a} 부족",
        goal_overdue: "{d}일 지남",
        goal_est_days: "예상 ~{d}일 남음",
        goal_avg_day: "평균 {a}/일",
        goal_no_deposit: "아직 입금 없음",
        confirm_delete_goal: "이 저축 목표를 삭제할까요?",
        confirm_delete_history: "이 거래 기록을 삭제할까요?",
        confirm_clear_history: "모든 저축 기록을 삭제할까요?",
        confirm_reset: "모든 저축 데이터를 초기화할까요?",
        confirm_clear_logs: "모든 활동 기록을 지울까요?",
        alert_import_ok: "백업이 성공적으로 복원되었습니다!",
        alert_import_fail: "유효하지 않은 백업 파일입니다."
      },
      ja: {
        total_balance_label: "総貯金残高",
        routine_label: "毎日 / 定期貯金",
        ph_amount: "入金額 (¥)",
        ph_note: "メモ (例: 毎日貯金)",
        btn_deposit_daily: "+ 毎日入金",
        target_section_title: "目標貯金",
        btn_new_goal: "+ 新しい目標",
        history_title: "貯金履歴",
        games_title: "貯金ミニゲーム",
        coin_desc: "落ちてくるコインをキャッチして無駄遣いの罠を避けよう。",
        lucky_desc: "回してランダムな毎日の貯金チャレンジをゲットしよう。",
        tap_spin: "タップして回す",
        btn_spin: "回す",
        settings_title: "設定",
        vault_summary: "保管庫の概要",
        stat_tx: "取引",
        lang_title: "言語 (Language)",
        lang_desc: "アプリの表示言語を選択してください。",
        backup_title: "データとバックアップ",
        backup_desc: "JSON形式でバックアップ、復元、またはリセットします。",
        nav_nabung: "貯金",
        nav_history: "履歴",
        nav_games: "ゲーム",
        nav_settings: "設定",
        modal_goal_title: "貯金目標を作成",
        ph_goal_name: "目標名",
        ph_goal_target: "目標金額 (¥)",
        label_deadline: "目標日（任意）",
        modal_deposit_title: "貯金を追加",
        ph_deposit_amount: "金額 (¥)",
        btn_cancel: "キャンセル",
        btn_save: "保存",
        btn_add: "追加",
        empty_goals: "貯金目標がまだありません。最初の目標を作成しましょう！",
        empty_history: "入金履歴はまだありません。",
        empty_logs: "アクティビティログはまだありません。",
        goal_saved: "貯金額",
        goal_target: "目標",
        goal_remaining: "残り",
        goal_deadline_label: "期限",
        btn_delete: "削除",
        btn_add_saving: "+ 貯金",
        btn_clear_history: "履歴をすべて削除",
        badge_goal: "目標",
        badge_routine: "定期",
        goal_no_deadline: "期限なし",
        goal_completed: "目標達成！",
        goal_days_left: "あと{d}日（{date}まで）",
        goal_per_day: "1日あたり{a}必要",
        goal_due_today: "今日が期限です！",
        goal_short: "あと{a}不足",
        goal_overdue: "{d}日超過",
        goal_est_days: "予測 あと約{d}日",
        goal_avg_day: "平均 {a}/日",
        goal_no_deposit: "まだ入金がありません",
        confirm_delete_goal: "この貯金目標を削除しますか？",
        confirm_delete_history: "この取引履歴を削除しますか？",
        confirm_clear_history: "すべての貯金履歴を削除しますか？",
        confirm_reset: "すべての貯金データをリセットしますか？",
        confirm_clear_logs: "すべてのアクティビティログを消去しますか？",
        alert_import_ok: "バックアップを復元しました！",
        alert_import_fail: "無効なバックアップファイルです。"
      }
    };

    const langOrder = ["id", "en", "ko", "ja"];

    function applyLanguage(lang) {
      const index = langOrder.indexOf(lang);
      if (index === -1) return;

      pill.style.transform = `translateX(${index * 100}%)`;

      buttons.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.lang === lang);
      });

      const dict = translations[lang] || translations.id;
      currentLangDict = dict;

      document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (dict[key]) el.textContent = dict[key];
      });

      document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        if (dict[key]) el.setAttribute("placeholder", dict[key]);
      });

      localStorage.setItem("lumivault_lang", lang);

      render();
    }

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
    });

    let startX = 0;
    slider.addEventListener("touchstart", (e) => {
      startX = e.touches[0].clientX;
    }, { passive: true });

    slider.addEventListener("touchend", (e) => {
      const diff = e.changedTouches[0].clientX - startX;
      if (Math.abs(diff) < 25) return;

      const currentLang = localStorage.getItem("lumivault_lang") || "id";
      let idx = langOrder.indexOf(currentLang);
      if (diff < 0 && idx < langOrder.length - 1) idx++;
      else if (diff > 0 && idx > 0) idx--;

      applyLanguage(langOrder[idx]);
    }, { passive: true });

    applyLanguage(localStorage.getItem("lumivault_lang") || "id");
  }

  function init() {
    setupLiquidNav();
    setupEvents();
    setupLanguageSwitcher();
    Storage.writeLog("INFO", "APP_INIT", "LumiVault UI initialized");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.LumiApp = Object.freeze({
    render,
    formatRupiah,
    setActiveTab,
    calculateGoalStats
  });
})(window);
