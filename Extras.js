// Carga por tandas, hashtags, menciones, guardados, chat y limpieza de historias
const PAGE = 15;
let feedLimit = PAGE, feedStops = [], feedDocs = [], ownDocs = [], repostDocs = [];
let feedFilter = null; // { title, docs }
let savedIds = new Set();
let extraStops = [];

const ms = t => t?.toMillis ? t.toMillis() : Date.now();
const newest = (a, b) => ms(b.data().createdAt) - ms(a.data().createdAt);

// ---------- Publicaciones por tandas ----------
function listenFeed() {
    const old = feedStops[0];
    feedStops[0] = db.collection('posts').orderBy('createdAt', 'desc').limit(feedLimit)
        .onSnapshot(s => { feedDocs = s.docs; drawFeed(); });
    if (old) old(); // se cierra después para reutilizar lo ya descargado
}

function loadPosts() {
    feedStops.forEach(stop => stop());
    feedStops = [];
    feedLimit = PAGE;
    feedFilter = null;
    listenFeed();
    const me = auth.currentUser.uid;
    const posts = db.collection('posts');
    feedStops.push(posts.where('uid', '==', me).onSnapshot(s => { ownDocs = s.docs; drawMine(); }));
    feedStops.push(posts.where('reposts', 'array-contains', me).onSnapshot(s => { repostDocs = s.docs; drawMine(); }));
}

function drawFeed() {
    const box = document.getElementById('global-posts-container');
    box.innerHTML = '';
    if (feedFilter) {
        const bar = document.createElement('div');
        bar.className = 'filter-bar';
        bar.innerHTML = '<strong></strong><button type="button" class="btn-secondary">Ver todo</button>';
        bar.firstChild.textContent = feedFilter.title;
        bar.lastChild.onclick = () => { feedFilter = null; drawFeed(); };
        box.appendChild(bar);
    }
    const docs = feedFilter ? feedFilter.docs : feedDocs;
    docs.forEach(d => renderPostCard(d.id, d.data(), box));
    if (!docs.length) box.insertAdjacentHTML('beforeend', '<p class="empty-state">No hay publicaciones aquí.</p>');
    if (!feedFilter && feedDocs.length >= feedLimit) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'btn-secondary load-more';
        more.textContent = 'Cargar más';
        more.onclick = () => { more.disabled = true; feedLimit += PAGE; listenFeed(); };
        box.appendChild(more);
    }
}

function drawMine() {
    const box = document.getElementById('my-profile-posts-container');
    const me = auth.currentUser?.uid;
    const all = new Map([...ownDocs, ...repostDocs].map(d => [d.id, d]));
    const pin = d => d.data().uid === me && d.data().pinned ? 1 : 0;
    box.innerHTML = all.size ? '' : '<p class="empty-state">Aún no has publicado nada.</p>';
    [...all.values()].sort((a, b) => pin(b) - pin(a) || newest(a, b))
        .forEach(d => renderPostCard(d.id, d.data(), box, d.data().uid === me ? null : 'Reposteado por ti'));
}

function showFiltered(title, docs) {
    feedFilter = { title, docs };
    switchSection('feed', document.querySelector('.dock-btn'));
    drawFeed();
    document.getElementById('global-posts-container').scrollIntoView();
}

// ---------- Hashtags y menciones ----------
const words = (text, sign) => [...new Set([...text.matchAll(new RegExp(`(?:^|\\s)${sign}([\\p{L}\\p{N}_]+(?:\\.[\\p{L}\\p{N}_]+)*)`, 'gu'))].map(m => m[1]))];
const extractTags = text => words(text, '#').map(t => t.toLowerCase());

// Reconoce nombres completos (con espacios o símbolos) y luego palabras sueltas
const WORD = '[\\p{L}\\p{N}_]+(?:\\.[\\p{L}\\p{N}_]+)*';
const escapeRegex = t => t.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
function tokenRegex(transform) {
    const names = userList.map(u => u.username).filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map(n => escapeRegex(transform(n)));
    return new RegExp(`(^|\\s)(?:(@)(${[...names, WORD].join('|')})(?![\\p{L}\\p{N}_])|(#)(${WORD}))`, 'giu');
}

