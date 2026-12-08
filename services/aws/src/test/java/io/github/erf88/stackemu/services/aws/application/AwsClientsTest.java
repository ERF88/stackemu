package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.regions.Region;

class AwsClientsTest {
  @Test
  void everyClientTargetsTheEndpointInUsEast1() {
    var endpoint = URI.create("http://localhost:4566");

    try (var clients = AwsClients.connect(endpoint)) {
      for (var configuration :
          List.of(
              clients.s3().serviceClientConfiguration(),
              clients.sqs().serviceClientConfiguration(),
              clients.sns().serviceClientConfiguration(),
              clients.dynamo().serviceClientConfiguration())) {
        assertThat(configuration.endpointOverride()).isEqualTo(Optional.of(endpoint));
        assertThat(configuration.region()).isEqualTo(Region.US_EAST_1);
      }
    }
  }
}
