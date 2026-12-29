const firebaseConfig = {
    apiKey: "AIzaSyDxpM9w1ji_Dutz_FMckvECSzex0dP7wEw",
    authDomain: "mensajes-8ee91.firebaseapp.com",
    projectId: "mensajes-8ee91",
    storageBucket: "mensajes-8ee91.firebasestorage.app",
    messagingSenderId: "904489434341",
    appId: "1:904489434341:web:daa0c4a0d07e9f8ebce80c",
    measurementId: "G-F2G6QML310"
};

// Inicialización correcta para los SDKs de Firebase
// Cada cuenta guardada usa su propio espacio de sesión
let accountSlot = '[DEFAULT]';
try { accountSlot = localStorage.getItem('bob_slot') || accountSlot; } catch (e) {}
const firebaseApp = firebase.initializeApp(firebaseConfig, accountSlot);
const auth = firebaseApp.auth();
const db = firebaseApp.firestore();

let currentUserData = null;
let selectedAvatarUrl = "https://api.dicebear.com/7.x/pixel-art/svg?seed=nox1";
let isRegisterMode = true;
let currentActiveChatUser = null;
let currentExternalProfileUser = null;
let currentLang = "es";
let currentPostCompressedImage = null;

// ============================================================
// USUARIOS VERIFICADOS
// ============================================================

const VERIFIED_USER_UIDS = [
    "83txyWethORuKWjqyIJ01KK6pPS2",
    "Rq1L5vDXlPSVm2A19ZavIcsDqex1"
];

function isVerifiedUser(uid) {
    return !!uid && VERIFIED_USER_UIDS.includes(uid);
}

function getVerifiedBadge(uid) {
    return isVerifiedUser(uid)
        ? ' <i class="bi bi-patch-check-fill" aria-label="Usuario verificado" title="Usuario verificado"></i>'
        : '';
}


// ============================================================
// TRADUCCIONES
// ============================================================

const translations = {
    es: {
        authTitle: "Nox Direct",
        authSub: "Cifrado, minimalista y exclusivo mutuo.",
        regBtn: "Registrarse",
        logBtn: "Iniciar Sesión",
        switchReg: "¿Ya tienes cuenta? Inicia sesión",
        switchLog: "¿No tienes cuenta? Regístrate",
        feedTitle: "Feed Social (Posts)",
        searchHead: "Buscar Usuarios",
        notifHead: "Notificaciones",
        friendsHead: "Amigos Mutuos (Chat Habilitado)",
        profileTitle: "Mi Perfil",
        editProfile: "Editar Datos",
        saveProfile: "Guardar Cambios",
        settingsTitle: "Ajustes del Sistema",
        langSelect: "Idioma",
        themeSelect: "Apariencia",
        followers: "Seguidores",
        following: "Siguiendo"
    },

    en: {
        authTitle: "Nox Direct",
        authSub: "Encrypted, minimalist, mutual-exclusive.",
        regBtn: "Register",
        logBtn: "Sign In",
        switchReg: "Already have an account? Sign in",
        switchLog: "Don't have an account? Register",
        feedTitle: "Social Feed (Posts)",
        searchHead: "Search Users",
        notifHead: "Notifications",
        friendsHead: "Mutual Friends (Chat Enabled)",
        profileTitle: "My Profile",
        editProfile: "Edit Data",
        saveProfile: "Save Changes",
        settingsTitle: "System Settings",
        langSelect: "Language",
        themeSelect: "Appearance",
        followers: "Followers",
        following: "Following"
    }
};


// ============================================================
// CIFRADO
// ============================================================

function encryptMessage(text) {

    const secretKey = "nox_secure_salt";

    let result = "";

    for (let i = 0; i < text.length; i++) {

        result += String.fromCharCode(
            text.charCodeAt(i) ^
            secretKey.charCodeAt(i % secretKey.length)
        );

    }

    return btoa(encodeURIComponent(result));
}


function decryptMessage(encoded) {

    try {

        const text = decodeURIComponent(atob(encoded));

        const secretKey = "nox_secure_salt";

        let result = "";

        for (let i = 0; i < text.length; i++) {

            result += String.fromCharCode(
                text.charCodeAt(i) ^
                secretKey.charCodeAt(i % secretKey.length)
            );

        }

        return result;

    } catch (e) {

        return "[Mensaje cifrado incompatible]";

    }

}


// ============================================================
// AVATARES
// ============================================================

document.querySelectorAll('.avatar-option').forEach(img => {

    img.addEventListener('click', (e) => {

        document
            .querySelectorAll('.avatar-option')
            .forEach(el =>
                el.classList.remove('selected')
            );

        e.target.classList.add('selected');

        selectedAvatarUrl =
            e.target.getAttribute('data-url');

    });

});


// ============================================================
// LOGIN / REGISTRO
// ============================================================

function toggleAuthMode() {

    isRegisterMode = !isRegisterMode;

    const usernameField =
        document.getElementById('auth-username');

    const avatarSelector =
        document.getElementById('avatar-selector');

    const chooseAvatarTxt =
        document.getElementById('txt-choose-avatar');

    if (usernameField)
        usernameField.style.display =
            isRegisterMode ? 'block' : 'none';

    if (avatarSelector)
        avatarSelector.style.display =
            isRegisterMode ? 'flex' : 'none';

    if (chooseAvatarTxt)
        chooseAvatarTxt.style.display =
            isRegisterMode ? 'block' : 'none';

    const submitAuthBtn =
        document.getElementById('btn-submit-auth');

    const authToggleTxt =
        document.getElementById('txt-auth-toggle');

    const t =
        translations[currentLang];

    if (submitAuthBtn)
        submitAuthBtn.innerHTML =
            `<span>${
                isRegisterMode
                    ? t.regBtn
                    : t.logBtn
            }</span>
            <i class="bi bi-arrow-right"></i>`;

    if (authToggleTxt)
        authToggleTxt.innerText =
            isRegisterMode
                ? t.switchReg
                : t.switchLog;

}


async function handleAuth() {

    const emailElem =
        document.getElementById('auth-email');

    const passwordElem =
        document.getElementById('auth-password');

    const usernameElem =
        document.getElementById('auth-username');

    if (!emailElem || !passwordElem)
        return;

    const email =
        emailElem.value.trim();

    const password =
        passwordElem.value.trim();

    const username =
        usernameElem
            ? usernameElem.value.trim()
            : "";

    if (
        !email ||
        !password ||
        (isRegisterMode && !username)
    ) {

        alert(
            "Por favor completa todos los campos requeridos."
        );

        return;

    }

    try {

        if (isRegisterMode) {

            const res =
                await auth.createUserWithEmailAndPassword(
                    email,
                    password
                );

            const user =
                res.user;

            await db
                .collection("users")
                .doc(user.uid)
                .set({

                    uid:
                        user.uid,

                    username:
                        username,

                    avatar:
                        selectedAvatarUrl,

                    bio:
                        "Hola, estoy usando B'ob.",

                    followers:
                        [],

                    following:
                        [],

                    createdAt:
                        firebase.firestore
                            .FieldValue
                            .serverTimestamp()

                });

        } else {

            await auth.signInWithEmailAndPassword(
                email,
                password
            );

        }

    } catch (error) {

        console.error(
            "Error detallado en autenticación/Firestore:",
            error
        );

        alert(
            "Error de autenticación: " +
            error.message
        );

    }

}


// ============================================================
// LOGOUT
// ============================================================

function logout() {

    auth.signOut()
        .then(() => {

            currentUserData = null;
            currentActiveChatUser = null;
            currentExternalProfileUser = null;

            if (storiesUnsubscribe) {

                storiesUnsubscribe();
                storiesUnsubscribe = null;

            }

            storiesByUser = new Map();

            closeStoryViewer();

        })
        .catch(error => {

            console.error(
                "Error al cerrar sesión:",
                error
            );

        });

}


// ============================================================
// ESTADO DE AUTENTICACIÓN
// ============================================================

auth.onAuthStateChanged((user) => {

    const authScreen =
        document.getElementById('auth-screen');

    const appScreen =
        document.getElementById('app');

    if (user) {

        if (authScreen)
            authScreen.classList.add('hidden');

        if (appScreen)
            appScreen.classList.remove('hidden');

        loadUserData(user.uid);
        loadPosts();

    } else {

        if (authScreen)
            authScreen.classList.remove('hidden');

        if (appScreen)
            appScreen.classList.add('hidden');

        currentUserData = null;

    }

});


// ============================================================
// DATOS DEL USUARIO
// ============================================================

async function loadUserData(uid) {

    db.collection("users")
        .doc(uid)
        .onSnapshot(doc => {

            if (doc.exists) {

                currentUserData = {
                    id: doc.id,
                    ...doc.data()
                };

                renderProfile();

                loadSocialData();

                loadStories();

                if (currentExternalProfileUser) {

                    viewUserProfile(
                        currentExternalProfileUser.uid
                    );

                }

            }

        }, error => {

            console.error(
                "Error al leer datos del usuario en tiempo real:",
                error
            );

        });

}


// ============================================================
// CAMBIO DE SECCIÓN
// ============================================================

function switchSection(
    sectionId,
    btnElement
) {

    document
        .querySelectorAll('.section-view')
        .forEach(sec =>
            sec.classList.remove('active')
        );

    document
        .querySelectorAll('.dock-btn')
        .forEach(btn =>
            btn.classList.remove('active')
        );

    const targetSec =
        document.getElementById(
            `sec-${sectionId}`
        );

    if (targetSec)
        targetSec.classList.add('active');

    if (btnElement)
        btnElement.classList.add('active');

}


// ============================================================
// PERFIL EXTERNO
// ============================================================

