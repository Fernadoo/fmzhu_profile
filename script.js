document.addEventListener('DOMContentLoaded', () => {

  // ===== Theme Toggle =====

  const BG_DARK = [8, 8, 16];
  const BG_LIGHT = [245, 245, 250];
  const EDGE_DARK = [0, 232, 255];
  const EDGE_LIGHT = [0, 100, 120];

  // Current rendered RGB for smooth interpolation
  let bgCurrent = BG_DARK.slice();
  let bgTarget = BG_DARK.slice();
  let edgeCurrent = EDGE_DARK.slice();
  let edgeTarget = EDGE_DARK.slice();
  const BG_LERP_SPEED = 0.04; // 0-1 per frame, smaller = smoother

  function bgToString(rgb) {
    return 'rgb(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ')';
  }

  function lerpBg() {
    for (let i = 0; i < 3; i++) {
      bgCurrent[i] += (bgTarget[i] - bgCurrent[i]) * BG_LERP_SPEED;
      edgeCurrent[i] += (edgeTarget[i] - edgeCurrent[i]) * BG_LERP_SPEED;
    }
  }

  function getTheme() {
    const stored = localStorage.getItem('theme');
    if (stored) return stored;
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function applyTheme(theme) {
    if (theme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
      bgTarget = BG_LIGHT.slice();
      edgeTarget = EDGE_LIGHT.slice();
    } else {
      document.documentElement.removeAttribute('data-theme');
      bgTarget = BG_DARK.slice();
      edgeTarget = EDGE_DARK.slice();
    }
    localStorage.setItem('theme', theme);
  }

  // Apply stored/system theme immediately (snap on first load)
  const initialTheme = getTheme();
  if (initialTheme === 'light') {
    bgCurrent = BG_LIGHT.slice();
    bgTarget = BG_LIGHT.slice();
    edgeCurrent = EDGE_LIGHT.slice();
    edgeTarget = EDGE_LIGHT.slice();
  }
  applyTheme(initialTheme);

  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'light' ? 'dark' : 'light');
      // Update particle colors to match new theme
      if (window._updateParticleColors) {
        window._updateParticleColors();
      }
    });
  }


  // ===== Particle Network Animation =====

  const canvas = document.getElementById('particle-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const PALETTE_DARK = [
      [0, 232, 255, 0.7],
      [0, 255, 136, 0.5],
      [240, 80, 200, 0.5],
      [255, 176, 32, 0.4]
    ];
    const PALETTE_LIGHT = [
      [0, 144, 168, 0.5],
      [0, 136, 85, 0.4],
      [192, 48, 152, 0.35],
      [192, 120, 0, 0.3]
    ];
    const PARTICLE_LERP = 0.03;
    const AGENT_TYPES = ['explorer', 'planner', 'communicator'];
    const EDGE_MAX_DIST = 140;
    const MOUSE_RADIUS = 180;
    const MOUSE_STRENGTH = 0.02;

    let particles = [];
    let mouse = { x: null, y: null };
    let animationId = null;

    function resizeCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function getParticleCount() {
      let count = Math.min(Math.floor((canvas.width * canvas.height) / 18000), 100);
      if (window.innerWidth < 768) {
        count = Math.floor(count / 2);
      }
      return count;
    }

    function createParticle() {
      const palette = document.documentElement.getAttribute('data-theme') === 'light' ? PALETTE_LIGHT : PALETTE_DARK;
      const idx = Math.floor(Math.random() * palette.length);
      const c = palette[idx];
      return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.8,
        vy: (Math.random() - 0.5) * 0.8,
        radius: 1.5 + Math.random() * 2,
        // RGBA components for smooth interpolation
        cr: c[0], cg: c[1], cb: c[2], ca: c[3],
        tr: c[0], tg: c[1], tb: c[2], ta: c[3],
        colorIndex: idx,
        type: AGENT_TYPES[Math.floor(Math.random() * AGENT_TYPES.length)]
      };
    }

    function updateParticleColors() {
      const palette = document.documentElement.getAttribute('data-theme') === 'light' ? PALETTE_LIGHT : PALETTE_DARK;
      for (let i = 0; i < particles.length; i++) {
        const c = palette[particles[i].colorIndex];
        particles[i].tr = c[0];
        particles[i].tg = c[1];
        particles[i].tb = c[2];
        particles[i].ta = c[3];
      }
    }

    // Expose for theme toggle
    window._updateParticleColors = updateParticleColors;

    function lerpParticleColor(p) {
      p.cr += (p.tr - p.cr) * PARTICLE_LERP;
      p.cg += (p.tg - p.cg) * PARTICLE_LERP;
      p.cb += (p.tb - p.cb) * PARTICLE_LERP;
      p.ca += (p.ta - p.ca) * PARTICLE_LERP;
    }

    function particleColorString(p) {
      return 'rgba(' + Math.round(p.cr) + ',' + Math.round(p.cg) + ',' + Math.round(p.cb) + ',' + p.ca.toFixed(2) + ')';
    }

    function initParticles() {
      const count = getParticleCount();
      particles = [];
      for (let i = 0; i < count; i++) {
        particles.push(createParticle());
      }
    }

    function updateParticle(p) {
      // Mouse attraction
      if (mouse.x !== null && mouse.y !== null) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MOUSE_RADIUS) {
          p.vx += dx * MOUSE_STRENGTH;
          p.vy += dy * MOUSE_STRENGTH;
          // Dampen velocity to prevent runaway speeds
          p.vx *= 0.98;
          p.vy *= 0.98;
        }
      }

      p.x += p.vx;
      p.y += p.vy;

      // Wrap around edges
      if (p.x > canvas.width) p.x = 0;
      if (p.x < 0) p.x = canvas.width;
      if (p.y > canvas.height) p.y = 0;
      if (p.y < 0) p.y = canvas.height;
    }

    function drawEdges() {
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < EDGE_MAX_DIST) {
            const opacity = (1 - dist / EDGE_MAX_DIST) * 0.15;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = 'rgba(' + Math.round(edgeCurrent[0]) + ',' + Math.round(edgeCurrent[1]) + ',' + Math.round(edgeCurrent[2]) + ',' + opacity + ')';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
    }

    function drawParticle(p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = particleColorString(p);
      ctx.fill();
    }

    function animate() {
      lerpBg();
      ctx.fillStyle = bgToString(bgCurrent);
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < particles.length; i++) {
        updateParticle(particles[i]);
        lerpParticleColor(particles[i]);
      }

      drawEdges();

      for (let i = 0; i < particles.length; i++) {
        drawParticle(particles[i]);
      }

      animationId = requestAnimationFrame(animate);
    }

    // Mouse interaction
    canvas.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    });

    canvas.addEventListener('mouseleave', () => {
      mouse.x = null;
      mouse.y = null;
    });

    // Debounced resize handler
    let resizeTimeout;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => {
        resizeCanvas();
        initParticles();
      }, 250);
    });

    // Check for reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    resizeCanvas();
    initParticles();

    if (prefersReducedMotion) {
      // Render a single static frame
      ctx.fillStyle = bgToString(bgCurrent);
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawEdges();
      for (let i = 0; i < particles.length; i++) {
        drawParticle(particles[i]);
      }
    } else {
      animate();
    }
  }


  // ===== Smooth Scroll Navigation =====

  const navLinks = document.querySelectorAll('.nav-link');
  navLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const sectionId = link.getAttribute('data-section');
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.pushState(null, '', '#' + sectionId);
      }
      // Close mobile nav on link click
      const navMenu = document.getElementById('nav-menu');
      if (navMenu) {
        navMenu.classList.remove('open');
      }
    });
  });


  // ===== Active Section Highlighting =====

  const sections = document.querySelectorAll('section[id]');
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const id = entry.target.getAttribute('id');
        navLinks.forEach((link) => {
          if (link.getAttribute('data-section') === id) {
            link.classList.add('active');
          } else {
            link.classList.remove('active');
          }
        });
      }
    });
  }, {
    threshold: 0.2,
    rootMargin: '-60px 0px -60% 0px'
  });

  sections.forEach((section) => {
    sectionObserver.observe(section);
  });


  // ===== Scroll Reveal =====

  const revealElements = document.querySelectorAll('.reveal');
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1
  });

  revealElements.forEach((el) => {
    revealObserver.observe(el);
  });


  // ===== Publication Filtering =====

  const filterButtons = document.querySelectorAll('.filter-btn');
  const pubCards = document.querySelectorAll('.pub-card');

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      // Update active button
      filterButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      const filter = btn.getAttribute('data-filter');

      pubCards.forEach((card) => {
        if (filter === 'all') {
          card.classList.remove('hidden');
        } else {
          const tags = card.getAttribute('data-tags') || '';
          if (tags.split(',').map((t) => t.trim()).includes(filter)) {
            card.classList.remove('hidden');
          } else {
            card.classList.add('hidden');
          }
        }
      });
    });
  });


  // ===== Mobile Navigation Toggle =====

  const navToggle = document.getElementById('nav-toggle');
  const navMenu = document.getElementById('nav-menu');

  if (navToggle && navMenu) {
    navToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      navMenu.classList.toggle('open');
    });

    // Close menu when clicking outside
    document.addEventListener('click', (e) => {
      if (!navMenu.contains(e.target) && !navToggle.contains(e.target) && navMenu.classList.contains('open')) {
        navMenu.classList.remove('open');
      }
    });
  }


  // ===== Back to Top =====

  const backToTop = document.getElementById('back-to-top');
  if (backToTop) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 500) {
        backToTop.classList.add('visible');
      } else {
        backToTop.classList.remove('visible');
      }
    });

    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }


  // ===== Terminal Typing Effect =====

  const terminalPrompt = document.querySelector('.terminal-prompt');
  if (terminalPrompt) {
    const cursorSpan = terminalPrompt.querySelector('.cursor');
    // Get only the text node content (not the cursor span)
    const textNodes = Array.from(terminalPrompt.childNodes).filter(n => n.nodeType === Node.TEXT_NODE);
    const fullText = textNodes.map(n => n.textContent).join('');
    // Clear the text nodes but keep the cursor span
    textNodes.forEach(n => n.remove());
    // Insert an empty text node before the cursor
    const typingNode = document.createTextNode('');
    if (cursorSpan) {
      terminalPrompt.insertBefore(typingNode, cursorSpan);
    } else {
      terminalPrompt.appendChild(typingNode);
    }
    let charIndex = 0;

    const typeInterval = setInterval(() => {
      if (charIndex < fullText.length) {
        typingNode.textContent += fullText.charAt(charIndex);
        charIndex++;
      } else {
        clearInterval(typeInterval);
      }
    }, 80);
  }

});
