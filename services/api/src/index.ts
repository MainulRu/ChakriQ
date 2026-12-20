export interface Env {
  APP_ENV: string;
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        success: true,
        service: "chakriq-api",
        environment: env.APP_ENV || "development",
        status: "foundation",
      });
    }

    return json({ success: false, error: "NOT_FOUND" }, 404);
  },
};
