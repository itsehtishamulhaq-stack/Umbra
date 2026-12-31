import { defineConfig } from "vite";
const proxy = {
  "/service": {
    target: process.env.API_TARGET || "http://127.0.0.1:3000",
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/service/, ""),
  },
};
export default defineConfig({
  server: { proxy, strictPort: true, port: 5173 },
  preview: { proxy, strictPort: true, port: 5173 },
});
