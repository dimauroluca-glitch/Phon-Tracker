// Costanti e chiavi localStorage
const MASSIMO_ATTESO_DEFAULT = 15;
const KEY_BADGE = 'phonBadge';
const KEY_HISTORY = 'phonHistory';
const KEY_SOUND = 'phonSound';
const KEY_THRESHOLD = 'phonThreshold';

// Elementi DOM principali
const phonCounter = document.getElementById('phonCounter');
const alertMessage = document.getElementById('alertMessage');
const statusCard = document.getElementById('statusCard');
const statusDot = document.getElementById('statusDot');
const ambientGlow = document.getElementById('ambientGlow');
const cardInnerGlow = document.getElementById('cardInnerGlow');
const progressBar = document.getElementById('progressBar');
const lastUsedText = document.getElementById('lastUsedText');
const btnUse = document.getElementById('btnUse');
const btnUseLabel = document.getElementById('btnUseLabel');
const refillButtons = document.querySelectorAll('.btn-refill');
const btnSoundToggle = document.getElementById('btnSoundToggle');

// Bottom Sheet, Swipe e Tastierino
const settingsSheet = document.getElementById('settingsSheet');
const sheetBackdrop = document.getElementById('sheetBackdrop');
const sheetDragArea = document.getElementById('sheetDragArea');
const btnOpenSettings = document.getElementById('btnOpenSettings');
const btnCloseSettings = document.getElementById('btnCloseSettings');
const manualReadout = document.getElementById('manualReadout');
const btnManualMinus = document.getElementById('btnManualMinus');
const btnManualPlus = document.getElementById('btnManualPlus');
const btnNumClear = document.getElementById('btnNumClear');
const btnSaveManual = document.getElementById('btnSaveManual');
const numKeys = document.querySelectorAll('.num-key[data-num]');
const thresholdPills = document.querySelectorAll('.thresh-pill');

// Storico e Undo
const historyList = document.getElementById('historyList');
const btnClearHistory = document.getElementById('btnClearHistory');
const undoToast = document.getElementById('undoToast');
const undoText = document.getElementById('undoText');
const btnUndo = document.getElementById('btnUndo');

// Setup cerchio SVG
const radius = progressBar.r.baseVal.value;
const circumference = radius * 2 * Math.PI;
progressBar.style.strokeDasharray = `${circumference} ${circumference}`;

// Stato applicativo
const savedVal = localStorage.getItem(KEY_BADGE);
let phonDisponibili = savedVal !== null && !isNaN(parseInt(savedVal, 10)) ? parseInt(savedVal, 10) : 10;
let storico = JSON.parse(localStorage.getItem(KEY_HISTORY) || '[]');
let soundEnabled = localStorage.getItem(KEY_SOUND) !== 'false';
let sogliaAttenzione = parseInt(localStorage.getItem(KEY_THRESHOLD) || '3', 10);

let bufferTastierino = String(phonDisponibili);
let sovrascriviBuffer = true;
let isCoolingDown = false;
let statoPrecedente = null;
let undoTimeout = null;

// Screen Wake Lock (evita che lo schermo si spenga negli spogliatoi)
let wakeLock = null;
async function attivaWakeLock() {
    try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
            wakeLock = await navigator.wakeLock.request('screen');
        }
    } catch (_) {}
}
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') attivaWakeLock();
});

// Feedback tattile e acustico
let audioCtx = null;
function playFeedback(type = 'tap') {
    if ('vibrate' in navigator) {
        if (type === 'use') navigator.vibrate([40, 35, 45]);
        else if (type === 'refill') navigator.vibrate([25, 30, 25]);
        else navigator.vibrate(15);
    }

    if (!soundEnabled) return;
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        const now = audioCtx.currentTime;
        if (type === 'use') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
            osc.start(now);
            osc.stop(now + 0.13);
        } else if (type === 'refill') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
        } else {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(600, now);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            osc.start(now);
            osc.stop(now + 0.04);
        }
    } catch (_) {}
}

function aggiornaIconaSuono() {
    btnSoundToggle.textContent = soundEnabled ? '🔊' : '🔇';
    btnSoundToggle.style.opacity = soundEnabled ? '1' : '0.55';
}

btnSoundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem(KEY_SOUND, soundEnabled);
    aggiornaIconaSuono();
    if (soundEnabled) playFeedback('tap');
});

// Aggiornamento UI principale
function setProgress(percent) {
    const offset = circumference - (percent / 100) * circumference;
    progressBar.style.strokeDashoffset = offset;
}

function animaNumero() {
    phonCounter.classList.remove('pop');
    void phonCounter.offsetWidth;
    phonCounter.classList.add('pop');
    setTimeout(() => phonCounter.classList.remove('pop'), 180);
}

