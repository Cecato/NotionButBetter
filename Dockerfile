FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
ENV NODE_ENV=production ATLAS_DATA=/var/lib/atlas
WORKDIR /app
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY server ./server
COPY scripts/restore.mjs scripts/user.mjs ./scripts/
RUN mkdir -p /var/lib/atlas && chown node:node /var/lib/atlas
USER node
CMD ["node","server/main.mjs"]
