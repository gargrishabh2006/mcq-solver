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

// ---- Main handler ----

chrome.action.onClicked.addListener(async (tab) => {
    try {
        if (!tab) return;

        // Load key config (new format + backward compat)
        const storage = await chrome.storage.local.get(['API_KEYS', 'GEMINI_API_KEY']);
        let keyConfig = storage.API_KEYS || {};

        // Backward compatibility: old single-key users
        if (storage.GEMINI_API_KEY && (!keyConfig.gemini || keyConfig.gemini.length === 0)) {
            keyConfig.gemini = [storage.GEMINI_API_KEY];
        }

        // Check if any keys exist at all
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

        // Show loading
        chrome.action.setBadgeText({ text: "..." });
        chrome.action.setBadgeBackgroundColor({ color: "#FBBF24" });

        // Capture screen
        console.log("Capturing screen...");
        const dataUrl = await chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 80 });
        const base64Image = dataUrl.split(",")[1];
        console.log("Screen captured.");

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
                break;
            }
        }

        if (answerText === "L") {
            console.log("✗ All models and keys exhausted. Showing L.");
        }

        // Display result on badge (secondary indicator)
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
