# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8109
COPY --from=deps /app/node_modules ./node_modules
COPY src/server.js ./server.js
LABEL org.bstu.course="RSIOT" \
      org.bstu.variant="29" \
      org.bstu.slug="230238-v29"
USER 65532:65532
EXPOSE 8109
CMD ["node", "server.js"]
