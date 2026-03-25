// Key format patterns for validation hints
const KEY_PATTERNS = {
    gemini: /^AIza/,
    openai: /^sk-/,
    grok: /^xai-/
};

const PLACEHOLDERS = {
    gemini: 'Enter Gemini Pro API Key',
    openai: 'sk-••••••••••••••••',
    grok: 'Enter Grok API Key'
};

const STYLES = {
    gemini: { 
        ring: 'focus:ring-primary/40', 
        border: 'focus:border-primary',
        removeBtn: 'bg-error-container/20 text-error hover:bg-error-container/40'
    },
    openai: { 
        ring: 'focus:ring-secondary/40', 
        border: 'focus:border-secondary',
        removeBtn: 'bg-error-container/20 text-error hover:bg-error-container/40'
    },
    grok: { 
        ring: 'focus:ring-white/40', 
        border: 'focus:border-white/60',
        removeBtn: 'bg-error-container/20 text-error hover:bg-error-container/40'
    }
};

function getValidationIcon(model, value) {
    if (!value.trim()) return '';
    if (KEY_PATTERNS[model].test(value.trim())) return 'check_circle';
    for (const [m, pat] of Object.entries(KEY_PATTERNS)) {
        if (m !== model && pat.test(value.trim())) return 'warning';
    }
    return 'help';
}

function addKeyRow(btnOrList, model, value = '') {
    const section = (btnOrList && typeof btnOrList.closest === 'function') ? btnOrList.closest('.model-section') : document.querySelector(`.model-section[data-model="${model}"]`);
    const list = section.querySelector('.keys-list');

    const row = document.createElement('div');
    row.className = 'flex items-center gap-3 transition-all duration-300 opacity-0 translate-y-2';
    
    row.innerHTML = `
        <div class="relative flex-grow flex items-center">
            <input class="w-full bg-surface-container-low border border-outline-variant/30 rounded-full px-6 py-3.5 focus:ring-2 ${STYLES[model].ring} ${STYLES[model].border} transition-all text-sm font-body placeholder:text-on-surface-variant/50 pr-12" 
                   placeholder="${PLACEHOLDERS[model]}" 
                   type="password" 
                   value="${value}"
                   autocomplete="off" spellcheck="false" />
            <span class="key-status material-symbols-outlined absolute right-4 text-outline-variant pointer-events-none transition-colors"></span>
        </div>
        <button type="button" class="w-12 h-12 flex items-center justify-center rounded-full ${STYLES[model].removeBtn} transition-colors flex-shrink-0" title="Remove this key">
            <span class="material-symbols-outlined" style="font-size: 20px;">delete</span>
        </button>
    `;

    const input = row.querySelector('input');
    const status = row.querySelector('.key-status');
    const removeBtn = row.querySelector('button');

    // Live validation hint
    const updateStatus = () => { 
        const icon = getValidationIcon(model, input.value);
        status.textContent = icon;
        if (icon === 'check_circle') status.className = 'key-status material-symbols-outlined absolute right-4 text-primary pointer-events-none transition-colors';
        else if (icon === 'warning') status.className = 'key-status material-symbols-outlined absolute right-4 text-error pointer-events-none transition-colors';
        else status.className = 'key-status material-symbols-outlined absolute right-4 text-outline-variant pointer-events-none transition-colors';
    };
    input.addEventListener('input', updateStatus);
    updateStatus();

    removeBtn.addEventListener('click', () => {
        row.classList.remove('opacity-100', 'translate-y-0');
        row.classList.add('opacity-0', 'scale-95');
        setTimeout(() => {
            row.remove();
        }, 300);
    });

    list.appendChild(row);

    // Trigger animation
    requestAnimationFrame(() => {
        row.classList.remove('opacity-0', 'translate-y-2');
        row.classList.add('opacity-100', 'translate-y-0');
    });

    if (!value) input.focus();
}

function collectKeys() {
    const models = {};
    document.querySelectorAll('.model-section').forEach(section => {
        const model = section.dataset.model;
        const keys = [];
        section.querySelectorAll('.keys-list input').forEach(input => {
            const v = input.value.trim();
            if (v) keys.push(v);
        });
        models[model] = keys;
    });
    return models;
}

