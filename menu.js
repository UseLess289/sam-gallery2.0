// Île « Projets » : le bouton s'agrandit pour contenir la liste (animation : Motion)
(function () {
  const island = document.getElementById('projects');
  const toggle = island.querySelector('.island__toggle');
  const list = island.querySelector('.island__list');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const spring = { type: MotionMini.spring, visualDuration: 0.28, bounce: 0.12 };

  let running = [];

  function setOpen(open) {
    if (open === (toggle.getAttribute('aria-expanded') === 'true')) return;

    // taille et opacité actuelles, même au milieu d'une animation
    const from = island.getBoundingClientRect();
    const fromOpacity = island.classList.contains('is-open') ? Number(getComputedStyle(list).opacity) : 0;
    running.forEach(animation => animation.cancel());
    running = [];
    island.removeAttribute('style');
    list.removeAttribute('style');

    toggle.setAttribute('aria-expanded', String(open));
    island.classList.add('is-open');
    const full = island.getBoundingClientRect();
    const listWidth = list.offsetWidth;
    const to = open ? full : toggle.getBoundingClientRect();

    if (reduced.matches) {
      island.classList.toggle('is-open', open);
      return;
    }

    // largeur figée : le texte ne se recompose pas pendant l'animation
    list.style.width = listWidth + 'px';
    // liens inertes dès le début de la fermeture
    list.inert = !open;

    const current = running = [
      MotionMini.animate(island, {
        width: [from.width + 'px', to.width + 'px'],
        height: [from.height + 'px', to.height + 'px']
      }, spring),
      MotionMini.animate(list, { opacity: [fromOpacity, open ? 1 : 0] }, { duration: open ? 0.25 : 0.12 })
    ];
    Promise.all(current.map(animation => animation.finished)).then(() => {
      if (running !== current) return;
      running = [];
      current.forEach(animation => animation.cancel());
      island.classList.toggle('is-open', open);
      // retour aux tailles automatiques, pour suivre les changements de fenêtre
      island.removeAttribute('style');
      list.removeAttribute('style');
    }, () => {});
  }

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  island.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    setOpen(false);
    toggle.focus();
  });
})();
