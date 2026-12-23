(function () {
  const photos = window.photos;
  if (!Array.isArray(photos)) {
    console.error('photos.js invalide — relancez photos.py');
    return;
  }

  const tagOrder = ['Astrophotographie', 'Bordeaux', 'Paris', 'Berlin', 'Chamonix', 'Hamburg', 'Blois', 'Pologne', 'misc'];
  const rank = tag => (tagOrder.indexOf(tag) + tagOrder.length + 1) % (tagOrder.length + 1);
  const gallery = document.getElementById('gallery');
  const filters = document.getElementById('tag-filters');

  // Une vignette par photo, créée une seule fois. L'emplacement est réservé par
  // aspect-ratio ; le navigateur charge l'image à l'approche de l'écran.
  const items = [...photos].sort((a, b) => rank(a.tag) - rank(b.tag)).map((photo, i) => {
    const link = document.createElement('a');
    link.className = 'gallery-item';
    link.href = photo.full;
    link.style.aspectRatio = photo.w + ' / ' + photo.h;

    const img = document.createElement('img');
    const reveal = () => link.classList.add('loaded');
    img.addEventListener('load', reveal);
    img.addEventListener('error', reveal);
    img.className = 'gallery-img';
    img.alt = 'Photo ' + photo.tag;
    img.loading = i < 6 ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.sizes = '(max-width: 500px) 94vw, (max-width: 800px) 48vw, 384px';
    img.srcset = photo.small + ' 400w, ' + photo.medium + ' 800w';
    img.src = photo.medium;

    link.appendChild(img);
    return { photo, link, img };
  });

  let visible = items;
  let activeTag = null;
  let masonry = null;

  // Adresses : #paris (filtre), #paris/1-41 (photo dans ce filtre),
  // #photo/paris/1-41 (photo dans la galerie complète)
  const idOf = photo => photo.full.split('/').slice(-2).join('/').replace(/\.webp$/, '');
  const slugOf = tag => idOf(photos.find(photo => photo.tag === tag)).split('/')[0];
  const urlFor = photo => location.pathname + location.search
    + (photo ? (activeTag ? '#' : '#photo/') + idOf(photo) : activeTag ? '#' + slugOf(activeTag) : '');

  function readHash() {
    const parts = location.hash.slice(1).split('/');
    const all = parts[0] === 'photo';
    if (all) parts.shift();
    const inTag = photos.filter(photo => idOf(photo).split('/')[0] === parts[0]);
    return {
      tag: all || !inTag.length ? null : inTag[0].tag,
      photo: inTag.find(photo => idOf(photo) === parts.join('/')) || null
    };
  }

  function display(tag) {
    activeTag = tag;
    filters.querySelectorAll('.tag-btn').forEach(btn => btn.classList.toggle('active', btn.textContent === tag));
    visible = tag ? items.filter(item => item.photo.tag === tag) : items;
    if (masonry) masonry.destroy();
    const sizer = document.createElement('div');
    sizer.className = 'gallery-sizer';
    gallery.replaceChildren(sizer, ...visible.map(item => item.link));
    masonry = new Masonry(gallery, {
      itemSelector: '.gallery-item',
      columnWidth: '.gallery-sizer',
      percentPosition: true,
      gutter: 16
    });
  }

  [...new Set(photos.map(photo => photo.tag))].sort().forEach(tag => {
    const btn = document.createElement('button');
    btn.className = 'tag-btn';
    btn.textContent = tag;
    btn.addEventListener('click', () => {
      display(activeTag === tag ? null : tag);
      history.replaceState(null, '', urlFor(null));
    });
    filters.appendChild(btn);
  });

  // Visionneuse plein écran (PhotoSwipe)
  gallery.addEventListener('click', event => {
    const link = event.target.closest('.gallery-item');
    // laisse Ctrl/Cmd/Maj + clic ouvrir la photo dans un onglet
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const index = visible.findIndex(item => item.link === link);
    history.pushState({ viewer: true }, '', urlFor(visible[index].photo));
    openViewer(index);
  });

  let viewer = null;

  // Aligne le filtre et la visionneuse sur l'adresse (Retour, Avancer, lien partagé)
  function followHash() {
    const { tag, photo } = readHash();
    if (viewer && (viewer.isDestroying || !photo || tag !== activeTag)) {
      viewer.closedByHistory = true;
      viewer.close();
      return; // la suite est reprise une fois la visionneuse fermée
    }
    if (!masonry || tag !== activeTag) display(tag);
    if (!photo) return;
    const index = visible.findIndex(item => item.photo === photo);
    if (viewer) {
      viewer.goTo(index);
    } else {
      visible[index].link.scrollIntoView({ block: 'center' });
      openViewer(index);
    }
  }
  window.addEventListener('popstate', followHash);

  function openViewer(index) {
    const pswp = new PhotoSwipe({
      dataSource: visible.map(({ photo, link, img }) => ({
        src: photo.full,
        msrc: img.naturalWidth ? img.currentSrc : undefined,
        width: photo.w,
        height: photo.h,
        alt: img.alt,
        element: link
      })),
      index: index,
      bgOpacity: 0.92,
      // marge autour de la photo, pour garder une zone où cliquer pour sortir
      paddingFn: (viewport, data, index) => {
        const x = Math.round(viewport.x * 0.06);
        const y = Math.round(viewport.y * 0.07);
        const exif = visible[index].photo.exif ? (viewport.x <= 600 ? 60 : 52) : 0;
        return { top: y, bottom: Math.max(y, exif), left: x, right: x };
      },
      // taille réelle du cadre : window.innerHeight est faux pendant que le téléphone tourne
      getViewportSizeFn: (options, viewer) => {
        const frame = viewer && viewer.element;
        return frame && frame.clientHeight
          ? { x: frame.clientWidth, y: frame.clientHeight }
          : undefined;
      },
      showHideAnimationType: 'zoom',
      wheelToZoom: true,
      // clic / tap hors de la photo : fermer
      bgClickAction: 'close',
      tapAction: (point, event) => {
        if (event.target.classList.contains('pswp__img')) {
          pswp.element.classList.toggle('pswp--ui-visible');
        } else {
          pswp.close();
        }
      },
      closeTitle: 'Fermer (Échap)',
      zoomTitle: 'Zoomer',
      arrowPrevTitle: 'Photo précédente',
      arrowNextTitle: 'Photo suivante',
      errorMsg: "L'image n'a pas pu être chargée"
    });
    viewer = pswp;
    addLandscapeMode(pswp);
    addExif(pswp);
    pswp.on('change', () => {
      if (!pswp.isDestroying) history.replaceState(history.state, '', urlFor(visible[pswp.currIndex].photo));
    });
    // fermeture par la croix, Échap ou le fond : on retire l'entrée d'historique,
    // sauf si la photo vient d'un lien direct (reculer ferait quitter le site)
    pswp.on('close', () => {
      if (pswp.closedByHistory) return;
      if (history.state && history.state.viewer) history.back();
      else history.replaceState(null, '', urlFor(null));
    });
    pswp.on('destroy', () => {
      viewer = null;
      if (pswp.closedByHistory) followHash();
    });
    pswp.init();

    const frameObserver = new ResizeObserver(() => pswp.updateSize());
    frameObserver.observe(pswp.element);
    pswp.on('destroy', () => frameObserver.disconnect());
  }

  // Réglages de prise de vue, toujours visibles sous la photo (voir exif.toml)
  function addExif(pswp) {
    pswp.on('uiRegister', () => pswp.ui.registerElement({
      name: 'exif',
      appendTo: 'root',
      onInit: line => {
        pswp.on('change', () => { line.textContent = visible[pswp.currIndex].photo.exif || ''; });
        pswp.on('close', () => line.classList.add('is-closing'));
      }
    }));
  }

  // Mode paysage : sur un téléphone tenu à la verticale, un bouton tourne les
  // photos horizontales de 90°. PhotoSwipe reçoit des dimensions inversées, donc
  // le zoom et le déplacement restent justes ; seule l'image est pivotée en CSS.
  function addLandscapeMode(pswp) {
    const portraitPhone = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
    let wanted = false;

    const isHorizontal = index => {
      const { photo } = visible[index];
      return photo.w > photo.h;
    };
    const isRotated = index => wanted && portraitPhone.matches && isHorizontal(index);

    pswp.addFilter('itemData', (data, index) => isRotated(index)
      ? { ...data, width: data.height, height: data.width, msrc: undefined, rotated: true }
      : data);

    pswp.on('imageSizeChange', ({ content, width, height }) => {
      if (!content.data.rotated) return;
      Object.assign(content.element.style, {
        width: height + 'px',
        height: width + 'px',
        transformOrigin: '0 0',
        transform: 'translateX(' + width + 'px) rotate(90deg)'
      });
    });

    const refresh = () => {
      const current = pswp.currIndex;
      visible.forEach((_, i) => pswp.contentLoader.removeByIndex(i));
      new Set([current, pswp.getLoopedIndex(current - 1), pswp.getLoopedIndex(current + 1)])
        .forEach(i => pswp.refreshSlideContent(i));
    };

    // téléphone tourné pendant la visite : la photo se remet d'elle-même à l'endroit
    const onTurn = () => { if (pswp.isOpen) refresh(); };
    portraitPhone.addEventListener('change', onTurn);
    pswp.on('destroy', () => portraitPhone.removeEventListener('change', onTurn));

    // l'animation vers la vignette n'a pas de sens avec une photo pivotée
    pswp.on('close', () => {
      if (isRotated(pswp.currIndex)) pswp.options.showHideAnimationType = 'fade';
    });

    pswp.on('uiRegister', () => pswp.ui.registerElement({
      name: 'rotate',
      title: 'Pivoter en paysage',
      order: 9,
      isButton: true,
      html: '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 32 32" width="32" height="32">'
        + '<path d="M22.6 10.6A9 9 0 1 0 25 17h-2.6a6.4 6.4 0 1 1-1.7-4.4L17.5 16H26V7.2z"/></svg>',
      onInit: button => {
        pswp.on('change', () => {
          button.hidden = !(portraitPhone.matches && isHorizontal(pswp.currIndex));
          button.setAttribute('aria-pressed', String(wanted));
        });
      },
      onClick: () => {
        wanted = !wanted;
        refresh();
      }
    }));
  }

  followHash();

  // Lecteur Bandcamp : chargé une fois la page affichée
  const loadPlayer = () => document.querySelectorAll('iframe[data-src]').forEach(frame => {
    frame.src = frame.dataset.src;
  });
  if (document.readyState === 'complete') loadPlayer();
  else window.addEventListener('load', loadPlayer);
})();
