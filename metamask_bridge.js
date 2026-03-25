// metamask_bridge.js — Content script injected into all https pages
// Listens for connect request from the extension, triggers MetaMask, returns address

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type !== 'METAMASK_CONNECT') return;

    if (typeof window.ethereum === 'undefined') {
        sendResponse({ error: 'no_metamask' });
        return true;
    }

    window.ethereum.request({ method: 'eth_requestAccounts' })
        .then(accounts => {
            if (accounts && accounts.length > 0) {
                sendResponse({ address: accounts[0] });
            } else {
                sendResponse({ error: 'no_accounts' });
            }
        })
        .catch(err => {
            sendResponse({ error: err.message || 'rejected' });
        });

    return true; // keep channel open for async response
});
