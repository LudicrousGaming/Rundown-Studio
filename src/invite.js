import { acceptInvite } from "@netlify/identity";

const form = document.querySelector("form");
const button = form.querySelector("button");
const message = form.querySelector("[role=alert]");
let token = new URLSearchParams(location.hash.slice(1)).get("invite_token");

function setup() {
  form.querySelector("h1").textContent = "Create your Rundown Studio account";
  form.querySelector("label").remove();
  form.elements.email.remove();
  document.querySelector("#invited").remove();
  const password = form.elements.password;
  password.autocomplete = "new-password";
  button.textContent = "Create account";
  message.textContent = "";
  const link = document.createElement("input");
  if (!token) {
    link.type = "password";
    link.required = true;
    link.placeholder = "Paste your invitation link";
    link.setAttribute("aria-label", "Invitation link");
    password.before(link);
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const code = token || new URLSearchParams(link.value.split("#")[1]).get("invite_token");
    if (!code) {
      message.textContent = "Copy the full invitation link from your email.";
      return;
    }
    button.disabled = true;
    try {
      await acceptInvite(code, password.value);
      location.replace(location.pathname + location.search);
    } catch {
      message.textContent = "Could not create account. Check the invitation or request a fresh one.";
      button.disabled = false;
    }
  });
}

document.querySelector("#invited").onclick = setup;
if (token) setup();