function aggiornaInterfaccia(anima = false) {
    phonCounter.textContent = phonDisponibili;
    statusCard.classList.remove('state-danger-pulsing');
    if (!isCoolingDown) {
        btnUse.disabled = phonDisponibili <= 0;
    }

    if (anima) animaNumero();

    const maxRef = Math.max(phonDisponibili, MASSIMO_ATTESO_DEFAULT);
    setProgress((phonDisponibili / maxRef) * 100);

    if (phonDisponibili > sogliaAttenzione) {
        progressBar.style.stroke = 'var(--color-safe)';
        statusDot.style.background = 'var(--color-safe)';
        statusDot.style.boxShadow = '0 0 10px var(--color-safe)';
        ambientGlow.style.background = 'var(--color-safe-glow)';
        cardInnerGlow.style.background = 'radial-gradient(circle, var(--color-safe-glow) 0%, transparent 70%)';
        alertMessage.innerHTML = '🟢 Badge carico. <span style="color:var(--text-muted)">Asciugature ok.</span>';
        alertMessage.style.color = 'var(--color-safe)';
    } else if (phonDisponibili > 0) {
        progressBar.style.stroke = 'var(--color-warning)';
        statusDot.style.background = 'var(--color-warning)';
        statusDot.style.boxShadow = '0 0 10px var(--color-warning)';
        ambientGlow.style.background = 'var(--color-warning-glow)';
        cardInnerGlow.style.background = 'radial-gradient(circle, var(--color-warning-glow) 0%, transparent 70%)';
        alertMessage.innerHTML = `⚠️ <b>Riserva!</b> Solo ${phonDisponibili} ${phonDisponibili === 1 ? 'phon rimasto' : 'phon rimasti'}.`;
        alertMessage.style.color = 'var(--color-warning)';
    } else {
        progressBar.style.stroke = 'var(--color-danger)';
        statusDot.style.background = 'var(--color-danger)';
        statusDot.style.boxShadow = '0 0 10px var(--color-danger)';
        ambientGlow.style.background = 'var(--color-danger-glow)';
        cardInnerGlow.style.background = 'radial-gradient(circle, var(--color-danger-glow) 0%, transparent 70%)';
        statusCard.classList.add('state-danger-pulsing');
        alertMessage.innerHTML = '🚨 <b>Badge vuoto!</b> Ricarica prima della doccia.';
        alertMessage.style.color = 'var(--color-danger)';
    }

    localStorage.setItem(KEY_BADGE, phonDisponibili);
}

// Protezione anti-goccia (1.1s di cooldown dopo aver scalato 1 phon)
function attivaCooldownAntiGoccia() {
    isCoolingDown = true;
    btnUse.disabled = true;
    btnUse.classList.add('cooling');
    btnUseLabel.textContent = 'Scalato!';

    setTimeout(() => {
        isCoolingDown = false;
        btnUse.classList.remove('cooling');
        btnUseLabel.textContent = 'Usa 1 Phon';
        btnUse.disabled = phonDisponibili <= 0;
    }, 1100);
}
// Azione principale: Usa 1 Phon
btnUse.addEventListener('click', () => {
    if (phonDisponibili <= 0 || isCoolingDown) return;

    const prima = phonDisponibili;
    phonDisponibili--;
    playFeedback('use');
    aggiornaInterfaccia(true);
    registraStorico('Phon usato', '-1');
    mostraUndo('Scalato 1 phon', prima);
    attivaCooldownAntiGoccia();
});

// Ricariche rapide (+5, +10, +20)
refillButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const add = parseInt(btn.dataset.add, 10);
        const prima = phonDisponibili;
        phonDisponibili += add;
        playFeedback('refill');
        aggiornaInterfaccia(true);
        registraStorico('Ricarica', `+${add}`);
        mostraUndo(`Aggiunti +${add} phon`, prima);
    });
});

// Soglia riserva personalizzabile
function sincronizzaPillsSoglia() {
    thresholdPills.forEach(pill => {
        pill.classList.toggle('active', parseInt(pill.dataset.val, 10) === sogliaAttenzione);
    });
}

thresholdPills.forEach(pill => {
    pill.addEventListener('click', () => {
        sogliaAttenzione = parseInt(pill.dataset.val, 10);
        localStorage.setItem(KEY_THRESHOLD, sogliaAttenzione);
        sincronizzaPillsSoglia();
        aggiornaInterfaccia(false);
        playFeedback('tap');
    });
});

