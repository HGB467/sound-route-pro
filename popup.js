const grantBtn = document.getElementById("grant-btn");
const scanBtn = document.getElementById("scan-btn");
const applyBtn = document.getElementById("apply-btn");
const permissionView = document.getElementById("permission-view");
const mainView = document.getElementById("main-view");
const deviceSelect = document.getElementById("deviceSelect");
const statusEl = document.getElementById("status");

let cachedDevices = [];

function updateStatus(text, color = "#222") {
  statusEl.textContent = text;
  statusEl.style.color = color;
}

async function scanDevices() {
  updateStatus("Scanning...");
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await chrome.contentSettings.microphone.set({
      primaryPattern: `${new URL(tab.url).origin}/*`,
      scope: tab.incognito ? "incognito_session_only" : "regular",
      setting: "allow",
    });
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          return devices
            .filter((d) => d.kind === "audiooutput")
            .map((d) => ({
              id: d.deviceId,
              label: d.label || "Unnamed Device",
            }));
        } catch {
          return [];
        }
      },
    });

    const devices = result[0].result;
    if (!devices.length) throw new Error("No devices found");

    const stored = await chrome.storage.local.get("cachedDevicesByTab");
    const cachedDevicesByTab = stored.cachedDevicesByTab || {};
    cachedDevicesByTab[tab.id] = devices;

    cachedDevices = devices;
    await chrome.storage.local.set({
      cachedDevicesByTab,
      micGranted: true,
    });

    if (mainView.classList.contains("hidden")) {
      permissionView.classList.add("hidden");
      permissionView.classList.remove("show");
      mainView.classList.remove("hidden");
      mainView.classList.add("show");
    }

    populateDropdown(devices);
    updateStatus(`Found ${devices.length} device(s)`, "green");
  } catch {
    updateStatus("Unable to access devices", "red");
  }
}

async function populateDropdown(devices) {
  deviceSelect.innerHTML = "";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = new URL(tab.url);
  const origin = url.origin;
  const { sitePreferences } = await chrome.storage.local.get("sitePreferences");
  const savedLabel = sitePreferences?.[origin]?.label;
  for (const d of devices) {
    const o = document.createElement("option");
    o.value = d.id;
    o.textContent = d.label;
    if (savedLabel && savedLabel === d.label) o.selected = true;
    deviceSelect.appendChild(o);
  }
}

async function applyDevice() {
  const id = deviceSelect.value;
  if (!id) return updateStatus("No device selected", "red");
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const url = new URL(tab.url);
    const origin = url.origin;

    const { sitePreferences = {} } = await chrome.storage.local.get(
      "sitePreferences"
    );
    const label = deviceSelect.selectedOptions[0]?.textContent || "";
    sitePreferences[origin] = { label };
    await chrome.storage.local.set({ sitePreferences });

    await chrome.tabs.sendMessage(tab.id, {
      action: "applySink",
      label: label,
    });

    updateStatus("Applied", "green");
  } catch {
    updateStatus("Failed", "red");
  }
}

async function loadMainView() {
  permissionView.classList.add("hidden");
  mainView.classList.remove("hidden");
  const stored = await chrome.storage.local.get("cachedDevices");
  if (stored.cachedDevices?.length) {
    cachedDevices = stored.cachedDevices;
    populateDropdown(cachedDevices);
    updateStatus("Loaded saved devices");
  } else {
    updateStatus("Click Scan to load devices");
  }
}

scanDevices()
scanBtn.onclick = scanDevices;
applyBtn.onclick = applyDevice;
