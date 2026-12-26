import { getUser, login, verifyRequestOrigin } from "@netlify/identity";

export const config = { path: ["/", "/index.html"] };

function signIn(error = "") {
  return new Response(`<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · Rundown Studio</title>
<style>
body { margin:0; min-height:100dvh; display:grid; place-items:center; background:#101722; color:#eef4ff; font:16px system-ui }
form { width:min(340px,85vw); display:grid; gap:12px }
h1 { font-size:26px }
input,button { padding:12px; border:1px solid #526277; border-radius:6px; font:inherit }
input { background:#1e2939; color:white }
button { background:#7dcaff; color:#101722; font-weight:600; cursor:pointer }
p { color:#ffb9ac }
</style>
<form method="post">
<h1>Rundown Studio</h1>
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="username" required>
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" required>
<button>Sign in</button>
<script type="module" src="/invite.js"></script>
<button type="button" id="invited">I have an invitation</button>
<p role="alert">${error}</p>
</form></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" }
  });
}

export default async function gate(request, context) {
  if (request.method === "POST") {
    verifyRequestOrigin(request);
    const fields = await request.formData();
    try {
      await login(fields.get("email"), fields.get("password"));
    } catch {
      return signIn("Sign-in failed. Check your email and password or try again later.");
    }
    const url = new URL(request.url);
    return new Response(null, { status: 303, headers: { Location: "/" + url.search } });
  }
  if (!await getUser()) return signIn();
  const response = await context.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