function linkify(el, text) {
    el.innerHTML = escapeHTML(text).replace(tokenRegex(escapeHTML), (all, space, at, name, hash, tag) =>
        `${space}<a class="text-link" data-sign="${at || hash}" data-word="${name || tag}">${at || hash}${name || tag}</a>`);
}

async function findUser(name) {
    const known = userList.find(u => u.username === name)
        || userList.find(u => u.username.toLowerCase() === name.toLowerCase());
    if (known) return known.uid;
    const s = await db.collection('users').where('username', '==', name).limit(1).get();
    return s.empty ? null : s.docs[0].id;
}

function sendMentions(text, refId) {
    [...new Set([...text.matchAll(tokenRegex(n => n))].map(m => m[3]).filter(Boolean))].slice(0, 5).forEach(async name => {
        const uid = await findUser(name);
        if (uid && uid !== currentUserData.uid) notify(uid, 'mention', `${refId}_${uid}`);
    });
}
NOTIF_TYPES.mention = ['bi-at', 'te mencionó', 'n_comment'];

document.addEventListener('click', async event => {
    const link = event.target.closest('.text-link');
    if (!link) return;
    const { sign, word } = link.dataset;
    if (sign === '@') {
        const uid = await findUser(word);
        return uid ? viewUserProfile(uid) : alert('Ese usuario no existe.');
    }
    const s = await db.collection('posts').where('tags', 'array-contains', word.toLowerCase()).limit(50).get();
    showFiltered('#' + word, s.docs.sort(newest));
});

const baseAddComment = addComment;
addComment = function (postId, button) {
    const text = button.parentElement.querySelector('input').value.trim();
    if (!text || button.disabled) return;
    baseAddComment(postId, button);
    sendMentions(text, `${postId}_${Date.now()}`);
};

const baseBuildComment = buildComment;
buildComment = function (postId, doc, card) {
    const item = baseBuildComment(postId, doc, card);
    linkify(item.querySelector('p'), doc.data().text || '');
    return item;
};

// ---------- Guardados ----------
const savedRef = () => db.collection('users').doc(auth.currentUser.uid).collection('saved');

function paintSaved() {
    document.querySelectorAll('.save-btn').forEach(b => {
        const on = savedIds.has(b.dataset.id);
        b.innerHTML = `<i class="bi bi-bookmark${on ? '-fill' : ''}"></i>`;
        b.setAttribute('aria-label', on ? 'Quitar de guardados' : 'Guardar');
    });
}

const baseRender = renderPostCard;
renderPostCard = function (postId, data, container, label) {
    baseRender(postId, data, container, label);
    const card = container.lastElementChild;
    linkify(card.querySelector('.tweet-body'), data.text || '');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tweet-action-btn save-btn';
    b.dataset.id = postId;
    b.onclick = () => (savedIds.has(postId)
        ? savedRef().doc(postId).delete()
        : savedRef().doc(postId).set({ at: firebase.firestore.FieldValue.serverTimestamp() })
    ).catch(() => alert('No se pudo guardar. Revisa las reglas de Firestore.'));
    card.querySelector('.tweet-footer').appendChild(b);
    paintSaved();
};

async function showSaved() {
    const s = await savedRef().orderBy('at', 'desc').limit(50).get();
    const docs = await Promise.all(s.docs.map(d => db.collection('posts').doc(d.id).get()));
    showFiltered('Guardados', docs.filter(d => d.exists));
}
const savedButton = document.createElement('button');
savedButton.type = 'button';
savedButton.className = 'btn-secondary saved-open';
savedButton.innerHTML = '<i class="bi bi-bookmark"></i> Ver guardados';
savedButton.onclick = showSaved;
document.querySelector('#sec-profile .stats-row').after(savedButton);

// ---------- Historias vencidas ----------
async function purgeStories() {
    try {
        const limit = firebase.firestore.Timestamp.fromMillis(Date.now() - 24 * 3600 * 1000 - 300000);
        const s = await db.collection('stories').where('createdAt', '<', limit).limit(30).get();
        await Promise.allSettled(s.docs.map(d => d.ref.delete()));
    } catch (e) { console.error('No se pudieron borrar historias vencidas:', e); }
}

// ---------- Chat: fotos, sin leer, visto y escribiendo ----------
const chatIdWith = uid => [auth.currentUser.uid, uid].sort().join('_');
const chatState = new Map(); // uid del amigo -> datos del chat
let chatStops = new Map(), lastMessages = [], typingTimer, typingSent = 0;
const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
const chatRef = uid => db.collection('chats').doc(chatIdWith(uid));
const touchChat = uid => chatRef(uid).set({ last: { sender: auth.currentUser.uid, at: stamp() } }, { merge: true });

