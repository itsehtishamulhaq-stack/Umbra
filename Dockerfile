FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src src
COPY web web
COPY tsconfig.json ./
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/public public
COPY --from=build /app/dist dist
COPY src/*.js src/
COPY web/serve.cjs web/serve.cjs
COPY data data
COPY package.json ./
USER node
EXPOSE 3000 5173
CMD ["node","dist/main.js"]
