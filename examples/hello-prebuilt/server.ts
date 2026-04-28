const port = Number.parseInt(process.env.PORT || "8080", 10);

Bun.serve({
  port,
  fetch() {
    return new Response(
      "Hello from compute-deploy smoke test (pre-built mode)\n",
    );
  },
});

console.log(`Listening on :${port}`);
