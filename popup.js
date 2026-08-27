const FIELDS = [
  "firstName", "lastName", "email", "phone",
  "address1", "address2", "city", "state", "zip", "country",
  "linkedin", "website",
  "school", "degree", "fieldOfStudy", "gradYear",
  "company", "jobTitle"
];

const statusEl = document.getElementById("status");

function showStatus(msg, isError) {
  statusEl.textContent = msg;
  statusEl.style.color = isError ? "#c0392b" : "#0a8a3f";
  setTimeout(() => { statusEl.textContent = ""; }, 2500);
}

function loadProfile() {
  chrome.storage.local.get("profile", (data) => {
    const profile = data.profile || {};
    FIELDS.forEach((key) => {
      const el = document.getElementById(key);
      if (el && profile[key]) el.value = profile[key];
    });
  });
}

function saveProfile() {
  const profile = {};
  FIELDS.forEach((key) => {
    const el = document.getElementById(key);
    profile[key] = el ? el.value.trim() : "";
  });
  chrome.storage.local.set({ profile }, () => {
    showStatus("Profile saved.");
  });
}

function fillCurrentPage() {
  chrome.storage.local.get("profile", (data) => {
    const profile = data.profile || {};
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab) return;
      chrome.tabs.sendMessage(
        tab.id,
        { action: "fillWorkdayForm", profile },
        (response) => {
          if (chrome.runtime.lastError) {
            showStatus("Open a Workday application page first.", true);
            return;
          }
          if (response && typeof response.filledCount === "number") {
            showStatus(`Filled ${response.filledCount} field(s).`);
          } else {
            showStatus("Done.");
          }
        }
      );
    });
  });
}

document.getElementById("saveBtn").addEventListener("click", saveProfile);
document.getElementById("fillBtn").addEventListener("click", fillCurrentPage);
document.addEventListener("DOMContentLoaded", loadProfile);
