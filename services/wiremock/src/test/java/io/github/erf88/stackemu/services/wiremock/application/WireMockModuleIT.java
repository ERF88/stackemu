package io.github.erf88.stackemu.services.wiremock.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.erf88.stackemu.services.wiremock.TestWireMock;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class WireMockModuleIT {
  private static final ObjectMapper JSON = new ObjectMapper();

  @Test
  void mocksCreatedPersistentlySurviveANewContainerOnTheSameVolume() throws Exception {
    var volume = "stackemu-wiremock-it-" + UUID.randomUUID();
    var docker = org.testcontainers.DockerClientFactory.instance().client();
    try {
      try (var first = withVolume(volume)) {
        first.start();
        try (var api = AdminClient.connect(TestWireMock.http(first))) {
          api.post(
              "mappings",
              JSON.readTree(
                  """
                  { "persistent": true,
                    "request": { "method": "GET", "urlPath": "/kept" },
                    "response": { "status": 202, "body": "kept" } }
                  """));
        }
        docker.stopContainerCmd(first.getContainerId()).withTimeout(30).exec();
      }

      try (var second = withVolume(volume)) {
        second.start();
        var endpoint = TestWireMock.http(second);
        var answer =
            HttpClient.newHttpClient()
                .send(
                    HttpRequest.newBuilder(
                            URI.create(
                                "http://" + endpoint.host() + ":" + endpoint.port() + "/kept"))
                        .build(),
                    HttpResponse.BodyHandlers.ofString());
        assertThat(answer.statusCode()).isEqualTo(202);
        assertThat(answer.body()).isEqualTo("kept");
      }
    } finally {
      docker.removeVolumeCmd(volume).exec();
    }
  }

  private static GenericContainer<?> withVolume(String volume) {
    return TestWireMock.container()
        .withCreateContainerCmdModifier(
            cmd ->
                cmd.withHostConfig(
                    cmd.getHostConfig()
                        .withBinds(
                            new com.github.dockerjava.api.model.Bind(
                                volume,
                                new com.github.dockerjava.api.model.Volume("/home/wiremock")))));
  }
}