async function viewUserProfile(uid) {

    if (
        currentUserData &&
        currentUserData.uid === uid
    ) {

        switchSection(
            'profile',
            document.querySelectorAll('.dock-btn')[3]
        );

        return;

    }

    try {

        const doc =
            await db
                .collection("users")
                .doc(uid)
                .get();

        if (!doc.exists) {

            alert(
                "El usuario no existe."
            );

            return;

        }

        currentExternalProfileUser = {
            id: doc.id,
            ...doc.data()
        };

        const avatarElem =
            document.getElementById(
                'ext-profile-avatar'
            );

        const usernameElem =
            document.getElementById(
                'ext-profile-username'
            );

        const bioElem =
            document.getElementById(
                'ext-profile-bio'
            );

        const statFollowers =
            document.getElementById(
                'ext-stat-followers'
            );

        const statFollowing =
            document.getElementById(
                'ext-stat-following'
            );

        const btnFollowAction =
            document.getElementById(
                'btn-follow-action'
            );


        if (avatarElem)
            avatarElem.src =
                currentExternalProfileUser.avatar ||
                "";


        if (usernameElem)
            usernameElem.innerHTML =
                "@" +
                currentExternalProfileUser.username +
                getVerifiedBadge(
                    currentExternalProfileUser.uid
                );


        if (bioElem)
            bioElem.innerText =
                currentExternalProfileUser.bio ||
                "Sin biografía configurada.";


        if (statFollowers)
            statFollowers.innerText =
                currentExternalProfileUser.followers
                    ? currentExternalProfileUser.followers.length
                    : 0;


        if (statFollowing)
            statFollowing.innerText =
                currentExternalProfileUser.following
                    ? currentExternalProfileUser.following.length
                    : 0;


        const isFollowing =
            currentUserData &&
            currentUserData.following &&
            currentUserData.following.includes(uid);


        if (btnFollowAction) {

            btnFollowAction.innerHTML =
                isFollowing

                    ? '<i class="bi bi-person-check-fill"></i> Siguiendo'

                    : '<i class="bi bi-person-plus"></i> Seguir';

        }


        selectTab(document.querySelector('#sec-user-profile [data-tab="own"]'));
        paintBanner('ext-profile-banner', currentExternalProfileUser.banner);

        // CARGAR PUBLICACIONES + REPOSTS
        loadExternalUserPosts(uid);

        switchSection(
            'user-profile'
        );

    } catch (e) {

        console.error(
            "Error al cargar perfil de usuario:",
            e
        );

    }

}


function goBackToFeed() {

    currentExternalProfileUser = null;

    switchSection(
        'feed',
        document.querySelectorAll('.dock-btn')[0]
    );

}


// ============================================================
// FOLLOW
// ============================================================

async function toggleFollowUser() {

    if (
        !currentExternalProfileUser ||
        !currentUserData
    )
        return;

    const targetUid =
        currentExternalProfileUser.uid;

    const isFollowing =
        currentUserData.following &&
        currentUserData.following.includes(
            targetUid
        );

    await toggleFollow(
        targetUid,
        isFollowing
    );

    await viewUserProfile(
        targetUid
    );

}


// ============================================================
// BÚSQUEDA
// ============================================================

async function searchUsers(query) {

    const resultsContainer =
        document.getElementById(
            'search-results'
        );

    if (!resultsContainer)
        return;

    resultsContainer.innerHTML =
        "";

    if (
        !query ||
        query.length < 2
    )
        return;

    try {

        const snapshot =
            await db
                .collection("users")
                .where(
                    "username",
                    ">=",
                    query
                )
                .where(
                    "username",
                    "<=",
                    query + "\uf8ff"
                )
                .limit(5)
                .get();


        snapshot.forEach(doc => {

            const u =
                doc.data();

            if (
                !currentUserData ||
                u.uid === currentUserData.uid
            )
                return;


            const isFollowing =
                currentUserData.following &&
                currentUserData.following.includes(
                    u.uid
                );


            const item =
                document.createElement(
                    'div'
                );

            item.className =
                "user-list-item";


            item.innerHTML = `

                <div
                    class="user-info-flex"
                    onclick="viewUserProfile('${u.uid}')"
                    style="cursor: pointer; flex: 1;"
                >

                    <img
                        data-uid="${u.uid}" src="${u.avatar}"
                        class="user-avatar"
                        alt="Avatar"
                    >

                    <div class="user-meta">

                        <span
                            class="uname"
                            style="font-weight:600; font-size:13.5px;"
                        >
                            ${u.username}${getVerifiedBadge(u.uid)}
                        </span>

                        <span
                            class="ustatus"
                            style="display:block; font-size:11.5px; color:var(--text-secondary);"
                        >
                            ${
                                u.bio
                                    ? u.bio.substring(0, 30)
                                    : ''
                            }
                        </span>

                    </div>

                </div>

                <button
                    class="btn-secondary"
                    style="width: auto; padding: 6px 12px;"
                    onclick="toggleFollow('${u.uid}', ${isFollowing})"
                >
                    ${
                        isFollowing
                            ? 'Siguiendo'
                            : 'Seguir'
                    }
                </button>

            `;

            resultsContainer.appendChild(
                item
            );

        });

    } catch (e) {

        console.error(
            "Error en búsqueda:",
            e
        );

    }

}


// ============================================================
// FOLLOW
// ============================================================

async function toggleFollow(
    targetUid,
    isFollowing
) {

    if (!currentUserData)
        return;

    const myUid =
        currentUserData.uid;

    const myRef =
        db
            .collection("users")
            .doc(myUid);

    const targetRef =
        db
            .collection("users")
            .doc(targetUid);


    const batch =
        db.batch();


    if (isFollowing) {

        batch.update(
            myRef,
            {
                following:
                    firebase.firestore
                        .FieldValue
                        .arrayRemove(
                            targetUid
                        )
            }
        );

        batch.update(
            targetRef,
            {
                followers:
                    firebase.firestore
                        .FieldValue
                        .arrayRemove(
                            myUid
                        )
            }
        );

    } else {

        batch.update(
            myRef,
            {
                following:
                    firebase.firestore
                        .FieldValue
                        .arrayUnion(
                            targetUid
                        )
            }
        );

        batch.update(
            targetRef,
            {
                followers:
                    firebase.firestore
                        .FieldValue
                        .arrayUnion(
                            myUid
                        )
            }
        );


        db.collection("notifications")
            .add({

                to:
                    targetUid,

                from:
                    myUid,

                fromUsername:
                    currentUserData.username,

                type:
                    "follow",

                timestamp:
                    firebase.firestore
                        .FieldValue
                        .serverTimestamp()

            });

    }


    await batch.commit();


    if (isFollowing) {

        currentUserData.following =
            currentUserData.following.filter(
                id =>
                    id !== targetUid
            );

    } else {

        if (!currentUserData.following)
            currentUserData.following = [];

        currentUserData.following.push(
            targetUid
        );

    }


    renderProfile();

    loadSocialData();


    const searchInput =
        document.getElementById(
            'search-input'
        );

    if (searchInput)
        searchUsers(
            searchInput.value.trim()
        );

}


// ============================================================
// DATOS SOCIALES
// ============================================================

async function loadSocialData() {

    if (!currentUserData)
        return;


    watchNotifications();

    const mutualContainer =
        document.getElementById(
            'mutual-friends-list'
        );

    const chatThreads =
        document.getElementById(
            'chat-threads'
        );


    if (
        !mutualContainer ||
        !chatThreads
    )
        return;


    mutualContainer.innerHTML =
        "";

    chatThreads.innerHTML =
        "";


    const following =
        currentUserData.following ||
        [];

    const followers =
        currentUserData.followers ||
        [];


    const mutuals =
        following.filter(
            uid =>
                followers.includes(uid)
        );


    const noChatsTxt =
        document.getElementById(
            'txt-no-chats'
        );


    if (mutuals.length === 0) {

        mutualContainer.innerHTML =
            "<p style='font-size:13px; color:var(--text-secondary);'>Aún no tienes amigos mutuos. Sigue a alguien que también te siga.</p>";

        if (noChatsTxt)
            noChatsTxt.style.display =
                "block";

        return;

    }


    if (noChatsTxt)
        noChatsTxt.style.display =
            "none";


    for (const mUid of mutuals) {

        const uDoc =
            await db
                .collection("users")
                .doc(mUid)
                .get();


        if (!uDoc.exists)
            continue;


        const mUser =
            uDoc.data();


        const mItem =
            document.createElement(
                'div'
            );

        mItem.className =
            "user-list-item";


        mItem.innerHTML = `

            <div
                class="user-info-flex"
                onclick="viewUserProfile('${mUser.uid}')"
                style="cursor: pointer; flex: 1;"
            >

                <img
                    data-uid="${mUser.uid}" src="${mUser.avatar}"
                    class="user-avatar"
                    alt="Avatar"
                >

                <span
                    class="uname"
                    style="font-weight:600; font-size:13.5px;"
                >
                    ${mUser.username}${getVerifiedBadge(mUser.uid)}
                </span>

            </div>

            <button
                class="btn-secondary"
                style="width: auto; padding: 6px 12px;"
                onclick="openChat('${mUser.uid}', '${mUser.username}', '${mUser.avatar}')"
            >
                Chatear
            </button>

        `;


        mutualContainer.appendChild(
            mItem
        );


        const threadItem =
            document.createElement(
                'div'
            );

        threadItem.className =
            "chat-thread-item";

        threadItem.style.cssText =
            "display: flex; align-items: center; gap: 12px; padding: 12px; border-bottom: 1px solid var(--border-color); cursor: pointer; transition: background 0.2s;";


        threadItem.innerHTML = `

            <img
                data-uid="${mUser.uid}" src="${mUser.avatar}"
                class="user-avatar"
                alt="Avatar"
            >

            <span
                style="font-size:13px; font-weight:600;"
            >
                ${mUser.username}${getVerifiedBadge(mUser.uid)}
            </span>

        `;


        threadItem.onclick =
            () =>
                openChat(
                    mUser.uid,
                    mUser.username,
                    mUser.avatar
                );


        chatThreads.appendChild(
            threadItem
        );

    }

}


// ============================================================
// CHAT
// ============================================================

function openChat(
    uid,
    username,
    avatar
) {

    currentActiveChatUser = {
        uid,
        username,
        avatar
    };


    const chatHeader =
        document.getElementById(
            'active-chat-header'
        );


    if (chatHeader) {

        chatHeader.innerHTML = `

            <div
                class="user-info-flex"
                onclick="viewUserProfile('${uid}')"
                style="cursor: pointer; display: flex; align-items: center; gap: 10px;"
            >

                <img
                    data-uid="${uid}" src="${avatar}"
                    class="user-avatar"
                    alt="Avatar"
                >

                <span>
                    ${username}${getVerifiedBadge(uid)}
                </span>

            </div>

        `;

    }


    const chatInputWrapper =
        document.getElementById(
            'chat-input-wrapper'
        );


    if (chatInputWrapper)
        chatInputWrapper.classList.remove(
            'hidden'
        );


    const dockBtns =
        document.querySelectorAll(
            '.dock-btn'
        );


    if (dockBtns.length > 1) {

        switchSection(
            'chat',
            dockBtns[1]
        );

    } else {

        switchSection(
            'chat'
        );

    }


    loadMessages();

}


// ============================================================
// MENSAJES
// ============================================================

