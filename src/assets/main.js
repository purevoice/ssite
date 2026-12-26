(function () {
  function init() {
    const doc = document;
    const body = doc.body;
    const win = window;

    /* ============================
       1. YEAR
       ============================ */

    const yearElements = doc.querySelectorAll("#bpYear, #year");

    yearElements.forEach((el) => {
      el.textContent = new Date().getFullYear();
    });

    /* ============================
       2. READING PROGRESS BAR
       ============================ */

    const progressBar = doc.querySelector(".pbar");

    if (progressBar) {
      const updateProgressBar = () => {
        const scrollTop =
          win.scrollY ||
          doc.documentElement.scrollTop ||
          body.scrollTop ||
          0;

        const height =
          doc.documentElement.scrollHeight -
          doc.documentElement.clientHeight;

        const progress = height > 0 ? (scrollTop / height) * 100 : 0;

        progressBar.style.width = `${Math.min(progress, 100)}%`;
      };

      win.addEventListener("scroll", updateProgressBar, { passive: true });
      win.addEventListener("resize", updateProgressBar);
      updateProgressBar();
    }

    /* ============================
       3. HOMEPAGE MOBILE MENU
       Original classes:
       .burger
       .mnav
       body.menu-open
       ============================ */

    const homeBurger = doc.querySelector(".burger");
    const homeMobileNav = doc.querySelector(".mnav");
    const homeCloseButton = doc.querySelector(".mnav-close");

    function setHomeMenu(open) {
      body.classList.toggle("menu-open", open);

      if (homeBurger) {
        homeBurger.setAttribute("aria-expanded", String(open));
        homeBurger.setAttribute(
          "aria-label",
          open ? "Close menu" : "Open menu"
        );
      }
    }

    if (homeBurger) {
      homeBurger.addEventListener("click", function (event) {
        event.stopPropagation();
        setHomeMenu(!body.classList.contains("menu-open"));
      });
    }

    if (homeCloseButton) {
      homeCloseButton.addEventListener("click", function () {
        setHomeMenu(false);
      });
    }

    if (homeMobileNav) {
      homeMobileNav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", function () {
          setHomeMenu(false);
        });
      });
    }

    /* ============================
       4. BLOG MOBILE MENU
       Original IDs:
       #bpSiteNav
       #bpBurger
       #bpDropdown
       ============================ */

    const bpNav = doc.getElementById("bpSiteNav");
    const bpBurger = doc.getElementById("bpBurger");
    const bpDropdown = doc.getElementById("bpDropdown");

    function setBlogMenu(open) {
      if (!bpNav || !bpBurger) {
        return;
      }

      bpNav.classList.toggle("bp-open", open);
      bpBurger.setAttribute("aria-expanded", String(open));
      bpBurger.setAttribute(
        "aria-label",
        open ? "Close menu" : "Open menu"
      );
    }

    if (bpBurger) {
      bpBurger.addEventListener("click", function (event) {
        event.stopPropagation();
        setBlogMenu(!bpNav.classList.contains("bp-open"));
      });
    }

    if (bpDropdown) {
      bpDropdown.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", function () {
          setBlogMenu(false);
        });
      });
    }

    /* ============================
       5. OPTIONAL OLD NAV SUPPORT
       For templates using:
       [data-nav-toggle]
       #primary-navigation
       ============================ */

    const genericNavToggle = doc.querySelector("[data-nav-toggle]");
    const genericNav = doc.getElementById("primary-navigation");

    if (genericNavToggle && genericNav) {
      genericNavToggle.addEventListener("click", function () {
        const isOpen = genericNav.classList.toggle("is-open");
        genericNavToggle.setAttribute("aria-expanded", String(isOpen));
        genericNavToggle.textContent = isOpen ? "Close" : "Menu";
      });
    }

    /* ============================
       6. GLOBAL MENU CLOSE BEHAVIOUR
       ============================ */

    doc.addEventListener("click", function (event) {
      if (
        body.classList.contains("menu-open") &&
        !event.target.closest(".nav") &&
        !event.target.closest(".mnav")
      ) {
        setHomeMenu(false);
      }

      if (
        bpNav &&
        bpNav.classList.contains("bp-open") &&
        !bpNav.contains(event.target)
      ) {
        setBlogMenu(false);
      }
    });

    doc.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        setHomeMenu(false);
        setBlogMenu(false);

        if (genericNav && genericNav.classList.contains("is-open")) {
          genericNav.classList.remove("is-open");
          genericNavToggle?.setAttribute("aria-expanded", "false");
          genericNavToggle.textContent = "Menu";
        }
      }
    });

    win.addEventListener("resize", function () {
      if (win.innerWidth > 960) {
        setHomeMenu(false);
      }

      if (win.innerWidth > 900) {
        setBlogMenu(false);
      }
    });

    /* ============================
       7. STAT COUNTER ANIMATION
       ============================ */

    const counters = doc.querySelectorAll("[data-counter]");

    if (counters.length > 0 && "IntersectionObserver" in win) {
      const prefersReducedMotion =
        win.matchMedia &&
        win.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) {
              return;
            }

            const el = entry.target;
            const target = parseInt(el.getAttribute("data-counter"), 10);
            const prefix = el.getAttribute("data-prefix") || "";
            const suffix = el.getAttribute("data-suffix") || "";

            if (Number.isNaN(target)) {
              observer.unobserve(el);
              return;
            }

            if (prefersReducedMotion) {
              el.textContent = `${prefix}${target.toLocaleString()}${suffix}`;
              observer.unobserve(el);
              return;
            }

            const duration = 2000;
            const stepTime = 20;
            const steps = duration / stepTime;
            const increment = target / steps;
            let current = 0;

            const timer = setInterval(() => {
              current += increment;

              if (current >= target) {
                current = target;
                clearInterval(timer);
              }

              el.textContent = `${prefix}${Math.floor(current).toLocaleString()}${suffix}`;
            }, stepTime);

            observer.unobserve(el);
          });
        },
        { threshold: 0.5 }
      );

      counters.forEach((counter) => observer.observe(counter));
    }

    /* ============================
       8. SMOOTH SCROLL FOR ANCHOR LINKS
       ============================ */

    doc.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener("click", function (event) {
        const targetId = this.getAttribute("href");

        if (!targetId || targetId === "#") {
          return;
        }

        const targetEl = doc.querySelector(targetId);

        if (!targetEl) {
          return;
        }

        event.preventDefault();

        const headerOffset = 96;
        const elementPosition = targetEl.getBoundingClientRect().top;
        const offsetPosition =
          elementPosition + win.pageYOffset - headerOffset;

        win.scrollTo({
          top: offsetPosition,
          behavior: "smooth",
        });

        setHomeMenu(false);
        setBlogMenu(false);

        if (genericNav && genericNav.classList.contains("is-open")) {
          genericNav.classList.remove("is-open");
          genericNavToggle?.setAttribute("aria-expanded", "false");
          genericNavToggle.textContent = "Menu";
        }
      });
    });

    /* ============================
       9. OPTIONAL FAQ TOGGLE
       For original classes:
       .faq-item
       .faq-q
       ============================ */

    const faqQuestions = doc.querySelectorAll(".faq-q");

    faqQuestions.forEach((button) => {
      button.addEventListener("click", function () {
        const item = button.closest(".faq-item");

        if (!item) {
          return;
        }

        const isOpen = item.classList.toggle("open");
        button.setAttribute("aria-expanded", String(isOpen));
      });
    });

    /* ============================
       10. OPTIONAL INDUSTRY TABS
       For original classes:
       .tab-btn
       .tab-panel
       ============================ */

    const tabButtons = doc.querySelectorAll(".tab-btn");

    if (tabButtons.length > 0) {
      tabButtons.forEach((button) => {
        button.addEventListener("click", function () {
          const target = button.getAttribute("data-tab");

          if (!target) {
            return;
          }

          const container =
            button.closest(".industries-section") ||
            button.closest(".sec") ||
            doc;

          container.querySelectorAll(".tab-btn").forEach((btn) => {
            btn.classList.remove("active");
            btn.setAttribute("aria-selected", "false");
          });

          container.querySelectorAll(".tab-panel").forEach((panel) => {
            panel.classList.remove("active");
          });

          button.classList.add("active");
          button.setAttribute("aria-selected", "true");

          const panel = container.querySelector(target);

          if (panel) {
            panel.classList.add("active");
          }
        });
      });
    }

    /* ============================
       11. OPTIONAL SPOTLIGHT HOVER
       For original class:
       .spot
       ============================ */

    const spotElements = doc.querySelectorAll(".spot");

    spotElements.forEach((el) => {
      el.addEventListener("mousemove", function (event) {
        const rect = el.getBoundingClientRect();

        el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
        el.style.setProperty("--my", `${event.clientY - rect.top}px`);
      });

      el.addEventListener("mouseleave", function () {
        el.style.removeProperty("--mx");
        el.style.removeProperty("--my");
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
