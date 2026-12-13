// Configurazione parametri e soglie
const SOGLIA_ATTENZIONE = 3;
const MASSIMO_ATTESO_DEFAULT = 15; 

// Elementi del DOM
const phonCounter = document.getElementById('phonCounter');
const alertMessage = document.getElementById('alertMessage');
const statusCard = document.getElementById('statusCard');
const progressBar = document.getElementById('progressBar');
const btnUse = document.getElementById('btnUse');
const btnRefill = document.getElementById('btnRefill');

// Nuovi elementi dello Stepper Touch
const manualInput = document.getElementById('manualInput');
const btnManualMinus = document.getElementById('btnManualMinus');
const btnManualPlus = document.getElementById('btnManualPlus');
const btnSaveManual = document.getElementById('btnSaveManual');

// Calcolo proprietà della barra circolare SVG
const radius = progressBar.r.baseVal.value;
const circumference = radius * 2 * Math.PI;
progressBar.style.strokeDasharray = `${circumference} ${circumference}`;

// Recupero stato locale (default: 10)
let phonDisponibili = parseInt(localStorage.getItem('phonBadge')) || 10;

// Sincronizza l'input numerico dello stepper con il valore attuale all'avvio
manualInput.value = phonDisponibili;

function setProgress(percent) {
    const offset = circumference - (percent / 100) * circumference;
    progressBar.style.strokeDashoffset = offset;
}

function aggiornaInterfaccia() {
    phonCounter.textContent = phonDisponibili;
    statusCard.classList.remove('state-danger-pulsing');
    
    const maxRiferimento = Math.max(phonDisponibili, MASSIMO_ATTESO_DEFAULT);
    const percentuale = (phonDisponibili / maxRiferimento) * 100;
    setProgress(percentuale);

    if (phonDisponibili > SOGLIA_ATTENZIONE) {
        progressBar.style.stroke = "var(--color-safe)";
        alertMessage.innerHTML = "🟢 Badge carico. <span style='color: var(--text-muted)'>Asciugature in sicurezza.</span>";
        alertMessage.style.color = "var(--color-safe)";
    } else if (phonDisponibili <= SOGLIA_ATTENZIONE && phonDisponibili > 0) {
        progressBar.style.stroke = "var(--color-warning)";
        alertMessage.innerHTML = `⚠️ <b>Resta poco tempo!</b> Solo ${phonDisponibili} phon disponibili. Ricarica alla cassa.`;
        alertMessage.style.color = "var(--color-warning)";
    } else {
        progressBar.style.stroke = "var(--color-danger)";
        statusCard.classList.add('state-danger-pulsing');
        alertMessage.innerHTML = "🚨 <b>SOS! Badge Vuoto</b>. Ricarica prima di entrare sotto la doccia!";
        alertMessage.style.color = "var(--color-danger)";
    }

    localStorage.setItem('phonBadge', phonDisponibili);
}

// Eventi Contatore Principale
btnUse.addEventListener('click', () => {
    if (phonDisponibili > 0) {
        phonDisponibili--;
        manualInput.value = phonDisponibili; // Tiene allineato lo stepper
        aggiornaInterfaccia();
    }
});

btnRefill.addEventListener('click', () => {
    phonDisponibili += 10;
    manualInput.value = phonDisponibili; // Tiene allineato lo stepper
    aggiornaInterfaccia();
});

// GESTIONE NUOVO STEPPER MANUALE (Pulsanti + e -)
btnManualMinus.addEventListener('click', () => {
    let currentVal = parseInt(manualInput.value) || 0;
    if (currentVal > 0) {
        manualInput.value = currentVal - 1;
    }
});

btnManualPlus.addEventListener('click', () => {
    let currentVal = parseInt(manualInput.value) || 0;
    manualInput.value = currentVal + 1;
});

// Salvataggio della regolazione manuale
btnSaveManual.addEventListener('click', () => {
    const valoreInserito = parseInt(manualInput.value);
    if (!isNaN(valoreInserito) && valoreInserito >= 0) {
        phonDisponibili = valoreInserito;
        aggiornaInterfaccia();
        document.querySelector('.settings-drawer').removeAttribute('open');
    } else {
        alert("Inserisci un numero valido.");
    }
});

// Esecuzione iniziale
aggiornaInterfaccia();
