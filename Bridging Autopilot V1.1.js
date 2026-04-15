// ==UserScript==
// @name         Bridging Autopilot V1.1
// @namespace    https://digikar.jp/reception/
// @version      1.1.0
// @description  Res.Prio.sys.V3.5 から橋渡しデータを受け取り、受付前で待機/中待合で待機/再帰群の人数を表示する
// @match        https://digikar.jp/reception/*
// @match        https://*.digikar.jp/reception/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const CONFIG = {
    storageKey: 'tmBridgeAutopilotFeedV1',
    panelId: 'tm-bridging-autopilot-v1-panel',
    refreshIntervalMs: 1000,
    uiStorageKey: 'tmBridgeAutopilotUiV1'
  };

  function getDefaultUiState() {
    return {
      top: 16,
      left: Math.max(8, window.innerWidth - 250),
      minimized: false
    };
  }

  function loadUiState() {
    try {
      const raw = localStorage.getItem(CONFIG.uiStorageKey);
      return Object.assign({}, getDefaultUiState(), raw ? JSON.parse(raw) : {});
    } catch (e) {
      return getDefaultUiState();
    }
  }

  function saveUiState(state) {
    try {
      localStorage.setItem(CONFIG.uiStorageKey, JSON.stringify(state));
    } catch (e) {}
  }

  function clampPanelPosition(state, panelEl) {
    const width = panelEl ? panelEl.offsetWidth : 230;
    const headerHeight = 42;
    const maxLeft = Math.max(0, window.innerWidth - width - 4);
    const maxTop = Math.max(0, window.innerHeight - headerHeight - 4);

    return {
      top: Math.min(Math.max(0, Number(state.top) || 0), maxTop),
      left: Math.min(Math.max(0, Number(state.left) || 0), maxLeft),
      minimized: !!state.minimized
    };
  }

  function readBridgePayload() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function createPanel() {
    let panel = document.getElementById(CONFIG.panelId);
    if (panel) return panel;

    panel = document.createElement('div');
    panel.id = CONFIG.panelId;
    panel.style.position = 'fixed';
    panel.style.zIndex = '999999';
    panel.style.width = '230px';
    panel.style.maxWidth = 'calc(100vw - 8px)';
    panel.style.background = 'rgba(255,255,255,0.96)';
    panel.style.border = '1px solid #d1d5db';
    panel.style.borderRadius = '12px';
    panel.style.boxShadow = '0 10px 24px rgba(0,0,0,0.16)';
    panel.style.overflow = 'hidden';
    panel.style.fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

    panel.innerHTML = `
      <div class="tm-bridge-header" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;background:#1e3a8a;color:#fff;cursor:move;user-select:none;">
        <span style="font-size:13px;font-weight:800;">Bridge V1</span>
        <button type="button" class="tm-bridge-min-btn" title="最小化/展開"
          style="border:none;border-radius:8px;padding:2px 8px;background:rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:700;cursor:pointer;">−</button>
      </div>
      <div class="tm-bridge-body" style="padding:10px 12px;background:rgba(255,255,255,0.96);">
        <div class="tm-bridge-line1" style="font-size:16px;font-weight:800;color:#111827;line-height:1.5;">受付前で待機 --/6</div>
        <div class="tm-bridge-line2" style="margin-top:4px;font-size:16px;font-weight:800;color:#111827;line-height:1.5;">中待合で待機 --/3</div>
        <div class="tm-bridge-line3" style="margin-top:4px;font-size:16px;font-weight:800;color:#111827;line-height:1.5;">再帰群：--</div>
      </div>
    `;

    document.body.appendChild(panel);
    installPanelBehavior(panel);
    applyUiStateToPanel(panel, loadUiState());

    return panel;
  }

  function applyUiStateToPanel(panel, state) {
    const safe = clampPanelPosition(state, panel);
    panel.style.left = `${safe.left}px`;
    panel.style.top = `${safe.top}px`;

    const body = panel.querySelector('.tm-bridge-body');
    const minBtn = panel.querySelector('.tm-bridge-min-btn');

    if (safe.minimized) {
      body.style.display = 'none';
      minBtn.textContent = '□';
      minBtn.title = '展開';
    } else {
      body.style.display = '';
      minBtn.textContent = '−';
      minBtn.title = '最小化';
    }

    saveUiState(safe);
  }

  function installPanelBehavior(panel) {
    const header = panel.querySelector('.tm-bridge-header');
    const minBtn = panel.querySelector('.tm-bridge-min-btn');

    minBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      const state = loadUiState();
      state.minimized = !state.minimized;
      state.top = parseInt(panel.style.top || '0', 10) || 0;
      state.left = parseInt(panel.style.left || '0', 10) || 0;
      applyUiStateToPanel(panel, state);
    });

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let panelLeft = 0;
    let panelTop = 0;

    function onMove(ev) {
      if (!dragging) return;
      const currentX = ev.clientX;
      const currentY = ev.clientY;
      const nextLeft = panelLeft + (currentX - startX);
      const nextTop = panelTop + (currentY - startY);

      const state = clampPanelPosition({
        left: nextLeft,
        top: nextTop,
        minimized: loadUiState().minimized
      }, panel);

      panel.style.left = `${state.left}px`;
      panel.style.top = `${state.top}px`;
    }

    function onUp() {
      if (!dragging) return;
      dragging = false;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.body.style.userSelect = '';

      saveUiState({
        left: parseInt(panel.style.left || '0', 10) || 0,
        top: parseInt(panel.style.top || '0', 10) || 0,
        minimized: loadUiState().minimized
      });
    }

    header.addEventListener('pointerdown', function (ev) {
      if (ev.target && ev.target.closest('button')) return;
      dragging = true;
      startX = ev.clientX;
      startY = ev.clientY;
      panelLeft = parseInt(panel.style.left || '0', 10) || 0;
      panelTop = parseInt(panel.style.top || '0', 10) || 0;

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.body.style.userSelect = 'none';
    });

    window.addEventListener('resize', function () {
      applyUiStateToPanel(panel, loadUiState());
    });
  }

  function renderBridgePanel() {
    const panel = createPanel();
    const line1 = panel.querySelector('.tm-bridge-line1');
    const line2 = panel.querySelector('.tm-bridge-line2');
    const line3 = panel.querySelector('.tm-bridge-line3');

    const payload = readBridgePayload();

    if (!payload || !payload.counts) {
      line1.textContent = '受付前で待機 --/6';
      line2.textContent = '中待合で待機 --/3';
      line3.textContent = '再帰群：--';
      panel.title = 'Res.Prio.sys.V3.5 からのデータ待ち';
      return;
    }

    const frontWaiting = Number(payload.counts.frontWaiting || 0);
    const frontWaitingTarget = Number(payload.counts.frontWaitingTarget || 6);

    const middleWaiting = Number(payload.counts.middleWaiting || 0);
    const middleWaitingTarget = Number(payload.counts.middleWaitingTarget || 3);

    const returnGroup = Number(payload.counts.returnGroup || 0);

    line1.textContent = `受付前で待機 ${frontWaiting}/${frontWaitingTarget}`;
    line2.textContent = `中待合で待機 ${middleWaiting}/${middleWaitingTarget}`;
    line3.textContent = `再帰群：${returnGroup}`;
    panel.title = `source=${payload.source || ''}\nwrittenAt=${payload.writtenAt || ''}`;
  }

  function start() {
    createPanel();
    renderBridgePanel();

    window.addEventListener('storage', function (ev) {
      if (ev.key === CONFIG.storageKey) {
        renderBridgePanel();
      }
    });

    window.setInterval(renderBridgePanel, CONFIG.refreshIntervalMs);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();