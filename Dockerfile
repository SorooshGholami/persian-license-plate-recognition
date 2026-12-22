FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    LPR_WEB_HOST=0.0.0.0 \
    LPR_WEB_PORT=5000

WORKDIR /app

RUN pip install --no-cache-dir "Flask>=3.0"

COPY lpr ./lpr
COPY scripts ./scripts
COPY assets ./assets
COPY docs/images ./docs/images
COPY configs ./configs

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/api/health', timeout=3)" || exit 1

CMD ["python", "scripts/run_web.py", "--demo", "--host", "0.0.0.0", "--port", "5000"]