function loadKeys() {
    chrome.storage.local.get(['API_KEYS'], (result) => {
        const data = result.API_KEYS || {};

        chrome.storage.local.get(['GEMINI_API_KEY'], (old) => {
            if (old.GEMINI_API_KEY && (!data.gemini || data.gemini.length === 0)) {
                data.gemini = [old.GEMINI_API_KEY];
            }

            for (const [model, keys] of Object.entries(data)) {
                if (keys && keys.length > 0) {
                    keys.forEach(key => addKeyRow(null, model, key));
                }
            }
        });
    });
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = type === 'success' ? 'check_circle' : 'warning';
    toast.innerHTML = `<span class="material-symbols-outlined">${icon}</span> <span>${message}</span>`;
    
    container.appendChild(toast);
    
    void toast.offsetWidth;
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 3000);
}

function saveKeys() {
    const btn = document.getElementById('saveBtn');
    const originalContent = btn.innerHTML;
    btn.innerHTML = `<span class="material-symbols-outlined text-[16px] animate-spin">refresh</span><span>Saving...</span>`;
    btn.disabled = true;

    const models = collectKeys();
    const totalKeys = Object.values(models).reduce((sum, arr) => sum + arr.length, 0);

    chrome.storage.local.set({ API_KEYS: models }, () => {
        setTimeout(() => {
            btn.innerHTML = originalContent;
            btn.disabled = false;
            showToast(`Saved ${totalKeys} key(s) securely`, 'success');
        }, 400); 
    });
}

// ---- API Request Counter ----

function updateCounterUI(count) {
    const capped = Math.min(count, 20);
    const pct = (capped / 20) * 100;
    document.getElementById('apiCountDisplay').textContent = capped;
    document.getElementById('apiCountBar').style.width = pct + '%';
    document.getElementById('apiCountNote').textContent = `${capped} request${capped !== 1 ? 's' : ''} sent this cycle`;

    // Show payment warning when approaching 20
    const warning = document.getElementById('paymentWarning');
    if (capped >= 15) {
        warning.classList.remove('hidden');
        warning.textContent = capped >= 18
            ? `⚡ Payment triggers in ${20 - capped} more request${20 - capped !== 1 ? 's' : ''}!`
            : `⚡ Payment will trigger at 20`;
    } else {
        warning.classList.add('hidden');
    }

    // Color the bar: green → yellow → red
    const bar = document.getElementById('apiCountBar');
    if (capped >= 18) {
        bar.className = 'h-2 rounded-full bg-gradient-to-r from-red-500 to-red-400 transition-all duration-500';
    } else if (capped >= 12) {
        bar.className = 'h-2 rounded-full bg-gradient-to-r from-yellow-400 to-amber-400 transition-all duration-500';
    } else {
        bar.className = 'h-2 rounded-full bg-gradient-to-r from-cyan-400 to-primary transition-all duration-500';
    }
}

function loadLastTx() {
    chrome.storage.local.get(['X402_LAST_TX'], (result) => {
        if (result.X402_LAST_TX) {
            const tx = result.X402_LAST_TX;
            const short = tx.slice(0, 10) + '...' + tx.slice(-8);
            document.getElementById('lastTxHash').textContent = short;
            document.getElementById('lastTxLine').style.display = 'block';
        }
    });
}

function loadCounter() {
    chrome.storage.local.get(['API_REQUEST_COUNT'], (result) => {
        updateCounterUI(result.API_REQUEST_COUNT || 0);
    });
}

function loadPaymentStatus() {
    chrome.storage.local.get(['X402_PAID'], (result) => {
        updatePaymentStatusUI(result.X402_PAID || false);
    });
}

function updatePaymentStatusUI(paid) {
    const badge = document.getElementById('paymentStatus');
    if (!badge) return;
    if (paid) {
        badge.textContent = 'Paid ✓';
        badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-500/10 text-green-400 border border-green-500/20';
    } else {
        badge.textContent = 'Payment Required';
        badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20';
    }
}

// ---- MetaMask Connect ----

