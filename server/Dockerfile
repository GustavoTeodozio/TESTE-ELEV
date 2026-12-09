# API da ELEV (Fastify + SQLite). Banco e documentos ficam em /data: monte um volume ali.

# Etapa 1: instala as dependências. O better-sqlite3 é compilado aqui quando
# não há binário pronto para esta versão do Node, por isso o python3/make/g++.
FROM node:24-slim AS deps
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

# Etapa 2: imagem final, sem compiladores.
FROM node:24-slim
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3333 DB_PATH=/data/elev.sqlite STORAGE_DIR=/data/privado
RUN mkdir -p /data
EXPOSE 3333
CMD ["npm", "start"]