function loadMessages() {
    if (!currentActiveChatUser || !currentUserData) return;

    // Cerrar el chat anterior para que no se mezclen los mensajes
    if (messagesUnsubscribe) messagesUnsubscribe();

    const chatId = [currentUserData.uid, currentActiveChatUser.uid].sort().join("_");

    messagesUnsubscribe = db.collection("chats").doc(chatId).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(snapshot => {
            const container = document.getElementById('chat-messages-container');
            if (!container) return;
            container.innerHTML = "";
            let lastDay = "";

            snapshot.forEach(doc => {
                const msg = doc.data();
                const date = msg.timestamp?.toDate ? msg.timestamp.toDate() : new Date();
                const day = date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });

                if (day !== lastDay) {
                    const separator = document.createElement('div');
                    separator.className = 'chat-day';
                    separator.innerText = day === new Date().toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) ? 'Hoy' : day;
                    container.appendChild(separator);
                    lastDay = day;
                }

                const bubble = document.createElement('div');
                bubble.className = `message-bubble ${msg.sender === currentUserData.uid ? 'sent' : 'received'}`;
                bubble.innerText = decryptMessage(msg.encryptedPayload);

                const time = document.createElement('small');
                time.innerText = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
                bubble.appendChild(time);
                container.appendChild(bubble);
            });

            container.scrollTop = container.scrollHeight;
        });
}


function handleKeyPress(event) {

    if (event.key === 'Enter' && prefs.enterSends) {

        sendMessage();

    }

}


async function sendMessage() {

    const input =
        document.getElementById(
            'message-input'
        );

    if (!input)
        return;


    const text =
        input.value.trim();


    if (
        !text ||
        !currentActiveChatUser ||
        !currentUserData
    )
        return;


    const isMutual =
        currentUserData.following.includes(
            currentActiveChatUser.uid
        ) &&
        currentUserData.followers.includes(
            currentActiveChatUser.uid
        );


    if (!isMutual) {

        alert(
            "Solo puedes enviar mensajes a usuarios con seguimiento mutuo."
        );

        return;

    }


    const encrypted =
        encryptMessage(text);


    const chatId =
        [
            currentUserData.uid,
            currentActiveChatUser.uid
        ]
        .sort()
        .join("_");


    await db
        .collection("chats")
        .doc(chatId)
        .collection("messages")
        .add({

            sender:
                currentUserData.uid,

            encryptedPayload:
                encrypted,

            timestamp:
                firebase.firestore
                    .FieldValue
                    .serverTimestamp()

        });


    input.value =
        "";

}


// ============================================================
// PERFIL PROPIO
// ============================================================

function renderProfile() {

    if (!currentUserData)
        return;


    const avatarElem =
        document.getElementById(
            'profile-view-avatar'
        );

    const usernameElem =
        document.getElementById(
            'profile-view-username'
        );

    const bioElem =
        document.getElementById(
            'profile-view-bio'
        );

    const statFollowers =
        document.getElementById(
            'stat-followers'
        );

    const statFollowing =
        document.getElementById(
            'stat-following'
        );

    const editBio =
        document.getElementById(
            'edit-bio'
        );

    const storyCreateAvatar =
        document.getElementById(
            'story-create-avatar'
        );


    if (avatarElem)
        avatarElem.src =
            currentUserData.avatar;


    if (storyCreateAvatar)
        storyCreateAvatar.src =
            currentUserData.avatar;


    if (usernameElem)
        usernameElem.innerHTML =
            "@" +
            currentUserData.username +
            getVerifiedBadge(
                currentUserData.uid
            );


    paintBanner('profile-banner', ownBanner());

    if (bioElem)
        bioElem.innerText =
            currentUserData.bio ||
            "Sin biografía.";


    if (statFollowers)
        statFollowers.innerText =
            currentUserData.followers
                ? currentUserData.followers.length
                : 0;


    if (statFollowing)
        statFollowing.innerText =
            currentUserData.following
                ? currentUserData.following.length
                : 0;


    if (editBio)
        editBio.value =
            currentUserData.bio ||
            "";

}


// ============================================================
// ACTUALIZAR PERFIL
// ============================================================

async function updateProfile() {

    if (!currentUserData)
        return;


    const editBioElem =
        document.getElementById(
            'edit-bio'
        );

    if (!editBioElem)
        return;


    const newBio =
        editBioElem.value.trim();


    await db
        .collection("users")
        .doc(currentUserData.uid)
        .update({
            bio: newBio
        });


    alert(
        "Perfil actualizado correctamente."
    );

}


// ============================================================
// AVATAR
// ============================================================

function handleAvatarUpload(event) {

    const file =
        event.target.files[0];

    if (!file)
        return;


    const reader =
        new FileReader();


    reader.onload =
        function(e) {

            const img =
                new Image();

            img.src =
                e.target.result;


            img.onload =
                function() {

                    const canvas =
                        document.createElement(
                            'canvas'
                        );

                    const MAX_WIDTH =
                        120;

                    const MAX_HEIGHT =
                        120;

                    let width =
                        img.width;

                    let height =
                        img.height;


                    if (width > height) {

                        if (width > MAX_WIDTH) {

                            height *=
                                MAX_WIDTH / width;

                            width =
                                MAX_WIDTH;

                        }

                    } else {

                        if (height > MAX_HEIGHT) {

                            width *=
                                MAX_HEIGHT / height;

                            height =
                                MAX_HEIGHT;

                        }

                    }


                    canvas.width =
                        width;

                    canvas.height =
                        height;


                    const ctx =
                        canvas.getContext(
                            '2d'
                        );


                    ctx.drawImage(
                        img,
                        0,
                        0,
                        width,
                        height
                    );


                    const compressedDataUrl =
                        canvas.toDataURL(
                            'image/jpeg',
                            0.6
                        );


                    currentUserData.avatar =
                        compressedDataUrl;


                    document
                        .getElementById(
                            'profile-view-avatar'
                        )
                        .src =
                        compressedDataUrl;


                    if (
                        currentUserData &&
                        db
                    ) {

                        db
                            .collection('users')
                            .doc(
                                currentUserData.uid
                            )
                            .update({

                                avatar:
                                    compressedDataUrl

                            })
                            .then(() => {

                                console.log(
                                    "Avatar actualizado y comprimido exitosamente."
                                );

                            })
                            .catch(err =>
                                console.error(
                                    "Error al guardar avatar:",
                                    err
                                )
                            );

                    }

                };

        };


    reader.readAsDataURL(file);

}


// ============================================================
// IMAGEN DE POST
// ============================================================

function handlePostImageSelect(event) {

    const file =
        event.target.files[0];

    if (!file)
        return;


    const reader =
        new FileReader();


    reader.onload =
        function(e) {

            const img =
                new Image();

            img.src =
                e.target.result;


            img.onload =
                function() {

                    const canvas =
                        document.createElement(
                            'canvas'
                        );

                    const MAX_WIDTH =
                        600;

                    const MAX_HEIGHT =
                        600;

                    let width =
                        img.width;

                    let height =
                        img.height;


                    if (width > height) {

                        if (width > MAX_WIDTH) {

                            height *=
                                MAX_WIDTH / width;

                            width =
                                MAX_WIDTH;

                        }

                    } else {

                        if (height > MAX_HEIGHT) {

                            width *=
                                MAX_HEIGHT / height;

                            height =
                                MAX_HEIGHT;

                        }

                    }


                    canvas.width =
                        width;

                    canvas.height =
                        height;


                    const ctx =
                        canvas.getContext(
                            '2d'
                        );


                    ctx.drawImage(
                        img,
                        0,
                        0,
                        width,
                        height
                    );


                    currentPostCompressedImage =
                        canvas.toDataURL(
                            'image/jpeg',
                            0.7
                        );


                    const previewContainer =
                        document.getElementById(
                            'post-image-preview-container'
                        );

                    const previewImg =
                        document.getElementById(
                            'post-image-preview'
                        );


                    if (
                        previewContainer &&
                        previewImg
                    ) {

                        previewImg.src =
                            currentPostCompressedImage;

                        previewContainer
                            .classList
                            .remove(
                                'hidden'
                            );

                    }

                };

        };


    reader.readAsDataURL(file);

}


function removePostImage() {

    currentPostCompressedImage =
        null;


    const previewContainer =
        document.getElementById(
            'post-image-preview-container'
        );

    const previewImg =
        document.getElementById(
            'post-image-preview'
        );

    const fileInput =
        document.getElementById(
            'post-image-input'
        );


    if (previewContainer)
        previewContainer.classList.add(
            'hidden'
        );

    if (previewImg)
        previewImg.src =
            '';

    if (fileInput)
        fileInput.value =
            '';

}


// ============================================================
// CONTADOR DE POSTS
// ============================================================

const postTextInput =
    document.getElementById(
        'post-text-input'
    );


if (postTextInput) {

    postTextInput.addEventListener(
        'input',
        function() {

            const remaining =
                300 -
                this.value.length;

            const counter =
                document.getElementById(
                    'post-char-count'
                );

            if (counter)
                counter.innerText =
                    remaining;

        }
    );

}


// ============================================================
// CREAR POST
// ============================================================

function createPost() {

    const textInput =
        document.getElementById(
            'post-text-input'
        );

    if (!textInput)
        return;


    const text =
        textInput.value.trim();


    if (
        !text &&
        !currentPostCompressedImage
    ) {

        return alert(
            "Escribe algo o adjunta una imagen para publicar."
        );

    }


    if (!currentUserData) {

        alert(
            "Debes iniciar sesión para publicar."
        );

        return;

    }


    const postData = {

        uid:
            currentUserData.uid,

        username:
            currentUserData.username ||
            "Usuario",

        avatar:
            currentUserData.avatar ||
            "",

        text:
            text,

        image:
            currentPostCompressedImage ||
            null,
        tags:
            extractTags(text),


        likes:
            [],

        reposts:
            [],

        createdAt:
            firebase.firestore
                .FieldValue
                .serverTimestamp()

    };


    db.collection('posts')
        .add(postData)
        .then(ref => {

            sendMentions(text, ref.id);

            textInput.value =
                '';
            clearPostDraft();
            switchSection('feed', document.querySelector('.dock-btn'));

            const charCount =
                document.getElementById(
                    'post-char-count'
                );

            if (charCount)
                charCount.innerText =
                    '300';

            removePostImage();

        })
        .catch(err =>
            console.error(
                "Error al crear post:",
                err
            )
        );

}


// ============================================================
// CARGAR POSTS GLOBALES
// ============================================================

