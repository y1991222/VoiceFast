// background.js

chrome.action.onClicked.addListener((tab) => {
  if (!tab?.id) return;
  openExtensionPopup(tab.id).catch(() => {
    chrome.windows.create({
      url: chrome.runtime.getURL('popup.html'),
      type: 'popup',
      width: 320,
      height: 520
    });
  });
});

async function openExtensionPopup(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: 'toggle_extension_popup' });
  } catch (error) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });
    await chrome.tabs.sendMessage(tabId, { action: 'toggle_extension_popup' });
  }
}

// Listen for the keyboard shortcut.
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-voice") {
    // Send the command to the active tab.
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { action: "toggle_recognition" });
      }
    });
  }
});