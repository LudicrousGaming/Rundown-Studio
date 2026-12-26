import { getUser } from "@netlify/identity";

export const config = { path: ["/", "/index.html", "/session"] };

export default async function gate(request, context) {
  const headers = { "Cache-Control": "private, no-store" };
  const user = await getUser();
  if (new URL(request.url).pathname === "/session") {
    return new Response(null, { status: user ? 204 : 401, headers });
  }
  if (!user) {
    const login = new URL("/login.html", request.url);
    login.search = new URL(request.url).search;
    return new Response(null, { status: 302, headers: { ...headers, Location: login.href } });
  }
  const response = await context.next();
  response.headers.set("Cache-Control", headers["Cache-Control"]);
  return response;
}