function loadPosts() {

    db.collection('posts')
        .orderBy(
            'createdAt',
            'desc'
        )
        .onSnapshot(snapshot => {

            const globalContainer =
                document.getElementById(
                    'global-posts-container'
                );

            const myProfileContainer =
                document.getElementById(
                    'my-profile-posts-container'
                );


            if (!globalContainer)
                return;


            globalContainer.innerHTML =
                '';

            if (myProfileContainer)
                myProfileContainer.innerHTML =
                    '';


            if (snapshot.empty) {

                globalContainer.innerHTML =
                    '<p style="font-size: 13px; color: var(--text-secondary); text-align: center; padding: 20px;">No hay publicaciones aún.</p>';

                if (myProfileContainer)

                    myProfileContainer.innerHTML =
                        '<p style="font-size: 13px; color: var(--text-secondary); text-align: center; padding: 10px;">Aún no has publicado nada.</p>';

                return;

            }


            const docs = snapshot.docs;

            docs.forEach(doc => {

                const data =
                    doc.data();

                const postId =
                    doc.id;


                renderPostCard(
                    postId,
                    data,
                    globalContainer
                );


            });

            if (currentUserData && myProfileContainer) {
                const me = currentUserData.uid;
                const pin = d => (d.data().uid === me && d.data().pinned ? 1 : 0);

                [...docs].sort((a, b) => pin(b) - pin(a)).forEach(doc => {
                    const data = doc.data();
                    const isOwner = data.uid === me;
                    const isRepostedByMe = data.reposts && data.reposts.includes(me);

                    if (isOwner || isRepostedByMe) {
                        renderPostCard(
                            doc.id,
                            data,
                            myProfileContainer,
                            isOwner ? null : "Reposteado por ti"
                        );
                    }
                });
            }

        });

}


// ============================================================
// PERFIL EXTERNO:
// PUBLICACIONES PROPIAS + REPOSTS
// ============================================================

function loadExternalUserPosts(
    targetUid
) {

    const extContainer =
        document.getElementById(
            'ext-user-posts-container'
        );


    if (!extContainer)
        return;


    externalUnsubs.forEach(stop => stop());
    externalUnsubs = [];

    let ownPosts =
        new Map();

    let repostedPosts =
        new Map();


    const renderExternalPosts =
        () => {

            extContainer.innerHTML =
                '';


            const allPosts =
                new Map();


            // --------------------------------------------
            // POSTS CREADOS POR EL USUARIO
            // --------------------------------------------

            ownPosts.forEach(
                (data, id) => {

                    allPosts.set(
                        id,
                        {
                            data:
                                data,

                            badge:
                                null
                        }
                    );

                }
            );


            // --------------------------------------------
            // POSTS REPOSTEADOS POR EL USUARIO
            // --------------------------------------------

            repostedPosts.forEach(
                (data, id) => {

                    // Si el post también es suyo,
                    // no lo mostramos dos veces.
                    if (!allPosts.has(id)) {

                        allPosts.set(
                            id,
                            {
                                data:
                                    data,

                                badge:
                                    "Reposteado por @" +
                                    (
                                        currentExternalProfileUser?.username ||
                                        "este usuario"
                                    )
                            }
                        );

                    }

                }
            );


            const posts =
                Array.from(
                    allPosts.entries()
                );


            // Ordenar por fecha más reciente
            posts.sort(
                (a, b) => {

                    const timeA =
                        a[1].data.createdAt?.toMillis
                            ? a[1].data.createdAt.toMillis()
                            : 0;


                    const timeB =
                        b[1].data.createdAt?.toMillis
                            ? b[1].data.createdAt.toMillis()
                            : 0;


                    const pinA = a[1].data.uid === targetUid && a[1].data.pinned ? 1 : 0;
                    const pinB = b[1].data.uid === targetUid && b[1].data.pinned ? 1 : 0;

                    return (pinB - pinA) || (timeB - timeA);

                }
            );


            if (posts.length === 0) {

                extContainer.innerHTML =
                    '<p style="font-size: 13px; color: var(--text-secondary); text-align: center; padding: 10px;">Este usuario no tiene publicaciones ni reposts.</p>';

                return;

            }


            posts.forEach(
                ([postId, postInfo]) => {

                    renderPostCard(
                        postId,
                        postInfo.data,
                        extContainer,
                        postInfo.badge
                    );

                }
            );

        };


    // ========================================================
    // PUBLICACIONES CREADAS POR EL USUARIO
    // ========================================================

    const stopOwn = db.collection('posts')
        .where(
            'uid',
            '==',
            targetUid
        )
        .onSnapshot(
            snapshot => {

                ownPosts.clear();


                snapshot.forEach(doc => {

                    ownPosts.set(
                        doc.id,
                        doc.data()
                    );

                });


                renderExternalPosts();

            },
            error => {

                console.error(
                    "Error al cargar publicaciones del perfil:",
                    error
                );

            }
        );


    // ========================================================
    // PUBLICACIONES REPOSTEADAS POR EL USUARIO
    // ========================================================

    const stopReposts = db.collection('posts')
        .where(
            'reposts',
            'array-contains',
            targetUid
        )
        .onSnapshot(
            snapshot => {

                repostedPosts.clear();


                snapshot.forEach(doc => {

                    repostedPosts.set(
                        doc.id,
                        doc.data()
                    );

                });


                renderExternalPosts();

            },
            error => {

                console.error(
                    "Error al cargar reposts del perfil:",
                    error
                );

            }
        );


    externalUnsubs = [stopOwn, stopReposts];
}


// ============================================================
// RENDERIZAR POST
// ============================================================

function renderPostCard(
    postId,
    data,
    container,
    badgeLabel = null
) {

    const isLiked =
        currentUserData &&
        data.likes &&
        data.likes.includes(
            currentUserData.uid
        );


    const isReposted =
        currentUserData &&
        data.reposts &&
        data.reposts.includes(
            currentUserData.uid
        );


    const likesCount =
        data.likes
            ? data.likes.length
            : 0;


    const repostsCount =
        data.reposts
            ? data.reposts.length
            : 0;


    const card =
        document.createElement(
            'div'
        );


    card.className =
        'tweet-card';

    const profileUid = container.id === 'ext-user-posts-container'
        ? currentExternalProfileUser?.uid
        : currentUserData?.uid;
    card.dataset.own = data.uid === profileUid ? '1' : '0';
    card.dataset.shared = data.reposts?.includes(profileUid) ? '1' : '0';


    card.innerHTML = `

        ${
            badgeLabel
                ? `
                    <span
                        style="
                            font-size: 10px;
                            color: var(--accent);
                            font-weight: 600;
                            display: block;
                            margin-bottom: 6px;
                        "
                    >
                        <i class="bi bi-repeat"></i>
                        ${badgeLabel}
                    </span>
                `
                : ''
        }


        ${data.pinned ? '<span class="pin-badge"><i class="bi bi-pin-angle-fill"></i> Fijada</span>' : ''}

        <div class="tweet-header">

            <img
                data-uid="${data.uid}" src="${
                    data.avatar ||
                    'https://api.dicebear.com/7.x/pixel-art/svg?seed=default'
                }"
                class="tweet-avatar"
                alt="Avatar"
                onclick="viewUserProfile('${data.uid}')"
                style="cursor: pointer;"
            >


            <div>

                <h4
                    style="
                        font-size: 14px;
                        font-weight: 600;
                        color: var(--text-primary);
                        cursor: pointer;
                    "
                    onclick="viewUserProfile('${data.uid}')"
                >
                    @${data.username}${getVerifiedBadge(data.uid)}
                </h4>


                <span
                    style="
                        font-size: 11px;
                        color: var(--text-secondary);
                    "
                >
                    ${timeTag(data.createdAt)}${data.edited ? ' (editada)' : ''}
                </span>

            </div>

            ${postMenu(postId, data)}

        </div>


        <div class="tweet-body">
            ${escapeHTML(data.text)}
        </div>


        ${
            data.image
                ? `

                    <div
                        style="
                            margin-top: 10px;
                            margin-bottom: 10px;
                            border-radius: var(--radius-sm, 8px);
                            overflow: hidden;
                            border: 1px solid var(--border-color);
                        "
                    >

                        <img
                            src="${data.image}"
                            alt="Imagen del post"
                            style="
                                width: 100%;
                                max-height: 350px;
                                object-fit: cover;
                                display: block;
                            "
                        >

                    </div>

                `
                : ''
        }


        <div class="tweet-footer">

            <button
                class="tweet-action-btn ${
                    isLiked
                        ? 'liked'
                        : ''
                }"
                onclick="toggleLike('${postId}')"
            >

                <i
                    class="bi ${
                        isLiked
                            ? 'bi-heart-fill'
                            : 'bi-heart'
                    }"
                ></i>

                <span>
                    ${likesCount}
                </span>

            </button>


            <button
                class="tweet-action-btn"
                onclick="toggleCommentBox(this)"
            >

                <i class="bi bi-chat"></i>

                <span class="comment-count">0</span>

            </button>


            <button
                class="tweet-action-btn ${
                    isReposted
                        ? 'reposted'
                        : ''
                }"
                onclick="toggleRepost('${postId}')"
            >

                <i class="bi bi-repeat"></i>

                <span>
                    ${repostsCount}
                </span>

            </button>

        </div>


        <div class="comments-section ${openComments.has(postId) ? '' : 'hidden'}" id="comments-${postId}">
            <button type="button" class="comments-more hidden" onclick="showAllComments('${postId}', this)"></button>
            <div class="comments-list"></div>
            <div class="comment-form">
                <input
                    type="text"
                    id="comment-input-${postId}"
                    class="comment-input"
                    placeholder="Escribe un comentario..."
                    maxlength="300"
                    enterkeyhint="send"
                    oninput="commentDrafts.set('${postId}', this.value)"
                    onkeydown="commentKey(event, '${postId}')"
                >
                <button type="button" class="comment-send" aria-label="Enviar comentario" onclick="addComment('${postId}', this)">
                    <i class="bi bi-send-fill"></i>
                </button>
            </div>
        </div>
    `;


    container.appendChild(
        card
    );


    card.dataset.author = data.uid;
    card.querySelector('.comment-input').value = commentDrafts.get(postId) || '';
    loadComments(postId, card);

}


// ============================================================
// LIKE
// ============================================================

function toggleLike(
    postId
) {

    if (!currentUserData)
        return;


    const postRef =
        db
            .collection('posts')
            .doc(postId);


    let author = null;

    db.runTransaction(
        transaction => {

            return transaction
                .get(postRef)
                .then(doc => {

                    if (!doc.exists)
                        return;


                    author = null;
                    let likes =
                        doc.data().likes ||
                        [];


                    if (
                        likes.includes(
                            currentUserData.uid
                        )
                    ) {

                        likes =
                            likes.filter(
                                uid =>
                                    uid !==
                                    currentUserData.uid
                            );

                    } else {

                        likes.push(
                            currentUserData.uid
                        );
                        author = doc.data().uid;

                    }


                    transaction.update(
                        postRef,
                        {
                            likes:
                                likes
                        }
                    );

                });

        }
    )
    .then(() => notify(author, 'like', postId))
    .catch(err =>
        console.error(
            "Error en like:",
            err
        )
    );

}


// ============================================================
// REPOST
// ============================================================

