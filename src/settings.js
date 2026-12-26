import { getUser, updateUser, logout } from "@netlify/identity";

const profile = document.getElementById("profileForm");
const password = document.getElementById("passwordForm");
const status = document.getElementById("accountStatus");
const signOut = document.getElementById("signOut");
const buttons = [profile.querySelector("button"), password.querySelector("button"), signOut];

function busy(value) {
  for (const button of buttons) button.disabled = value;
}

async function change(action, success) {
  busy(true);
  status.textContent = "Saving…";
  try {
    await action();
    status.textContent = success;
  } catch {
    status.textContent = "Could not complete this request. Check your connection and try again.";
  } finally {
    busy(false);
  }
}

profile.onsubmit = event => {
  event.preventDefault();
  const name = profile.elements.displayName.value.trim();
  if (!name) {
    status.textContent = "Enter a display name.";
    return;
  }
  change(() => updateUser({ data: { full_name: name } }), "Display name saved.");
};

password.onsubmit = event => {
  event.preventDefault();
  const value = password.elements.password.value;
  if (value !== password.elements.confirmation.value) {
    status.textContent = "Passwords do not match.";
    return;
  }
  change(async () => {
    await updateUser({ password: value });
    password.reset();
  }, "Password changed.");
};

signOut.onclick = () => change(async () => {
  await logout();
  location.replace("/login.html");
}, "Signed out.");

document.getElementById("returnStudio").addEventListener("click", () => {
  password.reset();
  status.textContent = "";
});

if (!new URLSearchParams(location.search).has("prompter")) {
  try {
    const user = await getUser();
    if (!user) throw new Error("Missing session");
    document.getElementById("accountEmail").textContent = user.email;
    profile.elements.displayName.value = user.userMetadata?.full_name || user.name || "";
    busy(false);
  } catch {
    document.getElementById("accountEmail").textContent = "Account unavailable. Reload to reconnect.";
  }
}
