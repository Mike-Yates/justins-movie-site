FROM python:3.13-alpine
WORKDIR /app
RUN mkdir /data && chown 65532:65532 /data
COPY server.py workbook.py snapshot.json posters.json unseen.json ./
COPY web ./web
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER 65532:65532
EXPOSE 8095
CMD ["python", "server.py"]
