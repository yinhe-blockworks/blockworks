/* 方块造物：拼装工坊 — site interactions (vanilla JS, no dependencies). */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Fallback class for browsers without CSS :has() support for sprite icons.
  $$("svg").forEach((svg) => {
    if (svg.firstElementChild && svg.firstElementChild.tagName.toLowerCase() === "use") {
      svg.classList.add("icon");
    }
  });

  /* ---------------------------------------------------------------------
     1. Scroll reveal (content is visible by default without JS)
     --------------------------------------------------------------------- */
  const revealItems = $$(".reveal");
  function revealAll() {
    revealItems.forEach((el) => el.classList.add("is-visible"));
  }
  if (reduceMotion.matches || !("IntersectionObserver" in window)) {
    revealAll();
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -7% 0px" }
    );
    revealItems.forEach((el) => revealObserver.observe(el));
    // Safety net: make sure nothing stays hidden if the observer is throttled.
    window.setTimeout(revealAll, 4000);
  }

  /* ---------------------------------------------------------------------
     2. Sticky header state
     --------------------------------------------------------------------- */
  const header = $("#site-header");
  function updateHeader() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* ---------------------------------------------------------------------
     3. Mobile navigation
     --------------------------------------------------------------------- */
  const navToggle = $(".nav__toggle");
  const nav = $("#primary-nav");
  const mobileQuery = window.matchMedia("(max-width: 940px)");

  function setNav(open, returnFocus = false) {
    if (!header || !navToggle) return;
    header.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
    if (open) {
      const firstLink = nav ? $("a", nav) : null;
      if (firstLink) firstLink.focus({ preventScroll: true });
    } else if (returnFocus) {
      navToggle.focus({ preventScroll: true });
    }
  }

  if (navToggle && nav && header) {
    navToggle.addEventListener("click", () => {
      setNav(!header.classList.contains("is-open"));
    });
    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) setNav(false);
    });
    document.addEventListener("click", (event) => {
      if (!header.classList.contains("is-open")) return;
      if (header.contains(event.target)) return;
      setNav(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && header.classList.contains("is-open")) {
        setNav(false, true);
      }
    });
    const handleBreakpoint = (event) => {
      if (!event.matches) setNav(false);
    };
    if (typeof mobileQuery.addEventListener === "function") {
      mobileQuery.addEventListener("change", handleBreakpoint);
    } else if (typeof mobileQuery.addListener === "function") {
      mobileQuery.addListener(handleBreakpoint);
    }
  }

  /* ---------------------------------------------------------------------
     4. FAQ: keep one item open at a time (native <details> remains usable)
     --------------------------------------------------------------------- */
  const faqItems = $$(".faq__item");
  faqItems.forEach((item) => {
    item.addEventListener("toggle", () => {
      if (!item.open) return;
      faqItems.forEach((other) => {
        if (other !== item && other.open) other.open = false;
      });
    });
  });

  /* ---------------------------------------------------------------------
     5. APK availability + file size (progressive enhancement via HEAD)
        The download links stay plain working links. If the file is absent,
        we only surface a friendly "preparing" note; when it exists, we show
        its real size. No fake installer or disabled button.
     --------------------------------------------------------------------- */
  const APK_URL = "./BlockWorks-v1.0.0.apk";
  const sizeSlots = $$("[data-apk-size]");
  const noteSlots = $$("[data-apk-note]");

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    if (bytes >= 1024 * 1024) {
      const mb = bytes / (1024 * 1024);
      return (mb >= 100 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, "")) + " MB";
    }
    if (bytes >= 1024) return Math.round(bytes / 1024) + " KB";
    return bytes + " B";
  }

  function setApkUi(state, bytes) {
    if (state === "ready") {
      const size = formatBytes(bytes);
      sizeSlots.forEach((el) => {
        el.textContent = size ? "约 " + size : "已就绪";
      });
      noteSlots.forEach((el) => {
        el.hidden = false;
        el.classList.add("is-ready");
        el.classList.remove("is-pending");
        el.textContent = size
          ? "安装包已就绪（" + size + "）· 点击按钮即可下载 v1.0.0。"
          : "安装包已就绪 · 点击按钮即可下载 v1.0.0。";
      });
    } else {
      sizeSlots.forEach((el) => {
        el.textContent = "安装包准备中";
      });
      noteSlots.forEach((el) => {
        el.hidden = false;
        el.classList.add("is-pending");
        el.classList.remove("is-ready");
        el.textContent = "安装包准备中：下载按钮已就位，文件上传后即可获取。";
      });
    }
  }

  async function checkApk() {
    if (!sizeSlots.length && !noteSlots.length) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(APK_URL, {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("APK not available");
      const length = Number(response.headers.get("content-length"));
      setApkUi("ready", Number.isFinite(length) && length > 0 ? length : 0);
    } catch (error) {
      setApkUi("pending");
    } finally {
      window.clearTimeout(timeout);
    }
  }
  checkApk();

  /* ---------------------------------------------------------------------
     6. Gallery lightbox (accessible native <dialog>)
     --------------------------------------------------------------------- */
  const lightbox = $("#lightbox");
  const shotLinks = $$("[data-lightbox]");
  const lbImage = $("#lightbox-img");
  const lbTitle = $("#lightbox-title");
  const lbCaption = $("#lightbox-caption");
  const lbCount = $("#lightbox-count");
  let currentShot = 0;
  let lastTrigger = null;

  function paintLightbox(index) {
    if (!shotLinks.length) return;
    currentShot = (index + shotLinks.length) % shotLinks.length;
    const link = shotLinks[currentShot];
    const sourceImage = link.querySelector("img");
    if (lbImage) {
      lbImage.src = link.getAttribute("href") || "";
      lbImage.alt = sourceImage ? sourceImage.alt : "";
    }
    if (lbTitle) lbTitle.textContent = link.dataset.title || "";
    if (lbCaption) lbCaption.textContent = link.dataset.caption || "";
    if (lbCount) {
      const pad = (n) => String(n).padStart(2, "0");
      lbCount.textContent = pad(currentShot + 1) + " / " + pad(shotLinks.length);
    }
  }

  function openLightbox(index, trigger) {
    if (!lightbox || typeof lightbox.showModal !== "function") return;
    lastTrigger = trigger || null;
    paintLightbox(index);
    if (!lightbox.open) lightbox.showModal();
    document.body.classList.add("lightbox-open");
  }

  function closeLightbox() {
    if (!lightbox || !lightbox.open) return;
    lightbox.close();
  }

  if (lightbox && shotLinks.length && lbImage) {
    shotLinks.forEach((link, index) => {
      link.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        if (typeof lightbox.showModal !== "function") return;
        event.preventDefault();
        openLightbox(index, link);
      });
    });
    $$("[data-lightbox-close]", lightbox).forEach((btn) => {
      btn.addEventListener("click", closeLightbox);
    });
    const prevBtn = $("[data-lightbox-prev]", lightbox);
    const nextBtn = $("[data-lightbox-next]", lightbox);
    if (prevBtn) prevBtn.addEventListener("click", () => paintLightbox(currentShot - 1));
    if (nextBtn) nextBtn.addEventListener("click", () => paintLightbox(currentShot + 1));
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) closeLightbox();
    });
    lightbox.addEventListener("close", () => {
      document.body.classList.remove("lightbox-open");
      if (lastTrigger) lastTrigger.focus({ preventScroll: true });
    });
    lightbox.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        paintLightbox(currentShot - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        paintLightbox(currentShot + 1);
      }
    });
  }

  /* ---------------------------------------------------------------------
     7. Scroll spy for nav (subtle underline, aria-current)
     --------------------------------------------------------------------- */
  const spyTargets = ["features", "gallery", "howto", "install", "faq"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const navLinks = $$(".nav__link");
  if ("IntersectionObserver" in window && spyTargets.length) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navLinks.forEach((link) => {
            if (link.getAttribute("href") === "#" + id) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
          });
        });
      },
      { rootMargin: "-42% 0px -52% 0px", threshold: 0 }
    );
    spyTargets.forEach((section) => spy.observe(section));
  }
})();
