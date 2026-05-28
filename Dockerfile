FROM node:20-alpine AS frontend-builder

ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM ubuntu:22.04 AS backend-builder

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update -qq && apt-get install -y -qq \
    python3 python3-venv python3-pip python-is-python3 \
    g++ golang-go rustc ruby php-cli default-jdk \
    curl ca-certificates \
    git build-essential flex bison \
    protobuf-compiler libprotobuf-dev \
    libprotobuf-c-dev protobuf-c-compiler \
    libnl-3-dev libnl-route-3-dev \
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && \
    apt-get install -y -qq nodejs

RUN curl -fsSL https://deno.land/install.sh | sh && \
    ln -sf /root/.deno/bin/deno /usr/local/bin/deno

RUN apt-get install -y -qq nsjail 2>/dev/null || ( \
    git clone --depth 1 https://github.com/google/nsjail /tmp/nsjail && \
    cd /tmp/nsjail && make -j$(nproc) && \
    cp nsjail /usr/local/bin/ && \
    rm -rf /tmp/nsjail )

RUN pip3 install black sqlparse && \
    npm install -g prettier

WORKDIR /app
COPY backend/ /app/backend/

RUN rm -rf /app/backend/.venv && \
    python3 -m venv /app/venv && \
    /app/venv/bin/pip install -q -r /app/backend/requirements.txt && \
    ln -sf /app/venv /app/backend/.venv

FROM backend-builder

ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

COPY --from=frontend-builder /app/.next/standalone/ /app/frontend/
COPY --from=frontend-builder /app/.next/static/ /app/frontend/.next/static/
COPY --from=frontend-builder /app/public/ /app/frontend/public/

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3000 8000

WORKDIR /app
CMD ["/entrypoint.sh"]
