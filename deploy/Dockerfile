FROM node:22-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY . .
RUN npm ci \
    && npm ci --prefix frontend \
    && npm run setup \
    && npm run build \
    && mkdir -p /app/.local \
    && chown -R node:node /app

ENV NODE_ENV=production
ENV PORT=3000
ENV WEB_HOST=0.0.0.0
EXPOSE 3000
USER node
CMD ["npm", "start"]
