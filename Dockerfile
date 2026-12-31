FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src src
COPY web web
COPY tsconfig.json ./
RUN npm run build && npm prune --omit=dev
# The service needs Node and production packages only.
FROM node:24-alpine AS runtime
RUN apk upgrade --no-cache && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* && \
    rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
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
