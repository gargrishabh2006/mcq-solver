// Key format patterns for validation hints
const KEY_PATTERNS = {
    gemini: /^AIza/,
    openai: /^sk-/,
    grok: /^xai-/
};

const PLACEHOLDERS = {
    gemini: 'AIzaSy...',
    openai: 'sk-proj-...',
    grok: 'xai-...'
};

function toggleSection(header) {
    header.closest('.model-section').classList.toggle('open');
}

function updateKeyCount(section) {
    const count = section.querySelectorAll('.key-row').length;
    section.querySelector('.key-count').textContent = `${count} key${count !== 1 ? 's' : ''}`;
}

function getValidationIcon(model, value) {
    if (!value.trim()) return '';
    if (KEY_PATTERNS[model].test(value.trim())) return '✅';
    // Check if it matches a DIFFERENT model's pattern
    for (const [m, pat] of Object.entries(KEY_PATTERNS)) {
        if (m !== model && pat.test(value.trim())) return '⚠️';
    }
    return '❔';
}

function addKeyRow(btnOrList, model, value = '') {
    // btnOrList can be the "Add" button or the keys-list container directly
    const section = btnOrList.closest('.model-section');
    const list = section.querySelector('.keys-list');

    const row = document.createElement('div');
    row.className = 'key-row';
    row.innerHTML = `
        <input type="text" placeholder="${PLACEHOLDERS[model]}" value="${value}">
        <span class="key-status"></span>
        <button class="btn-remove" title="Remove this key">×</button>
    `;

    const input = row.querySelector('input');
    const status = row.querySelector('.key-status');
    const removeBtn = row.querySelector('.btn-remove');

    // Live validation hint
    const updateStatus = () => { status.textContent = getValidationIcon(model, input.value); };
    input.addEventListener('input', updateStatus);
    updateStatus();

    removeBtn.addEventListener('click', () => {
        row.remove();
        updateKeyCount(section);
    });

    list.appendChild(row);
    updateKeyCount(section);

    if (!value) input.focus();
}

function collectKeys() {
    const models = {};
    document.querySelectorAll('.model-section').forEach(section => {
        const model = section.dataset.model;
        const keys = [];
        section.querySelectorAll('.key-row input').forEach(input => {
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

        // Backward compatibility: migrate old single GEMINI_API_KEY
        chrome.storage.local.get(['GEMINI_API_KEY'], (old) => {
            if (old.GEMINI_API_KEY && (!data.gemini || data.gemini.length === 0)) {
                data.gemini = [old.GEMINI_API_KEY];
            }

            // Populate UI
            for (const [model, keys] of Object.entries(data)) {
                const section = document.querySelector(`.model-section[data-model="${model}"]`);
                if (!section) continue;
                keys.forEach(key => addKeyRow(section.querySelector('.btn-add'), model, key));
            }
        });
    });
}

function saveKeys() {
    const models = collectKeys();
    const totalKeys = Object.values(models).reduce((sum, arr) => sum + arr.length, 0);

    chrome.storage.local.set({ API_KEYS: models }, () => {
        const status = document.getElementById('status');
        status.className = 'status-msg success';
        status.textContent = `✓ Saved ${totalKeys} key${totalKeys !== 1 ? 's' : ''} across ${Object.values(models).filter(a => a.length > 0).length} model(s)`;

        setTimeout(() => { status.textContent = ''; }, 4000);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    loadKeys();
    document.getElementById('saveBtn').addEventListener('click', saveKeys);

    // Attach toggle listeners to all model headers
    document.querySelectorAll('.model-header').forEach(header => {
        header.addEventListener('click', () => toggleSection(header));
    });

    // Attach add-key listeners to all add buttons
    document.querySelectorAll('.btn-add').forEach(btn => {
        btn.addEventListener('click', () => addKeyRow(btn, btn.dataset.model));
    });
});

