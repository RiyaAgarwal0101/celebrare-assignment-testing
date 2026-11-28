export default {
  async fetch(request, env, ctx) {
  return new Response(
    JSON.stringify({
      ok: true,
      service: "Celebrare Bank Email Worker",
      message: "Cloudflare Worker is running"
    }),
    {
      headers: { "Content-Type": "application/json" }
    }
  );
},
  async email(message, env, ctx) {
    const raw = await new Response(message.raw).arrayBuffer();
    const signatureKey = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.CLOUDFLARE_SHARED_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = await crypto.subtle.sign("HMAC", signatureKey, raw);
    const hex = [...new Uint8Array(signature)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const response = await fetch(env.CLRE_WEBHOOK_URL, {
      method: "POST",
      headers: {
        "content-type": "application/octet-stream",
        "x-clre-signature": hex,
        "x-clre-envelope-from": message.from,
        "x-clre-envelope-to": message.to,
      },
      body: raw,
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error(
        "ClRe webhook rejected bank email",
        response.status,
        detail.slice(0, 500),
      );
      message.setReject("Payment email could not be verified by ClRe");
      return;
    }
  },
};