async function connectMetaMask() {
    const btn = document.getElementById('metamaskBtn');
    const btnText = document.getElementById('metamaskBtnText');
    const status = document.getElementById('metamaskStatus');

    // If already connected, disconnect
    const stored = await chrome.storage.local.get(['METAMASK_ADDRESS']);
    if (stored.METAMASK_ADDRESS) {
        await chrome.storage.local.remove('METAMASK_ADDRESS');
        btnText.textContent = 'Connect MetaMask';
        status.textContent = 'Connect to verify ownership';
        btn.className = btn.className
            .replace(/bg-green-\S+/g, 'bg-orange-500/10')
            .replace(/border-green-\S+/g, 'border-orange-500/30')
            .replace(/text-green-\S+/g, 'text-orange-400');
        showToast('Wallet disconnected', 'success');
        return;
    }

    // Show loading state
    btnText.textContent = 'Connecting...';
    btn.disabled = true;

    chrome.runtime.sendMessage({ type: 'METAMASK_CONNECT_REQUEST' }, (response) => {
        btn.disabled = false;

        if (chrome.runtime.lastError || !response) {
            btnText.textContent = 'Connect MetaMask';
            status.textContent = 'Error — try again';
            showToast('Could not connect. Make sure MetaMask is installed and unlocked.', 'error');
            return;
        }

        if (response.error === 'script_failed' || response.error === 'no_result') {
            btnText.textContent = 'Connect MetaMask';
            status.textContent = 'Error — try again';
            showToast('Script injection failed. Reload the extension and try again.', 'error');
            return;
        }

        if (response.error === 'no_metamask') {
            btnText.textContent = 'Connect MetaMask';
            status.textContent = 'MetaMask not detected — install it first';
            showToast('MetaMask not detected. Please install the MetaMask extension.', 'error');
            return;
        }

        if (response.error) {
            btnText.textContent = 'Connect MetaMask';
            status.textContent = 'Connection rejected';
            showToast('MetaMask: ' + response.error, 'error');
            return;
        }

        if (response.address) {
            const address = response.address;
            const short = `${address.slice(0, 6)}...${address.slice(-4)}`;
            chrome.storage.local.set({ METAMASK_ADDRESS: address });
            btnText.textContent = `${short} ✓`;
            status.textContent = 'Wallet connected successfully';
            btn.classList.remove('bg-orange-500/10', 'border-orange-500/30', 'text-orange-400');
            btn.classList.add('bg-green-500/10', 'border-green-500/30', 'text-green-400');
            showToast(`Connected: ${short}`, 'success');
        }
    });
}

async function restoreMetaMaskState() {
    const result = await chrome.storage.local.get(['METAMASK_ADDRESS']);
    if (result.METAMASK_ADDRESS) {
        const address = result.METAMASK_ADDRESS;
        const short = `${address.slice(0, 6)}...${address.slice(-4)}`;
        document.getElementById('metamaskBtnText').textContent = `${short} ✓`;
        document.getElementById('metamaskStatus').textContent = 'Wallet connected successfully';
        const btn = document.getElementById('metamaskBtn');
        btn.classList.remove('bg-orange-500/10', 'border-orange-500/30', 'text-orange-400');
        btn.classList.add('bg-green-500/10', 'border-green-500/30', 'text-green-400');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadKeys();
    loadCounter();
    loadLastTx();
    loadPaymentStatus();
    restoreMetaMaskState();

    document.getElementById('saveBtn').addEventListener('click', saveKeys);
    document.getElementById('metamaskBtn').addEventListener('click', connectMetaMask);

    document.getElementById('resetCounterBtn').addEventListener('click', () => {
        chrome.storage.local.set({ API_REQUEST_COUNT: 0, X402_PAID: false });
        showToast('Counter reset — payment required before next request', 'success');
    });

    document.querySelectorAll('.btn-add').forEach(btn => {
        btn.addEventListener('click', () => addKeyRow(btn, btn.dataset.model));
    });

    // Live counter update via storage events
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.API_REQUEST_COUNT) {
            updateCounterUI(changes.API_REQUEST_COUNT.newValue || 0);
        }
        if (changes.X402_PAID !== undefined) {
            updatePaymentStatusUI(changes.X402_PAID.newValue || false);
        }
        if (changes.X402_LAST_TX && changes.X402_LAST_TX.newValue) {
            const tx = changes.X402_LAST_TX.newValue;
            const short = tx.slice(0, 10) + '...' + tx.slice(-8);
            document.getElementById('lastTxHash').textContent = short;
            document.getElementById('lastTxLine').style.display = 'block';
        }
    });
});
