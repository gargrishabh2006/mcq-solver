// ============================================================
// MCQ Solver — Multi-Key Rotation + Multi-Model Fallback Engine
// ============================================================

const MCQ_PROMPT = "Identify the multiple choice question in this image and only output the correct option letter (e.g., A, B, C, or D). If you need to give a brief explanation, keep it under 5 words. Make sure to identify the correct option out of the listed choices.";

// Model priority order — tried top to bottom
const MODEL_PRIORITY = ['gemini', 'openai', 'grok'];

// ---- Per-model API call functions ----

async function callGemini(apiKey, base64Image) {
    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: MCQ_PROMPT },
                        { inlineData: { mimeType: "image/jpeg", data: base64Image } }
                    ]
                }]
            })
        }
    );
    const json = await res.json();

    if (json.error) {
        console.warn(`Gemini key failed:`, json.error.message || json.error);
        return null;
    }
    if (json.candidates && json.candidates.length > 0 && json.candidates[0].content) {
        return json.candidates[0].content.parts[0].text;
    }
    return null;
}

async function callOpenAI(apiKey, base64Image) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: "gpt-4o",
            max_tokens: 50,
            messages: [{
                role: "user",
                content: [
                    { type: "text", text: MCQ_PROMPT },
                    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
                ]
            }]
        })
    });
    const json = await res.json();

    if (json.error) {
        console.warn(`OpenAI key failed:`, json.error.message || json.error);
        return null;
    }
    if (json.choices && json.choices.length > 0) {
        return json.choices[0].message.content;
    }
    return null;
}

async function callGrok(apiKey, base64Image) {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: "grok-2-vision-latest",
            max_tokens: 50,
            messages: [{
                role: "user",
                content: [
                    { type: "text", text: MCQ_PROMPT },
                    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
                ]
            }]
        })
    });
    const json = await res.json();

    if (json.error) {
        console.warn(`Grok key failed:`, json.error.message || json.error);
        return null;
    }
    if (json.choices && json.choices.length > 0) {
        return json.choices[0].message.content;
    }
    return null;
}

// Model name → call function mapping
const MODEL_CALLERS = {
    gemini: callGemini,
    openai: callOpenAI,
    grok: callGrok
};

// ---- Rotation engine ----

async function tryModelKeys(modelName, keys, base64Image) {
    const caller = MODEL_CALLERS[modelName];
    if (!caller || !keys || keys.length === 0) return null;

    for (let i = 0; i < keys.length; i++) {
        console.log(`Trying ${modelName} key ${i + 1}/${keys.length}...`);
        try {
            const rawText = await caller(keys[i], base64Image);
            if (rawText) {
                console.log(`✓ ${modelName} key ${i + 1} succeeded.`);
                return rawText;
            }
        } catch (e) {
            console.warn(`${modelName} key ${i + 1} threw:`, e.message);
        }
    }
    console.log(`✗ All ${keys.length} ${modelName} key(s) exhausted.`);
    return null;
}

function extractAnswer(rawText) {
    const match = rawText.match(/[A-D]/i);
    return match ? match[0].toUpperCase() : rawText.substring(0, 4);
}

// ---- x402 Payment Config ----

/**
 * MCQx402Payment smart contract address.
 * Deploy contracts/MCQx402Payment.sol and paste the address here.
 * The contract's receive() function handles payment — no ABI encoding needed.
 */
const X402_CONTRACT_ADDRESS = '0x7BB5c0f2cCC1Ac4E3a27BA4fd1c62d0CB6E660ea'; // ← replace with deployed contract address
const X402_AMOUNT_WEI = '0x38D7EA4C68000'; // 0.001 ETH — must match BATCH_PRICE in contract

/**
 * Opens a Google tab, injects into MAIN world, triggers eth_sendTransaction.
 * Returns a Promise resolving to { txHash } or { error }.
 */
