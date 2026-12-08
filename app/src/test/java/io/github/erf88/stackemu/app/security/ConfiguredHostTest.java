package io.github.erf88.stackemu.app.security;

import static io.restassured.RestAssured.given;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.TestProfile;
import java.util.Map;
import org.junit.jupiter.api.Test;

@QuarkusTest
@TestProfile(ConfiguredHostTest.CustomHost.class)
class ConfiguredHostTest {
  public static class CustomHost implements QuarkusTestProfile {
    @Override
    public Map<String, String> getConfigOverrides() {
      return Map.of("stackemu.allowed-hosts", "stackemu.test");
    }
  }

  @Test
  void configuredHostIsAllowed() {
    given().header("Host", "stackemu.test:7070").get("/api/v1/platform").then().statusCode(200);
    given().header("Host", "localhost:7070").get("/api/v1/platform").then().statusCode(403);
  }
}
