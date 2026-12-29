self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/payments/success")) return;

  event.respondWith(
    (async () => {
      let orderId = "";
      const pathMatch = url.pathname.match(/^\/payments\/success\/([^/]+)/);
      if (pathMatch && pathMatch[1]) {
        orderId = decodeURIComponent(pathMatch[1]);
      }

      try {
        const backendResponse =
          request.method === "GET"
            ? await fetch(request.url, {
                method: "GET",
                credentials: "include",
                redirect: "follow",
              })
            : await fetch(request);

        const contentType = backendResponse.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = await backendResponse.json().catch(() => null);
          if (data && data.order_id !== undefined && data.order_id !== null) {
            orderId = String(data.order_id);
          }
        }
      } catch {
        // Proceed to orders page even if network hiccups after payment callback
      }

      const targetPath = orderId
        ? `/orders?payment_status=success&order_id=${encodeURIComponent(orderId)}`
        : "/orders?payment_status=success";

      const safeHref = targetPath
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="0;url=${safeHref}" />
  <title>جاري التحويل إلى طلباتي...</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      background: #123340;
      color: #ffffff;
      font-family: "Tajawal", system-ui, -apple-system, sans-serif;
      text-align: center;
      padding: 16px;
    }
    a {
      color: #ffffff;
      background: #670E0D;
      padding: 10px 24px;
      border-radius: 9999px;
      text-decoration: none;
      font-weight: 700;
      margin-top: 8px;
    }
  </style>
  <script>window.location.replace(${JSON.stringify(targetPath)});</script>
</head>
<body>
  <p>تم إكمال الدفع بنجاح، جاري التحويل إلى طلباتي...</p>
  <a href="${safeHref}">الانتقال لطلباتي</a>
</body>
</html>`;

      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    })(),
  );
});

