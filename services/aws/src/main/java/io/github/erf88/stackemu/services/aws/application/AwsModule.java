package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.ContainerSpec;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.module.ProvisionReport;
import io.github.erf88.stackemu.core.module.Provisioner;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import io.github.erf88.stackemu.core.module.ServiceDescriptor;
import io.github.erf88.stackemu.core.module.ServiceModule;
import jakarta.enterprise.context.ApplicationScoped;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** AWS (S3, SQS, SNS, DynamoDB) on MiniStack. */
@ApplicationScoped
public class AwsModule implements ServiceModule {
  public static final String ID = "aws";
  public static final String PORT = "aws";
  static final String REGION = "us-east-1";
  static final String ACCESS_KEY = "test";
  static final String SECRET_KEY = "test";

  private static final ServiceDescriptor DESCRIPTOR =
      new ServiceDescriptor(
          ID,
          "AWS",
          "#ea580c",
          new ContainerSpec(
              "ministackorg/ministack:1.5.25@sha256:1754efa38cac6fbaa696d9ce0fe30cd28f74e67e4ba60167a8a96bd167dfd9b1",
              List.of(new PortSpec(PORT, 4566, 4566)),
              Map.of(
                  "SERVICES", "s3,sqs,sns,dynamodb",
                  "PERSIST_STATE", "1",
                  "S3_PERSIST", "1",
                  "STATE_DIR", "/data/state",
                  "S3_DATA_DIR", "/data/s3"),
              List.of(),
              Optional.of("/data")),
          new HealthCheck.HttpCheck(PORT, "/_ministack/health", Duration.ofSeconds(60)));

  private static final JsonNode SCHEMA = schema();

  @Override
  public ServiceDescriptor descriptor() {
    return DESCRIPTOR;
  }

  @Override
  public JsonNode configSchema() {
    return SCHEMA.deepCopy();
  }

  @Override
  public Provisioner provisioner() {
    return (connection, settings) -> new ProvisionReport(List.of(), List.of(), List.of());
  }

  @Override
  public List<ConnectionInfo> connections(ServiceConnection connection) {
    var endpoint = connection.external().get(PORT);
    return List.of(
        new ConnectionInfo(
            "aws.endpoint", "Endpoint", "http://" + endpoint.host() + ":" + endpoint.port()),
        new ConnectionInfo("aws.region", "Region", REGION),
        new ConnectionInfo("aws.access-key-id", "Access key ID", ACCESS_KEY),
        new ConnectionInfo("aws.secret-access-key", "Secret access key", SECRET_KEY));
  }

  private static JsonNode schema() {
    try (var in = AwsModule.class.getResourceAsStream("/aws.schema.json")) {
      return new ObjectMapper().readTree(in);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
