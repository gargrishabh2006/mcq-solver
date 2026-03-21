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
    const section = typeof btnOrList.closest === 'function' ? btnOrList.closest('.model-section') : document.querySelector(`.model-section[data-model="${model}"]`);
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

document.addEventListener('DOMContentLoaded', () => {
    loadKeys();
    document.getElementById('saveBtn').addEventListener('click', saveKeys);

    document.querySelectorAll('.btn-add').forEach(btn => {
        btn.addEventListener('click', () => addKeyRow(btn, btn.dataset.model));
    });
});