function toggleRepost(
    postId
) {

    if (!currentUserData)
        return;


    const postRef =
        db
            .collection('posts')
            .doc(postId);


    let author = null;

    db.runTransaction(
        transaction => {

            return transaction
                .get(postRef)
                .then(doc => {

                    if (!doc.exists)
                        return;


                    author = null;
                    let reposts =
                        doc.data().reposts ||
                        [];


                    if (
                        reposts.includes(
                            currentUserData.uid
                        )
                    ) {

                        reposts =
                            reposts.filter(
                                uid =>
                                    uid !==
                                    currentUserData.uid
                            );

                    } else {

                        reposts.push(
                            currentUserData.uid
                        );
                        author = doc.data().uid;

                    }


                    transaction.update(
                        postRef,
                        {
                            reposts:
                                reposts
                        }
                    );

                });

        }
    )
    .then(() => notify(author, 'repost', postId))
    .catch(err =>
        console.error(
            "Error en repost:",
            err
        )
    );

}


// ============================================================
// COMENTARIOS
// ============================================================

// Se conservan aunque las publicaciones se vuelvan a dibujar
const openComments = new Set();
const expandedComments = new Set();
const commentDrafts = new Map();
const VISIBLE_COMMENTS = 3;

function toggleCommentBox(button) {
    const box = button.closest('.tweet-card').querySelector('.comments-section');
    const postId = box.id.replace('comments-', '');
    box.classList.toggle('hidden');
    if (box.classList.contains('hidden')) openComments.delete(postId);
    else openComments.add(postId);
}

function showAllComments(postId, button) {
    expandedComments.add(postId);
    button.classList.add('hidden');
    button.parentElement.querySelectorAll('.comment-item.older')
        .forEach(item => item.classList.remove('older'));
}

function commentKey(event, postId) {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    addComment(postId, event.target.nextElementSibling);
}

function addComment(postId, button) {
    if (!currentUserData) return;
    const input = button.parentElement.querySelector('input');
    const text = input.value.trim();
    if (!text || button.disabled) return;
    button.disabled = true;
    input.value = '';
    commentDrafts.delete(postId);

    db.collection('posts').doc(postId).collection('comments')
        .add({
            uid: currentUserData.uid,
            username: currentUserData.username || 'Usuario',
            text: text,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        })
        .then(() => {
            db.collection('posts').doc(postId).get()
                .then(d => notify(d.data()?.uid, 'comment'));
        })
        .catch(err => {
            console.error('Error al comentar:', err);
            input.value = text;
            commentDrafts.set(postId, text);
            alert('No se pudo enviar el comentario.');
        })
        .finally(() => { button.disabled = false; });
}

function deleteComment(postId, commentId) {
    if (!confirm('¿Eliminar este comentario?')) return;
    db.collection('posts').doc(postId).collection('comments').doc(commentId).delete()
        .catch(err => {
            console.error('Error al eliminar el comentario:', err);
            alert('No se pudo eliminar el comentario.');
        });
}

function buildComment(postId, doc, card) {
    const data = doc.data();
    const me = currentUserData?.uid;
    const item = document.createElement('div');
    item.className = 'comment-item';
    item.innerHTML = `
        <img class="comment-avatar" alt="">
        <div class="comment-main">
            <div class="comment-bubble">
                <strong></strong>
                <p>${escapeHTML(data.text)}</p>
            </div>
            <div class="comment-meta">
                ${timeTag(data.createdAt)}
                <button type="button" class="comment-reply">Responder</button>
            </div>
        </div>`;

    const avatar = item.querySelector('img');
    avatar.src = avatarByUid.get(data.uid) || 'https://api.dicebear.com/7.x/pixel-art/svg?seed=default';
    avatar.dataset.uid = data.uid;

    const name = item.querySelector('strong');
    name.textContent = '@' + data.username;
    name.insertAdjacentHTML('beforeend', getVerifiedBadge(data.uid));
    avatar.onclick = name.onclick = () => viewUserProfile(data.uid);

    item.querySelector('.comment-reply').onclick = () => {
        const input = card.querySelector('.comment-input');
        input.value = `@${data.username} `;
        commentDrafts.set(postId, input.value);
        input.focus();
    };

    // Puede borrar quien comentó o el autor de la publicación
    if (me && (data.uid === me || card.dataset.author === me)) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.onclick = () => deleteComment(postId, doc.id);
        item.querySelector('.comment-meta').appendChild(remove);
    }
    return item;
}

function loadComments(postId, card) {
    const list = card.querySelector('.comments-list');
    if (!list) return;

    const stop = db.collection('posts').doc(postId).collection('comments')
        .orderBy('createdAt', 'asc')
        .onSnapshot(snapshot => {
            // La tarjeta ya fue reemplazada: deja de escuchar
            if (!card.isConnected) return stop();

            list.innerHTML = '';
            card.querySelector('.comment-count').textContent = snapshot.size;
            const more = card.querySelector('.comments-more');
            const hidden = expandedComments.has(postId) ? 0 : Math.max(0, snapshot.size - VISIBLE_COMMENTS);
            more.classList.toggle('hidden', hidden === 0);
            more.textContent = `Ver comentarios anteriores (${hidden})`;

            if (snapshot.empty) {
                list.innerHTML = '<p class="comments-empty">Sé el primero en comentar.</p>';
                return;
            }
            snapshot.docs.forEach((doc, i) => {
                const item = buildComment(postId, doc, card);
                if (i < hidden) item.classList.add('older');
                list.appendChild(item);
            });
        }, err => console.error('Error al leer comentarios:', err));
}

// ============================================================

