(() => {
  const header = document.querySelector('.site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  const navLinks = Array.from(document.querySelectorAll('#site-menu a[href^="#"]'));

  // 1. Dynamic inline-vs-popover navbar measurement (no hard-coded breakpoint)
  if (header && inner && menu) {
    let lastCollapsedWidth = 0;

    const isMenuOpen = () => {
      try {
        return menu.matches(':popover-open');
      } catch {
        return false;
      }
    };

    const updateNavLayout = () => {
      const wasWide = header.classList.contains('is-wide');
      const currentWidth = header.clientWidth;

      // Avoid layout thrashing while collapsed unless the header grew
      if (!wasWide && lastCollapsedWidth > 0 && currentWidth <= lastCollapsedWidth) {
        return;
      }

      const wasOpen = !wasWide && isMenuOpen();
      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      menu.removeAttribute('popover');

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        lastCollapsedWidth = 0;
      } else {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        lastCollapsedWidth = currentWidth;
        if (wasOpen && typeof menu.showPopover === 'function') {
          menu.showPopover();
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    const resizeObserver = new ResizeObserver(updateNavLayout);
    resizeObserver.observe(header);
    resizeObserver.observe(menu);
    updateNavLayout();

    // Close mobile popover menu after selecting an in-page link
    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        if (!header.classList.contains('is-wide') && typeof menu.hidePopover === 'function' && isMenuOpen()) {
          menu.hidePopover();
        }
      });
    });
  }

  // 2. Scrollspy: native :target-current aria-current sync + IntersectionObserver fallback
  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1);
      return id ? document.getElementById(id) : null;
    })
    .filter(Boolean);

  if (CSS.supports('scroll-target-group: auto')) {
    const syncAriaCurrent = () => {
      navLinks.forEach((link) => {
        if (link.matches(':target-current')) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    };

    syncAriaCurrent();
    document.addEventListener('scrollend', syncAriaCurrent, { passive: true });
    window.addEventListener('hashchange', syncAriaCurrent);
  } else if (sections.length > 0 && 'IntersectionObserver' in window) {
    const setActiveLink = (activeId) => {
      navLinks.forEach((link) => {
        const isActive = link.getAttribute('href') === `#${activeId}`;
        link.classList.toggle('target-current', isActive);
        if (isActive) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    };

    const spyObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActiveLink(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -45% 0px', threshold: [0, 0.2, 0.5] }
    );

    sections.forEach((section) => spyObserver.observe(section));
  }

  // 2b. Scroll progress fallback when CSS scroll() timeline is unavailable
  if (!CSS.supports('animation-timeline: scroll()')) {
    const progressEl = document.querySelector('.scroll-progress');
    if (progressEl) {
      const updateProgress = () => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
        progressEl.style.setProperty('--scroll-progress', String(ratio));
      };
      updateProgress();
      window.addEventListener('scroll', updateProgress, { passive: true });
    }
  }

  // 3. Scroll-reveal fallback when native CSS view() timeline is unavailable
  const supportsViewTimeline = CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
  const prefersMotion = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

  if (!supportsViewTimeline && prefersMotion && 'IntersectionObserver' in window) {
    const revealEls = document.querySelectorAll('.reveal-on-scroll');
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    );

    revealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.92) {
        el.classList.add('reveal-pending');
        revealObserver.observe(el);
      }
    });
  }

  // 4. Copy email button state (inline button feedback, no awkward text banner)
  const copyBtn = document.getElementById('copy-email-btn');
  const copyBtnLabel = copyBtn?.querySelector('.copy-btn-label');
  const copyFeedback = document.getElementById('copy-feedback');

  if (copyBtn && copyBtnLabel) {
    let feedbackTimer;

    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.getAttribute('data-email');
      if (!email) return;

      let copied = false;
      try {
        await navigator.clipboard.writeText(email);
        copied = true;
      } catch {
        // Fallback for non-secure file:// contexts
        const tempInput = document.createElement('input');
        tempInput.value = email;
        document.body.appendChild(tempInput);
        tempInput.select();
        copied = document.execCommand('copy');
        tempInput.remove();
      }

      copyBtn.classList.add('is-copied');
      copyBtnLabel.textContent = copied ? 'Email Copied!' : email;
      if (copyFeedback) {
        copyFeedback.textContent = copied ? `Copied ${email} to clipboard` : email;
      }

      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => {
        copyBtn.classList.remove('is-copied');
        copyBtnLabel.textContent = 'Copy Email Address';
        if (copyFeedback) copyFeedback.textContent = '';
      }, 2200);
    });
  }

  // 5. Email composer dialog (works via Gmail Web or local mail client)
  const openEmailBtn = document.getElementById('open-email-dialog');
  const closeEmailBtn = document.getElementById('close-email-dialog');
  const emailDialog = document.getElementById('email-dialog');
  const emailForm = document.getElementById('email-compose-form');
  const subjectInput = document.getElementById('email-subject');
  const messageInput = document.getElementById('email-message');
  const gmailLink = document.getElementById('gmail-compose-link');
  const mailtoLink = document.getElementById('mailto-compose-link');

  if (openEmailBtn && emailDialog) {
    const recipient = 'shrutipaliwal61@gmail.com';

    const syncEmailLinks = () => {
      const subject = subjectInput?.value.trim() || '';
      const body = messageInput?.value.trim() || '';

      if (gmailLink) {
        const gmailUrl = new URL('https://mail.google.com/mail/');
        gmailUrl.searchParams.set('view', 'cm');
        gmailUrl.searchParams.set('fs', '1');
        gmailUrl.searchParams.set('to', recipient);
        if (subject) gmailUrl.searchParams.set('su', subject);
        if (body) gmailUrl.searchParams.set('body', body);
        gmailLink.href = gmailUrl.toString();
      }

      if (mailtoLink) {
        const params = new URLSearchParams();
        if (subject) params.set('subject', subject);
        if (body) params.set('body', body);
        const query = params.toString();
        mailtoLink.href = query ? `mailto:${recipient}?${query}` : `mailto:${recipient}`;
      }
    };

    const openComposer = () => {
      syncEmailLinks();
      if (typeof emailDialog.showModal === 'function') {
        emailDialog.showModal();
      } else {
        window.open(gmailLink?.href || `mailto:${recipient}`, '_blank', 'noopener');
      }
    };

    openEmailBtn.addEventListener('click', openComposer);

    document.querySelectorAll('[data-email-trigger]').forEach((el) => {
      el.addEventListener('click', (event) => {
        event.preventDefault();
        openComposer();
      });
    });

    closeEmailBtn?.addEventListener('click', () => emailDialog.close());

    emailDialog.addEventListener('click', (event) => {
      if (event.target === emailDialog) {
        emailDialog.close();
      }
    });

    emailForm?.addEventListener('submit', (event) => {
      event.preventDefault();
    });

    subjectInput?.addEventListener('input', syncEmailLinks);
    messageInput?.addEventListener('input', syncEmailLinks);
  }
})();
