# SoundRoute Pro

SoundRoute Pro is a Chrome extension that routes site audio to a selected output device.

It applies per-site output routing by patching media playback paths in the page so new and existing sound sources are redirected to your chosen device.

## Chrome Web Store

Install from the Chrome Web Store:

https://chromewebstore.google.com/detail/soundroute-pro/kmeibbjelnimoanpdncijflphfbebkkg

## What it supports

- Works on major streaming sites such as Netflix, Spotify, YouTube, Prime Video, and HBO.
- Stores device preference per site origin.
- Reapplies routing when media elements are created later in the page lifecycle.

## Known limitations

- TikTok is not supported because it does not allow the required access pattern for audio device routing in this extension flow.
- On Spotify, a page reload is sometimes required before device changes take effect.
- Screen reader output and Speech Synthesis API output are not routed by this extension.

## How it works internally

The extension patches and monitors multiple playback paths so routing can be applied broadly across real-world web apps:

- Scans and targets `audio` and `video` elements in the main DOM.
- Scans `audio` and `video` elements inside shadow DOM trees.
- Watches dynamic DOM changes with `MutationObserver` and applies sink updates to newly added media.
- Patches `window.Audio` so programmatically created audio elements receive sink updates.
- Patches `HTMLMediaElement.prototype.play` to apply sink selection before playback.
- Patches `window.AudioContext` and related source/destination creation methods to route Web Audio based playback when supported.
- Dispatches and listens for a custom `apply-audio-sink` event to propagate device changes.

## Installation (unpacked)

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this project folder.

## Usage

1. Open a supported site tab.
2. Open the extension popup.
3. Click **Scan Devices**.
4. Select the desired output device.
5. Click **Apply**.

If the site does not switch immediately, reload the tab and apply again.

## Permissions summary

- `tabs`, `scripting`: inject and apply routing logic to the active site.
- `storage`: persist per-site output device preference.
- `contentSettings`: allow microphone setting flow needed to enumerate device labels.
- `https://*/*` host permission: run on secure sites.

## Notes for contributors

- Routing behavior is implemented mainly in `background.js` with page-side script injection.
- Popup flow for scanning and applying devices is in `popup.js`.
- Device matching is label-based per site origin.
