// Workday Autofill — content script
// Runs on myworkdayjobs.com / workday.com application pages.
// Scans the DOM for form fields, matches them to the saved profile
// by label text (Workday exposes labels via aria-label, aria-labelledby,
// nearby <label> elements, and data-automation-id), and fills them.

const FIELD_RULES = [
  { field: "firstName", keywords: ["first name", "given name", "legal first name"] },
  { field: "lastName", keywords: ["last name", "family name", "surname", "legal last name"] },
  { field: "email", keywords: ["email address", "email"] },
  { field: "phone", keywords: ["phone number", "mobile phone", "phone"] },
  { field: "address1", keywords: ["address line 1", "street address", "address"] },
  { field: "address2", keywords: ["address line 2", "apartment", "suite"] },
  { field: "city", keywords: ["city"] },
  { field: "state", keywords: ["state", "province", "region"] },
  { field: "zip", keywords: ["postal code", "zip code", "zip"] },
  { field: "country", keywords: ["country"] },
  { field: "linkedin", keywords: ["linkedin"] },
  { field: "website", keywords: ["website", "portfolio", "personal site"] },
  { field: "school", keywords: ["school or university", "school", "university", "institution"] },
  { field: "degree", keywords: ["degree"] },
  { field: "fieldOfStudy", keywords: ["field of study", "major"] },
  { field: "gradYear", keywords: ["graduation year", "year of graduation"] },
  { field: "company", keywords: ["employer", "company name", "company"] },
  { field: "jobTitle", keywords: ["job title", "title"] },
];

function normalize(text) {
  return (text || "").toLowerCase().replace(/\s+/g, " ").replace(/[*:]/g, "").trim();
}

// Try several strategies to figure out what a form control represents.
function getLabelText(el) {
  const parts = [];

  if (el.getAttribute("aria-label")) parts.push(el.getAttribute("aria-label"));

  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    labelledBy.split(" ").forEach((id) => {
      const labelEl = document.getElementById(id);
      if (labelEl) parts.push(labelEl.textContent);
    });
  }

  if (el.id) {
    const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (forLabel) parts.push(forLabel.textContent);
  }

  const closestLabel = el.closest("label");
  if (closestLabel) parts.push(closestLabel.textContent);

  // Workday commonly wraps a field in a container with a preceding label element.
  const container = el.closest('[data-automation-id]');
  if (container) {
    const legend = container.querySelector("label, legend, [data-automation-id$='label']");
    if (legend && legend !== el) parts.push(legend.textContent);
  }

  const automationId = el.getAttribute("data-automation-id");
  if (automationId) parts.push(automationId.replace(/([a-z])([A-Z])/g, "$1 $2"));

  if (el.placeholder) parts.push(el.placeholder);

  return normalize(parts.join(" "));
}

function matchField(labelText) {
  if (!labelText) return null;
  for (const rule of FIELD_RULES) {
    for (const kw of rule.keywords) {
      if (labelText.includes(kw)) return rule.field;
    }
  }
  return null;
}

// Fire the events a React-driven form (which is what Workday uses) needs
// to see in order to register the new value in its internal state.
function setNativeValue(el, value) {
  const proto = Object.getPrototypeOf(el);
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor && descriptor.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function fillTextInput(el, value) {
  el.focus();
  setNativeValue(el, value);
  el.blur();
}

function fillNativeSelect(el, value) {
  const options = Array.from(el.options);
  const match = options.find(
    (o) => normalize(o.textContent) === normalize(value) || normalize(o.textContent).includes(normalize(value))
  );
  if (!match) return false;
  el.value = match.value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

// Best-effort handling for Workday's custom combobox/typeahead widgets:
// focus the input, type the value, wait for the option list to render,
// then click the closest matching option.
async function fillCombobox(el, value) {
  el.focus();
  setNativeValue(el, value);
  await new Promise((r) => setTimeout(r, 400));

  const listboxId = el.getAttribute("aria-controls") || el.getAttribute("aria-owns");
  let options = [];
  if (listboxId) {
    const listbox = document.getElementById(listboxId);
    if (listbox) options = Array.from(listbox.querySelectorAll('[role="option"]'));
  }
  if (options.length === 0) {
    options = Array.from(document.querySelectorAll('[role="option"]'))
      .filter((o) => o.offsetParent !== null);
  }

  if (options.length > 0) {
    options[0].click();
    return true;
  }
  return false;
}

async function fillField(el, value) {
  if (!value) return false;
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute("role");

  if (tag === "select") {
    return fillNativeSelect(el, value);
  }
  if (role === "combobox" || el.getAttribute("aria-autocomplete")) {
    return fillCombobox(el, value);
  }
  if (tag === "input" || tag === "textarea") {
    fillTextInput(el, value);
    return true;
  }
  return false;
}

async function fillWorkdayForm(profile) {
  const controls = Array.from(
    document.querySelectorAll("input, textarea, select, [role='combobox']")
  ).filter((el) => {
    if (el.disabled || el.readOnly) return false;
    if (el.type === "hidden" || el.type === "submit" || el.type === "button" || el.type === "checkbox" || el.type === "radio" || el.type === "file") return false;
    return el.offsetParent !== null; // visible only
  });

  let filledCount = 0;

  for (const el of controls) {
    const labelText = getLabelText(el);
    const field = matchField(labelText);
    if (!field) continue;
    const value = profile[field];
    if (!value) continue;

    // Don't overwrite a field that's already filled with something.
    const currentValue = "value" in el ? el.value : el.textContent;
    if (currentValue && currentValue.trim().length > 0) continue;

    const ok = await fillField(el, value);
    if (ok) filledCount += 1;
  }

  return filledCount;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "fillWorkdayForm") {
    fillWorkdayForm(message.profile || {}).then((filledCount) => {
      sendResponse({ filledCount });
    });
    return true; // keep the message channel open for the async response
  }
});