function triggerX402Payment() {
    console.log('[x402] Payment required — opening MetaMask...');
    return new Promise((resolve) => {
        chrome.tabs.create({ url: 'https://www.google.com', active: true }, (newTab) => {
            const tabId = newTab.id;

            function onTabUpdated(updatedId, changeInfo) {
                if (updatedId !== tabId || changeInfo.status !== 'complete') return;
                chrome.tabs.onUpdated.removeListener(onTabUpdated);

                setTimeout(() => {
                    chrome.scripting.executeScript({
                        target: { tabId },
                        world: 'MAIN',
                        func: async (contractAddress, amountWei) => {
                            if (typeof window.ethereum === 'undefined') return { error: 'no_metamask' };
                            try {
                                const accounts = await window.ethereum.request({ method: 'eth_accounts' });
                                if (!accounts || accounts.length === 0) return { error: 'no_account' };
                                const txHash = await window.ethereum.request({
                                    method: 'eth_sendTransaction',
                                    params: [{
                                        from: accounts[0],
                                        to: contractAddress,   // smart contract address
                                        value: amountWei,
                                        data: '0x'             // empty data → triggers contract's receive()
                                    }]
                                });
                                return { txHash };
                            } catch (e) {
                                return { error: e.message || 'rejected' };
                            }
                        },
                        args: [X402_CONTRACT_ADDRESS, X402_AMOUNT_WEI]
                    }, (results) => {
                        chrome.tabs.remove(tabId);
                        const result = results?.[0]?.result || { error: 'script_failed' };
                        if (result.txHash) {
                            chrome.storage.local.set({ X402_LAST_TX: result.txHash });
                            console.log('[x402] Payment sent, tx:', result.txHash);
                        }
                        resolve(result);
                    });
                }, 1500);
            }

            chrome.tabs.onUpdated.addListener(onTabUpdated);
        });
    });
}

/**
 * Gate: checks if user has an active paid session (X402_PAID = true).
 * If not, triggers payment. Resolves true if allowed, false if payment failed.
 */
async function ensurePayment() {
    const data = await chrome.storage.local.get(['X402_PAID']);
    if (data.X402_PAID) return true; // already paid, requests remain

    // Payment required
    chrome.action.setBadgeText({ text: '💳' });
    chrome.action.setBadgeBackgroundColor({ color: '#F97316' });

    const result = await triggerX402Payment();
    if (result.txHash) {
        // Mark session as paid with 20 requests allowed
        await chrome.storage.local.set({ X402_PAID: true, API_REQUEST_COUNT: 0 });
        return true;
    }
    console.warn('[x402] Payment failed/rejected:', result.error);
    return false;
}

// ---- API Request Counter ----

function incrementApiCounter() {
    chrome.storage.local.get(['API_REQUEST_COUNT'], (result) => {
        let count = (result.API_REQUEST_COUNT || 0) + 1;
        if (count >= 20) {
            // Batch exhausted — clear paid flag, reset counter; next request requires new payment
            console.log('[x402] 20 requests used — clearing paid session.');
            chrome.storage.local.set({ API_REQUEST_COUNT: 0, X402_PAID: false });
        } else {
            chrome.storage.local.set({ API_REQUEST_COUNT: count });
        }
    });
}

