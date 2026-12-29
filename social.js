// Nombres únicos, bloquear, reportar y mejoras del chat
const nameRef = n => db.collection('usernames').doc(n.trim().toLowerCase());
const validName = n => /^[\p{L}\p{N}_. ]{3,20}$/u.test(n);
const now = () => firebase.firestore.FieldValue.serverTimestamp();

// ---------- Nombres de usuario únicos ----------
const oldAuth = handleAuth;
handleAuth = async function () {
    if (!isRegisterMode) return oldAuth();
    const value = id => document.getElementById(id).value.trim();
    const username = value('auth-username'), email = value('auth-email'), password = value('auth-password');
    if (!validName(username) || !email || !password) return alert('Completa todo. El nombre lleva de 3 a 20 letras, números, espacios, punto o guion bajo.');
    let user;
    try {
        user = (await auth.createUserWithEmailAndPassword(email, password)).user;
        const batch = db.batch();
        batch.set(nameRef(username), { uid: user.uid });
        batch.set(db.collection('users').doc(user.uid), {
            uid: user.uid, username, avatar: selectedAvatarUrl, bio: "Hola, estoy usando B'ob.",
            followers: [], following: [], createdAt: now()
        });
        await batch.commit();
    } catch (e) {
        console.error(e);
        if (user) await user.delete().catch(console.warn);
        alert(user ? 'Ese nombre ya está ocupado o no se pudo guardar. Prueba con otro.' : 'Error de autenticación: ' + e.message);
    }
};

// Las cuentas anteriores reservan su nombre al entrar
let claimed = '';
async function claimName() {
    const me = currentUserData.uid;
    if (claimed === me) return;
    claimed = me;
    try {
        let name = currentUserData.username.trim();
        const doc = await nameRef(name).get();
        if (!doc.exists) return await nameRef(name).set({ uid: me });
        if (doc.data().uid === me) return;
        name = (prompt(`El nombre "${name}" ya lo usa otra cuenta. Elige uno nuevo:`) || '').trim();
        if (!validName(name) || (await nameRef(name).get()).exists) { claimed = ''; return alert('Ese nombre no está disponible.'); }
        const batch = db.batch();
        batch.set(nameRef(name), { uid: me });
        batch.update(db.collection('users').doc(me), { username: name });
        await batch.commit();
    } catch (e) { console.error('No se pudo reservar el nombre:', e); }
}

// ---------- Bloquear y reportar ----------
let blocked = new Set(), blockStop;
const blockRef = () => db.collection('users').doc(auth.currentUser.uid).collection('blocked');
const hideStyle = document.head.appendChild(document.createElement('style'));
const HIDE = ['.comment-item:has(img', '.tweet-card:has(.tweet-avatar', '.user-list-item:has(img', '.chat-thread-item:has(img'];

async function setBlocked(uid, block) {
    if (block && !confirm('¿Bloquear a esta persona? Dejarás de ver su contenido y no podrá escribirte.')) return;
    try {
        if (!block) return await blockRef().doc(uid).delete();
        await blockRef().doc(uid).set({ at: now() });
        const field = firebase.firestore.FieldValue, users = db.collection('users');
        await users.doc(currentUserData.uid).update({ following: field.arrayRemove(uid), followers: field.arrayRemove(uid) });
        await users.doc(uid).update({ followers: field.arrayRemove(currentUserData.uid) });
        if (currentActiveChatUser?.uid === uid) closeChat();
        goBackToFeed();
    } catch (e) { console.error(e); alert('No se pudo completar. Revisa las reglas de Firestore.'); }
}

function report(type, targetId) {
    const reason = prompt('¿Por qué lo reportas?');
    if (!reason?.trim()) return;
    db.collection('reports').add({ type, targetId, from: currentUserData.uid, reason: reason.trim().slice(0, 500), at: now() })
        .then(() => alert('Reporte enviado.'), () => alert('No se pudo enviar el reporte.'));
}

function smallButton(text, action, className = 'btn-secondary') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = text;
    b.onclick = action;
    return b;
}
document.querySelector('.follow-card').append(
    smallButton('Bloquear', () => setBlocked(currentExternalProfileUser.uid, true)),
    smallButton('Reportar', () => report('usuario', currentExternalProfileUser.uid)));

