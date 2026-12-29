// Mejoras de comodidad. Va después de social.js
(() => {
    const dockButtons = document.querySelectorAll('.dock-btn');
    const workspace = document.querySelector('.workspace');
    const nav = document.querySelector('.dock-nav');
    const postInput = document.getElementById('post-text-input');

    // 1. Barra "¿Qué está pasando?" en Inicio
    const quick = document.createElement('button');
    quick.type = 'button';
    quick.className = 'quick-post';
    quick.innerHTML = '<img alt=""><span>¿Qué está pasando?</span><i class="bi bi-image"></i>';
    document.querySelector('#sec-feed .posts-section').before(quick);
    quick.onclick = () => {
        switchSection('create', dockButtons[2]);
        postInput.focus();
    };

    const myAvatar = document.getElementById('profile-view-avatar');
    const quickAvatar = quick.querySelector('img');
    const copyAvatar = () => {
        const src = myAvatar.getAttribute('src');
        if (src) quickAvatar.src = src;
    };
    new MutationObserver(copyAvatar).observe(myAvatar, { attributes: true, attributeFilter: ['src'] });
    copyAvatar();

    // 2. Perfil más limpio: banner y biografía dentro de "Personalizar perfil"
    const custom = document.createElement('details');
    custom.className = 'profile-custom';
    custom.innerHTML = '<summary><i class="bi bi-pencil-square"></i> Personalizar perfil</summary>';
    const banner = document.querySelector('#sec-profile .banner-editor');
    banner.before(custom);
    custom.append(document.querySelector('#sec-profile .profile-edit-card'), banner);

    // 3. Tocar la pestaña en la que ya estás te sube al inicio
    nav.addEventListener('click', e => {
        const button = e.target.closest('.dock-btn');
        document.body.classList.remove('dock-hidden');
        if (button?.classList.contains('active')) {
            document.querySelector('.section-view.active')?.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, true);

    // 4. La barra inferior se esconde al bajar y vuelve al subir
    const lastScroll = new WeakMap();
    workspace.addEventListener('scroll', e => {
        const box = e.target;
        if (!box.classList?.contains('section-view')) return;
        const previous = lastScroll.get(box) || 0;
        const current = box.scrollTop;
        if (Math.abs(current - previous) < 8) return;
        const atEnd = box.scrollHeight - current - box.clientHeight < 40;
        document.body.classList.toggle('dock-hidden', current > previous && current > 80 && !atEnd);
        lastScroll.set(box, current);
    }, true);

    // 5. Ctrl + Enter publica
    postInput.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            createPost();
        }
    });
})();