// Storico e Data ultimo utilizzo
function formattaDataOra(date = new Date()) {
    return date.toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function registraStorico(azione, delta) {
    storico.unshift({ azione, delta, data: formattaDataOra() });
    if (storico.length > 10) storico.pop();
    localStorage.setItem(KEY_HISTORY, JSON.stringify(storico));
    renderStorico();
}

function renderStorico() {
    const ultimoUso = storico.find(item => item.delta === '-1');
    lastUsedText.textContent = ultimoUso
        ? `Ultimo phon scalato: ${ultimoUso.data}`
        : 'Tocca il pulsante per scalare un phon';

    if (storico.length === 0) {
        historyList.innerHTML = '<li><span>Nessuna attività recente</span></li>';
        return;
    }

    historyList.innerHTML = storico.map(item => `
        <li>
            <span>${item.azione} · ${item.data}</span>
            <strong>${item.delta}</strong>
        </li>
    `).join('');
}

btnClearHistory.addEventListener('click', () => {
    storico = [];
    localStorage.removeItem(KEY_HISTORY);
    renderStorico();
    playFeedback('tap');
});

// Toast Undo
function mostraUndo(testo, valPrima) {
    statoPrecedente = valPrima;
    undoText.textContent = testo;
    undoToast.classList.add('visible');

    clearTimeout(undoTimeout);
    undoTimeout = setTimeout(() => {
        undoToast.classList.remove('visible');
        statoPrecedente = null;
    }, 4500);
}

btnUndo.addEventListener('click', () => {
    if (statoPrecedente === null) return;
    phonDisponibili = statoPrecedente;
    statoPrecedente = null;
    storico.shift();
    localStorage.setItem(KEY_HISTORY, JSON.stringify(storico));
    undoToast.classList.remove('visible');
    playFeedback('tap');
    aggiornaInterfaccia(true);
    renderStorico();
});

// Bottom Sheet, Swipe verso il basso e Tastierino Numerico
function apriImpostazioni() {
    bufferTastierino = String(phonDisponibili);
    sovrascriviBuffer = true;
    manualReadout.textContent = bufferTastierino;
    settingsSheet.style.transform = '';
    settingsSheet.classList.add('open');
    sheetBackdrop.classList.add('open');
    settingsSheet.setAttribute('aria-hidden', 'false');
    playFeedback('tap');
}

function chiudiImpostazioni() {
    settingsSheet.style.transform = '';
    settingsSheet.classList.remove('open');
    sheetBackdrop.classList.remove('open');
    settingsSheet.setAttribute('aria-hidden', 'true');
}

btnOpenSettings.addEventListener('click', apriImpostazioni);
btnCloseSettings.addEventListener('click', chiudiImpostazioni);
sheetBackdrop.addEventListener('click', chiudiImpostazioni);

// Chiusura pannello con trascinamento verso il basso
let startY = 0;
let currentDeltaY = 0;
sheetDragArea.addEventListener('touchstart', (e) => {
    startY = e.touches[0].clientY;
    settingsSheet.classList.add('dragging');
}, { passive: true });

sheetDragArea.addEventListener('touchmove', (e) => {
    currentDeltaY = Math.max(0, e.touches[0].clientY - startY);
    settingsSheet.style.transform = `translateY(${currentDeltaY}px)`;
}, { passive: true });

sheetDragArea.addEventListener('touchend', () => {
    settingsSheet.classList.remove('dragging');
    if (currentDeltaY > 90) {
        chiudiImpostazioni();
    } else {
        settingsSheet.style.transform = '';
    }
    currentDeltaY = 0;
});

btnManualMinus.addEventListener('click', () => {
    let val = parseInt(bufferTastierino, 10) || 0;
    if (val > 0) val--;
    bufferTastierino = String(val);
    sovrascriviBuffer = false;
    manualReadout.textContent = bufferTastierino;
    playFeedback('tap');
});

btnManualPlus.addEventListener('click', () => {
    let val = parseInt(bufferTastierino, 10) || 0;
    if (val < 999) val++;
    bufferTastierino = String(val);
    sovrascriviBuffer = false;
    manualReadout.textContent = bufferTastierino;
    playFeedback('tap');
});

numKeys.forEach(key => {
    key.addEventListener('click', () => {
        const digit = key.dataset.num;
        if (sovrascriviBuffer || bufferTastierino === '0') {
            bufferTastierino = digit;
            sovrascriviBuffer = false;
        } else if (bufferTastierino.length < 3) {
            bufferTastierino += digit;
        }
        manualReadout.textContent = bufferTastierino;
        playFeedback('tap');
    });
});

btnNumClear.addEventListener('click', () => {
    bufferTastierino = '0';
    sovrascriviBuffer = true;
    manualReadout.textContent = '0';
    playFeedback('tap');
});

btnSaveManual.addEventListener('click', () => {
    const nuovoVal = parseInt(bufferTastierino, 10);
    if (!isNaN(nuovoVal) && nuovoVal >= 0) {
        const diff = nuovoVal - phonDisponibili;
        phonDisponibili = nuovoVal;
        aggiornaInterfaccia(true);
        if (diff !== 0) {
            registraStorico('Correzione manuale', diff > 0 ? `+${diff}` : `${diff}`);
        }
        playFeedback('refill');
        chiudiImpostazioni();
    }
});

// Inizializzazione
aggiornaIconaSuono();
sincronizzaPillsSoglia();
aggiornaInterfaccia(false);
renderStorico();
attivaWakeLock();
