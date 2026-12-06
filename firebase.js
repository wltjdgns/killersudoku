const firebaseConfig = {
  apiKey: "AIzaSyCxi4KjOT23jBU1365MMFT5HdeI2OOKgZs",
  authDomain: "appletjdgns.firebaseapp.com",
  projectId: "appletjdgns",
  storageBucket: "appletjdgns.firebasestorage.app",
  messagingSenderId: "1091859124353",
  appId: "1:1091859124353:web:db8b3cd581a6c778e53d80",
  databaseURL: "https://appletjdgns-default-rtdb.firebaseio.com"
};

window.FIREBASE_READY = typeof firebase !== 'undefined';
const FB_app = FIREBASE_READY ? firebase.initializeApp(firebaseConfig) : null;
const auth = FB_app && firebase.auth();
const db = FB_app && firebase.firestore();
const rtdb = FB_app && firebase.database();
const provider = FB_app && new firebase.auth.GoogleAuthProvider();
const FB_offline = () => new Error('서버에 연결할 수 없습니다.');

var currentUser = null;
var isGuest = false;
var guestKillerRecords = {}; // 게스트용 임시 메모리 기록
var guestKillerHistory = [];

// 인증 상태 감시 (글로벌 상태만 유지)
if (FIREBASE_READY) auth.onAuthStateChanged((user) => {
    if (user && !user.isAnonymous) {
        currentUser = user;
        isGuest = false;
        ensureUserDocument(user);
    } else if (!isGuest) {
        currentUser = null;
    }
});

// 게스트 세션 초기화 (React에서 호출)
window.resetGuestSession = () => {
    guestKillerRecords = {};
    guestKillerHistory = [];
    isGuest = false;
    currentUser = null;
};

async function ensureUserDocument(user) {
    const userRef = db.collection('users').doc(user.uid);
    try {
        const userSnap = await userRef.get();
        if (!userSnap.exists) {
            await userRef.set({ gameNickname: null }, { merge: true });
        }
    } catch (e) {
        console.error("Error ensuring user document:", e);
    }
}

// 게임 닉네임 조회
window.fetchUserNickname = async (uid) => {
    if (!FIREBASE_READY) return null;
    try {
        const snap = await db.collection('users').doc(uid).get();
        if (snap.exists) return snap.data().gameNickname || null;
        return null;
    } catch(e) { return null; }
};

// 닉네임 중복 확인 (true = 사용 가능)
window.checkNicknameAvailable = async (nickname, currentUid) => {
    try {
        const snap = await db.collection('users')
            .where('gameNickname', '==', nickname.trim())
            .get();
        // 본인 문서만 있으면 사용 가능
        return snap.empty || snap.docs.every(doc => doc.id === currentUid);
    } catch(e) { return true; } // 오류 시 통과
};

// 게임 닉네임 저장
window.saveGameNickname = async (uid, nickname) => {
    if (!FIREBASE_READY) return false;
    try {
        await db.collection('users').doc(uid).set({ gameNickname: nickname.trim() }, { merge: true });
        return true;
    } catch(e) {
        console.error("Failed to save nickname:", e);
        return false;
    }
};

// 로그인 함수
window.login = async () => {
    if (!FIREBASE_READY) throw FB_offline();
    try {
        isGuest = false;
        await auth.signInWithPopup(provider);
    } catch (error) {
        console.error("Login failed:", error);
        alert("로그인이 안 됐어요. 카카오톡 같은 앱 안 브라우저에서는 구글 로그인이 막혀 있을 수 있어요. Chrome이나 Safari에서 열어 주세요.");
    }
};

// 로그아웃 함수
window.logout = async () => {
    if (!FIREBASE_READY) return;
    try {
        if (isGuest) {
            isGuest = false;
            currentUser = null;
            if (auth.currentUser) await auth.signOut();
        } else {
            await auth.signOut();
        }
    } catch (error) {
        console.error("Logout failed:", error);
    }
};

// 기록 키는 "<크기>-<단계>". entry: 깬 판 그림(KillerRecords.historyEntry), 기록과 같은 쓰기로 남긴다.
window.saveKillerRecord = async ({ size, level }, time, helped = false, entry = null) => {
    if (!FIREBASE_READY) return false;
    const k = KillerRecords.key(size, level);
    try {
        if (!currentUser) return false;
        if (isGuest) {
            guestKillerRecords[k] = KillerRecords.merge(guestKillerRecords[k], time, helped);
            if (entry) guestKillerHistory = KillerRecords.addHistory(guestKillerHistory, entry);
            return true;
        }
        const ref = db.collection('users').doc(currentUser.uid);
        const snap = await ref.get();
        const data = snap.exists ? snap.data() : {};
        const write = { killersudokuRecords: { [k]: KillerRecords.merge((data.killersudokuRecords || {})[k], time, helped) } };
        if (entry) write.killersudokuHistory = KillerRecords.addHistory(data.killersudokuHistory, entry);
        await ref.set(write, { merge: true });
        return true;
    } catch (e) {
        console.error("Failed to save killer sudoku record:", e);
        return false;
    }
};

// { records, history }: 크기·단계별 합계와 깬 판(최근 것이 앞)
window.fetchKillerRecords = async () => {
    if (!FIREBASE_READY) return null;
    try {
        if (!currentUser) return { records: {}, history: [] };
        if (isGuest) return { records: { ...guestKillerRecords }, history: guestKillerHistory };
        const snap = await db.collection('users').doc(currentUser.uid).get();
        const data = snap.exists ? snap.data() : {};
        return { records: data.killersudokuRecords || {}, history: Array.isArray(data.killersudokuHistory) ? data.killersudokuHistory : [] };
    } catch (e) {
        console.error("Failed to fetch killer sudoku records:", e);
        return null;
    }
};