const chatOpen = uid => currentActiveChatUser?.uid === uid && !document.hidden &&
    document.getElementById('sec-chat').classList.contains('active');

function isUnread(uid) {
    const c = chatState.get(uid), me = auth.currentUser?.uid;
    return Boolean(c?.last?.at && c.last.sender !== me && (!c.read?.[me] || ms(c.last.at) > ms(c.read[me])));
}

function markRead(uid) {
    if (chatOpen(uid) && isUnread(uid)) chatRef(uid).set({ read: { [auth.currentUser.uid]: stamp() } }, { merge: true });
}

function paintUnread() {
    document.querySelectorAll('.chat-thread-item').forEach(item => {
        item.classList.toggle('unread-chat', isUnread(item.querySelector('img').dataset.uid));
    });
    document.querySelectorAll('.dock-btn')[1].classList.toggle('unread-chat', [...chatState.keys()].some(isUnread));
}

function watchChat(uid) {
    if (chatStops.has(uid)) return;
    chatStops.set(uid, chatRef(uid).onSnapshot(doc => {
        const before = chatState.get(uid)?.typing?.[uid];
        const data = doc.data({ serverTimestamps: 'estimate' }) || {};
        const first = !chatState.has(uid);
        chatState.set(uid, data);
        const now = data.typing?.[uid];
        if (!first && now && ms(now) !== (before && ms(before)) && currentActiveChatUser?.uid === uid) showTyping();
        markRead(uid);
        paintUnread();
        if (currentActiveChatUser?.uid === uid) drawMessages();
    }));
}

new MutationObserver(() => {
    document.querySelectorAll('.chat-thread-item img').forEach(img => watchChat(img.dataset.uid));
    paintUnread();
}).observe(document.getElementById('chat-threads'), { childList: true });

function showTyping() {
    const header = document.getElementById('active-chat-header');
    header.classList.add('typing');
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => header.classList.remove('typing'), 4000);
}

function drawMessages() {
    const box = document.getElementById('chat-messages-container');
    const me = auth.currentUser.uid, uid = currentActiveChatUser.uid;
    const read = chatState.get(uid)?.read?.[uid];
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    let lastDay = '';
    box.innerHTML = '';
    lastMessages.forEach((msg, i) => {
        const date = new Date(ms(msg.timestamp));
        const day = date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
        if (day !== lastDay) {
            box.insertAdjacentHTML('beforeend', `<div class="chat-day">${day}</div>`);
            lastDay = day;
        }
        const mine = msg.sender === me;
        const bubble = document.createElement('div');
        bubble.className = `message-bubble ${mine ? 'sent' : 'received'}`;
        if (/^data:image\/jpeg;base64,/.test(msg.image || '')) {
            const img = document.createElement('img');
            img.className = 'chat-photo';
            img.src = msg.image;
            img.onload = () => { if (atBottom) box.scrollTop = box.scrollHeight; };
            img.onclick = () => { lightbox.querySelector('img').src = img.src; lightbox.showModal(); };
            bubble.appendChild(img);
        } else bubble.textContent = decryptMessage(msg.encryptedPayload);
        const time = document.createElement('small');
        time.textContent = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        if (mine && i === lastMessages.length - 1) time.textContent += read && ms(read) >= ms(msg.timestamp) ? ' · Visto' : ' · Enviado';
        bubble.appendChild(time);
        box.appendChild(bubble);
    });
    if (atBottom) box.scrollTop = box.scrollHeight;
}

function loadMessages() {
    if (!currentActiveChatUser || !currentUserData) return;
    if (messagesUnsubscribe) messagesUnsubscribe();
    const uid = currentActiveChatUser.uid;
    lastMessages = [];
    document.getElementById('chat-messages-container').innerHTML = '';
    document.getElementById('active-chat-header').classList.remove('typing');
    watchChat(uid);
    messagesUnsubscribe = chatRef(uid).collection('messages').orderBy('timestamp').limitToLast(50)
        .onSnapshot(s => {
            lastMessages = s.docs.map(d => d.data({ serverTimestamps: 'estimate' }));
            drawMessages();
            markRead(uid);
        });
}

