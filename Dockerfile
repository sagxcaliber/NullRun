FROM ubuntu:22.04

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

EXPOSE 8000

CMD ["/app/backend/.venv/bin/uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--app-dir", "/app/backend"]