const blockedBox = document.createElement('div');
blockedBox.className = 'settings-group';
document.querySelector('#sec-settings .settings-card').append(blockedBox);
function paintBlocked() {
    hideStyle.textContent = [...blocked].map(uid => HIDE.map(s => `${s}[data-uid="${uid}"])`).join(',') + '{display:none!important}').join('\n');
    blockedBox.innerHTML = '<label><i class="bi bi-slash-circle"></i> Bloqueados</label>';
    if (!blocked.size) blockedBox.append('No has bloqueado a nadie.');
    blocked.forEach(uid => blockedBox.append(smallButton(
        `Desbloquear a @${userList.find(u => u.uid === uid)?.username || 'usuario'}`, () => setBlocked(uid, false))));
}

const cardRender = renderPostCard;
renderPostCard = function (postId, data, container, label) {
    if (blocked.has(data.uid)) return;
    cardRender(postId, data, container, label);
    if (data.uid !== currentUserData?.uid) {
        container.lastElementChild.querySelector('.tweet-footer').appendChild(
            smallButton('⚑', () => report('publicación', postId), 'tweet-action-btn'));
    }
};
const storiesRender = renderStoriesList;
renderStoriesList = function () {
    blocked.forEach(uid => storiesByUser.delete(uid));
    storiesRender();
};
const notifRender = renderNotifications;
renderNotifications = function () {
    notifications = notifications.filter(n => !blocked.has(n.from));
    notifRender();
};

const profileRender = renderProfile;
renderProfile = function () {
    profileRender();
    if (currentUserData) claimName();
};
auth.onAuthStateChanged(user => {
    if (blockStop) blockStop();
    blockStop = null;
    blocked = new Set();
    if (user) blockStop = blockRef().onSnapshot(s => {
        blocked = new Set(s.docs.map(d => d.id));
        paintBlocked();
        loadStories();
    });
});

// ---------- Chat: responder, reaccionar, editar y eliminar ----------
let replyingTo = null, editing = null;
const messageInput = document.getElementById('message-input');
const contextBar = smallButton('', () => clearContext(), 'chat-context hidden');
document.getElementById('chat-input-wrapper').before(contextBar);

function clearContext() {
    if (editing) messageInput.value = '';
    replyingTo = editing = null;
    contextBar.classList.add('hidden');
}
function showContext(text) {
    contextBar.textContent = `${text}  ✕`;
    contextBar.classList.remove('hidden');
    messageInput.focus();
}

const sheet = document.body.appendChild(document.createElement('dialog'));
sheet.className = 'msg-sheet';
sheet.onclick = () => sheet.close();

function messageMenu(msg) {
    const me = currentUserData.uid;
    const ref = chatRef(currentActiveChatUser.uid).collection('messages').doc(msg.id);
    const fail = () => alert('No se pudo completar.');
    const emojis = document.createElement('div');
    ['❤️', '😂', '😮', '😢', '🔥', '👍'].forEach(emoji => emojis.append(smallButton(emoji, () =>
        ref.update({ [`reactions.${me}`]: msg.reactions?.[me] === emoji ? firebase.firestore.FieldValue.delete() : emoji }).catch(fail), '')));
    const preview = msg.image ? '📷 Foto' : decryptMessage(msg.encryptedPayload);
    sheet.replaceChildren(emojis, smallButton('Responder', () => {
        clearContext();
        replyingTo = preview.slice(0, 80);
        showContext('Respondiendo a: ' + replyingTo);
    }));
    if (msg.sender === me) {
        if (!msg.image) sheet.append(smallButton('Editar', () => {
            clearContext();
            editing = ref;
            messageInput.value = preview;
            showContext('Editando mensaje');
        }));
        sheet.append(smallButton('Eliminar', () => confirm('¿Eliminar este mensaje?') && ref.delete().catch(fail)));
    }
    sheet.showModal();
}