function escapeHTML(
    str
) {

    return str.replace(
        /[&<>'"]/g,

        tag =>
            ({
                '&':
                    '&amp;',

                '<':
                    '&lt;',

                '>':
                    '&gt;',

                "'":
                    '&#39;',

                '"':
                    '&quot;'

            }[tag] || tag)
    );

}


// ============================================================
// TEMA
// ============================================================

function changeTheme(
    theme
) {

    document.documentElement
        .setAttribute(
            'data-theme',
            theme
        );

}


// ============================================================
// IDIOMA
// ============================================================

function changeLanguage(
    lang
) {

    currentLang =
        lang;


    const t =
        translations[lang];


    if (!t)
        return;


    const setTxt =
        (id, text) => {

            const el =
                document.getElementById(
                    id
                );

            if (el)
                el.innerText =
                    text;

        };


    setTxt(
        'lbl-feed-title',
        t.feedTitle
    );

    setTxt(
        'lbl-search-head',
        t.searchHead
    );

    setTxt(
        'lbl-notif-head',
        t.notifHead
    );

    setTxt(
        'lbl-friends-head',
        t.friendsHead
    );

    setTxt(
        'lbl-profile-title',
        t.profileTitle
    );

    setTxt(
        'lbl-edit-profile',
        t.editProfile
    );

    setTxt(
        'btn-save-profile',
        t.saveProfile
    );

    setTxt(
        'lbl-settings-title',
        t.settingsTitle
    );

    setTxt(
        'lbl-lang-select',
        t.langSelect
    );

    setTxt(
        'lbl-theme-select',
        t.themeSelect
    );

    setTxt(
        'lbl-stat-followers',
        t.followers
    );

    setTxt(
        'lbl-stat-following',
        t.following
    );


    const submitAuthBtn =
        document.getElementById(
            'btn-submit-auth'
        );

    const authToggleTxt =
        document.getElementById(
            'txt-auth-toggle'
        );


    if (submitAuthBtn) {

        submitAuthBtn.innerHTML =
            `<span>${
                isRegisterMode
                    ? t.regBtn
                    : t.logBtn
            }</span>
            <i class="bi bi-arrow-right"></i>`;

    }


    if (authToggleTxt) {

        authToggleTxt.innerText =
            isRegisterMode
                ? t.switchReg
                : t.switchLog;

    }

}


// ============================================================
// HISTORIAS (EXPIRAN A LAS 24 HORAS)
// ============================================================

const STORY_DURATION_MS =
    24 * 60 * 60 * 1000; // 24 horas

const STORY_IMAGE_MS =
    5000; // duración de cada historia tipo imagen

const MAX_STORY_WIDTH =
    800;

const MAX_STORY_HEIGHT =
    1200;

const MAX_STORY_VIDEO_BYTES =
    900000; // límite aproximado por el tamaño máx. de un doc de Firestore


let storiesByUser =
    new Map(); // uid -> { uid, username, avatar, stories: [...] }

let storiesUnsubscribe =
    null;

let currentStoryQueue =
    [];

let currentStoryUserIndex =
    0;

let currentStoryIndex =
    0;

let storyProgressTimer =
    null;

let storyProgressStart =
    0;

let storyProgressElapsed =
    0;

let storyProgressDuration =
    STORY_IMAGE_MS;

let storyProgressPaused =
    false;


// ------------------------------------------------------------
// SELECCIÓN Y SUBIDA DE HISTORIA
// ------------------------------------------------------------

function handleStorySelect(event) {

    const file =
        event.target.files[0];

    if (!file)
        return;


    if (!currentUserData) {

        alert(
            "Debes iniciar sesión para publicar una historia."
        );

        event.target.value =
            '';

        return;

    }


    const isVideo =
        file.type.startsWith('video/');


    if (isVideo) {

        const reader =
            new FileReader();


        reader.onload =
            function(e) {

                const dataUrl =
                    e.target.result;


                if (dataUrl.length > MAX_STORY_VIDEO_BYTES) {

                    alert(
                        "El video es demasiado pesado para subirlo como historia. Prueba con uno más corto o usa una imagen."
                    );

                    return;

                }


                uploadStory(
                    dataUrl,
                    "video"
                );

            };


        reader.readAsDataURL(file);

        event.target.value =
            '';

        return;

    }


    const reader =
        new FileReader();


    reader.onload =
        function(e) {

            const img =
                new Image();

            img.src =
                e.target.result;


            img.onload =
                function() {

                    const canvas =
                        document.createElement(
                            'canvas'
                        );

                    let width =
                        img.width;

                    let height =
                        img.height;


                    if (width > height) {

                        if (width > MAX_STORY_WIDTH) {

                            height *=
                                MAX_STORY_WIDTH / width;

                            width =
                                MAX_STORY_WIDTH;

                        }

                    } else {

                        if (height > MAX_STORY_HEIGHT) {

                            width *=
                                MAX_STORY_HEIGHT / height;

                            height =
                                MAX_STORY_HEIGHT;

                        }

                    }


                    canvas.width =
                        width;

                    canvas.height =
                        height;


                    const ctx =
                        canvas.getContext(
                            '2d'
                        );


                    ctx.drawImage(
                        img,
                        0,
                        0,
                        width,
                        height
                    );


                    const compressedDataUrl =
                        canvas.toDataURL(
                            'image/jpeg',
                            0.7
                        );


                    uploadStory(
                        compressedDataUrl,
                        "image"
                    );

                };

        };


    reader.readAsDataURL(file);

    event.target.value =
        '';

}


function uploadStory(
    mediaData,
    mediaType
) {

    db.collection('stories')
        .add({

            uid:
                currentUserData.uid,

            username:
                currentUserData.username ||
                "Usuario",

            avatar:
                currentUserData.avatar ||
                "",

            media:
                mediaData,

            type:
                mediaType,

            viewedBy:
                [],

            createdAt:
                firebase.firestore
                    .FieldValue
                    .serverTimestamp()

        })
        .catch(err =>
            console.error(
                "Error al subir historia:",
                err
            )
        );

}

// ------------------------------------------------------------
// CARGA Y RENDER DE HISTORIAS ACTIVAS
// ------------------------------------------------------------

function loadStories() {

    if (!currentUserData)
        return;


    if (storiesUnsubscribe) {

        storiesUnsubscribe();

        storiesUnsubscribe =
            null;

    }


    storiesUnsubscribe =
        db.collection('stories')
            .orderBy(
                'createdAt',
                'desc'
            )
            .onSnapshot(snapshot => {

                const now =
                    Date.now();


                const relevantUids =
                    new Set(
                        currentUserData.following ||
                        []
                    );


                // Incluir siempre al usuario actual
                relevantUids.add(
                    currentUserData.uid
                );


                storiesByUser =
                    new Map();


                snapshot.forEach(doc => {

                    const data =
                        doc.data();


                    if (!relevantUids.has(data.uid))
                        return;


                    const createdMs =
                        data.createdAt &&
                        data.createdAt.toMillis
                            ? data.createdAt.toMillis()
                            : now;


                    if (
                        now - createdMs >
                        STORY_DURATION_MS
                    )
                        return;


                    if (!storiesByUser.has(data.uid)) {

                        storiesByUser.set(
                            data.uid,
                            {
                                uid:
                                    data.uid,

                                username:
                                    data.username,

                                avatar:
                                    data.avatar,

                                stories:
                                    []
                            }
                        );

                    }


                    storiesByUser
                        .get(data.uid)
                        .stories
                        .push({

                            id:
                                doc.id,

                            ...data,

                            createdMs:
                                createdMs

                        });

                });


                storiesByUser.forEach(entry => {

                    entry.stories.sort(
                        (a, b) =>
                            a.createdMs - b.createdMs
                    );

                });


                renderStoriesList();

            }, error => {

                console.error(
                    "Error al cargar historias:",
                    error
                );

            });

}


function renderStoriesList() {

    const container =
        document.getElementById(
            'stories-users-container'
        );


    const emptyMsg =
        document.getElementById(
            'stories-empty-message'
        );


    if (!container)
        return;


    container.innerHTML =
        '';


    // --------------------------------------------------------
    // HISTORIAS DE OTROS USUARIOS
    // --------------------------------------------------------

    const entries =
        Array.from(
            storiesByUser.values()
        )
        .filter(
            entry =>
                !currentUserData ||
                entry.uid !== currentUserData.uid
        );


    // --------------------------------------------------------
    // HISTORIA DEL USUARIO ACTUAL
    // --------------------------------------------------------

    const myStories =
        currentUserData
            ? storiesByUser.get(
                currentUserData.uid
            )
            : null;


    // --------------------------------------------------------
    // MOSTRAR MENSAJE VACÍO
    // --------------------------------------------------------

    if (
        entries.length === 0 &&
        !myStories
    ) {

        if (emptyMsg)
            emptyMsg.style.display =
                'block';


    } else {

        if (emptyMsg)
            emptyMsg.style.display =
                'none';

    }


    // --------------------------------------------------------
    // MI CÍRCULO DE HISTORIA
    // --------------------------------------------------------

    if (currentUserData) {

        const myItem =
            document.createElement(
                'button'
            );


        myItem.type =
            'button';


        // Si tiene historias, mostramos el estado normal.
        // Si no tiene, también será un círculo para agregar.
        const hasMyStories =
            myStories &&
            myStories.stories &&
            myStories.stories.length > 0;


        let myAllSeen =
            false;


        if (hasMyStories) {

            myAllSeen =
                myStories.stories.every(
                    s =>
                        s.viewedBy &&
                        s.viewedBy.includes(
                            currentUserData.uid
                        )
                );

        }


        myItem.className =
            `story-item ${
                hasMyStories
                    ? (
                        myAllSeen
                            ? 'seen'
                            : 'has-unseen'
                    )
                    : 'no-story'
            }`;


        // ----------------------------------------------------
        // CÍRCULO PROPIO
        // ----------------------------------------------------

        myItem.innerHTML = `

            <div class="story-avatar-ring">

                <img
                    data-uid="${currentUserData.uid}" src="${currentUserData.avatar || ''}"
                    alt="${currentUserData.username || 'Tu historia'}"
                >

                ${
                    !hasMyStories
                        ? `
                            <span
                                class="story-add-icon"
                            >
                                <i class="bi bi-plus"></i>
                            </span>
                        `
                        : ''
                }

            </div>

            <span>
                ${
                    currentUserData.username ||
                    'Tu historia'
                }
            </span>

        `;


        // ----------------------------------------------------
        // AL HACER CLIC EN TU CÍRCULO
        // ----------------------------------------------------

        myItem.onclick =
            () => {

                if (hasMyStories) {

                    // Si tienes historias:
                    // abrir tus propias historias.
                    openStoryViewer(
                        currentUserData.uid
                    );

                } else {

                    // Si no tienes historias:
                    // buscar el input de historias
                    // y abrir el selector de archivos.
                    const storyInput =
                        document.querySelector(
                            'input[type="file"][accept*="image"], input[type="file"][accept*="video"]'
                        );


                    if (storyInput) {

                        storyInput.click();

                    } else {

                        console.warn(
                            "No se encontró el input para subir historias."
                        );

                    }

                }

            };


        container.appendChild(
            myItem
        );

    }


    // --------------------------------------------------------
    // HISTORIAS DE LOS USUARIOS QUE SIGUES
    // --------------------------------------------------------

    entries.forEach(entry => {

        const allSeen =
            currentUserData &&
            entry.stories.every(
                s =>
                    s.viewedBy &&
                    s.viewedBy.includes(
                        currentUserData.uid
                    )
            );


        const item =
            document.createElement(
                'button'
            );


        item.type =
            'button';


        item.className =
            `story-item ${
                allSeen
                    ? 'seen'
                    : 'has-unseen'
            }`;


        item.innerHTML = `

            <div class="story-avatar-ring">

                <img
                    data-uid="${entry.uid}" src="${entry.avatar}"
                    alt="${entry.username}"
                >

            </div>

            <span>
                ${entry.username}
            </span>

        `;


        item.onclick =
            () =>
                openStoryViewer(
                    entry.uid
                );


        container.appendChild(
            item
        );

    });

}

// ------------------------------------------------------------
// VISOR DE HISTORIAS
// ------------------------------------------------------------

function openStoryViewer(uid) {

    const entries =
        Array.from(
            storiesByUser.values()
        );


    currentStoryQueue =
        entries.map(
            e => e.uid
        );


    const idx =
        currentStoryQueue.indexOf(uid);

    if (idx === -1)
        return;


    currentStoryUserIndex =
        idx;

    currentStoryIndex =
        0;


    const viewer =
        document.getElementById(
            'story-viewer'
        );

    if (viewer) {

        viewer.classList.remove(
            'hidden'
        );

        viewer.setAttribute(
            'aria-hidden',
            'false'
        );

    }


    renderCurrentStory();

}


function getCurrentUserStories() {

    const uid =
        currentStoryQueue[
            currentStoryUserIndex
        ];

    return storiesByUser.get(uid);

}


function renderCurrentStory() {

    const userEntry =
        getCurrentUserStories();

    if (!userEntry) {

        closeStoryViewer();

        return;

    }


    const story =
        userEntry.stories[
            currentStoryIndex
        ];

    if (!story) {

        goToNextUserStories();

        return;

    }


    markStoryAsViewed(
        story
    );


    const avatarElem =
        document.getElementById(
            'story-viewer-avatar'
        );

    const usernameElem =
        document.getElementById(
            'story-viewer-username'
        );

    const timeElem =
        document.getElementById(
            'story-viewer-time'
        );

    const mediaContainer =
        document.getElementById(
            'story-viewer-media-container'
        );


    if (avatarElem) avatarElem.dataset.uid = userEntry.uid;
    setupStoryExtras(userEntry, story);
    if (avatarElem)
        avatarElem.src =
            userEntry.avatar;

    if (usernameElem)
        usernameElem.innerText =
            userEntry.username;

    if (timeElem)
        timeElem.innerText =
            formatStoryTime(
                story.createdMs
            );


    if (mediaContainer) {

        mediaContainer.innerHTML =
            '';


        if (story.type === 'video') {

            const video =
                document.createElement(
                    'video'
                );

            video.src =
                story.media;

            video.autoplay =
                true;

            video.playsInline =
                true;
            video.muted = prefs.muteStories;


            video.onloadedmetadata =
                () => {

                    startStoryProgress(
                        (video.duration * 1000) ||
                        STORY_IMAGE_MS
                    );

                };


            video.onended =
                () =>
                    nextStory();


            mediaContainer.appendChild(
                video
            );

            attachStoryPauseHandlers(
                mediaContainer,
                video
            );

        } else {

            const img =
                document.createElement(
                    'img'
                );

            img.src =
                story.media;


            mediaContainer.appendChild(
                img
            );


            startStoryProgress(
                STORY_IMAGE_MS
            );

            attachStoryPauseHandlers(
                mediaContainer,
                null
            );

        }

    }

}


function attachStoryPauseHandlers(
    mediaContainer,
    videoElem
) {

    const pause =
        () =>
            pauseStoryProgress(
                videoElem
            );

    const resume =
        () =>
            resumeStoryProgress(
                videoElem
            );


    mediaContainer.addEventListener(
        'mousedown',
        pause
    );

    mediaContainer.addEventListener(
        'touchstart',
        pause
    );

    mediaContainer.addEventListener(
        'mouseup',
        resume
    );

    mediaContainer.addEventListener(
        'mouseleave',
        resume
    );

    mediaContainer.addEventListener(
        'touchend',
        resume
    );

}


function formatStoryTime(ms) {

    const diffMin =
        Math.max(
            1,
            Math.round(
                (Date.now() - ms) / 60000
            )
        );


    if (diffMin < 60)
        return `Hace ${diffMin} min`;


    const diffH =
        Math.round(diffMin / 60);


    return `Hace ${diffH} h`;

}


function markStoryAsViewed(story) {

    if (!currentUserData)
        return;

    if (
        story.viewedBy &&
        story.viewedBy.includes(
            currentUserData.uid
        )
    )
        return;


    db.collection('stories')
        .doc(story.id)
        .update({

            viewedBy:
                firebase.firestore
                    .FieldValue
                    .arrayUnion(
                        currentUserData.uid
                    )

        })
        .catch(err =>
            console.error(
                "Error al marcar historia como vista:",
                err
            )
        );

}


function startStoryProgress(duration) {

    clearStoryProgress();


    storyProgressDuration =
        duration;

    storyProgressElapsed =
        0;

    storyProgressStart =
        Date.now();

    storyProgressPaused =
        false;


    const bar =
        document.getElementById(
            'story-viewer-progress-bar'
        );

    if (bar)
        bar.style.width =
            '0%';


    storyProgressTimer =
        setInterval(() => {

            if (storyProgressPaused)
                return;


            const elapsed =
                storyProgressElapsed +
                (Date.now() - storyProgressStart);

            const pct =
                Math.min(
                    100,
                    (elapsed / storyProgressDuration) * 100
                );


            if (bar)
                bar.style.width =
                    pct + '%';


            if (elapsed >= storyProgressDuration) {

                nextStory();

            }

        }, 50);

}


function pauseStoryProgress(videoElem) {

    if (storyProgressPaused)
        return;


    storyProgressElapsed +=
        Date.now() - storyProgressStart;

    storyProgressPaused =
        true;


    if (videoElem)
        videoElem.pause();

}


function resumeStoryProgress(videoElem) {

    if (!storyProgressPaused)
        return;


    storyProgressStart =
        Date.now();

    storyProgressPaused =
        false;


    if (videoElem)
        videoElem.play();

}


function clearStoryProgress() {

    if (storyProgressTimer) {

        clearInterval(
            storyProgressTimer
        );

        storyProgressTimer =
            null;

    }

}


function nextStory() {

    const userEntry =
        getCurrentUserStories();

    if (!userEntry)
        return;


    if (currentStoryIndex < userEntry.stories.length - 1) {

        currentStoryIndex++;

        renderCurrentStory();

    } else {

        goToNextUserStories();

    }

}


function previousStory() {

    if (currentStoryIndex > 0) {

        currentStoryIndex--;

        renderCurrentStory();

        return;

    }


    if (currentStoryUserIndex > 0) {

        currentStoryUserIndex--;


        const userEntry =
            getCurrentUserStories();


        currentStoryIndex =
            userEntry
                ? userEntry.stories.length - 1
                : 0;


        renderCurrentStory();

    }

}


function goToNextUserStories() {

    if (currentStoryUserIndex < currentStoryQueue.length - 1) {

        currentStoryUserIndex++;

        currentStoryIndex =
            0;

        renderCurrentStory();

    } else {

        closeStoryViewer();

    }

}


function closeStoryViewer() {

    clearStoryProgress();


    const viewer =
        document.getElementById(
            'story-viewer'
        );

    if (viewer) {

        viewer.classList.add(
            'hidden'
        );

        viewer.setAttribute(
            'aria-hidden',
            'true'
        );

    }


    const mediaContainer =
        document.getElementById(
            'story-viewer-media-container'
        );

    if (mediaContainer)
        mediaContainer.innerHTML =
            '';


    currentStoryQueue =
        [];

    currentStoryUserIndex =
        0;

    currentStoryIndex =
        0;

}
// ============================================================
// BANNER DE PERFIL
// ============================================================
let bannerDraft = null;

function ownBanner() {
    if (bannerDraft && bannerDraft.uid === currentUserData.uid) return bannerDraft;
    return currentUserData.banner;
}

const MAX_GIF_BYTES = 600 * 1024; // Firestore admite 1 MB por documento

// Acepta JPG o GIF guardados en la base, o un enlace https
function isBannerImage(src) {
    return /^data:image\/(jpeg|gif);base64,[a-z0-9+\/=]+$/i.test(src || '')
        || /^https:\/\/[^"'\\\s]+$/i.test(src || '');
}

function useBannerUrl() {
    const input = document.getElementById('banner-url');
    const url = input.value.trim();
    if (!url.startsWith('https://') || !isBannerImage(url)) return alert('Pega un enlace que empiece con https://');
    const test = new Image();
    test.onload = () => {
        editBanner({ img: url });
        input.value = '';
    };
    test.onerror = () => alert('Ese enlace no abre una imagen. Usa el enlace directo al archivo .gif');
    test.src = url;
}

function paintBanner(id, banner) {
    const el = document.getElementById(id);
    if (!el) return;
    const isColor = c => /^#[0-9a-f]{6}$/i.test(c || '');
    const c1 = banner && isColor(banner.c1) ? banner.c1 : '#1d9bf0';
    const c2 = banner && isColor(banner.c2) ? banner.c2 : '#3a38ac';
    const img = banner && isBannerImage(banner.img) ? banner.img : '';
    const grad = !banner || banner.grad !== false;
    el.style.setProperty('--c1', c1);
    el.style.setProperty('--c2', c2);
    el.style.setProperty('--img', img ? `url("${img}")` : 'none');
    el.classList.toggle('has-image', Boolean(img));
    el.classList.toggle('no-gradient', !grad);
    if (id === 'profile-banner') {
        document.getElementById('banner-grad').checked = grad;
        document.getElementById('banner-c2').disabled = !grad;
    }
}

function editBanner(changes) {
    if (!currentUserData) return;
    const base = ownBanner() || { c1: '#1d9bf0', c2: '#3a38ac', img: '' };
    bannerDraft = { ...base, ...changes, uid: currentUserData.uid };
    paintBanner('profile-banner', bannerDraft);
}

function setBannerColors(c1, c2) {
    const changes = {};
    if (c1) changes.c1 = document.getElementById('banner-c1').value = c1;
    if (c2) changes.c2 = document.getElementById('banner-c2').value = c2;
    editBanner(changes);
}

function removeBannerImage() {
    editBanner({ img: '' });
}

function handleBannerSelect(event) {
    const file = event.target.files[0];
    if (!file) return;
    // Los GIF no pasan por el canvas, porque perderían la animación
    if (file.type === 'image/gif') {
        event.target.value = '';
        if (file.size > MAX_GIF_BYTES) return alert('El GIF pesa más de 600 KB. Comprímelo o usa su enlace.');
        const reader = new FileReader();
        reader.onload = () => editBanner({ img: reader.result });
        reader.onerror = () => alert('No se pudo leer el GIF.');
        reader.readAsDataURL(file);
        return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
        // Recorta al centro en 3:1 y comprime para caber en Firestore
        const canvas = document.createElement('canvas');
        canvas.width = 900;
        canvas.height = 300;
        const scale = Math.max(900 / img.width, 300 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        canvas.getContext('2d').drawImage(img, (900 - w) / 2, (300 - h) / 2, w, h);
        editBanner({ img: canvas.toDataURL('image/jpeg', 0.7) });
        URL.revokeObjectURL(url);
    };
    img.onerror = () => alert('No se pudo leer la imagen.');
    img.src = url;
    event.target.value = '';
}

async function saveBanner() {
    if (!currentUserData) return;
    const b = ownBanner();
    if (!b) return alert('Elige un color o una imagen primero.');
    const banner = { c1: b.c1, c2: b.c2, img: b.img || '', grad: b.grad !== false };
    try {
        await db.collection('users').doc(currentUserData.uid).update({ banner });
        currentUserData.banner = banner;
        bannerDraft = null;
        alert('Banner guardado.');
    } catch (e) {
        console.error('Error al guardar el banner:', e);
        alert('No se pudo guardar el banner.');
    }
}

// ============================================================
// HACE CUÁNTO SE PUBLICÓ
// ============================================================
let externalUnsubs = [];

function timeAgo(ms) {
    const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    const units = [
        ['year', 31536000], ['month', 2592000], ['week', 604800],
        ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]
    ];
    // 360 a 364 días son 12 meses de 30 días: se muestran como 11
    const [unit, size] = units.find(u => s >= u[1]) || units[6];
    let n = Math.floor(s / size);
    if (unit === 'month') n = Math.min(n, 11);
    const lang = document.getElementById('language-select')?.value || 'es';
    return new Intl.RelativeTimeFormat(lang, { numeric: 'always' }).format(-n, unit);
}

function timeTag(createdAt) {
    // Recién creada, Firebase aún no devuelve la hora del servidor
    const ms = createdAt?.toMillis ? createdAt.toMillis() : Date.now();
    const full = new Date(ms).toLocaleString();
    return `<time data-time="${ms}" title="${full}">${timeAgo(ms)}</time>`;
}

setInterval(() => {
    document.querySelectorAll('time[data-time]').forEach(el => {
        const text = timeAgo(Number(el.dataset.time));
        if (el.textContent !== text) el.textContent = text;
    });
}, 1000);

// ============================================================
// FIJAR, EDITAR Y ELIMINAR
// ============================================================
function postMenu(postId, data) {
    if (!currentUserData || data.uid !== currentUserData.uid) return '';
    return `
        <details class="post-menu">
            <summary aria-label="Opciones"><i class="bi bi-three-dots"></i></summary>
            <div>
                <button type="button" onclick="togglePin('${postId}', ${!data.pinned})">
                    <i class="bi bi-pin-angle"></i> ${data.pinned ? 'Desfijar' : 'Fijar en mi perfil'}
                </button>
                <button type="button" onclick="editPost('${postId}')">
                    <i class="bi bi-pencil"></i> Editar texto
                </button>
                <button type="button" class="danger" onclick="deletePost('${postId}')">
                    <i class="bi bi-trash"></i> Eliminar
                </button>
            </div>
        </details>`;
}

function postError(e) {
    console.error('Error en la publicación:', e);
    alert('No se pudo hacer el cambio. Revisa las reglas de Firestore.');
}

function togglePin(postId, pinned) {
    db.collection('posts').doc(postId).update({ pinned }).catch(postError);
}

async function editPost(postId) {
    try {
        const ref = db.collection('posts').doc(postId);
        const post = (await ref.get()).data();
        if (!post) return;
        const answer = prompt('Editar publicación (máximo 300 caracteres):', post.text || '');
        if (answer === null) return;
        const text = answer.trim().slice(0, 300);
        if (!text && !post.image) return alert('La publicación no puede quedar vacía.');
        await ref.update({ text, edited: true });
    } catch (e) {
        postError(e);
    }
}

function deletePost(postId) {
    if (!confirm('¿Eliminar esta publicación? No se puede deshacer.')) return;
    db.collection('posts').doc(postId).delete().catch(postError);
}

// ============================================================
// PESTAÑAS DEL PERFIL
// ============================================================
function selectTab(button) {
    const section = button.closest('.section-view');
    section.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b === button));
    section.classList.toggle('show-shared', button.dataset.tab === 'shared');
}

