# Frontend da ELEV: gera o site (Vite) e serve com Nginx na porta 80; /api é repassado para a API.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# A imagem do Nginx troca ${API_UPSTREAM} no template ao iniciar.
# Padrão: serviço "elev" do projeto "elevaition" no Easypanel (host interno projeto_servico).
ENV API_UPSTREAM=http://elevaition_elev:3333 \
    NGINX_ENVSUBST_FILTER=^API_UPSTREAM$
RUN rm /etc/nginx/conf.d/default.conf
COPY deploy/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
