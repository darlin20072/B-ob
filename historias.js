// Editor de historias: fondo, textos e imágenes
(() => {
    const W = 720, H = 1280;
    const BACKGROUNDS = [['#1d9bf0', '#3a38ac'], ['#ff9a5a', '#d6336c'], ['#38e8b0', '#2458c6'], ['#b86bff', '#3b1d70'], ['#000000', '#000000'], ['#ffffff', '#ffffff']];
    const FONTS = { Moderna: 'system-ui, sans-serif', Elegante: 'Georgia, serif', Divertida: '"Comic Sans MS", "Comic Neue", cursive', Fuerte: 'Impact, "Arial Black", sans-serif', Máquina: '"Courier New", monospace' };

    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.className = 'story-editor';
    dialog.innerHTML = `
        <div class="se-top">
            <button type="button" data-act="close" aria-label="Cerrar"><i class="bi bi-x-lg"></i></button>
            <button type="button" class="se-publish" data-act="publish">Publicar historia</button>
        </div>
        <div class="se-stage"><canvas width="${W}" height="${H}"></canvas></div>
        <div class="se-panel">
            <div class="se-row se-tools">
                <button type="button" data-act="text"><i class="bi bi-type"></i> Texto</button>
                <button type="button" data-act="image"><i class="bi bi-image"></i> Imagen</button>
                <button type="button" data-act="video"><i class="bi bi-camera-video"></i> Video</button>
            </div>
            <div class="se-row se-backgrounds">
                <label>Fondo <input type="color" data-bg="0" aria-label="Color 1 del fondo"><input type="color" data-bg="1" aria-label="Color 2 del fondo"></label>
            </div>
            <textarea rows="2" maxlength="300" placeholder="Escribe aquí..." hidden></textarea>
            <div class="se-row se-text" hidden>
                <select aria-label="Tipo de letra">${Object.keys(FONTS).map(f => `<option>${f}</option>`).join('')}</select>
                <label>Color <input type="color" data-text="color"></label>
                <label><input type="checkbox" data-text="box"> Resaltar</label>
            </div>
            <div class="se-row se-item" hidden>
                <button type="button" data-act="smaller" aria-label="Más pequeño"><i class="bi bi-dash-lg"></i></button>
                <button type="button" data-act="bigger" aria-label="Más grande"><i class="bi bi-plus-lg"></i></button>
                <button type="button" data-act="rotate" aria-label="Girar"><i class="bi bi-arrow-clockwise"></i></button>
                <button type="button" data-act="front" aria-label="Traer al frente"><i class="bi bi-front"></i></button>
                <button type="button" data-act="delete" aria-label="Eliminar"><i class="bi bi-trash"></i></button>
            </div>
        </div>
        <input type="file" accept="image/*" hidden>`;

    const $ = selector => dialog.querySelector(selector);
    const canvas = $('canvas'), ctx = canvas.getContext('2d');
    const textBox = $('textarea'), fontSelect = $('select'), imageInput = $('input[type="file"]');
    const colorInput = $('[data-text="color"]'), boxInput = $('[data-text="box"]');
    const bgInputs = dialog.querySelectorAll('[data-bg]');
    let items = [], background = [...BACKGROUNDS[0]], selected = null;

    BACKGROUNDS.forEach(colors => {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'se-swatch';
        swatch.style.background = `linear-gradient(160deg, ${colors.join(', ')})`;
        swatch.setAttribute('aria-label', 'Fondo ' + colors.join(' y '));
        swatch.onclick = () => setBackground(colors);
        $('.se-backgrounds').append(swatch);
    });

    function setBackground(colors) {
        background = [...colors];
        bgInputs.forEach((input, i) => input.value = background[i]);
        draw();
    }
    bgInputs.forEach((input, i) => input.oninput = () => { background[i] = input.value; draw(); });

    function wrap(text) {
        const lines = [];
        text.split('\n').forEach(paragraph => {
            let line = '';
            paragraph.split(' ').forEach(word => {
                const test = line ? `${line} ${word}` : word;
                if (ctx.measureText(test).width <= 620) { line = test; return; }
                if (line) lines.push(line);
                line = '';
                for (const letter of word) {
                    if (ctx.measureText(line + letter).width > 620) { lines.push(line); line = ''; }
                    line += letter;
                }
            });
            lines.push(line);
        });
        return lines;
    }

    function draw(showSelection = true) {
        const gradient = ctx.createLinearGradient(0, 0, W * .4, H);
        gradient.addColorStop(0, background[0]);
        gradient.addColorStop(1, background[1]);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, W, H);

        items.forEach(item => {
            ctx.save();
            ctx.translate(item.x, item.y);
            ctx.rotate(item.angle);
            ctx.scale(item.scale, item.scale);
            if (item.img) {
                item.w = item.img.width;
                item.h = item.img.height;
                ctx.drawImage(item.img, -item.w / 2, -item.h / 2);
            } else {
                ctx.font = `bold 56px ${FONTS[item.font]}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const lines = wrap(item.text);
                item.w = Math.max(80, ...lines.map(l => ctx.measureText(l).width)) + 40;
                item.h = lines.length * 70 + 20;
                if (item.box) {
                    const n = parseInt(item.color.slice(1), 16);
                    const light = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140;
                    ctx.fillStyle = light ? '#000b' : '#fffd';
                    ctx.fillRect(-item.w / 2, -item.h / 2, item.w, item.h);
                }
                ctx.fillStyle = item.color;
                lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * 70));
            }
            if (showSelection && item === selected) {
                ctx.lineWidth = 3 / item.scale;
                ctx.setLineDash([12 / item.scale]);
                ctx.strokeStyle = '#fff';
                ctx.strokeRect(-item.w / 2, -item.h / 2, item.w, item.h);
            }
            ctx.restore();
        });
    }

    function select(item) {
        selected = item;
        const isText = Boolean(item && !item.img);
        $('.se-item').hidden = !item;
        $('.se-text').hidden = textBox.hidden = !isText;
        $('.se-backgrounds').hidden = Boolean(item);
        if (isText) {
            textBox.value = item.text;
            fontSelect.value = item.font;
            colorInput.value = item.color;
            boxInput.checked = item.box;
        }
        draw();
    }

    function add(data) {
        const item = { x: W / 2, y: H / 2, scale: 1, angle: 0, ...data };
        items.push(item);
        select(item);
    }

    textBox.oninput = () => { selected.text = textBox.value; draw(); };
    fontSelect.onchange = () => { selected.font = fontSelect.value; draw(); };
    colorInput.oninput = () => { selected.color = colorInput.value; draw(); };
    boxInput.onchange = () => { selected.box = boxInput.checked; draw(); };

    imageInput.onchange = () => {
        const file = imageInput.files[0];
        imageInput.value = '';
        if (!file) return;
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            add({ img, scale: Math.min(600 / img.width, 1000 / img.height) });
        };
        img.onerror = () => alert('No se pudo abrir la imagen.');
        img.src = url;
    };

    // Arrastrar con un dedo; agrandar y girar con dos
    const pointers = new Map();
    const point = e => {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
    };
    const hit = p => [...items].reverse().find(item => {
        const dx = p.x - item.x, dy = p.y - item.y;
        const cos = Math.cos(item.angle), sin = Math.sin(item.angle);
        return Math.abs(dx * cos + dy * sin) <= item.w * item.scale / 2 &&
            Math.abs(dy * cos - dx * sin) <= item.h * item.scale / 2;
    });
    canvas.onpointerdown = e => {
        canvas.setPointerCapture(e.pointerId);
        const p = point(e);
        pointers.set(e.pointerId, p);
        if (pointers.size === 1) select(hit(p) || null);
    };
    canvas.onpointermove = e => {
        if (!pointers.has(e.pointerId)) return;
        const before = [...pointers.values()];
        const old = pointers.get(e.pointerId), p = point(e);
        pointers.set(e.pointerId, p);
        if (!selected) return;
        if (pointers.size === 1) {
            selected.x += p.x - old.x;
            selected.y += p.y - old.y;
        } else {
            const [a, b] = before, [c, d] = [...pointers.values()];
            selected.scale *= Math.hypot(d.x - c.x, d.y - c.y) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
            selected.angle += Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(b.y - a.y, b.x - a.x);
        }
        draw();
    };
    canvas.onpointerup = canvas.onpointercancel = e => pointers.delete(e.pointerId);

    function publish() {
        if (!items.some(i => i.img || i.text.trim())) return alert('Agrega un texto o una imagen.');
        draw(false);
        let quality = .8, data = canvas.toDataURL('image/jpeg', quality);
        // Firestore admite documentos de hasta 1 MB
        while (data.length > 900000 && quality > .3) data = canvas.toDataURL('image/jpeg', quality -= .1);
        uploadStory(data, 'image');
        dialog.close();
    }

    const actions = {
        close: () => (!items.length || confirm('¿Descartar esta historia?')) && dialog.close(),
        publish,
        text: () => { add({ text: 'Tu texto', font: 'Moderna', color: '#ffffff', box: false }); textBox.focus(); textBox.select(); },
        image: () => imageInput.click(),
        video: () => { dialog.close(); document.getElementById('story-image-input').click(); },
        smaller: () => { selected.scale /= 1.15; draw(); },
        bigger: () => { selected.scale *= 1.15; draw(); },
        rotate: () => { selected.angle += Math.PI / 12; draw(); },
        front: () => { items.push(...items.splice(items.indexOf(selected), 1)); draw(); },
        delete: () => { items.splice(items.indexOf(selected), 1); select(null); }
    };
    dialog.addEventListener('click', e => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (act) actions[act]();
    });
    // Escape pide confirmación igual que la X
    dialog.addEventListener('cancel', e => { e.preventDefault(); actions.close(); });
    auth.onAuthStateChanged(user => { if (!user) dialog.close(); });

    document.querySelector('.story-create').onclick = () => {
        if (!currentUserData) return alert('Debes iniciar sesión para publicar una historia.');
        items = [];
        dialog.showModal();
        select(null);
        setBackground(BACKGROUNDS[0]);
    };
})();