loadMessages = (previous => function () {
    clearContext();
    previous();
    // Se vuelve a escuchar guardando el id de cada mensaje
    if (messagesUnsubscribe) messagesUnsubscribe();
    const uid = currentActiveChatUser.uid;
    messagesUnsubscribe = chatRef(uid).collection('messages').orderBy('timestamp').limitToLast(50).onSnapshot(s => {
        lastMessages = s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
        drawMessages();
        markRead(uid);
    });
})(loadMessages);

const messagesDraw = drawMessages;
drawMessages = function () {
    messagesDraw();
    document.querySelectorAll('#chat-messages-container .message-bubble').forEach((bubble, i) => {
        const msg = lastMessages[i];
        if (!msg?.id) return;
        if (msg.replyTo) {
            const quote = document.createElement('blockquote');
            quote.textContent = decryptMessage(msg.replyTo);
            bubble.prepend(quote);
        }
        if (msg.edited) bubble.querySelector('small').prepend('editado · ');
        const reactions = Object.values(msg.reactions || {});
        if (reactions.length) bubble.insertAdjacentText('beforeend', reactions.join(' '));
        bubble.onclick = e => { if (e.target.tagName !== 'IMG') messageMenu(msg); };
    });
};

const send = postMessage;
postMessage = async function (fields) {
    const reply = replyingTo ? { replyTo: encryptMessage(replyingTo) } : {};
    const sent = await send({ ...fields, ...reply });
    if (sent) clearContext();
    return sent;
};
const sendText = sendMessage;
sendMessage = async function () {
    if (!editing) return sendText();
    const text = messageInput.value.trim();
    if (!text) return;
    try {
        await editing.update({ encryptedPayload: encryptMessage(text), edited: true });
        clearContext();
    } catch (e) { alert('No se pudo editar el mensaje.'); }
};


// ---------- Ver seguidores y seguidos ----------
const followSheet = document.body.appendChild(document.createElement('dialog'));
followSheet.className = 'viewers-sheet';
followSheet.innerHTML = `<div class="viewers-head"><strong></strong>
    <button type="button" aria-label="Cerrar"><i class="bi bi-x-lg"></i></button></div>
    <div class="viewers-list"></div>`;
followSheet.onclick = e => {
    if (e.target === followSheet || e.target.closest('.viewers-head button')) followSheet.close();
};

async function showFollowList(uid, field) {
    const title = followSheet.querySelector('strong');
    const list = followSheet.querySelector('.viewers-list');
    const label = field === 'followers' ? 'Seguidores' : 'Siguiendo';
    title.textContent = label;
    list.innerHTML = '<p class="empty-state">Cargando…</p>';
    followSheet.showModal();
    try {
        const doc = await db.collection('users').doc(uid).get();
        const people = (doc.data()?.[field] || [])
            .map(id => userList.find(u => u.uid === id))
            .filter(u => u && !blocked.has(u.uid));
        title.textContent = `${label} (${people.length})`;
        list.innerHTML = people.length ? '' : '<p class="empty-state">Todavía no hay nadie aquí.</p>';
        people.forEach(u => {
            const row = document.createElement('button');
            row.type = 'button';
            row.innerHTML = '<img alt=""><span></span>';
            row.querySelector('img').src = u.avatar || 'https://api.dicebear.com/7.x/pixel-art/svg?seed=default';
            row.querySelector('span').textContent = u.username;
            row.onclick = () => {
                followSheet.close();
                if (u.uid === currentUserData.uid) switchSection('profile', document.querySelectorAll('.dock-btn')[3]);
                else viewUserProfile(u.uid);
            };
            list.appendChild(row);
        });
    } catch (e) {
        console.error(e);
        list.innerHTML = '<p class="empty-state">No se pudo cargar la lista.</p>';
    }
}

for (const [prefix, owner] of [['', () => currentUserData?.uid], ['ext-', () => currentExternalProfileUser?.uid]]) {
    for (const field of ['followers', 'following']) {
        const item = document.getElementById(`${prefix}stat-${field}`).closest('.stat-item');
        item.style.cursor = 'pointer';
        item.tabIndex = 0;
        item.setAttribute('role', 'button');
        item.onclick = () => owner() && showFollowList(owner(), field);
        item.onkeydown = e => { if (e.key === 'Enter') item.click(); };
    }
}