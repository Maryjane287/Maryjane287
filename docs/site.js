(function () {
  // Lightbox for every zoomable image
  var lb = document.getElementById('lb');
  var img = document.getElementById('lbImg');
  var closeBtn = document.getElementById('lbClose');
  var last = null;
  document.querySelectorAll('button[data-full]').forEach(function (b) {
    b.addEventListener('click', function () {
      last = b;
      img.src = b.dataset.full;
      var inner = b.querySelector('img');
      img.alt = inner ? inner.alt : '';
      lb.hidden = false;
      closeBtn.focus();
    });
  });
  function close() { lb.hidden = true; if (last) last.focus(); }
  closeBtn.addEventListener('click', close);
  lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !lb.hidden) close(); });

  // Reveal on scroll
  var els = document.querySelectorAll('.reveal, .p-head, .cs-grid, .pp-grid, .br-grid, .card, .tk, .steps li, .ev');
  if (!('IntersectionObserver' in window)) { document.documentElement.classList.add('js-off'); return; }
  els.forEach(function (el) { el.classList.add('reveal'); });
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  els.forEach(function (el, i) {
    el.style.transitionDelay = (i % 3) * 90 + 'ms';
    io.observe(el);
  });
})();