// ---- MetaMask Bridge (executeScript approach — no content script relay needed) ----

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type !== 'METAMASK_CONNECT_REQUEST') return;

    // Remember which tab opened options so we can refocus it later
    const optionsTabId = sender.tab ? sender.tab.id : null;

    // Open google.com as active so MetaMask fully initialises and its popup can fire
    chrome.tabs.create({ url: 'https://www.google.com', active: true }, (newTab) => {
        const tabId = newTab.id;

        function onTabUpdated(updatedId, changeInfo) {
            if (updatedId !== tabId || changeInfo.status !== 'complete') return;
            chrome.tabs.onUpdated.removeListener(onTabUpdated);

            // Wait for MetaMask provider to inject
            setTimeout(() => {
                chrome.scripting.executeScript({
                    target: { tabId },
                    world: 'MAIN',
                    func: async () => {
                        if (typeof window.ethereum === 'undefined') {
                            return { error: 'no_metamask' };
                        }
                        try {
                            const accounts = await window.ethereum.request({
                                method: 'eth_requestAccounts'
                            });
                            return accounts && accounts.length > 0
                                ? { address: accounts[0] }
                                : { error: 'no_accounts' };
                        } catch (e) {
                            return { error: e.message || 'rejected' };
                        }
                    }
                }, (injectionResults) => {
                    // Refocus the options tab first
                    if (optionsTabId) {
                        chrome.tabs.update(optionsTabId, { active: true });
                    }

                    // Close the helper tab
                    chrome.tabs.remove(tabId);

                    if (chrome.runtime.lastError || !injectionResults || !injectionResults[0]) {
                        sendResponse({ error: 'script_failed' });
                        return;
                    }
                    sendResponse(injectionResults[0].result || { error: 'no_result' });
                });
            }, 1500); // Give MetaMask 1.5s to inject its provider
        }

        chrome.tabs.onUpdated.addListener(onTabUpdated);
    });

    return true; // keep message channel open for async response
});

// ---- Main handler ----

chrome.action.onClicked.addListener(async (tab) => {
    try {
        if (!tab) return;

        // Load key config (new format + backward compat)
        const storage = await chrome.storage.local.get(['API_KEYS', 'GEMINI_API_KEY']);
        let keyConfig = storage.API_KEYS || {};

        if (storage.GEMINI_API_KEY && (!keyConfig.gemini || keyConfig.gemini.length === 0)) {
            keyConfig.gemini = [storage.GEMINI_API_KEY];
        }

        // Open settings if no keys configured
        const totalKeys = MODEL_PRIORITY.reduce((sum, m) => sum + (keyConfig[m] || []).length, 0);
        if (totalKeys === 0) {
            chrome.windows.create({
                url: chrome.runtime.getURL("options.html"),
                type: "popup",
                width: 500,
                height: 600
            });
            return;
        }

        // ── PAYMENT GATE ──────────────────────────────────────────
        // Check payment first; if not paid, trigger MetaMask now.
        // User cannot proceed until payment is confirmed.
        const paid = await ensurePayment();
        if (!paid) {
            chrome.action.setBadgeText({ text: '✗$' });
            chrome.action.setBadgeBackgroundColor({ color: '#EF4444' });
            setTimeout(() => { chrome.action.setBadgeText({ text: '' }); }, 5000);
            return; // block the request
        }
        // ──────────────────────────────────────────────────────────

        // Show loading
        chrome.action.setBadgeText({ text: "..." });
        chrome.action.setBadgeBackgroundColor({ color: "#FBBF24" });

        // Capture screen
        const dataUrl = await chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 80 });
        const base64Image = dataUrl.split(",")[1];

        // Try each model in priority order
        let answerText = "L";
        for (const model of MODEL_PRIORITY) {
            const keys = keyConfig[model] || [];
            if (keys.length === 0) continue;

            console.log(`→ Trying model: ${model} (${keys.length} keys)`);
            const rawResult = await tryModelKeys(model, keys, base64Image);

            if (rawResult) {
                answerText = extractAnswer(rawResult);
                console.log(`✓ Got answer from ${model}: ${answerText}`);
                incrementApiCounter(); // counts down the 20 paid requests
                break;
            }
        }

        // Display result
        chrome.action.setBadgeText({ text: answerText });
        chrome.action.setBadgeBackgroundColor({ color: answerText === "L" ? "#EF4444" : "#10B981" });
        setTimeout(() => { chrome.action.setBadgeText({ text: "" }); }, 10000);

    } catch (e) {
        console.error("Master exception:", e);
        chrome.action.setBadgeText({ text: "L" });
        chrome.action.setBadgeBackgroundColor({ color: "#EF4444" });
        setTimeout(() => { chrome.action.setBadgeText({ text: "" }); }, 5000);
    }
});