// ============================================================
// VER IMÁGENES EN GRANDE
// ============================================================
const lightbox = document.createElement('dialog');
lightbox.className = 'lightbox';
lightbox.innerHTML = '<img alt="Imagen ampliada"><button type="button" aria-label="Cerrar"><i class="bi bi-x-lg"></i></button>';
document.body.appendChild(lightbox);
lightbox.addEventListener('click', () => lightbox.close());

document.addEventListener('click', event => {
    const tab = event.target.closest('[data-tab]');
    if (tab) return selectTab(tab);

    if (event.target.matches('.tweet-card img[alt="Imagen del post"]')) {
        lightbox.querySelector('img').src = event.target.src;
        lightbox.showModal();
    }
});

// ============================================================
// FOTOS DE PERFIL SIEMPRE ACTUALIZADAS
// ============================================================
let messagesUnsubscribe = null;
let avatarsUnsubscribe = null;
const avatarByUid = new Map();

function syncAvatars() {
    document.querySelectorAll('img[data-uid]').forEach(img => {
        const avatar = avatarByUid.get(img.dataset.uid);
        if (avatar && img.getAttribute('src') !== avatar) img.setAttribute('src', avatar);
    });
}

new MutationObserver(syncAvatars).observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'data-uid']
});

auth.onAuthStateChanged(user => {
    if (avatarsUnsubscribe) avatarsUnsubscribe();
    avatarsUnsubscribe = null;

    if (!user) {
        if (messagesUnsubscribe) messagesUnsubscribe();
        messagesUnsubscribe = null;
        return;
    }

    avatarsUnsubscribe = db.collection('users').onSnapshot(snapshot => {
        snapshot.forEach(doc => avatarByUid.set(doc.id, doc.data().avatar));
        syncAvatars();
    });
});

