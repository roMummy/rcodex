const revealElements = Array.from(document.querySelectorAll(".reveal"));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

initializeContactMenus();
initializeMobileMenu();
initializeCopyButtons();
initializeTableOfContents();
initializePlatformDownload();
initializeMotion();

function initializeContactMenus() {
  const menus = Array.from(document.querySelectorAll("[data-contact-menu]"));

  menus.forEach((menu) => {
    const trigger = menu.querySelector(".contact-menu__trigger");
    if (!trigger) {
      return;
    }

    trigger.addEventListener("click", () => {
      const shouldOpen = trigger.getAttribute("aria-expanded") !== "true";
      menus.forEach((otherMenu) => setContactMenuOpen(otherMenu, false));
      setContactMenuOpen(menu, shouldOpen);
    });
  });

  document.addEventListener("click", (event) => {
    menus.forEach((menu) => {
      if (!menu.contains(event.target)) {
        setContactMenuOpen(menu, false);
      }
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      menus.forEach((menu) => setContactMenuOpen(menu, false));
    }
  });
}

function setContactMenuOpen(menu, open) {
  const trigger = menu.querySelector(".contact-menu__trigger");
  const panel = menu.querySelector("[data-contact-panel]");
  if (!trigger || !panel) {
    return;
  }

  trigger.setAttribute("aria-expanded", String(open));
  panel.hidden = !open;
}

function initializeMobileMenu() {
  const menus = Array.from(document.querySelectorAll(".mobile-menu"));

  menus.forEach((menu) => {
    const summary = menu.querySelector("summary");
    const links = Array.from(menu.querySelectorAll("a"));

    menu.addEventListener("toggle", () => {
      document.body.classList.toggle("menu-open", menu.open);
      summary?.setAttribute("aria-label", menu.open ? "关闭导航菜单" : "打开导航菜单");
      if (!menu.open) {
        menu.querySelectorAll("[data-contact-menu]").forEach((contactMenu) => setContactMenuOpen(contactMenu, false));
      }
    });

    links.forEach((link) => {
      link.addEventListener("click", () => {
        menu.open = false;
      });
    });
  });

  document.addEventListener("click", (event) => {
    menus.forEach((menu) => {
      if (menu.open && !menu.contains(event.target)) {
        menu.open = false;
      }
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      menus.forEach((menu) => {
        menu.open = false;
      });
    }
  });
}

function initializeCopyButtons() {
  const buttons = Array.from(document.querySelectorAll("[data-copy]"));

  buttons.forEach((button) => {
    button.addEventListener("click", async () => {
      const code = button.closest(".command-block")?.querySelector("code");
      const text = code?.textContent?.trim();
      if (!text) {
        return;
      }

      const originalLabel = button.textContent;
      try {
        await copyText(text);
        button.textContent = "已复制";
      } catch {
        button.textContent = "请手动选择";
      }

      window.setTimeout(() => {
        button.textContent = originalLabel;
      }, 1800);
    });
  });
}

async function copyText(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // 浏览器可能因权限策略拒绝 Clipboard API，继续使用选区复制兜底。
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.className = "clipboard-helper";
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();

  if (!copied) {
    throw new Error("copy failed");
  }
}

function initializeTableOfContents() {
  const tocLinks = Array.from(document.querySelectorAll(".doc-toc a[href^='#']"));
  if (!tocLinks.length || typeof IntersectionObserver !== "function") {
    return;
  }

  const sections = tocLinks
    .map((link) => {
      const id = link.getAttribute("href")?.slice(1);
      const section = id ? document.getElementById(id) : null;
      return section ? [link, section] : null;
    })
    .filter(Boolean);

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top)[0];
      if (!visible) {
        return;
      }

      sections.forEach(([link, section]) => {
        const active = section === visible.target;
        link.classList.toggle("active", active);
        if (active) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    },
    { rootMargin: "-20% 0px -65%", threshold: 0 },
  );

  sections.forEach(([, section]) => observer.observe(section));
}

function initializePlatformDownload() {
  const link = document.querySelector("[data-platform-primary]");
  const label = link?.querySelector("[data-platform-primary-label]");
  if (!link || !label) return;
  const agent = navigator.userAgent;
  // iPad 可能上报 macOS；移动端 iOS 仍进入下载说明，避免误导用户直接安装 IPA。
  const isIos = /iPhone|iPad|iPod/i.test(agent) || (/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1);
  if (isIos) return;
  const target = /Android/i.test(agent)
    ? ["rCodex-latest.apk", "下载 Android APK"]
    : /Windows/i.test(agent)
      ? ["desktop/rCodex-windows-x64-setup.exe", "下载 Windows 版"]
      : /Macintosh|Mac OS X/i.test(agent)
        ? ["desktop/rCodex-macos-arm64.dmg", "下载 macOS 版"]
        : null;
  if (target) {
    link.href = "https://dl.rcodex.org/rcodex/" + target[0];
    label.textContent = target[1];
  }
}

function initializeMotion() {
  if (reduceMotion || typeof IntersectionObserver !== "function") return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08 });
  // 页面元素数量固定；进入后立即解除观察，无滚动事件和后台循环。
  revealElements.forEach((element) => observer.observe(element));
}
