package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.dataformat.yaml.YAMLMapper;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import io.github.erf88.stackemu.core.module.ConnectionInfo;
import io.github.erf88.stackemu.core.module.Endpoint;
import io.github.erf88.stackemu.core.module.HealthCheck;
import io.github.erf88.stackemu.core.module.PortSpec;
import io.github.erf88.stackemu.core.module.ServiceConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class AwsModuleTest {
  private static final YAMLMapper YAML = new YAMLMapper();
  private final AwsModule module = new AwsModule();

  @Test
  void descriptorMatchesTheSpec() {
    var descriptor = module.descriptor();

    assertThat(descriptor.id()).isEqualTo("aws").isEqualTo(AwsModule.ID);
    assertThat(descriptor.displayName()).isEqualTo("AWS");
    assertThat(descriptor.color()).isEqualTo("#ea580c");
    var container = descriptor.container();
    assertThat(container.image())
        .isEqualTo(
            "ministackorg/ministack:1.5.25@sha256:1754efa38cac6fbaa696d9ce0fe30cd28f74e67e4ba60167a8a96bd167dfd9b1");
    assertThat(container.ports()).containsExactly(new PortSpec("aws", 4566, 4566));
    assertThat(container.env())
        .isEqualTo(
            Map.of(
                "SERVICES", "s3,sqs,sns,dynamodb",
                "PERSIST_STATE", "1",
                "S3_PERSIST", "1",
                "STATE_DIR", "/data/state",
                "S3_DATA_DIR", "/data/s3"));
    assertThat(container.dataPath()).isEqualTo(Optional.of("/data"));
    assertThat(descriptor.health())
        .isEqualTo(new HealthCheck.HttpCheck("aws", "/_ministack/health", Duration.ofSeconds(60)));
  }

  @Test
  void connectionsGiveEndpointRegionAndCredentials() {
    var connection =
        new ServiceConnection(
            "aws",
            Map.of("aws", new Endpoint("stackemu-shop-aws", 4566)),
            Map.of("aws", new Endpoint("localhost", 4567)),
            Map.of());

    assertThat(module.connections(connection))
        .extracting(ConnectionInfo::key, ConnectionInfo::value)
        .containsExactly(
            tuple("aws.endpoint", "http://localhost:4567"),
            tuple("aws.region", "us-east-1"),
            tuple("aws.access-key-id", "test"),
            tuple("aws.secret-access-key", "test"));
  }

  @Test
  void schemaAcceptsTheExampleAndRefusesMismatchedFifo() throws Exception {
    var example = YAML.readTree(Files.readString(repoRoot().resolve("examples/aws/stackemu.yaml")));

    assertThat(errors(example.at("/services/aws"))).isEmpty();
    assertThat(errors(yaml("sqs: { queues: [{ name: orders, fifo: true }] }"))).isNotEmpty();
    assertThat(errors(yaml("sqs: { queues: [{ name: orders.fifo, fifo: false }] }"))).isNotEmpty();
    assertThat(
            errors(
                yaml(
                    "dynamodb: { tables: [{ name: customers, partitionKey: { name: id, type: X } }] }")))
        .isNotEmpty();
  }

  @Test
  void schemaAcceptsFifoByNameAndRefusesBadBucketNames() throws Exception {
    assertThat(errors(yaml("sqs: { queues: [{ name: orders.fifo }] }"))).isEmpty();
    assertThat(errors(yaml("sqs: { queues: [{ name: orders, fifo: false }] }"))).isEmpty();
    assertThat(errors(yaml("s3: { buckets: [Uploads_1] }"))).isNotEmpty();
  }

  /** Maven runs tests from the module, an IDE often from the repository root. */
  private static Path repoRoot() {
    var dir = Path.of("").toAbsolutePath();
    while (!Files.isDirectory(dir.resolve("examples"))) dir = dir.getParent();
    return dir;
  }

  private List<String> errors(JsonNode settings) {
    var schema =
        JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
            .getSchema(module.configSchema());
    return schema.validate(settings).stream().map(Object::toString).toList();
  }

  private static JsonNode yaml(String text) throws Exception {
    return YAML.readTree(text);
  }
}
