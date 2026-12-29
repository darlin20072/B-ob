// Segmentos en las historias y GIF en las publicaciones
(() => {
    // 1. Un segmento por cada historia de la persona
    const progress = document.querySelector('.story-viewer-progress');
    const bar = document.getElementById('story-viewer-progress-bar');
    const baseRender = renderCurrentStory;
    renderCurrentStory = function () {
        const total = getCurrentUserStories()?.stories.length || 0;
        if (currentStoryIndex < total) {
            progress.replaceChildren(...Array.from({ length: total }, (_, i) => {
                const segment = document.createElement('span');
                segment.className = 'story-segment' + (i < currentStoryIndex ? ' done' : '');
                if (i === currentStoryIndex) {
                    bar.style.width = '0%';
                    segment.append(bar);
                }
                return segment;
            }));
        }
        baseRender();
    };

    // 2. GIF en publicaciones (sin comprimir, para que no pierdan el movimiento)
    const MAX_CHARS = 900000; // Firestore admite documentos de hasta 1 MB
    function showPreview(source) {
        currentPostCompressedImage = source;
        document.getElementById('post-image-preview').src = source;
        document.getElementById('post-image-preview-container').classList.remove('hidden');
    }

    const baseSelect = handlePostImageSelect;
    handlePostImageSelect = function (event) {
        const file = event.target.files[0];
        if (file?.type !== 'image/gif') return baseSelect(event);
        event.target.value = '';
        const reader = new FileReader();
        reader.onload = () => {
            if (reader.result.length > MAX_CHARS) return alert('Ese GIF pesa demasiado (máximo unos 650 KB). Usa el botón "Enlace GIF".');
            showPreview(reader.result);
        };
        reader.readAsDataURL(file);
    };

    const linkButton = document.createElement('button');
    linkButton.type = 'button';
    linkButton.innerHTML = '<i class="bi bi-filetype-gif"></i> Enlace GIF';
    linkButton.onclick = () => {
        const text = prompt('Pega el enlace directo del GIF (https://...)')?.trim();
        if (!text) return;
        let url;
        try { url = new URL(text); } catch (e) { return alert('Ese enlace no es válido.'); }
        if (url.protocol !== 'https:' || url.href.length > 2000) return alert('El enlace debe empezar con https://');
        const test = new Image();
        test.onload = () => showPreview(url.href);
        test.onerror = () => alert('Ese enlace no abre una imagen. Copia la dirección del GIF, no la de la página.');
        test.src = url.href;
    };
    document.querySelector('.create-tools .char-count').before(linkButton);
})();