// ============================================================
// HISTORIAS: VISTAS Y RESPUESTAS
// ============================================================
const storyExtras = document.createElement('div');
storyExtras.className = 'story-extras';
document.querySelector('.story-viewer-content').appendChild(storyExtras);

function setupStoryExtras(entry, story) {
    storyExtras.innerHTML = '';
    if (!currentUserData) return;

    if (entry.uid === currentUserData.uid) {
        const views = (story.viewedBy || []).filter(uid => uid !== currentUserData.uid).length;
        const likes = (story.likedBy || []).length;
        storyExtras.innerHTML = `<span><i class="bi bi-eye"></i> ${views} &nbsp; <i class="bi bi-heart-fill"></i> ${likes}</span>`;
        return;
    }

    const like = document.createElement('button');
    like.type = 'button';
    like.className = 'story-like';
    like.setAttribute('aria-label', 'Me gusta');
    const paint = () => {
        const on = (story.likedBy || []).includes(currentUserData.uid);
        like.classList.toggle('liked', on);
        like.innerHTML = `<i class="bi bi-heart${on ? '-fill' : ''}"></i>`;
    };
    like.onclick = async () => {
        const me = currentUserData.uid;
        const on = (story.likedBy || []).includes(me);
        const field = firebase.firestore.FieldValue;
        try {
            await db.collection('stories').doc(story.id)
                .update({ likedBy: on ? field.arrayRemove(me) : field.arrayUnion(me) });
            story.likedBy = on ? story.likedBy.filter(id => id !== me) : [...(story.likedBy || []), me];
            paint();
            if (!on) notify(entry.uid, 'storylike', story.id);
        } catch (e) {
            console.error('Error al dar me gusta a la historia:', e);
            alert('No se pudo guardar el me gusta.');
        }
    };
    paint();
    storyExtras.appendChild(like);

    const mutual = currentUserData.following?.includes(entry.uid) &&
        currentUserData.followers?.includes(entry.uid);
    if (!mutual) return;

    const input = document.createElement('input');
    input.placeholder = 'Responder historia...';
    input.maxLength = 300;

    const video = () => document.querySelector('#story-viewer-media-container video');
    input.onfocus = () => pauseStoryProgress(video());
    input.onblur = () => resumeStoryProgress(video());
    input.onkeydown = async event => {
        event.stopPropagation();
        const text = input.value.trim();
        if (event.key !== 'Enter' || !text) return;

        input.value = '';
        const chatId = [currentUserData.uid, entry.uid].sort().join('_');
        try {
            await db.collection('chats').doc(chatId).collection('messages').add({
                sender: currentUserData.uid,
                encryptedPayload: encryptMessage('↩ Respuesta a tu historia: ' + text),
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
            notify(entry.uid, 'storyreply');
            touchChat(entry.uid);
            input.placeholder = 'Respuesta enviada';
            input.blur();
        } catch (e) {
            console.error('Error al responder la historia:', e);
            input.value = text;
            alert('No se pudo enviar la respuesta.');
        }
    };
    storyExtras.appendChild(input);
}

// ============================================================
// AJUSTES (se guardan en este dispositivo)
// ============================================================
const DEFAULT_PREFS = {
    accent: '#1d9bf0', textSize: '15px', reduceMotion: false, compact: false,
    muteStories: false, enterSends: true, theme: 'dark', lang: 'es',
    n_follow: true, n_like: true, n_comment: true, n_repost: true, n_story: true
};
let prefs = { ...DEFAULT_PREFS };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('bob_prefs'))); } catch (e) {}

function savePrefs() {
    try { localStorage.setItem('bob_prefs', JSON.stringify(prefs)); } catch (e) {}
}

function applyPrefs() {
    const root = document.documentElement;
    root.style.setProperty('--accent', prefs.accent);
    root.style.setProperty('--msg-sent', prefs.accent);
    root.style.setProperty('--text-size', prefs.textSize);
    root.classList.toggle('reduce-motion', prefs.reduceMotion);
    root.classList.toggle('compact', prefs.compact);
    document.querySelectorAll('[data-pref]').forEach(el => {
        if (el.type === 'checkbox') el.checked = prefs[el.dataset.pref];
        else el.value = prefs[el.dataset.pref];
    });
}

function setPref(key, value) {
    prefs[key] = value;
    savePrefs();
    applyPrefs();
    if (key.startsWith('n_')) renderNotifications();
}

function initPrefs() {
    const theme = document.getElementById('theme-select');
    const lang = document.getElementById('language-select');
    theme.value = prefs.theme;
    lang.value = prefs.lang;
    changeTheme(prefs.theme);
    changeLanguage(prefs.lang);
    theme.addEventListener('change', () => { prefs.theme = theme.value; savePrefs(); });
    lang.addEventListener('change', () => { prefs.lang = lang.value; savePrefs(); });
    applyPrefs();
}

function resetPrefs() {
    if (!confirm('¿Volver a los ajustes originales?')) return;
    prefs = { ...DEFAULT_PREFS };
    savePrefs();
    initPrefs();
    renderNotifications();
}

async function sendPasswordReset() {
    const email = auth.currentUser?.email;
    if (!email) return;
    try {
        await auth.sendPasswordResetEmail(email);
        alert('Te enviamos un correo para cambiar tu contraseña.');
    } catch (e) {
        console.error(e);
        alert('No se pudo enviar el correo.');
    }
}

// ============================================================
// NOTIFICACIONES
// ============================================================
let notificationsUnsubscribe = null;
let notificationsUid = null;
let notifications = [];

const NOTIF_TYPES = {
    follow: ['bi-person-plus-fill', 'comenzó a seguirte', 'n_follow'],
    like: ['bi-heart-fill', 'le gustó tu publicación', 'n_like'],
    comment: ['bi-chat-fill', 'comentó tu publicación', 'n_comment'],
    repost: ['bi-repeat', 'compartió tu publicación', 'n_repost'],
    storylike: ['bi-heart-fill', 'le gustó tu historia', 'n_story'],
    storyreply: ['bi-reply-fill', 'respondió a tu historia', 'n_story']
};

// Con refId, repetir la misma acción no crea otra notificación
function notify(to, type, refId) {
    if (!to || !currentUserData || to === currentUserData.uid) return;
    const list = db.collection('notifications');
    const ref = refId ? list.doc(`${type}_${currentUserData.uid}_${refId}`) : list.doc();
    ref.set({
        to, type,
        from: currentUserData.uid,
        fromUsername: currentUserData.username,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(e => console.warn('No se envió la notificación:', e));
}

function watchNotifications() {
    if (notificationsUid === currentUserData.uid) return;
    if (notificationsUnsubscribe) notificationsUnsubscribe();
    notificationsUid = currentUserData.uid;
    notificationsUnsubscribe = db.collection('notifications')
        .where('to', '==', notificationsUid)
        .orderBy('timestamp', 'desc')
        .limit(30)
        .onSnapshot(snapshot => {
            notifications = snapshot.docs.map(d => d.data());
            renderNotifications();
        }, e => console.error('Error al cargar notificaciones:', e));
}

function readKey() { return 'bob_read_' + notificationsUid; }

function renderNotifications() {
    const list = document.getElementById('notifications-list');
    const dot = document.getElementById('notif-dot');
    let readAt = 0;
    try { readAt = Number(localStorage.getItem(readKey())) || 0; } catch (e) {}

    const visible = notifications.filter(n => NOTIF_TYPES[n.type] && prefs[NOTIF_TYPES[n.type][2]]);
    list.innerHTML = visible.length ? '' : 'Sin actividad reciente.';
    let unread = false;

    visible.forEach(n => {
        const [icon, text] = NOTIF_TYPES[n.type];
        const ms = n.timestamp?.toMillis ? n.timestamp.toMillis() : Date.now();
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'notif-item' + (ms > readAt ? ' unread' : '');
        item.innerHTML = `<i class="bi ${icon}"></i>
            <span><strong>@${escapeHTML(n.fromUsername || '')}</strong>${getVerifiedBadge(n.from)} ${text}<br>${timeTag(n.timestamp)}</span>`;
        item.onclick = () => viewUserProfile(n.from);
        unread = unread || ms > readAt;
        list.appendChild(item);
    });
    dot.style.display = unread ? 'block' : 'none';
}

function markNotificationsRead() {
    try { localStorage.setItem(readKey(), String(Date.now())); } catch (e) {}
    renderNotifications();
}

auth.onAuthStateChanged(user => {
    if (user) return;
    if (notificationsUnsubscribe) notificationsUnsubscribe();
    notificationsUnsubscribe = notificationsUid = null;
    notifications = [];
});

initPrefs();

// ============================================================
// BORRADOR DE PUBLICACIÓN (se guarda en este dispositivo)
// ============================================================
function draftKey() {
    return auth.currentUser ? 'bob_draft_' + auth.currentUser.uid : null;
}

function clearPostDraft() {
    try { localStorage.removeItem(draftKey()); } catch (e) {}
}

document.getElementById('post-text-input').addEventListener('input', event => {
    const key = draftKey();
    if (!key) return;
    try { localStorage.setItem(key, event.target.value); } catch (e) {}
});

auth.onAuthStateChanged(() => {
    const input = document.getElementById('post-text-input');
    let draft = '';
    try { draft = localStorage.getItem(draftKey()) || ''; } catch (e) {}
    input.value = draft;
    document.getElementById('post-char-count').innerText = 300 - draft.length;
});