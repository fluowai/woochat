FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
    libpq-dev \
    build-essential \
  && rm -rf /var/lib/apt/lists/*

RUN git clone --depth 1 https://github.com/caiopizzol/cnpj-data-pipeline.git /app

RUN pip install --no-cache-dir -U pip && \
    if [ -f requirements.txt ]; then pip install --no-cache-dir -r requirements.txt; fi && \
    if [ -f pyproject.toml ]; then pip install --no-cache-dir .; fi

VOLUME ["/data"]

ENTRYPOINT ["sh", "-c", "python -m cnpj_pipeline --help || ls -la /app"]
