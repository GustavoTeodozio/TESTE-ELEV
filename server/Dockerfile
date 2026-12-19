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
# UV_THREADPOOL_SIZE: quantas senhas o servidor confere ao mesmo tempo no login (o padrão do Node é 4).
# Cada conferência usa ~16 MB por alguns milissegundos: 8 em paralelo cabem folgado e aproveitam servidores com mais núcleos.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3333 DB_PATH=/data/elev.sqlite STORAGE_DIR=/data/privado UV_THREADPOOL_SIZE=8
RUN mkdir -p /data
EXPOSE 3333
CMD ["npm", "start"]
