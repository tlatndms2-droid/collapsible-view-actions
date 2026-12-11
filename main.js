const { Plugin, setIcon } = require("obsidian");

const CLOSE_DELAY_MS = 300;

class CollapsibleViewActions extends Plugin {
  onload() {
    // actionsEl → 그 탭의 토글·패널·감시자 상태
    this.states = new Map();

    this.app.workspace.onLayoutReady(() => this.scanAllLeaves());
    this.registerEvent(this.app.workspace.on("layout-change", () => this.scanAllLeaves()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.scanAllLeaves()));
    this.registerEvent(this.app.workspace.on("window-open", () => this.scanAllLeaves()));
  }

  onunload() {
    for (const actionsEl of [...this.states.keys()]) this.teardown(actionsEl);
  }

  scanAllLeaves() {
    this.forgetDetachedHeaders();
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view && view.actionsEl && !this.states.has(view.actionsEl)) this.setup(view);
    });
  }

  // 닫힌 탭의 감시자를 남겨 두지 않으려고 정리한다
  forgetDetachedHeaders() {
    for (const [actionsEl, state] of this.states) {
      if (actionsEl.isConnected) continue;
      state.observer.disconnect();
      window.clearTimeout(state.closeTimer);
      this.states.delete(actionsEl);
    }
  }

  setup(view) {
    const actionsEl = view.actionsEl;
    const moreEl = view.moreOptionsButtonEl && view.moreOptionsButtonEl.parentElement === actionsEl
      ? view.moreOptionsButtonEl
      : null;

    const toggleEl = createDiv({ cls: "clickable-icon view-action cva-toggle" });
    toggleEl.setAttribute("aria-label", "버튼 펼치기");
    setIcon(toggleEl, "chevron-down");
    const panelEl = createDiv({ cls: "cva-panel" });

    const state = { view, actionsEl, moreEl, toggleEl, panelEl, closeTimer: 0, isOpen: false, observer: null };
    this.states.set(actionsEl, state);

    actionsEl.insertBefore(toggleEl, moreEl);
    actionsEl.appendChild(panelEl);
    actionsEl.addClass("cva-ready");
    this.moveButtonsIntoPanel(state, [...actionsEl.children]);

    for (const el of [toggleEl, panelEl]) {
      el.addEventListener("mouseenter", () => this.open(state));
      el.addEventListener("mouseleave", () => this.scheduleClose(state));
    }

    // 다른 플러그인이 나중에 addAction으로 넣는 버튼도 패널로 보낸다
    state.observer = new MutationObserver((records) => {
      const added = records.flatMap((r) => [...r.addedNodes]);
      this.moveButtonsIntoPanel(state, added);
    });
    state.observer.observe(actionsEl, { childList: true });
  }

  isOwnElement(state, el) {
    return el === state.toggleEl || el === state.panelEl || el === state.moreEl;
  }

  // 원래 버튼을 복제하지 않고 그대로 옮겨서 붙어 있는 클릭 동작을 지킨다
  moveButtonsIntoPanel(state, nodes) {
    const buttons = nodes.filter((n) =>
      n instanceof HTMLElement && n.parentElement === state.actionsEl && !this.isOwnElement(state, n));
    // 플러그인마다 버튼을 앞쪽(prepend) 또는 뒤쪽(append)에 넣으므로, 토글 기준 위치를 패널 순서에 반영한다
    const firstInPanel = state.panelEl.firstChild;
    for (const btn of buttons) {
      if (this.isBeforeToggle(state, btn)) state.panelEl.insertBefore(btn, firstInPanel);
      else state.panelEl.appendChild(btn);
    }
  }

  isBeforeToggle(state, el) {
    return Boolean(el.compareDocumentPosition(state.toggleEl) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  open(state) {
    window.clearTimeout(state.closeTimer);
    if (state.isOpen) return;
    state.isOpen = true;
    this.alignPanelUnderToggle(state);
    state.actionsEl.addClass("cva-open");
    if (state.view.headerEl) state.view.headerEl.addClass("cva-header-open");
    setIcon(state.toggleEl, "chevron-up");
  }

  scheduleClose(state) {
    window.clearTimeout(state.closeTimer);
    state.closeTimer = window.setTimeout(() => this.close(state), CLOSE_DELAY_MS);
  }

  close(state) {
    state.isOpen = false;
    state.actionsEl.removeClass("cva-open");
    if (state.view.headerEl) state.view.headerEl.removeClass("cva-header-open");
    setIcon(state.toggleEl, "chevron-down");
  }

  // 목업처럼 패널 오른쪽 끝을 토글 오른쪽 끝에 맞춘다
  alignPanelUnderToggle(state) {
    const actionsRect = state.actionsEl.getBoundingClientRect();
    const toggleRect = state.toggleEl.getBoundingClientRect();
    state.panelEl.style.right = `${actionsRect.right - toggleRect.right}px`;
  }

  teardown(actionsEl) {
    const state = this.states.get(actionsEl);
    state.observer.disconnect();
    window.clearTimeout(state.closeTimer);
    this.close(state);
    // 패널 안 순서 그대로 토글 자리(⋮ 앞)로 되돌린다
    for (const btn of [...state.panelEl.children]) actionsEl.insertBefore(btn, state.toggleEl);
    state.toggleEl.remove();
    state.panelEl.remove();
    actionsEl.removeClass("cva-ready");
    this.states.delete(actionsEl);
  }
}

module.exports = CollapsibleViewActions;
