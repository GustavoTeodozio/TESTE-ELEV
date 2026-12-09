# API da ELEV (Fastify + SQLite). Banco e documentos ficam em /data: monte um volume ali.
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3333 DB_PATH=/data/elev.sqlite STORAGE_DIR=/data/privado
RUN mkdir -p /data
EXPOSE 3333
CMD ["npm", "start"]
