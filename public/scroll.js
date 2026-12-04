// Scroll suave com a rodinha do mouse: em vez do pulo seco de cada "clique" da rodinha, a página
// desliza até o destino, desacelerando no fim. Só em computador com mouse (no celular o toque já
// é suave) e nunca para quem pediu "reduzir movimento" no sistema.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(pointer: fine)').matches) return;
  const root = document.scrollingElement || document.documentElement;
  const SUAVE = 0.14; // quanto anda do que falta a cada quadro de 60 Hz (menor = mais macio e mais lento)
  let pos = 0, target = 0, raf = 0, last = 0;
  const max = () => root.scrollHeight - innerHeight;
  const ir = (y) => scrollTo({ top: y, behavior: 'instant' });

  // algo dentro da página que rola sozinho (lista, diálogo, caixa de texto): deixa o navegador cuidar
  function rolaPorDentro(node, dy) {
    for (let n = node; n && n.nodeType === 1 && n !== document.body && n !== root; n = n.parentElement) {
      if (n.scrollHeight <= n.clientHeight + 1) continue;
      const oy = getComputedStyle(n).overflowY;
      if (oy !== 'auto' && oy !== 'scroll') continue;
      if (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0) return true;
    }
    return false;
  }

  function quadro(t) {
    const dt = last ? Math.min(64, t - last) : 16.7;
    last = t;
    // o mesmo movimento em 60, 120 ou 144 Hz: o passo depende do tempo, não do número de quadros
    pos += (target - pos) * (1 - Math.pow(1 - SUAVE, dt / 16.7));
    if (Math.abs(target - pos) < 0.5) pos = target;
    ir(pos);
    if (pos !== target) raf = requestAnimationFrame(quadro);
    else { raf = 0; last = 0; }
  }

  addEventListener('wheel', (e) => {
    // zoom (Ctrl), rolagem para o lado e o que alguém já tratou ficam com o navegador
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (max() <= 0 || rolaPorDentro(e.target, e.deltaY)) return;
    e.preventDefault();
    if (!raf) pos = target = scrollY;
    const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1);
    target = Math.max(0, Math.min(max(), target + dy));
    if (!raf) raf = requestAnimationFrame(quadro);
  }, { passive: false });

  // rolou de outro jeito (teclado, barra de rolagem, link, código da página): segue de onde parou
  addEventListener('scroll', () => {
    if (!raf) { pos = target = scrollY; return; }
    if (Math.abs(scrollY - pos) > 3) { cancelAnimationFrame(raf); raf = 0; last = 0; pos = target = scrollY; }
  }, { passive: true });
})();
