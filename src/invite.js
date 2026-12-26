import { login, handleAuthCallback, acceptInvite } from "@netlify/identity";

const form = document.querySelector("#account");
const submit = document.querySelector("#submit");
const toggle = document.querySelector("#switch");
const status = document.querySelector("#status");
const { email, password, link } = form.elements;
let token;
let inviting = false;

function showInvite(enabled) {
  inviting = enabled;
  email.disabled = document.querySelector("#address").hidden = enabled;
  link.disabled = document.querySelector("#invitation").hidden = !enabled || Boolean(token);
  link.required = !link.disabled;
  password.autocomplete = enabled ? "new-password" : "current-password";
  password.value = "";
  submit.textContent = enabled ? "Create account" : "Sign in";
  toggle.textContent = enabled ? "Back to sign in" : "I have an invitation";
  status.textContent = enabled ? "Choose a password for the email address that received the invitation." : "";
}

async function enterStudio() {
  const session = await fetch("/session", { cache: "no-store", redirect: "error" });
  if (session.status !== 204) throw new Error("Session unavailable");
  location.replace("/" + location.search);
}

toggle.onclick = () => showInvite(!inviting);
form.onsubmit = async event => {
  event.preventDefault();
  const code = token || new URLSearchParams(link.value.split("#")[1]).get("invite_token");
  if (inviting && !code) {
    status.textContent = "Paste the full invitation link from your email.";
    return;
  }
  submit.disabled = toggle.disabled = true;
  status.textContent = inviting ? "Creating account…" : "Signing in…";
  try {
    if (inviting) await acceptInvite(code, password.value);
    else await login(email.value.trim().toLowerCase(), password.value);
  } catch {
    status.textContent = inviting ? "Check that your invite is current and your password meets the requirements." : "Sign-in failed. Check your email and password or try again.";
    submit.disabled = toggle.disabled = false;
    return;
  }
  try {
    await enterStudio();
  } catch {
    token = undefined;
    showInvite(false);
    status.textContent = "Identity accepted your credentials, but the studio could not verify your session. Try signing in again.";
    submit.disabled = toggle.disabled = false;
  }
};

const fragment = new URLSearchParams(location.hash.slice(1));
try {
  const result = await handleAuthCallback();
  token = result?.type === "invite" ? result.token : fragment.get("invite_token");
  if (result?.user) await enterStudio();
  else showInvite(Boolean(token));
} catch {
  showInvite(fragment.has("invite_token"));
  status.textContent = "Unable to process this link. Check the invitation or sign in again.";
}
submit.disabled = toggle.disabled = false;
