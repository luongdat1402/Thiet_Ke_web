(function () {
  "use strict";

  const DATA = window.RESEND_DATA || {};
  const ICONS = window.RESEND_ICONS || {};

  // ---- Utilities ----
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function iconHtml(key, size, extraClass) {
    let raw = ICONS[key];
    if (!raw) return "";
    if (size != null || extraClass) {
      raw = raw.replace(/<svg\b([^>]*)>/, (_, attrs) => {
        let out = attrs;
        if (size != null) {
          if (/\bwidth=/.test(out)) out = out.replace(/\bwidth="[^"]*"/, `width="${size}"`);
          else out += ` width="${size}"`;
          if (/\bheight=/.test(out)) out = out.replace(/\bheight="[^"]*"/, `height="${size}"`);
          else out += ` height="${size}"`;
          out += ` style="width:${size}px;height:${size}px"`;
        }
        if (extraClass) {
          if (/\bclass=/.test(out)) out = out.replace(/\bclass="([^"]*)"/, `class="$1 ${extraClass}"`);
          else out += ` class="${extraClass}"`;
        }
        return `<svg${out}>`;
      });
    }
    return raw;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) {}
    ta.remove();
    return ok;
  }

  function randomUuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getTimePeriod() {
    const now = new Date();
    const day = now.getDay();
    const hr = now.getHours();
    if (day === 6 || day === 0) return "weekend";
    if (hr < 12) return "morning";
    if (hr < 18) return "afternoon";
    return "night";
  }

  // ---- Syntax Highlighter (mirrors Resend's 62241 Prism Token Renderer) ----
  function resolveTokenColor(typesArr, themeObj, accentStringColor) {
    if (!typesArr || (typesArr.length === 1 && !typesArr[0])) return null;
    let color = null;
    for (const t of typesArr) {
      if (!t) continue;
      if (accentStringColor && (t === "string" || t === "char" || t === "tag" || t === "selector")) {
        color = accentStringColor;
      } else if (themeObj.types[t]) {
        color = themeObj.types[t];
      }
    }
    return color;
  }

  function tokensToPlainText(tokens) {
    return (tokens || [])
      .map((line) => {
        let s = "";
        for (let i = 0; i < line.length; i += 2) {
          const val = line[i + 1];
          if (val !== "\n") s += val;
        }
        return s;
      })
      .filter((line) => {
        const tr = line.trim();
        return tr !== "--highlight-start" && tr !== "--highlight-end";
      })
      .join("\n");
  }

  function renderTokensHtml(tokens, { syntax = "typescript", size = "2", neutral = false, stringAccent = null } = {}) {
    const isMarkup = ["html", "markup", "xml", "svg"].includes((syntax || "").toLowerCase());
    const themes = DATA.prismThemes || {};
    const theme = isMarkup ? themes.markupDark : (neutral ? themes.neutralDark : themes.defaultDark);
    if (!theme) return "";

    const rawLines = tokens || [];
    // Compute directives --highlight-start / --highlight-end
    const directives = [{ directive: "end", index: -1 }];
    rawLines.forEach((line, idx) => {
      let txt = "";
      for (let i = 0; i < line.length; i += 2) txt += line[i + 1];
      const tr = txt.trim();
      if (tr === "--highlight-start") directives.push({ directive: "start", index: idx });
      else if (tr === "--highlight-end") directives.push({ directive: "end", index: idx });
    });

    const visibleLines = [];
    for (let d = 0; d < directives.length; d++) {
      const start = directives[d].index + 1;
      const end = directives[d + 1] ? directives[d + 1].index : rawLines.length;
      const shouldHighlight = directives[d].directive === "start";
      for (let i = start; i < end; i++) {
        visibleLines.push({ line: rawLines[i], shouldHighlight });
      }
    }

    const sizeClass = size === "1" ? "text-xs" : "text-sm";
    let html = `<pre translate="no" class="relative overflow-auto py-4 pr-2.5 leading-6 h-full ${sizeClass}" style="color:${theme.plain};background-color:transparent">`;

    visibleLines.forEach((row, idx) => {
      html += `<div class="token-line relative pl-3.5" style="color:${theme.plain}">`;
      if (row.shouldHighlight) {
        html += `<div class="pointer-events-none absolute inset-0" aria-hidden="true"><span class="absolute inset-0 border-l-2 border-l-[var(--highlight-border,var(--blue-a8))] bg-[var(--highlight-bg,var(--blue-a2))]"></span><span class="absolute inset-0 bg-gradient-to-r from-[var(--highlight-light,rgba(255,255,255,.054))] mix-blend-soft-light"></span></div>`;
      }
      html += `<span class="relative inline-block w-8 shrink-0 select-none pr-4 text-right text-gray-4 dark:text-gray-7">${idx + 1}</span>`;

      for (let i = 0; i < row.line.length; i += 2) {
        const typeStr = row.line[i] || "";
        const val = row.line[i + 1] || "";
        const types = typeStr ? typeStr.split(" ") : ["plain"];
        const color = isMarkup ? resolveTokenColor(types, theme, null) : resolveTokenColor(types, theme, stringAccent);
        const styleParts = [];
        if (color) styleParts.push(`color:${color}`);
        if (val === "\n") styleParts.push("display:inline-block");
        const styleAttr = styleParts.length ? ` style="${styleParts.join(";")}"` : "";
        html += `<span class="token ${escapeHtml(types.join(" "))} relative font-mono"${styleAttr}>${escapeHtml(val)}</span>`;
      }
      html += `</div>`;
    });

    html += `</pre>`;
    return html;
  }

  // ---- Global Floating Tooltip ----
  const tooltipEl = document.getElementById("rs-tooltip");
  let tooltipTimer = null;

  function showTooltip(target, contentHtml) {
    if (!tooltipEl || !target) return;
    clearTimeout(tooltipTimer);
    tooltipEl.innerHTML = contentHtml;
    tooltipEl.setAttribute("data-open", "true");
    tooltipEl.setAttribute("aria-hidden", "false");

    const rect = target.getBoundingClientRect();
    const tw = tooltipEl.offsetWidth || 220;
    const th = tooltipEl.offsetHeight || 40;
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(12, Math.min(window.innerWidth - tw - 12, left));
    let top = rect.top - th - 10;
    if (top < 12) top = rect.bottom + 10;
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function hideTooltip(immediate) {
    if (!tooltipEl) return;
    clearTimeout(tooltipTimer);
    tooltipTimer = setTimeout(() => {
      tooltipEl.setAttribute("data-open", "false");
      tooltipEl.setAttribute("aria-hidden", "true");
    }, immediate ? 0 : 80);
  }

  function attachTooltip(el, getHtml) {
    el.addEventListener("mouseenter", () => showTooltip(el, typeof getHtml === "function" ? getHtml() : getHtml));
    el.addEventListener("focus", () => showTooltip(el, typeof getHtml === "function" ? getHtml() : getHtml));
    el.addEventListener("mouseleave", () => hideTooltip());
    el.addEventListener("blur", () => hideTooltip(true));
  }

  // ---- IntersectionObserver Reveal ----
  function initReveals() {
    const items = Array.from(document.querySelectorAll(".rs-reveal-pending"));
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("rs-reveal-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("rs-reveal-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "40px 0px" }
    );
    items.forEach((el, idx) => {
      el.style.transitionDelay = `${(idx % 3) * 70}ms`;
      io.observe(el);
    });
  }

  // ---- Header, Nav Menus, Mobile Drawer, Shortcuts, Hero Highlight ----
  function initHeader() {
    const header = document.getElementById("site-header");
    if (!header) return;

    const updateScroll = () => {
      const scrolled = window.scrollY > 10;
      header.setAttribute("data-scrolled", scrolled ? "true" : "false");
    };
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });

    // Login & Signup Tooltips + Shortcuts
    const loginBtn = document.getElementById("nav-login-btn");
    const signupBtn = document.getElementById("nav-get-started");
    if (loginBtn) attachTooltip(loginBtn, `Go to login <span class="rs-kbd ml-1.5">l</span>`);
    if (signupBtn) {
      attachTooltip(signupBtn, `Get started <span class="rs-kbd ml-1.5">s</span>`);
      const floorBg = document.getElementById("hero-floor-bg");
      const rayBg = document.getElementById("hero-light-ray");
      signupBtn.addEventListener("mouseenter", () => {
        if (floorBg) { floorBg.classList.remove("opacity-80"); floorBg.classList.add("opacity-100"); }
        if (rayBg) rayBg.style.filter = "brightness(1.3)";
      });
      signupBtn.addEventListener("mouseleave", () => {
        if (floorBg) { floorBg.classList.add("opacity-80"); floorBg.classList.remove("opacity-100"); }
        if (rayBg) rayBg.style.filter = "";
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "l" || e.key === "L") {
        window.open("https://resend.com/login", "_blank", "noopener,noreferrer");
      } else if (e.key === "s" || e.key === "S") {
        window.open("https://resend.com/signup", "_blank", "noopener,noreferrer");
      }
    });

    // Desktop Nav Dropdown Portal
    const triggers = Array.from(header.querySelectorAll("[data-base-ui-navigation-menu-trigger]"));
    const popup = document.getElementById("nav-popup");
    const viewport = document.getElementById("nav-popup-viewport");
    let closeTimer = null;
    let activeTrigger = null;

    function buildNavContent(label) {
      const cfg = (DATA.navbar || {})[label];
      if (!cfg) return "";
      const isGrid = cfg.links.length > 5;
      const linksListClass = isGrid ? "grid grid-flow-col grid-rows-5" : "flex flex-col";
      const linksHtml = cfg.links
        .map(
          (lnk) =>
            `<li><a href="${escapeHtml(lnk.href)}" target="_blank" rel="noopener noreferrer" class="whitespace-nowrap text-default hover:text-emphasis focus-visible:text-emphasis font-display text-base font-light tracking-[.0125rem] transition-colors">${escapeHtml(lnk.label)}</a></li>`
        )
        .join("");

      let rightHtml = cfg.sideHtml || "";
      if (cfg.docsIcons) {
        const iconGrid = cfg.docsIcons
          .map(
            (d) =>
              `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer" data-doc-sdk="${escapeHtml(d.name)}" class="text-slate-11 m-auto flex items-center justify-center opacity-50 grayscale transition-opacity duration-200 ease-in-out hover:opacity-100">${iconHtml(d.icon, d.size)}</a>`
          )
          .join("");
        rightHtml = `<div class="w-full flex items-center h-full"><div class="grid grid-cols-4 gap-3 gap-x-7 w-full">${iconGrid}</div></div>`;
      }

      const widthClass = cfg.wide ? "w-max" : "w-[30rem]";
      return `<div class="flex h-[13.4rem] shrink-0 flex-row items-stretch justify-between gap-10 p-5 ${widthClass}"><ul class="gap-y-3 gap-x-8 ${linksListClass}">${linksHtml}</ul><div class="w-64 max-w-64 shrink-0">${rightHtml}</div></div>`;
    }

    function openNavMenu(btn) {
      clearTimeout(closeTimer);
      const label = btn.textContent.trim();
      if (!(DATA.navbar || {})[label] || !popup || !viewport) return;

      triggers.forEach((b) => {
        b.removeAttribute("data-popup-open");
        b.setAttribute("aria-expanded", "false");
      });
      btn.setAttribute("data-popup-open", "");
      btn.setAttribute("aria-expanded", "true");
      activeTrigger = btn;

      viewport.innerHTML = buildNavContent(label);
      viewport.querySelectorAll("[data-doc-sdk]").forEach((a) => {
        attachTooltip(a, a.getAttribute("data-doc-sdk"));
      });
      popup.style.display = "block";
      requestAnimationFrame(() => popup.setAttribute("data-open", "true"));
    }

    function scheduleCloseNav() {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (!popup) return;
        popup.setAttribute("data-open", "false");
        triggers.forEach((b) => {
          b.removeAttribute("data-popup-open");
          b.setAttribute("aria-expanded", "false");
        });
        activeTrigger = null;
        setTimeout(() => {
          if (popup.getAttribute("data-open") === "false") popup.style.display = "none";
        }, 200);
      }, 140);
    }

    triggers.forEach((btn) => {
      btn.addEventListener("mouseenter", () => openNavMenu(btn));
      btn.addEventListener("focus", () => openNavMenu(btn));
      btn.addEventListener("mouseleave", scheduleCloseNav);
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        if (activeTrigger === btn && popup.getAttribute("data-open") === "true") scheduleCloseNav();
        else openNavMenu(btn);
      });
    });

    if (popup) {
      popup.addEventListener("mouseenter", () => clearTimeout(closeTimer));
      popup.addEventListener("mouseleave", scheduleCloseNav);
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activeTrigger) scheduleCloseNav();
    });

    // Context Menu on Header Desktop Resend Logo
    const desktopLogo = header.querySelector('.md\\:flex a[aria-label="Resend"]');
    let ctxMenu = null;
    function closeCtxMenu() {
      if (ctxMenu) { ctxMenu.remove(); ctxMenu = null; }
    }
    if (desktopLogo) {
      desktopLogo.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        closeCtxMenu();
        ctxMenu = document.createElement("div");
        ctxMenu.className = "rs-context-menu";
        ctxMenu.style.left = `${e.clientX}px`;
        ctxMenu.style.top = `${e.clientY}px`;
        ctxMenu.innerHTML = `
          <button type="button" class="rs-context-item" data-act="tab">${iconHtml("externalLink", 15)} Open Link in New Tab</button>
          <div class="rs-context-sep"></div>
          <button type="button" class="rs-context-item" data-act="svg">${iconHtml("copy", 15)} Copy Logo as SVG</button>
          <button type="button" class="rs-context-item" data-act="brand">${iconHtml("brand", 15)} Go to Brand Kit</button>
        `;
        document.body.appendChild(ctxMenu);
        ctxMenu.querySelector('[data-act="tab"]').onclick = () => {
          window.open(window.location.href, "_blank", "noopener");
          closeCtxMenu();
        };
        ctxMenu.querySelector('[data-act="svg"]').onclick = async () => {
          await copyText(ICONS.brandCopySvg || ICONS.resendLogo || "");
          closeCtxMenu();
        };
        ctxMenu.querySelector('[data-act="brand"]').onclick = () => {
          window.open("https://resend.com/brand", "_blank", "noopener,noreferrer");
          closeCtxMenu();
        };
      });
      document.addEventListener("click", closeCtxMenu);
    }

    // Mobile Menu Drawer + Drill-down Submenus
    const mobToggle = document.getElementById("mobile-menu-toggle");
    const mobDrawer = document.getElementById("mobile-menu-drawer");
    if (mobToggle && mobDrawer) {
      const navKeys = ["Features", "Company", "Enterprise", "Help", "Docs", "AI"];
      let isMobOpen = false;
      function renderMobileRoot() {
        const itemsHtml = navKeys
          .map(
            (key) =>
              `<button type="button" data-mob-sub="${key}" class="flex items-center justify-between text-md w-full border-b border-slate-6 py-4 font-semibold text-default transition duration-200 hover:text-emphasis">${key} ${iconHtml("chevronRight", 18)}</button>`
          )
          .join("");
        mobDrawer.innerHTML = `<div class="px-6 w-full"><a href="https://resend.com/signup" target="_blank" rel="noopener noreferrer" class="mb-3 flex h-12 w-full items-center justify-center rounded-2xl border border-white/10 bg-white/10 font-semibold text-white">Get started</a><a href="https://resend.com/login" target="_blank" rel="noopener noreferrer" class="mb-4 flex h-12 w-full items-center justify-center rounded-2xl border border-slate-6 font-semibold text-default">Log in</a>${itemsHtml}<a href="https://resend.com/pricing" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between text-md w-full py-4 font-semibold text-default hover:text-emphasis">Pricing</a></div>`;
        mobDrawer.querySelectorAll("[data-mob-sub]").forEach((btn) => {
          btn.addEventListener("click", () => renderMobileSub(btn.getAttribute("data-mob-sub")));
        });
      }
      function renderMobileSub(key) {
        const cfg = (DATA.navbar || {})[key];
        if (!cfg) return renderMobileRoot();
        const links = cfg.links
          .map(
            (l) =>
              `<a href="${escapeHtml(l.href)}" target="_blank" rel="noopener noreferrer" class="block text-md w-full border-b border-slate-6 py-4 font-semibold text-default hover:text-emphasis">${escapeHtml(l.label)}</a>`
          )
          .join("");
        const side = cfg.sideHtml ? `<div class="my-5">${cfg.sideHtml}</div>` : "";
        mobDrawer.innerHTML = `<div class="px-6 w-full"><button type="button" id="mob-sub-back" class="-ml-1 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm text-default hover:text-emphasis">${iconHtml("chevronLeft", 20)} Back</button>${side}${links}</div>`;
        document.getElementById("mob-sub-back").addEventListener("click", renderMobileRoot);
      }

      mobToggle.addEventListener("click", () => {
        isMobOpen = !isMobOpen;
        mobToggle.setAttribute("aria-expanded", String(isMobOpen));
        mobToggle.innerHTML = `<span class="sr-only">Open main menu</span>${iconHtml(isMobOpen ? "close" : "menu", 20, "block")}`;
        if (isMobOpen) {
          renderMobileRoot();
          mobDrawer.classList.remove("hidden");
          document.body.style.overflow = "hidden";
        } else {
          mobDrawer.classList.add("hidden");
          document.body.style.overflow = "";
        }
      });
    }
  }

  // ---- Hero Copy Agent Prompt ----
  function initHero() {
    const btn = document.getElementById("copy-agent-prompt-btn");
    if (!btn) return;
    const promptUrl = "Fetch and follow the instructions at https://resend.com/setup.md to set up Resend for me.";
    let timer = null;
    btn.addEventListener("click", async () => {
      await copyText(promptUrl);
      const spans = btn.querySelectorAll(":scope > span");
      const iconSpan = spans[1];
      const textSpan = spans[2];
      if (iconSpan) iconSpan.innerHTML = iconHtml("check", 16, "text-success");
      if (textSpan) textSpan.textContent = "Prompt copied!";
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (iconSpan) iconSpan.innerHTML = iconHtml("copy", 16);
        if (textSpan) textSpan.textContent = "Copy agent prompt";
      }, 2000);
    });
  }

  // ---- Integrate Section ----
  function initIntegrate() {
    const section = document.getElementById("integrate-section");
    if (!section || !DATA.sdks) return;

    const period = getTimePeriod();
    const tCfg = (DATA.timePeriods || {})[period] || DATA.timePeriods.morning;

    // 1. Update Time Video & Dynamic Heading Phrase
    const vid = document.getElementById("integrate-video");
    if (vid && tCfg) {
      vid.setAttribute("poster", tCfg.poster);
      const src = vid.querySelector("source");
      if (src) src.setAttribute("src", tCfg.video);
      try { vid.load(); } catch (_) {}
    }
    const phrase = document.getElementById("integrate-time-phrase");
    if (phrase && tCfg) {
      phrase.className = `inline leading-[0] bg-gradient-to-br bg-clip-text text-transparent ${tCfg.gradientClass}`;
      phrase.textContent = tCfg.label;
    }

    // 2. Locate SDK Tabs, Subtabs list, Next.js router dropdown, Copy button, Pre host, Footer links
    const topTabList = section.querySelector('[role="tablist"]');
    const sdkButtons = topTabList ? Array.from(topTabList.querySelectorAll('button[role="tab"]')) : [];
    const codeHeader = section.querySelector("header");
    const subTabList = codeHeader ? codeHeader.querySelector('[role="tablist"]') : null;
    const preHost = section.querySelector('[role="tabpanel"] > div > div[title]');
    const copyBtn = codeHeader ? codeHeader.querySelector('button[aria-label*="Copy"]') : null;
    const footerEl = section.querySelector("footer");
    const footerLinks = footerEl ? footerEl.querySelectorAll("a") : [];
    const githubLink = footerLinks[0];
    const zipLink = footerLinks[1];

    // Hydrate top 13 SDK icons inside each button's empty span
    sdkButtons.forEach((btn) => {
      const labelEl = btn.querySelector("span.text-sm");
      const name = labelEl ? labelEl.textContent.trim() : "";
      const iconHolder = btn.querySelector("div > span");
      if (iconHolder && ICONS[`sdk_${name}`]) {
        const size = name === "CLI" ? 20 : name === "Serverless" || name === "REST" ? 24 : 32;
        iconHolder.innerHTML = iconHtml(`sdk_${name}`, size, name === "CLI" ? "text-default" : "");
      }
    });

    let currentSdk = "Node.js";
    let currentFramework = "Node.js";
    let nextRouterMode = "nextjs-app-router"; // or 'nextjs-pages-router'
    let routerMenuEl = null;

    // Ensure router dropdown wrapper exists right inside codeHeader right side
    let headerActionsWrap = codeHeader ? codeHeader.querySelector(":scope > div") : null;
    let routerBtnWrap = null;
    if (headerActionsWrap) {
      // Find existing copy wrapper div at right of headerActionsWrap
      const rightChildren = Array.from(headerActionsWrap.children);
      if (rightChildren.length >= 2) {
        routerBtnWrap = document.createElement("div");
        routerBtnWrap.className = "hidden shrink-0 items-center md:flex relative";
        headerActionsWrap.insertBefore(routerBtnWrap, rightChildren[rightChildren.length - 1]);
      }
    }

    function getActiveTokens(snippet) {
      if (!snippet) return [];
      if (nextRouterMode === "nextjs-pages-router" && snippet.pagesRouterTokens) return snippet.pagesRouterTokens;
      return snippet.tokens || [];
    }

    function closeRouterMenu() {
      if (routerMenuEl) { routerMenuEl.remove(); routerMenuEl = null; }
    }

    function renderRouterDropdown(snippet) {
      if (!routerBtnWrap) return;
      if (currentFramework !== "Next.js" || !snippet.pagesRouterTokens) {
        routerBtnWrap.innerHTML = "";
        closeRouterMenu();
        return;
      }
      const label = nextRouterMode === "nextjs-pages-router" ? "Pages Router" : "App Router";
      routerBtnWrap.innerHTML = `<button type="button" id="nextjs-router-btn" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-default bg-black/40 px-2.5 text-xs text-default hover:text-emphasis cursor-pointer">${label} ${iconHtml("chevronDown", 12)}</button>`;
      const trigger = document.getElementById("nextjs-router-btn");
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        if (routerMenuEl) return closeRouterMenu();
        routerMenuEl = document.createElement("div");
        routerMenuEl.className = "rs-dropdown-menu w-36 top-full right-0 mt-1";
        routerMenuEl.setAttribute("data-open", "true");
        routerMenuEl.innerHTML = `
          <button type="button" data-val="nextjs-app-router" class="relative flex w-full items-center rounded-sm pl-6 pr-2 h-7 text-xs text-default hover:bg-slate-4 hover:text-emphasis">${nextRouterMode === "nextjs-app-router" ? `<span class="absolute left-1.5">${iconHtml("check", 12)}</span>` : ""}App Router</button>
          <button type="button" data-val="nextjs-pages-router" class="relative flex w-full items-center rounded-sm pl-6 pr-2 h-7 text-xs text-default hover:bg-slate-4 hover:text-emphasis">${nextRouterMode === "nextjs-pages-router" ? `<span class="absolute left-1.5">${iconHtml("check", 12)}</span>` : ""}Pages Router</button>
        `;
        routerBtnWrap.appendChild(routerMenuEl);
        routerMenuEl.querySelectorAll("button").forEach((opt) => {
          opt.addEventListener("click", () => {
            nextRouterMode = opt.getAttribute("data-val");
            closeRouterMenu();
            renderIntegrateView();
          });
        });
      });
    }
    document.addEventListener("click", closeRouterMenu);

    function renderIntegrateView() {
      const sdkObj = DATA.sdks[currentSdk];
      if (!sdkObj) return;
      const snippets = Object.values(sdkObj.snippets || {});
      if (!snippets.length) return;
      let activeSnippet = snippets.find((s) => s.title === currentFramework) || snippets[0];
      currentFramework = activeSnippet.title;

      // Highlight top SDK tab
      sdkButtons.forEach((btn) => {
        const name = (btn.querySelector("span.text-sm")?.textContent || "").trim();
        const isOn = name === currentSdk;
        btn.setAttribute("aria-selected", String(isOn));
        if (isOn) { btn.setAttribute("data-active", ""); btn.setAttribute("data-composite-item-active", ""); }
        else { btn.removeAttribute("data-active"); btn.removeAttribute("data-composite-item-active"); }
      });

      // Render framework sub-tabs
      if (subTabList) {
        subTabList.innerHTML = snippets
          .map((snip) => {
            const isActive = snip.title === currentFramework;
            const fwIconKey = ICONS[`fw_${snip.title}`] ? `fw_${snip.title}` : `sdk_${currentSdk}`;
            const w = snip.title === "Astro" ? 8 : snip.title === "CLI" ? 16 : 20;
            const h = snip.title === "Astro" ? 12 : snip.title === "CLI" ? 16 : 20;
            const iconColorClass = isActive && tCfg ? tCfg.iconClass : "text-current";
            const borderClass = isActive ? "border-current" : "border-slate-6 group-hover:border-slate-8";
            const activePill = isActive
              ? `<div aria-hidden="true" class="absolute top-0 h-8 w-full rounded-lg p-px bg-gradient-to-b from-slate-6 to-slate-4"><span aria-hidden="true" class="flex h-full w-full items-center rounded-lg bg-gradient-to-b from-slate-2 to-black px-2"></span></div>`
              : "";
            return `<button type="button" data-fw="${escapeHtml(snip.title)}" role="tab" aria-selected="${isActive}" ${isActive ? 'data-active=""' : ""} class="group relative h-8 shrink-0 rounded-lg p-px text-sm transition duration-200 ease-in-out hover:text-emphasis outline-hidden focus-visible:ring-2 focus-visible:ring-slate-6 ${isActive ? "text-emphasis" : "text-default"} cursor-pointer"><span class="relative z-10 flex h-full w-full items-center justify-center gap-1.5 rounded-lg px-2"><span class="inline leading-[0] ${iconColorClass}"><span class="inline-flex h-4 w-4 items-center justify-center rounded-sm border bg-black transition-[border] duration-200 ease-in-out ${borderClass}">${iconHtml(fwIconKey, w)}</span></span>${escapeHtml(snip.title)}</span>${activePill}</button>`;
          })
          .join("");

        subTabList.querySelectorAll("button[data-fw]").forEach((btn) => {
          btn.addEventListener("click", () => {
            currentFramework = btn.getAttribute("data-fw");
            renderIntegrateView();
          });
        });
      }

      renderRouterDropdown(activeSnippet);

      // Render code tokens
      const tokens = getActiveTokens(activeSnippet);
      if (preHost) {
        preHost.setAttribute("title", activeSnippet.title);
        preHost.innerHTML = renderTokensHtml(tokens, {
          syntax: activeSnippet.syntax || "typescript",
          size: "2",
          neutral: true,
          stringAccent: tCfg ? tCfg.stringColor : "#ABABAB",
        });
      }

      // GitHub & ZIP links
      if (githubLink && activeSnippet.github) githubLink.href = activeSnippet.github;
      if (zipLink && activeSnippet.github) zipLink.href = `${activeSnippet.github}/archive/refs/heads/main.zip`;
    }

    sdkButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = (btn.querySelector("span.text-sm")?.textContent || "").trim();
        if (DATA.sdks[name]) {
          currentSdk = name;
          currentFramework = Object.values(DATA.sdks[name].snippets)[0].title;
          renderIntegrateView();
        }
      });
    });

    if (copyBtn) {
      let cTimer = null;
      copyBtn.addEventListener("click", async () => {
        const sdkObj = DATA.sdks[currentSdk];
        const snip = sdkObj && (sdkObj.snippets[currentFramework] || Object.values(sdkObj.snippets)[0]);
        await copyText(tokensToPlainText(getActiveTokens(snip)));
        const inner = copyBtn.querySelector("span > span > div");
        if (inner) inner.innerHTML = iconHtml("check", 16, "text-success");
        clearTimeout(cTimer);
        cTimer = setTimeout(() => {
          if (inner) inner.innerHTML = iconHtml("copy", 16);
        }, 2500);
      });
    }

    renderIntegrateView();
  }

  // ---- First-Class DX: Test Mode + Modular Webhooks ----
  function initDx() {
    // 1. Test Mode
    const tmTrigger = document.getElementById("test-mode-trigger");
    const tmSendBtn = document.getElementById("test-mode-send-btn");
    const tmLogs = document.getElementById("test-mode-logs");
    const tmModes = {
      delivered: { badgeClass: "bg-success text-success", label: "delivered" },
      bounced: { badgeClass: "bg-error text-error", label: "bounced" },
      complained: { badgeClass: "bg-warning text-warning", label: "complained" },
    };
    let currentTestMode = "delivered";
    let tmDropdown = null;

    function addTestLog() {
      if (!tmLogs) return;
      const row = document.createElement("div");
      row.className = "mb-2 flex gap-4 text-slate-11";
      row.style.opacity = "0";
      row.style.transform = "translateY(-16px)";
      row.style.transition = "opacity 0.25s ease, transform 0.25s cubic-bezier(0.22,1,0.36,1)";
      row.innerHTML = `<pre>HTTP 200:</pre><pre class="truncate">{ "id": <span class="text-slate-10">"${randomUuid()}"</span> }</pre>`;
      tmLogs.appendChild(row);
      requestAnimationFrame(() => {
        row.style.opacity = "1";
        row.style.transform = "translateY(0)";
      });
      while (tmLogs.children.length > 7) {
        tmLogs.removeChild(tmLogs.firstElementChild);
      }
    }

    function renderModePill(type) {
      const m = tmModes[type] || tmModes.delivered;
      return `<div class="inline-flex items-center gap-2 font-sans"><span class="items-center font-medium truncate ${m.badgeClass} border border-transparent text-xs h-7 px-2 rounded-[0.625rem] hidden capitalize md:flex">${m.label}</span><span class="pl-1 text-sm md:pl-0">${m.label}@resend.dev</span></div>`;
    }

    function closeTmDropdown() {
      if (tmDropdown) { tmDropdown.remove(); tmDropdown = null; }
      if (tmTrigger) tmTrigger.setAttribute("aria-expanded", "false");
    }

    if (tmTrigger) {
      const barParent = tmTrigger.parentElement;
      tmTrigger.addEventListener("click", (e) => {
        e.stopPropagation();
        if (tmDropdown) return closeTmDropdown();
        tmTrigger.setAttribute("aria-expanded", "true");
        tmDropdown = document.createElement("div");
        tmDropdown.className = "rs-dropdown-menu w-full left-0 top-full mt-2 p-2";
        tmDropdown.setAttribute("data-open", "true");
        tmDropdown.innerHTML = ["delivered", "bounced", "complained"]
          .map(
            (type) =>
              `<button type="button" data-tm="${type}" class="relative flex w-full cursor-pointer select-none items-center rounded-md pl-8 pr-4 py-2 text-sm hover:bg-[#ffffff10] text-left">${currentTestMode === type ? `<span class="absolute left-2">${iconHtml("check", 14)}</span>` : ""}${renderModePill(type)}</button>`
          )
          .join("");
        barParent.appendChild(tmDropdown);
        tmDropdown.querySelectorAll("[data-tm]").forEach((opt) => {
          opt.addEventListener("click", () => {
            currentTestMode = opt.getAttribute("data-tm");
            const slot = tmTrigger.querySelector(":scope > span");
            if (slot) slot.innerHTML = renderModePill(currentTestMode);
            closeTmDropdown();
            addTestLog();
          });
        });
      });
      document.addEventListener("click", closeTmDropdown);
    }

    if (tmSendBtn) {
      let sweepRaf = null;
      let isHovering = false;
      function sweepBorder() {
        cancelAnimationFrame(sweepRaf);
        const start = performance.now();
        const dur = 950;
        tmSendBtn.style.setProperty("--border-color", "conic-gradient(from var(--angle) at 50% 50%, #00000000 0%, #00000000 80%, #ffffff 100%)");
        function tick(now) {
          const t = Math.min(1, (now - start) / dur);
          tmSendBtn.style.setProperty("--angle", `${Math.round(t * 360)}deg`);
          if (t < 1 && isHovering) {
            sweepRaf = requestAnimationFrame(tick);
          } else {
            tmSendBtn.style.setProperty("--border-color", "conic-gradient(from var(--angle) at 50% 50%, #00000000 0%, #00000000 80%, #00000000 100%)");
          }
        }
        sweepRaf = requestAnimationFrame(tick);
      }
      tmSendBtn.addEventListener("pointerenter", () => { isHovering = true; sweepBorder(); });
      tmSendBtn.addEventListener("pointerleave", () => { isHovering = false; });
      tmSendBtn.addEventListener("click", () => addTestLog());
    }

    // Periodic Test Mode Logs when in viewport
    if (tmLogs && "IntersectionObserver" in window) {
      let tmVisible = false;
      let tmTimer = null;
      const schedTm = () => {
        clearTimeout(tmTimer);
        if (!tmVisible) return;
        tmTimer = setTimeout(() => {
          if (tmVisible && !document.hidden) addTestLog();
          schedTm();
        }, 2200 + Math.random() * 2400);
      };
      new IntersectionObserver(([e]) => {
        tmVisible = e.isIntersecting;
        if (tmVisible) schedTm();
        else clearTimeout(tmTimer);
      }).observe(tmLogs);
    }

    // 2. Modular Webhooks Live Feed
    const whFeed = document.getElementById("webhooks-feed");
    if (whFeed) {
      const whTypes = ["delivered", "clicked", "opened", "complained", "bounced"];
      const whMeta = {
        delivered: { badge: "bg-success text-success", icon: "wh_delivered", iconClass: "text-success", prep: "to", comp: "with subject" },
        clicked: { badge: "bg-violet-3 text-violet-11", icon: "wh_clicked", iconClass: "text-violet-11", prep: "from", comp: "on" },
        opened: { badge: "bg-info text-info", icon: "wh_opened", iconClass: "text-info", prep: "from", comp: "with subject" },
        complained: { badge: "bg-warning text-warning", icon: "wh_complained", iconClass: "text-warning", prep: "to", comp: "with feedback" },
        bounced: { badge: "bg-error text-error", icon: "wh_bounced", iconClass: "text-error", prep: "to", comp: "with type" },
      };
      const names = ["emma", "liam", "olivia", "noah", "ava", "isabella", "sophia", "jackson", "lucas", "mia"];
      const domains = ["gmail.com", "yahoo.com", "xerox.com", "figma.com"];
      const subjects = ["Get Started", "Welcome", "Magic Link", "Hello world"];
      const clients = ["Gmail", "Outlook", "Yahoo Mail", "Spark", "Thunderbird", "ProtonMail"];
      const osList = ["macOS", "Windows"];
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

      function formatTimeNow() {
        const d = new Date();
        const m = months[d.getMonth()];
        const dd = String(d.getDate()).padStart(2, "0");
        const hh = String(d.getHours()).padStart(2, "0");
        const mm = String(d.getMinutes()).padStart(2, "0");
        const ss = String(d.getSeconds()).padStart(2, "0");
        return [`${m} ${dd}`, `${hh}:${mm}:${ss}`];
      }

      function appendWebhookEvent() {
        const type = whTypes[Math.floor(Math.random() * whTypes.length)];
        const m = whMeta[type];
        const dom = domains[Math.floor(Math.random() * domains.length)];
        const email = `${names[Math.floor(Math.random() * names.length)]}@${dom}`;
        let client = clients[Math.floor(Math.random() * clients.length)];
        if (dom.includes("yahoo")) client = "Yahoo Mail";
        if (dom.includes("gmail")) client = "Gmail";
        const os = osList[Math.floor(Math.random() * osList.length)];
        const subj = type === "complained" || type === "bounced" ? "Spam" : subjects[Math.floor(Math.random() * subjects.length)];
        const [dtDate, dtTime] = formatTimeNow();
        const clientSvg = (ICONS.wh_clients || {})[client] || "";
        const osSvg = (ICONS.wh_clients || {})[os] || "";

        const chip = (inner, cls = "") =>
          `<span class="border-box mx-1.5 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-6 bg-gradient-to-b from-slate-5 via-slate-3 px-1.5 py-0.5 text-info dark:text-white md:mt-0 ${cls}" style="background-origin:border-box">${inner}</span>`;

        const item = document.createElement("div");
        item.style.opacity = "0";
        item.style.transform = "translateY(-24px)";
        item.style.transition = "opacity 0.35s ease, transform 0.35s cubic-bezier(0.22,1,0.36,1)";
        item.innerHTML = `<div class="flex origin-center flex-row gap-8 md:gap-12"><div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-6" style="box-shadow:0px 0px 0px 8px rgba(0, 0, 0, 1);background:border-box linear-gradient(to bottom, #1B1B1B, #030303)">${iconHtml(m.icon, 20, m.iconClass)}</div><div class="mt-1.5 flex flex-col gap-0 md:gap-3"><div class="flex items-center gap-12"><span class="inline-flex items-center font-medium truncate ${m.badge} border border-transparent text-xs h-7 px-2 rounded-[0.625rem] capitalize">${type}</span><span class="flex items-center gap-1.5 text-xs text-slate-11">${iconHtml("clock", 16)}<span class="hidden md:inline">${dtDate}</span><span>${dtTime}</span></span></div><div class="mt-4 flex flex-col gap-3 text-sm text-slate-11"><div>${m.prep} ${chip(escapeHtml(email))} ${m.comp}${chip(escapeHtml(subj), "mt-2")}</div><div class="flex items-center">on <span class="ml-1 hidden md:inline">agent</span>${chip(`${clientSvg} ${escapeHtml(client)}`)} <span class="hidden md:inline">running on</span>${chip(`${osSvg} ${escapeHtml(os)}`)}</div></div></div></div>`;
        whFeed.appendChild(item);
        requestAnimationFrame(() => {
          item.style.opacity = "1";
          item.style.transform = "translateY(0)";
        });
        while (whFeed.children.length > 5) whFeed.removeChild(whFeed.firstElementChild);
      }

      if ("IntersectionObserver" in window) {
        let whVisible = false;
        let whTimer = null;
        const schedWh = () => {
          clearTimeout(whTimer);
          if (!whVisible) return;
          whTimer = setTimeout(() => {
            if (whVisible && !document.hidden) appendWebhookEvent();
            schedWh();
          }, 2600 + Math.random() * 2200);
        };
        new IntersectionObserver(([e]) => {
          whVisible = e.isIntersecting;
          if (whVisible) schedWh();
          else clearTimeout(whTimer);
        }).observe(whFeed);
      }
    }
  }

  // ---- MCP Showcase (Interactive 4-Loop Agent <-> Resend Panel) ----
  function initMcp() {
    const copyBtn = document.getElementById("mcp-copy-btn");
    if (copyBtn) {
      let timer = null;
      copyBtn.addEventListener("click", async () => {
        await copyText("https://mcp.resend.com/mcp");
        const svgWrap = copyBtn.querySelector("span > span");
        if (svgWrap) svgWrap.innerHTML = iconHtml("check", 16, "text-success");
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (svgWrap) svgWrap.innerHTML = iconHtml("copy", 16);
        }, 2000);
      });
    }

    // Bind tooltips on 5 bottom agent links
    const grid = document.getElementById("mcp-showcase-grid");
    if (!grid) return;
    const agentWrap = grid.nextElementSibling;
    if (agentWrap) {
      agentWrap.querySelectorAll("a").forEach((a) => {
        const sr = a.querySelector(".sr-only");
        if (sr) attachTooltip(a, sr.textContent.trim());
      });
    }

    const loops = DATA.mcpLoops || [];
    if (!loops.length) return;

    const articles = grid.querySelectorAll("article");
    const leftCard = articles[0];
    const connectorIcon = grid.children[1]?.querySelector("span");
    const rightCard = articles[1];
    if (!leftCard || !rightCard) return;

    const conversationBox = leftCard.querySelector(".grid.gap-5");
    const composerText = leftCard.querySelector(".min-w-0.flex-1");
    const rightBody = rightCard.querySelector(".\\@container");

    function badgePill(text, tone = "gray") {
      const tones = {
        green: "bg-success text-success border-transparent",
        blue: "bg-info text-info border-transparent",
        violet: "bg-violet-3 text-violet-11 border-transparent",
        red: "bg-error text-error border-transparent",
        yellow: "bg-warning text-warning border-transparent",
        gray: "bg-interactive dark:bg-elevated text-default border-default",
      };
      return `<span class="inline-flex items-center font-medium truncate border text-xs h-6 px-2 rounded-lg ${tones[tone] || tones.gray}">${escapeHtml(text)}</span>`;
    }

    function renderRightView(sceneIdx, loaded) {
      if (!rightBody) return;
      const opClass = loaded ? "opacity-100" : "opacity-0";
      const headerRowClass = "h-8 rounded-xl border border-interactive bg-interactive text-xs font-semibold text-default";

      if (sceneIdx === 0) {
        const rows = [
          { to: "liam@figma.com", status: "Opened", tone: "blue", sub: "Your receipt", sent: "4 minutes ago" },
          { to: "emma@gmail.com", status: "Delivered", tone: "green", sub: "Reset password", sent: "12 minutes ago" },
          { to: "noah@xerox.com", status: "Clicked", tone: "violet", sub: "Invoice ready", sent: "1 hour ago" },
          { to: "ava@yahoo.com", status: "Bounced", tone: "red", sub: "Welcome to Acme", sent: "2 hours ago" },
        ];
        const topRow = `<div class="grid transition-[grid-template-rows,opacity] duration-300 ease-out ${loaded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}"><div class="overflow-hidden"><div class="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 px-3 @md:grid-cols-[minmax(0,1.35fr)_5rem_minmax(0,1fr)_6.5rem] h-12 border-b border-subtle text-emphasis"><span class="flex min-w-0 items-center gap-3"><span class="relative shrink-0 size-8 rounded-[10px] border border-green-500/30 bg-green-500/10 flex items-center justify-center"><span class="size-2.5 rounded-full bg-green-500 shadow-[0_0_10px_#22c55e]"></span></span><span class="truncate">anna@acme.com</span></span><span>${badgePill("Delivered", "green")}</span><span class="hidden truncate @md:block">Welcome to Acme</span><span class="hidden text-right whitespace-nowrap text-default @md:block">just now</span></div></div></div>`;
        const restRows = rows
          .map(
            (r) =>
              `<div class="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 px-3 @md:grid-cols-[minmax(0,1.35fr)_5rem_minmax(0,1fr)_6.5rem] h-12 border-b border-subtle text-emphasis"><span class="flex min-w-0 items-center gap-3"><span class="size-2 rounded-full ${r.tone === "red" ? "bg-red-500" : r.tone === "blue" ? "bg-blue-500" : r.tone === "violet" ? "bg-violet-400" : "bg-green-500"}"></span><span class="truncate">${r.to}</span></span><span>${badgePill(r.status, r.tone)}</span><span class="hidden truncate @md:block">${r.sub}</span><span class="hidden text-right whitespace-nowrap text-default @md:block">${r.sent}</span></div>`
          )
          .join("");
        rightBody.innerHTML = `<div class="flex h-[30px] items-center justify-between gap-4"><p class="effect-font-styling truncate font-display text-2xl font-medium tracking-[-0.045rem] text-emphasis">Emails</p><div class="flex items-center gap-1"><span class="flex h-7 items-center rounded-lg bg-white/10 px-2.5 text-emphasis">Sending</span><span class="flex h-7 items-center px-2.5 text-default">Receiving</span></div></div><div class="mt-6 -mb-6"><div class="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 px-3 @md:grid-cols-[minmax(0,1.35fr)_5rem_minmax(0,1fr)_6.5rem] ${headerRowClass}"><span>To</span><span>Status</span><span class="hidden @md:block">Subject</span><span class="hidden text-right @md:block">Sent</span></div>${topRow}${restRows}</div>`;
      } else if (sceneIdx === 1) {
        const recs = [
          { type: "TXT", name: "resend._domainkey", content: ["p=MIGfMA0GCSq", "QAB"], status: "Verified" },
          { type: "MX", name: "send", content: ["feedback-smtp", "ses.com"], status: "Verified" },
          { type: "TXT", name: "send", content: ["v=spf1 include", "~all"], status: "Pending" },
        ];
        rightBody.innerHTML = `<div class="flex items-center gap-4"><div class="size-14 shrink-0 flex items-center justify-center rounded-2xl border ${loaded ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-400" : "border-white/10 bg-white/5 text-white/40"}"><svg fill="none" height="24" viewBox="0 0 24 24" width="24"><path fill="currentColor" d="${escapeHtml(ICONS.domainIconPath || "")}"></path></svg></div><div class="min-w-0"><p class="font-semibold text-default">Domain</p><p class="effect-font-styling truncate font-display text-2xl font-medium tracking-[-0.045rem] text-emphasis">acme.com</p></div></div><div class="transition-opacity duration-300 ${opClass}"><div class="mt-6 grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-8"><div class="flex flex-col gap-1.5"><span class="text-xs text-default uppercase">Created</span><span class="text-emphasis">2 days ago</span></div><div class="flex flex-col gap-1.5"><span class="text-xs text-default uppercase">Status</span>${badgePill("Pending", "yellow")}</div><div class="flex flex-col gap-1.5"><span class="text-xs text-default uppercase">Region</span><div class="flex items-center gap-2 text-emphasis"><img src="./static/flags/us.svg" alt="US" width="24" height="18" class="shrink-0 rounded-sm"/><span class="truncate">North Virginia</span></div></div></div><div class="mt-6"><div class="grid grid-cols-[2.5rem_minmax(0,1fr)_4.5rem] items-center gap-x-3 px-3 font-mono @md:grid-cols-[2.5rem_9.5rem_minmax(0,1fr)_4.5rem] ${headerRowClass}"><span>Type</span><span>Name</span><span class="hidden @md:block">Content</span><span>Status</span></div>${recs
          .map(
            (r) =>
              `<div class="grid grid-cols-[2.5rem_minmax(0,1fr)_4.5rem] items-center gap-x-3 px-3 font-mono @md:grid-cols-[2.5rem_9.5rem_minmax(0,1fr)_4.5rem] h-10 border-b border-subtle text-emphasis last:border-b-0"><span>${r.type}</span><span class="truncate">${r.name}</span><span class="hidden truncate @md:block">${r.content[0]}<span class="mx-0.5 text-gray-8">[…]</span>${r.content[1]}</span><span>${badgePill(r.status, r.status === "Verified" ? "green" : "yellow")}</span></div>`
          )
          .join("")}</div></div>`;
      } else if (sceneIdx === 2) {
        const vals = [1620, 1810, 1540, 1930, 1760, 1980, 1840];
        const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 100},${40 - (v / 2200) * 40}`).join(" ");
        rightBody.innerHTML = `<div class="flex h-[30px] items-center justify-between gap-4"><p class="effect-font-styling truncate font-display text-2xl font-medium tracking-[-0.045rem] text-emphasis">Metrics</p><span class="flex h-8 items-center gap-2 rounded-xl border border-default px-3 text-default">Last 7 days ${iconHtml("chevronDown", 16)}</span></div><div class="flex min-h-0 flex-1 flex-col transition-opacity duration-300 ${opClass}"><div class="mt-6 flex gap-12"><div class="flex flex-col gap-1"><span class="text-xs whitespace-nowrap text-default uppercase">Emails</span><span class="text-[28px] leading-9 tracking-[-0.64px] text-emphasis tabular-nums">12,480</span></div><div class="flex flex-col gap-1"><span class="text-xs whitespace-nowrap text-default uppercase">Deliverability rate</span><span class="text-[28px] leading-9 tracking-[-0.64px] text-emphasis tabular-nums">99.6%</span></div></div><div class="relative mt-4 min-h-0 flex-1"><div class="absolute inset-0 right-10 bottom-6">${[0, 1000, 2000]
          .map(
            (y) =>
              `<span class="absolute inset-x-0 border-t border-dashed border-white/10" style="bottom:${(y / 2200) * 100}%"><span class="absolute top-0 left-full -translate-y-1/2 pl-2 text-[11px] leading-none text-[#A09FA6]">${y.toLocaleString("en-US")}</span></span>`
          )
          .join("")}<svg aria-hidden="true" class="absolute inset-0 size-full text-[var(--green-a11)]" preserveAspectRatio="none" viewBox="0 0 100 40"><defs><linearGradient id="mcp-emails" x1="0" x2="0" y1="0" y2="1"><stop offset="0.1" stop-color="currentColor" stop-opacity="0.2"></stop><stop offset="1" stop-color="currentColor" stop-opacity="0"></stop></linearGradient></defs><polygon fill="url(#mcp-emails)" points="0,40 ${pts} 100,40"></polygon><polyline fill="none" points="${pts}" stroke="currentColor" stroke-linejoin="round" stroke-width="2" vector-effect="non-scaling-stroke"></polyline></svg></div><div class="absolute inset-x-0 right-10 bottom-0 flex justify-between text-[11px] leading-none text-[#A09FA6]"><span>Nov 16</span><span>Nov 18</span><span>Nov 20</span><span>Nov 22</span></div></div></div>`;
      } else {
        rightBody.innerHTML = `<div class="flex h-[30px] items-center gap-2">${iconHtml("broadcasts", 16, "shrink-0 text-default")}<span class="text-default">Broadcasts</span><span class="text-default">/</span><span class="truncate font-semibold text-emphasis">${loaded ? "Pro is here" : "Untitled"}</span>${badgePill("Draft", "gray")}</div><div class="mt-4 -mb-6 flex-1 rounded-t-3xl border border-b-0 border-white/10 bg-white/[0.03] pt-4 text-emphasis"><div class="px-5"><div class="grid h-9 grid-cols-[4rem_minmax(0,1fr)] items-center"><span class="text-default">From</span><span class="truncate transition-opacity duration-300 ${opClass}">Acme &lt;launch@acme.com&gt;</span></div><div class="grid h-9 grid-cols-[4rem_minmax(0,1fr)] items-center"><span class="text-default">To</span><span class="inline-flex h-6 w-fit items-center gap-1 rounded-full bg-white/10 px-2 transition-opacity duration-300 ${opClass}">${iconHtml("audiences", 14)} Pro users</span></div></div><div class="mt-2 flex h-[38px] items-center border-y border-white/10 px-5">${loaded ? "Pro is here" : '<span class="text-default">Subject</span>'}</div><div class="px-5 pt-5 transition-opacity duration-300 ${opClass}"><div class="grid gap-2.5"><span class="h-2 rounded-full bg-white/10 w-11/12"></span><span class="h-2 rounded-full bg-white/10 w-4/5"></span><span class="h-2 rounded-full bg-white/10 w-2/3"></span></div><span class="mt-5 inline-flex h-8 items-center rounded-lg bg-white/10 px-3 font-medium">Upgrade to Pro</span></div></div>`;
      }
    }

    function renderLeftTerminal(loop, phase) {
      if (!conversationBox || !composerText) return;
      const caret = `<span aria-hidden="true" class="animate-caret-blink ml-0.5 inline-block h-[0.875rem] w-[0.0625rem] translate-y-[0.13125rem] bg-white"></span>`;
      if (phase.stage === "typing") {
        composerText.innerHTML = `<span class="text-white/90">${escapeHtml(phase.typed)}</span>${caret}`;
      } else {
        composerText.innerHTML = caret;
      }

      if (phase.stage === "typing") {
        conversationBox.innerHTML = "";
        return;
      }

      const runningDot = phase.toolDone
        ? `<span class="inline-block size-2 rounded-full bg-green-400"></span>`
        : `<span class="inline-block size-2 rounded-full bg-amber-300 animate-pulse"></span>`;
      const toolRow = `<div class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 w-fit text-xs text-white/80">${runningDot} <span>resend / ${escapeHtml(loop.tool)}</span></div>`;
      const replyRow = phase.replyShown ? `<p class="text-white/80 text-sm leading-relaxed">${escapeHtml(phase.reply)}</p>` : "";
      conversationBox.innerHTML = `<p class="text-white text-sm">&gt; ${escapeHtml(loop.prompt)}</p>${phase.toolVisible ? toolRow : ""}${replyRow}`;

      if (connectorIcon) {
        if (!phase.toolDone && phase.toolVisible) {
          connectorIcon.classList.add("text-white");
          connectorIcon.classList.remove("text-white/40");
        } else {
          connectorIcon.classList.remove("text-white");
          connectorIcon.classList.add("text-white/40");
        }
      }
    }

    // Immediate visible initial state (Scene 0 completed)
    renderLeftTerminal(loops[0], { stage: "done", toolVisible: true, toolDone: true, replyShown: true });
    renderRightView(0, true);

    let mcpInView = false;
    let sceneIndex = 0;
    let stepTimer = null;

    function runNextStep() {
      if (!mcpInView || document.hidden) return;
      const loop = loops[sceneIndex];
      const fullPrompt = loop.prompt;
      let charPos = 0;

      // Stage 1: type prompt
      const typeNext = () => {
        if (!mcpInView) return;
        charPos += 2;
        if (charPos <= fullPrompt.length) {
          renderLeftTerminal(loop, { stage: "typing", typed: fullPrompt.slice(0, charPos) });
          renderRightView(sceneIndex, false);
          stepTimer = setTimeout(typeNext, 42);
        } else {
          // Stage 2: running tool
          renderLeftTerminal(loop, { stage: "running", toolVisible: true, toolDone: false, replyShown: false });
          renderRightView(sceneIndex, false);
          stepTimer = setTimeout(() => {
            if (!mcpInView) return;
            // Stage 3: tool done + reply + loaded UI
            renderLeftTerminal(loop, { stage: "done", toolVisible: true, toolDone: true, replyShown: true });
            renderRightView(sceneIndex, true);
            stepTimer = setTimeout(() => {
              sceneIndex = (sceneIndex + 1) % loops.length;
              runNextStep();
            }, 3400);
          }, 950);
        }
      };
      typeNext();
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => {
        mcpInView = e.isIntersecting;
        clearTimeout(stepTimer);
        if (mcpInView) {
          stepTimer = setTimeout(() => {
            sceneIndex = (sceneIndex + 1) % loops.length;
            runNextStep();
          }, 2200);
        }
      }, { threshold: 0.2 }).observe(grid);
    }
  }

  // ---- Interactive Broadcast Editor + Slash Menu ----
  function initEditor() {
    const host = document.getElementById("editor-prosemirror-host");
    if (!host) return;

    // Make topbar buttons subtly interactive (Styles / Test / Send)
    const cardRoot = host.closest(".w-\\[90\\%\\]") || host.parentElement?.parentElement;
    if (cardRoot) {
      const topBtns = cardRoot.querySelectorAll(".border-slate-5, .border-slate-6.bg-background, .border-white.bg-white");
      topBtns.forEach((b) => {
        b.style.cursor = "pointer";
        b.addEventListener("click", () => {
          const txt = b.textContent.trim();
          const msg = txt.includes("Styles") ? "Brand styles panel active" : txt === "Test" ? "Test email sent to your.name@acme.com" : "Broadcast queued for Newsletter Subscribers";
          showTooltip(b, msg);
          setTimeout(() => hideTooltip(), 1800);
        });
      });
    }

    host.innerHTML = `<div contenteditable="true" id="prosemirror-editor" class="tiptap-editor-root ProseMirror" spellcheck="false"><p class="is-editor-empty" data-placeholder="Press '/' for commands"><br></p></div><div id="slash-command" style="display:none"><div class="slash-scroll"></div></div>`;

    const ed = document.getElementById("prosemirror-editor");
    const menu = document.getElementById("slash-command");
    const menuScroll = menu.querySelector(".slash-scroll");
    const cmds = DATA.slashCommands || [];
    let filtered = cmds;
    let selectedIdx = 0;
    let menuOpen = false;

    function syncEmptyClass() {
      const p = ed.querySelector("p:first-child");
      if (!p) return;
      const isEmpty = ed.textContent.trim() === "" && ed.children.length <= 1;
      if (isEmpty) p.classList.add("is-editor-empty");
      else p.classList.remove("is-editor-empty");
    }

    function insertBlock(action) {
      // Remove typed `/` if right at end of current text node
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const node = sel.anchorNode;
        if (node && node.nodeType === 3) {
          const idx = node.nodeValue.lastIndexOf("/");
          if (idx !== -1) {
            node.nodeValue = node.nodeValue.slice(0, idx);
          }
        }
      }
      const snippets = {
        paragraph: `<p>Write your newsletter update here...</p>`,
        h1: `<h1>Introducing New Features</h1>`,
        h2: `<h2>What's New This Week</h2>`,
        h3: `<h3>Highlights</h3>`,
        ul: `<ul><li>Faster cold starts &amp; zero-config setup</li><li>Real-time webhook observability</li></ul>`,
        ol: `<ol><li>Connect your domain</li><li>Start sending transactional emails</li></ol>`,
        blockquote: `<blockquote>“The best way to reach humans instead of spam folders.”</blockquote>`,
        code: `<pre><code>await resend.emails.send({ from: 'you@acme.com', to: ['user@gmail.com'] });</code></pre>`,
        button: `<p><a href="javascript:void(0)" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#000;color:#fff;font-weight:600;text-decoration:none;font-size:13px">Explore Updates →</a></p>`,
        hr: `<hr/>`,
        section: `<div style="border:1px solid #e5e7eb;border-radius:8px;padding:12px;margin:8px 0;background:#fafafa">Section container</div>`,
        cols2: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0"><div style="background:#f3f4f6;padding:10px;border-radius:6px">Column 1</div><div style="background:#f3f4f6;padding:10px;border-radius:6px">Column 2</div></div>`,
        cols3: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0"><div style="background:#f3f4f6;padding:8px;border-radius:6px">Col 1</div><div style="background:#f3f4f6;padding:8px;border-radius:6px">Col 2</div><div style="background:#f3f4f6;padding:8px;border-radius:6px">Col 3</div></div>`,
        cols4: `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0"><div style="background:#f3f4f6;padding:6px;border-radius:6px">1</div><div style="background:#f3f4f6;padding:6px;border-radius:6px">2</div><div style="background:#f3f4f6;padding:6px;border-radius:6px">3</div><div style="background:#f3f4f6;padding:6px;border-radius:6px">4</div></div>`,
      };
      ed.focus();
      document.execCommand("insertHTML", false, snippets[action] || `<p>New block</p>`);
      closeSlashMenu();
      syncEmptyClass();
    }

    function renderSlashMenu() {
      if (!filtered.length) {
        menuScroll.innerHTML = `<div class="px-3 py-2 text-xs text-slate-11">No commands</div>`;
        return;
      }
      let lastCat = "";
      menuScroll.innerHTML = filtered
        .map((c, idx) => {
          const catHeader = c.category !== lastCat ? `<div class="slash-cat">${escapeHtml(c.category)}</div>` : "";
          lastCat = c.category;
          const sc = c.shortcut ? `<span class="rs-kbd ml-auto">${escapeHtml(c.shortcut)}</span>` : "";
          return `${catHeader}<button type="button" class="slash-item" data-idx="${idx}" data-selected="${idx === selectedIdx}">${iconHtml(`slash_${c.title}`, 16)}<span>${escapeHtml(c.title)}</span>${sc}</button>`;
        })
        .join("");
      menuScroll.querySelectorAll(".slash-item").forEach((b) => {
        b.addEventListener("mousedown", (e) => {
          e.preventDefault();
          const item = filtered[Number(b.getAttribute("data-idx"))];
          if (item) insertBlock(item.action);
        });
      });
    }

    function openSlashMenu() {
      menuOpen = true;
      filtered = cmds;
      selectedIdx = 0;
      renderSlashMenu();
      menu.style.display = "block";
      menu.style.left = "3rem";
      menu.style.top = "2.75rem";
    }

    function closeSlashMenu() {
      menuOpen = false;
      menu.style.display = "none";
    }

    ed.addEventListener("input", () => {
      syncEmptyClass();
      const txt = ed.textContent || "";
      const slashPos = txt.lastIndexOf("/");
      if (slashPos !== -1) {
        const q = txt.slice(slashPos + 1).trim().toLowerCase();
        if (q.length <= 18 && !q.includes("\n")) {
          filtered = q ? cmds.filter((c) => c.title.toLowerCase().includes(q)) : cmds;
          selectedIdx = 0;
          if (!menuOpen) openSlashMenu();
          else renderSlashMenu();
          return;
        }
      }
      if (menuOpen) closeSlashMenu();
    });

    ed.addEventListener("keydown", (e) => {
      if (!menuOpen) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % Math.max(1, filtered.length);
        renderSlashMenu();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length);
        renderSlashMenu();
      } else if (e.key === "Enter") {
        if (filtered[selectedIdx]) {
          e.preventDefault();
          insertBlock(filtered[selectedIdx].action);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSlashMenu();
      }
    });

    document.addEventListener("click", (e) => {
      if (menuOpen && !host.contains(e.target)) closeSlashMenu();
    });
  }

  // ---- React Email Showcase ----
  function initReactEmail() {
    const viewSwitch = document.querySelector('[aria-label="Email view mode"]')?.parentElement;
    const modeSwitch = document.querySelector('[aria-label="Email appearance mode"]')?.parentElement;
    if (!viewSwitch || !modeSwitch || !DATA.reactEmailTokens) return;

    const root = viewSwitch.closest('[data-orientation="vertical"]');
    if (!root) return;
    const sidebarTabs = Array.from(root.querySelectorAll('aside button[role="tab"]'));
    const tabPanel = root.querySelector('[role="tabpanel"]');
    const preContainer = tabPanel ? tabPanel.querySelector("pre")?.parentElement : null;
    const previewOuter = tabPanel ? tabPanel.querySelector(".order-1") : null;

    let activeFile = "user-welcome.tsx";
    let isMobile = false;
    let isLight = false;

    function syncSwitchState(wrap, checked) {
      const group = wrap.querySelector('[role="switch"] > span, .group');
      const sw = wrap;
      [sw, group].forEach((el) => {
        if (!el) return;
        if (checked) {
          el.setAttribute("data-checked", "");
          el.removeAttribute("data-unchecked");
        } else {
          el.setAttribute("data-unchecked", "");
          el.removeAttribute("data-checked");
        }
      });
      sw.setAttribute("aria-checked", String(checked));
    }

    function renderReactEmail() {
      sidebarTabs.forEach((btn) => {
        const name = btn.textContent.trim();
        const active = name === activeFile;
        btn.setAttribute("aria-selected", String(active));
        if (active) {
          btn.setAttribute("data-active", "");
          btn.setAttribute("data-composite-item-active", "");
        } else {
          btn.removeAttribute("data-active");
          btn.removeAttribute("data-composite-item-active");
        }
      });

      if (preContainer && DATA.reactEmailTokens[activeFile]) {
        preContainer.innerHTML = renderTokensHtml(DATA.reactEmailTokens[activeFile], {
          syntax: "tsx",
          size: "1",
          neutral: true,
          stringAccent: "#A1FCEA",
        });
      }

      if (previewOuter && DATA.reactEmailPreviews[activeFile]) {
        previewOuter.innerHTML = DATA.reactEmailPreviews[activeFile];
        previewOuter.classList.toggle("max-w-full", !isMobile);
        previewOuter.classList.toggle("max-w-[350px]", isMobile);
        previewOuter.classList.toggle("leading-[24px]", !isMobile);
        previewOuter.classList.toggle("leading-5", isMobile);
        previewOuter.classList.toggle("bg-background", !isLight);
        previewOuter.classList.toggle("bg-white", isLight);
        previewOuter.classList.toggle("text-slate-12", !isLight);
        previewOuter.classList.toggle("text-black", isLight);
        // Improve contrast for light mode hr & secondary muted text
        if (isLight) {
          previewOuter.querySelectorAll('hr').forEach((hr) => hr.style.borderColor = '#e5e7eb');
        }
      }
    }

    sidebarTabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFile = btn.textContent.trim();
        renderReactEmail();
      });
    });

    viewSwitch.addEventListener("click", () => {
      isMobile = !isMobile;
      syncSwitchState(viewSwitch, isMobile);
      renderReactEmail();
    });

    modeSwitch.addEventListener("click", () => {
      isLight = !isLight;
      syncSwitchState(modeSwitch, isLight);
      renderReactEmail();
    });

    renderReactEmail();
  }

  // ---- Deliverability Interactive Tooltips ----
  function initDeliverabilityTooltips() {
    const map = DATA.deliverabilityTooltips || {};
    document.querySelectorAll('[data-base-ui-tooltip-trigger]').forEach((btn) => {
      const term = btn.textContent.trim();
      const explanation = map[term];
      if (!explanation) return;
      attachTooltip(btn, explanation);
      btn.addEventListener("click", () => showTooltip(btn, explanation));
    });
  }

  // ---- Everything in Your Control Tabs ----
  function initControlTabs() {
    const items = DATA.controlTabs || [];
    const img = document.getElementById("control-screenshot-img");
    const imgWrap = document.getElementById("control-screenshot-wrap");
    if (!img || !items.length) return;

    const section = img.closest("section");
    const tabs = section ? Array.from(section.querySelectorAll('[role="tablist"] button[role="tab"]')) : [];
    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => {
        const item = items[idx];
        if (!item) return;
        tabs.forEach((t, ti) => {
          const on = ti === idx;
          t.setAttribute("aria-selected", String(on));
          if (on) {
            t.setAttribute("data-active", "");
            t.setAttribute("data-composite-item-active", "");
          } else {
            t.removeAttribute("data-active");
            t.removeAttribute("data-composite-item-active");
          }
        });
        if (imgWrap) imgWrap.style.opacity = "0.25";
        setTimeout(() => {
          img.src = item.src;
          img.alt = item.alt;
          if (imgWrap) imgWrap.style.opacity = "1";
        }, 140);
      });
    });
  }

  // ---- Beyond Expectations Testimonials Marquee ----
  function initTestimonials() {
    const mount = document.getElementById("testimonials-marquee-mount");
    const items = DATA.testimonials || [];
    if (!mount || !items.length) return;

    const listHtml = items
      .map(
        (t) => `<li class="w-[350px] max-w-full rounded-2xl border border-b-0 border-slate-5 px-8 py-6 md:w-[450px]" style="background:linear-gradient(180deg, rgba(80, 80, 80, 0.15) 0%, rgba(0, 0, 0, 0) 70%)"><blockquote><p class="text-sm leading-[1.6] text-gray-11 font-normal relative z-20">"${escapeHtml(t.content)}"</p><div class="relative z-20 mt-6 flex flex-row items-center"><div class="mr-4 flex items-center"><div class="overflow-hidden rounded-full size-10 border border-white/10 bg-slate-2"><img alt="${escapeHtml(t.companyName)}" width="40" height="40" src="./static/posts/${escapeHtml(t.companyAvatar)}" class="size-10 object-cover"/></div><div class="-ml-2.5 overflow-hidden rounded-full border-4 border-black bg-slate-2"><img alt="${escapeHtml(t.authorName)}" width="40" height="40" src="./static/avatars/${escapeHtml(t.authorAvatar)}" class="size-10 object-cover"/></div></div><span class="flex flex-col gap-1"><span class="text-sm leading-[1.4] text-white font-medium">${escapeHtml(t.authorName)}</span><span class="text-sm leading-[1.4] text-gray-11 font-normal">${escapeHtml(t.authorTitle)}</span></span></div></blockquote></li>`
      )
      .join("");

    mount.innerHTML = `<div id="marquee-drag-track" class="flex cursor-grab active:cursor-grabbing select-none gap-8"><div class="flex flex-row flex-nowrap gap-8"><ul class="group-hover:animation-paused flex shrink-0 animate-scroll-x items-start justify-around gap-8">${listHtml}</ul><ul class="group-hover:animation-paused flex shrink-0 animate-scroll-x items-start justify-around gap-8" aria-hidden="true">${listHtml}</ul></div></div>`;

    const track = document.getElementById("marquee-drag-track");
    if (track) {
      let dragging = false;
      let startX = 0;
      let offset = 0;
      track.addEventListener("pointerdown", (e) => {
        dragging = true;
        startX = e.clientX - offset;
        track.classList.add("animation-paused");
        track.querySelectorAll("ul").forEach((u) => u.classList.add("animation-paused"));
      });
      window.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        offset = Math.max(-2800, Math.min(200, e.clientX - startX));
        track.style.transform = `translate3d(${offset}px, 0, 0)`;
      });
      window.addEventListener("pointerup", () => {
        if (!dragging) return;
        dragging = false;
        track.classList.remove("animation-paused");
        track.querySelectorAll("ul").forEach((u) => u.classList.remove("animation-paused"));
      });
    }
  }

  // ---- Final CTA Interactive Chromatic Aberration Wordmark ----
  function initCtaWordmark() {
    const host = document.getElementById("cta-interactive-wordmark");
    const d = ICONS.giantWordmarkPath;
    if (!host || !d) return;

    host.innerHTML = `
      <div aria-hidden="true" class="absolute inset-0" role="presentation">
        <svg class="pointer-events-none h-full w-full select-none" viewBox="0 0 377 81" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="${d}" fill="rgba(255, 255, 255, 0.05)"></path></svg>
        <svg id="cta-glow-svg" aria-hidden="true" class="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-500 ease-out opacity-0" fill="none" style="overflow:visible" viewBox="0 0 377 81" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="cta-cursor-glow" cx="188.5" cy="40.5" gradientUnits="userSpaceOnUse" r="70">
              <stop offset="0%" stop-color="rgba(255, 255, 255, 1)"></stop>
              <stop offset="10%" stop-color="rgba(255, 255, 255, 0.5)"></stop>
              <stop offset="100%" stop-color="rgba(255, 255, 255, 0.04)"></stop>
            </radialGradient>
            <radialGradient id="cta-cursor-wash" cx="188.5" cy="40.5" gradientUnits="userSpaceOnUse" r="280">
              <stop offset="0%" stop-color="rgba(255, 255, 255, 1)"></stop>
              <stop offset="10%" stop-color="rgba(255, 255, 255, 0)"></stop>
            </radialGradient>
            <filter height="300%" id="cta-glow-filter" width="300%" x="-100%" y="-100%">
              <feGaussianBlur result="blur1" stdDeviation="2"></feGaussianBlur>
              <feGaussianBlur result="blur2" stdDeviation="25"></feGaussianBlur>
              <feMerge><feMergeNode in="blur2"></feMergeNode><feMergeNode in="blur1"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode></feMerge>
            </filter>
            <filter height="500%" id="cta-ambient-glow" width="500%" x="-200%" y="-200%"><feGaussianBlur result="blur" stdDeviation="17"></feGaussianBlur></filter>
            <filter height="300%" id="cta-aberration-blur" width="300%" x="-100%" y="-100%"><feGaussianBlur result="blur" stdDeviation="4"></feGaussianBlur></filter>
            <mask id="cta-cursor-mask"><rect fill="url(#cta-cursor-glow)" height="321" width="617" x="-120" y="-120"></rect></mask>
          </defs>
          <g filter="url(#cta-ambient-glow)"><path d="${d}" fill="none" mask="url(#cta-cursor-mask)" stroke="rgba(255, 255, 255, 0.4)" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></path></g>
          <g filter="url(#cta-glow-filter)"><path d="${d}" fill="none" stroke="url(#cta-cursor-glow)" stroke-linecap="round" stroke-linejoin="round" stroke-width="0.2"></path></g>
          <g filter="url(#cta-glow-filter)"><path d="${d}" fill="none" stroke="url(#cta-cursor-wash)" stroke-linecap="round" stroke-linejoin="round" stroke-width="0.4"></path></g>
          <g filter="url(#cta-aberration-blur)">
            <path id="cta-ab-red" d="${d}" fill="none" mask="url(#cta-cursor-mask)" stroke="rgba(255, 0, 0, 0.4)" stroke-linecap="round" stroke-linejoin="round" stroke-width="0"></path>
            <path id="cta-ab-blue" d="${d}" fill="none" mask="url(#cta-cursor-mask)" stroke="rgba(0, 100, 255, 0.4)" stroke-linecap="round" stroke-linejoin="round" stroke-width="0"></path>
            <path id="cta-ab-green" d="${d}" fill="none" mask="url(#cta-cursor-mask)" stroke="rgba(0, 255, 0, 0.2)" stroke-linecap="round" stroke-linejoin="round" stroke-width="0"></path>
          </g>
        </svg>
      </div>
    `;

    const svg = document.getElementById("cta-glow-svg");
    const g1 = document.getElementById("cta-cursor-glow");
    const g2 = document.getElementById("cta-cursor-wash");
    const abR = document.getElementById("cta-ab-red");
    const abB = document.getElementById("cta-ab-blue");
    const abG = document.getElementById("cta-ab-green");
    let rafId = null;
    let lastPt = { x: 0, y: 0 };

    host.addEventListener("mousemove", (e) => {
      lastPt = { x: e.clientX, y: e.clientY };
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const ctm = svg && svg.getScreenCTM && svg.getScreenCTM();
        if (!ctm) return;
        const pt = svg.createSVGPoint();
        pt.x = lastPt.x;
        pt.y = lastPt.y;
        const tr = pt.matrixTransform(ctm.inverse());
        g1.setAttribute("cx", tr.x);
        g1.setAttribute("cy", tr.y);
        g2.setAttribute("cx", tr.x);
        g2.setAttribute("cy", tr.y);
        const dist = 0.6 * Math.sqrt(((tr.x - 188.5) / 188.5) ** 2 + ((tr.y - 40.5) / 40.5) ** 2);
        const sw = String(3 * dist);
        abR.setAttribute("stroke-width", sw);
        abR.setAttribute("transform", `translate(${-(2 * dist)}, ${-dist})`);
        abB.setAttribute("stroke-width", sw);
        abB.setAttribute("transform", `translate(${2 * dist}, ${dist})`);
        abG.setAttribute("stroke-width", sw);
        abG.setAttribute("transform", `translate(${2 * dist}, ${dist})`);
        svg.classList.remove("opacity-0");
        svg.classList.add("opacity-100");
      });
    });

    host.addEventListener("mouseleave", () => {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      svg.classList.add("opacity-0");
      svg.classList.remove("opacity-100");
    });
  }

  // ---- Boot ----
  function boot() {
    initReveals();
    initHeader();
    initHero();
    initIntegrate();
    initDx();
    initMcp();
    initEditor();
    initReactEmail();
    initDeliverabilityTooltips();
    initControlTabs();
    initTestimonials();
    initCtaWordmark();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