async function postMessage(fields) {
    if (!currentActiveChatUser || !currentUserData) return false;
    const uid = currentActiveChatUser.uid;
    if (!currentUserData.following?.includes(uid) || !currentUserData.followers?.includes(uid)) {
        alert('Solo puedes enviar mensajes a usuarios con seguimiento mutuo.');
        return false;
    }
    try {
        await chatRef(uid).collection('messages').add({ sender: currentUserData.uid, timestamp: stamp(), ...fields });
        await touchChat(uid);
        return true;
    } catch (e) {
        console.error(e);
        alert('No se pudo enviar el mensaje.');
        return false;
    }
}

async function sendMessage() {
    const input = document.getElementById('message-input');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    if (!await postMessage({ encryptedPayload: encryptMessage(text) })) input.value = text;
}

document.getElementById('chat-input-wrapper').insertAdjacentHTML('afterbegin',
    '<label class="chat-attach" aria-label="Enviar foto"><i class="bi bi-image"></i><input type="file" accept="image/*" hidden></label>');
document.querySelector('.chat-attach input').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
        const bmp = await createImageBitmap(file);
        const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width * scale;
        canvas.height = bmp.height * scale;
        canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const image = canvas.toDataURL('image/jpeg', 0.6);
        if (image.length > 900000) return alert('La foto es demasiado pesada.');
        await postMessage({ image, encryptedPayload: '' });
    } catch (e) { alert('No se pudo leer la foto.'); }
};

document.getElementById('message-input').addEventListener('input', () => {
    if (!currentActiveChatUser || Date.now() - typingSent < 3000) return;
    typingSent = Date.now();
    chatRef(currentActiveChatUser.uid).set({ typing: { [auth.currentUser.uid]: stamp() } }, { merge: true });
});
const readActive = () => currentActiveChatUser && markRead(currentActiveChatUser.uid);
document.addEventListener('visibilitychange', readActive);
document.addEventListener('click', () => setTimeout(readActive));

// ---------- Sesión ----------
auth.onAuthStateChanged(user => {
    extraStops.forEach(stop => stop());
    chatStops.forEach(stop => stop());
    extraStops = []; chatStops = new Map(); chatState.clear(); savedIds = new Set();
    if (!user) {
        feedStops.forEach(stop => stop());
        feedStops = [];
        return;
    }
    purgeStories();
    extraStops.push(savedRef().onSnapshot(s => { savedIds = new Set(s.docs.map(d => d.id)); paintSaved(); }));
});

// ---------- Sugerencias al escribir @ y # ----------
let userList = [], userStop;
auth.onAuthStateChanged(user => {
    if (userStop) userStop();
    userStop = null;
    userList = [];
    if (user) userStop = db.collection('users').onSnapshot(s => {
        userList = s.docs.map(d => ({ uid: d.id, username: (d.data().username || '').trim(), avatar: d.data().avatar }));
        // Repasa lo que se dibujó antes de tener los nombres
        document.querySelectorAll('.tweet-body, .comment-bubble p').forEach(el => linkify(el, el.textContent));
    });
});

const suggestBox = document.createElement('div');
suggestBox.className = 'suggest-box';
suggestBox.addEventListener('pointerdown', e => e.preventDefault()); // no quita el foco del campo

function recentTags(query) {
    const count = new Map();
    feedDocs.forEach(d => extractTags(d.data().text || '').forEach(t => count.set(t, (count.get(t) || 0) + 1)));
    return [...count].filter(([t]) => t.startsWith(query)).sort((a, b) => b[1] - a[1]).slice(0, 6);
}

