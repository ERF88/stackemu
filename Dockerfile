# The StackEmu control plane: console and orchestrator. Build the app first: ./mvnw -B package
FROM eclipse-temurin:25-jre

LABEL org.opencontainers.image.title="StackEmu" \
      org.opencontainers.image.description="Local AWS, Kafka, RabbitMQ and WireMock behind one console" \
      org.opencontainers.image.source="https://github.com/ERF88/stackemu" \
      org.opencontainers.image.licenses="Apache-2.0"

WORKDIR /opt/stackemu
COPY app/target/quarkus-app/ ./

ENV STACKEMU_PROJECT_DIR=/project
EXPOSE 7070
ENTRYPOINT ["java", "-jar", "quarkus-run.jar"]