function suggest(input) {
    const caret = input.selectionStart;
    const match = input.value.slice(0, caret).match(/(?:^|\s)(?:@([^@#\n]{0,30})|#([\p{L}\p{N}_.]*))$/u);
    if (!match) return suggestBox.remove();
    const sign = match[1] !== undefined ? '@' : '#';
    const typed = match[1] ?? match[2], query = typed.toLowerCase();
    const options = sign === '@'
        ? userList.filter(u => u.uid !== currentUserData?.uid && u.username && u.username.toLowerCase().startsWith(query))
            .slice(0, 6).map(u => ({ word: u.username, avatar: u.avatar }))
        : recentTags(query).map(([word, n]) => ({ word, note: n === 1 ? '1 publicación' : `${n} publicaciones` }));
    if (!options.length) return suggestBox.remove();

    suggestBox.innerHTML = '';
    options.forEach(option => {
        const b = document.createElement('button');
        b.type = 'button';
        if (sign === '@') {
            const img = document.createElement('img');
            img.className = 'suggest-avatar';
            img.src = option.avatar || 'https://api.dicebear.com/7.x/pixel-art/svg?seed=default';
            img.alt = '';
            b.appendChild(img);
        }
        b.append(sign + option.word);
        if (option.note) b.insertAdjacentHTML('beforeend', `<small>${option.note}</small>`);
        b.onclick = () => {
            const start = input.value.slice(0, caret - typed.length - 1) + sign + option.word + ' ';
            input.value = (start + input.value.slice(caret)).slice(0, input.maxLength);
            suggestBox.remove();
            input.focus();
            input.setSelectionRange(start.length, start.length);
            input.dispatchEvent(new Event('input', { bubbles: true }));
        };
        suggestBox.appendChild(b);
    });
    if (input.matches('.comment-input')) input.parentElement.before(suggestBox);
    else input.parentElement.after(suggestBox);
}

const mentionFields = '#post-text-input, .comment-input';
document.addEventListener('input', e => { if (e.target.matches(mentionFields)) suggest(e.target); });
document.addEventListener('focusout', e => { if (e.target.matches(mentionFields)) suggestBox.remove(); });

// ---------- Campana de notificaciones ----------
const TABS = { all: ['Todas'], like: ['Me gusta', 'like', 'storylike'], mention: ['Menciones', 'mention'], follow: ['Seguidores', 'follow'] };
let notifTab = 'all';

const panel = document.createElement('dialog');
panel.className = 'notif-panel';
panel.innerHTML = `<button type="button" class="notif-close" aria-label="Cerrar"><i class="bi bi-x-lg"></i></button>
    <div class="notif-tabs">${Object.entries(TABS).map(([key, [name]]) =>
        `<button type="button" data-filter="${key}">${name}</button>`).join('')}</div>`;
panel.appendChild(document.getElementById('notifications-list').closest('.card-box'));
document.body.appendChild(panel);

const bell = document.createElement('button');
bell.type = 'button';
bell.className = 'topbar-icon notif-bell';
bell.setAttribute('aria-label', 'Notificaciones');
bell.innerHTML = '<i class="bi bi-bell-fill"></i>';
bell.onclick = () => { renderNotifications(); panel.showModal(); };
document.querySelector('.feed-topbar h2').after(bell);

const baseNotifications = renderNotifications;
renderNotifications = function () {
    baseNotifications();
    const visible = notifications.filter(n => NOTIF_TYPES[n.type] && prefs[NOTIF_TYPES[n.type][2]]);
    const types = TABS[notifTab].slice(1);
    const list = document.getElementById('notifications-list');
    let shown = 0;
    list.querySelectorAll('.notif-item').forEach((item, i) => {
        item.hidden = types.length > 0 && !types.includes(visible[i].type);
        if (!item.hidden) shown++;
    });
    if (visible.length && !shown) list.insertAdjacentHTML('beforeend', '<p class="empty-state">Nada en esta pestaña.</p>');
    panel.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b.dataset.filter === notifTab));
    bell.classList.toggle('unread-chat', Boolean(list.querySelector('.notif-item.unread')));
};

panel.addEventListener('click', e => {
    const tab = e.target.closest('[data-filter]');
    if (tab) { notifTab = tab.dataset.filter; return renderNotifications(); }
    if (e.target === panel || e.target.closest('.notif-close, .notif-item')) panel.close();
});
auth.onAuthStateChanged(user => { if (!user) panel.close(); });

// ---------- Mensajes + Amigos en un solo acceso ----------
const chatSection = document.getElementById('sec-chat');
const openSocial = id => switchSection(id, document.querySelectorAll('.dock-btn')[1]);

const chatBack = document.createElement('button');
chatBack.type = 'button';
chatBack.className = 'chat-back';
chatBack.innerHTML = '<i class="bi bi-arrow-left"></i> Chats';
document.querySelector('.chat-window').prepend(chatBack);

function closeChat() {
    if (messagesUnsubscribe) messagesUnsubscribe();
    messagesUnsubscribe = null;
    currentActiveChatUser = null;
    lastMessages = [];
    chatSection.classList.remove('chat-open');
    document.getElementById('active-chat-header').textContent = 'Selecciona una conversación';
    document.getElementById('chat-messages-container').innerHTML = '';
    document.getElementById('chat-input-wrapper').classList.add('hidden');
}
chatBack.onclick = closeChat;
auth.onAuthStateChanged(user => { if (!user) closeChat(); });

const baseLoadMessages = loadMessages;
loadMessages = function () {
    chatSection.classList.add('chat-open');
    baseLoadMessages();
};

// ---------- Nueva publicación ----------
function insertSign(sign) {
    const input = document.getElementById('post-text-input');
    const before = input.value.slice(0, input.selectionStart);
    input.setRangeText((before && !/\s$/.test(before) ? ' ' : '') + sign, input.selectionStart, input.selectionEnd, 'end');
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

const baseSwitch = switchSection;
switchSection = function (id, button) {
    baseSwitch(id, button);
    if (id !== 'create' || !currentUserData) return;
    document.getElementById('create-avatar').src = currentUserData.avatar || '';
    document.getElementById('create-name').textContent = '@' + currentUserData.username;
};

// ---------- Buscador de personas ----------
const plain = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function searchUsers(query) {
    const box = document.getElementById('search-results');
    const q = plain(query.replace(/^\s*@/, ''));
    box.innerHTML = '';
    if (!q || !currentUserData) return;

    // Primero los nombres que empiezan así, después los que lo contienen
    const found = userList
        .filter(u => u.uid !== currentUserData.uid && plain(u.username).includes(q))
        .sort((a, b) => plain(b.username).startsWith(q) - plain(a.username).startsWith(q))
        .slice(0, 8);
    if (!found.length) {
        box.innerHTML = '<p class="empty-state">No encontramos a nadie con ese nombre.</p>';
        return;
    }

    found.forEach(u => {
        const following = currentUserData.following?.includes(u.uid);
        const followsMe = currentUserData.followers?.includes(u.uid);
        const item = document.createElement('div');
        item.className = 'user-list-item';
        item.innerHTML = `<div class="user-info-flex"><img class="user-avatar" alt="">
            <div><span class="uname"></span><small></small></div></div>
            <button type="button" class="${following ? 'btn-secondary' : 'btn-primary'}"></button>`;
        item.querySelector('img').src = u.avatar || 'https://api.dicebear.com/7.x/pixel-art/svg?seed=default';
        item.querySelector('img').dataset.uid = u.uid;
        const name = item.querySelector('.uname');
        name.textContent = u.username;
        name.insertAdjacentHTML('beforeend', getVerifiedBadge(u.uid));
        item.querySelector('small').textContent = following && followsMe ? 'Amigos' : followsMe ? 'Te sigue' : '';
        item.querySelector('.user-info-flex').onclick = () => viewUserProfile(u.uid);
        const button = item.querySelector('button');
        button.textContent = following ? 'Siguiendo' : 'Seguir';
        button.onclick = async () => {
            button.disabled = true;
            try { await toggleFollow(u.uid, following); }
            catch (e) { console.error(e); button.disabled = false; alert('No se pudo actualizar el seguimiento.'); }
        };
        box.appendChild(item);
    });
}

// ---------- Animaciones ----------
const seenCards = new Set();
let justTapped = null;

document.addEventListener('click', e => {
    const button = e.target.closest('.tweet-card .tweet-action-btn');
    if (!button || button.classList.contains('liked')) return;
    const id = button.closest('.tweet-card').dataset.id;
    justTapped = { id, index: [...button.parentElement.children].indexOf(button), at: Date.now() };
}, true);

const plainRender = renderPostCard;
renderPostCard = function (postId, data, container, label) {
    plainRender(postId, data, container, label);
    const card = container.lastElementChild;
    card.dataset.id = postId;
    // Solo entran animadas las publicaciones nuevas, no cada vez que se redibuja
    const key = container.id + postId;
    if (!seenCards.has(key)) {
        seenCards.add(key);
        card.style.setProperty('--i', Math.min(container.children.length - 1, 5));
        card.classList.add('enter');
        card.addEventListener('animationend', () => card.classList.remove('enter'), { once: true });
    }
    if (justTapped?.id === postId && Date.now() - justTapped.at < 1500) {
        card.querySelector('.tweet-footer').children[justTapped.index]?.classList.add('pop');
    }
};

// ---------- Quién vio tu historia y quién le dio like ----------
const viewersSheet = document.createElement('dialog');
viewersSheet.className = 'viewers-sheet';
viewersSheet.innerHTML = `<div class="viewers-head"><strong></strong>
    <button type="button" aria-label="Cerrar"><i class="bi bi-x-lg"></i></button></div>
    <div class="viewers-list"></div>`;
document.body.appendChild(viewersSheet);
const storyVideo = () => document.querySelector('#story-viewer-media-container video');

viewersSheet.addEventListener('click', e => {
    if (e.target === viewersSheet || e.target.closest('.viewers-head button')) viewersSheet.close();
});
viewersSheet.addEventListener('close', () => {
    if (!document.getElementById('story-viewer').classList.contains('hidden')) resumeStoryProgress(storyVideo());
});

async function showViewers(story) {
    const title = viewersSheet.querySelector('strong');
    const list = viewersSheet.querySelector('.viewers-list');
    title.textContent = 'Cargando…';
    list.innerHTML = '';
    pauseStoryProgress(storyVideo());
    viewersSheet.showModal();

    // Se vuelve a leer la historia para tener las vistas más recientes
    let data = story;
    try { data = (await db.collection('stories').doc(story.id).get()).data() || story; }
    catch (e) { console.error(e); }

    const me = currentUserData.uid;
    const likes = new Set((data.likedBy || []).filter(uid => uid !== me));
    const people = [...new Set([...likes, ...(data.viewedBy || []).filter(uid => uid !== me)])];
    title.textContent = `${people.length} ${people.length === 1 ? 'vista' : 'vistas'} · ${likes.size} me gusta`;
    list.innerHTML = people.length ? '' : '<p class="empty-state">Todavía nadie ha visto esta historia.</p>';

    people.forEach(uid => {
        const user = userList.find(u => u.uid === uid);
        if (!user) return;
        const row = document.createElement('button');
        row.type = 'button';
        row.innerHTML = '<img alt=""><span></span>';
        row.querySelector('img').src = user.avatar || 'https://api.dicebear.com/7.x/pixel-art/svg?seed=default';
        row.querySelector('span').textContent = user.username;
        if (likes.has(uid)) row.insertAdjacentHTML('beforeend', '<i class="bi bi-heart-fill" aria-label="Le gustó"></i>');
        row.onclick = () => { viewersSheet.close(); closeStoryViewer(); viewUserProfile(uid); };
        list.appendChild(row);
    });
}

const baseStoryExtras = setupStoryExtras;
setupStoryExtras = function (entry, story) {
    viewersSheet.close();
    baseStoryExtras(entry, story);
    if (!currentUserData || entry.uid !== currentUserData.uid) return;
    const summary = storyExtras.querySelector('span');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'story-seen';
    button.innerHTML = summary.innerHTML + ' &nbsp; <i class="bi bi-chevron-up"></i>';
    button.setAttribute('aria-label', 'Ver quién vio la historia');
    button.onclick = () => showViewers(story);
    summary.replaceWith(button);
};

// ---------- Correcciones ----------
// Amigos y chats repetidos cuando dos cargas se cruzaban
const baseSocial = loadSocialData;
let socialQueue = Promise.resolve();
loadSocialData = () => (socialQueue = socialQueue.then(baseSocial).catch(e => console.error(e)));

// Al salir de un perfil ajeno, no volver solo a él
const sectionSwitch = switchSection;
switchSection = function (id, button) {
    if (id !== 'user-profile') currentExternalProfileUser = null;
    sectionSwitch(id, button);
};

// Un solo oyente del perfil, que se cierra al cambiar de cuenta
let userDocStop = null;
loadUserData = function (uid) {
    if (userDocStop) userDocStop();
    userDocStop = db.collection('users').doc(uid).onSnapshot(doc => {
        if (!doc.exists) return;
        currentUserData = { id: doc.id, ...doc.data() };
        // El correo no debe quedar visible para los demás
        if (currentUserData.email) doc.ref.update({ email: firebase.firestore.FieldValue.delete() }).catch(console.warn);
        renderProfile();
        loadSocialData();
        loadStories();
        if (currentExternalProfileUser) viewUserProfile(currentExternalProfileUser.uid);
    }, e => console.error('Error al leer tu perfil:', e));
};
auth.onAuthStateChanged(user => {
    if (user || !userDocStop) return;
    userDocStop();
    userDocStop = null;
    currentExternalProfileUser = null;
});

// Nombres sin símbolos raros al registrarse
const baseAuth = handleAuth;
handleAuth = function () {
    const name = document.getElementById('auth-username').value.trim();
    if (isRegisterMode && name && !/^[\p{L}\p{N}_. ]{3,20}$/u.test(name))
        return alert('El nombre debe tener de 3 a 20 caracteres: letras, números, espacios, punto o guion bajo.');
    return baseAuth();
};

// ---------- Varias cuentas en el mismo dispositivo ----------
// Solo se guarda el nombre y la foto; Firebase mantiene cada sesión, sin contraseñas
function readAccounts() {
    try { return JSON.parse(localStorage.getItem('bob_accounts')) || {}; } catch (e) { return {}; }
}
function saveAccounts(list) {
    try { localStorage.setItem('bob_accounts', JSON.stringify(list)); } catch (e) {}
}
function switchAccount(slot) {
    try { localStorage.setItem('bob_slot', slot); }
    catch (e) { return alert('Tu navegador no permite guardar cuentas.'); }
    location.reload();
}

function accountRow(slot, account) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'account-row';
    row.innerHTML = '<img alt=""><span></span>';
    row.querySelector('img').src = account.avatar || 'https://api.dicebear.com/7.x/pixel-art/svg?seed=default';
    row.querySelector('span').textContent = '@' + account.username;
    if (slot === accountSlot) {
        row.disabled = true;
        row.insertAdjacentHTML('beforeend', '<i class="bi bi-check-circle-fill"></i>');
    } else row.onclick = () => switchAccount(slot);
    return row;
}

const accountBox = document.createElement('div');
accountBox.className = 'settings-group';
accountBox.innerHTML = `<label><i class="bi bi-people"></i> Cuentas</label><div class="account-list"></div>
    <button type="button" class="btn-secondary add-account"><i class="bi bi-person-plus"></i> Agregar cuenta</button>
    <button type="button" class="btn-secondary sign-out"><i class="bi bi-box-arrow-right"></i> Cerrar sesión</button>`;
document.querySelector('#sec-settings .settings-card').prepend(accountBox);
accountBox.querySelector('.add-account').onclick = () => switchAccount('cuenta' + Date.now());
accountBox.querySelector('.sign-out').onclick = () => logout();

const savedOnAuth = document.createElement('div');
savedOnAuth.className = 'auth-accounts';
document.getElementById('auth-form-container').after(savedOnAuth);

function paintAccounts() {
    const list = Object.entries(readAccounts());
    accountBox.querySelector('.account-list').replaceChildren(...list.map(([s, a]) => accountRow(s, a)));
    savedOnAuth.replaceChildren(...list.filter(([s]) => s !== accountSlot).map(([s, a]) => accountRow(s, a)));
    if (savedOnAuth.children.length) savedOnAuth.insertAdjacentHTML('afterbegin', '<p>O entra con una cuenta guardada</p>');
}
paintAccounts();

const baseProfile = renderProfile;
renderProfile = function () {
    baseProfile();
    if (!currentUserData || !auth.currentUser) return;
    const list = readAccounts();
    // Si la misma cuenta ya estaba en otro espacio, se cierra el anterior
    Object.entries(list).forEach(([slot, account]) => {
        if (slot === accountSlot || account.uid !== currentUserData.uid) return;
        delete list[slot];
        const old = firebase.apps.find(a => a.name === slot) || firebase.initializeApp(firebaseConfig, slot);
        old.auth().signOut().catch(console.warn);
    });
    list[accountSlot] = { uid: currentUserData.uid, username: currentUserData.username, avatar: currentUserData.avatar };
    saveAccounts(list);
    paintAccounts();
};

const baseLogout = logout;
logout = async function () {
    if (!confirm('¿Cerrar la sesión de esta cuenta?')) return;
    const list = readAccounts();
    delete list[accountSlot];
    saveAccounts(list);
    paintAccounts();
    const next = Object.keys(list)[0];
    if (!next) return baseLogout();
    try { await auth.signOut(); switchAccount(next); }
    catch (e) { console.error(e); alert('No se pudo cerrar la sesión.'); }
};