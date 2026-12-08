package io.github.erf88.stackemu.app.api;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.startsWith;

import io.github.erf88.stackemu.core.problem.ProblemTranslator;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import java.util.Optional;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.junit.jupiter.api.Test;

@QuarkusTest
class ProblemMapperTest {
  @Path("/test-problems")
  public static class Failing {
    @GET
    @Operation(hidden = true)
    @Path("translated")
    public String translated() {
      throw new IllegalCallerException("ignored");
    }

    @GET
    @Operation(hidden = true)
    @Path("untranslated")
    public String untranslated() {
      throw new IllegalStateException("secret internals");
    }
  }

  @ApplicationScoped
  public static class TeapotTranslator implements ProblemTranslator {
    @Override
    public Optional<StackEmuProblem> translate(Throwable error) {
      return error instanceof IllegalCallerException
          ? Optional.of(new StackEmuProblem("teapot", 418, "short and stout"))
          : Optional.empty();
    }
  }

  @Test
  void translatorAnswerBecomesProblemJson() {
    given()
        .get("/api/test-problems/translated")
        .then()
        .statusCode(418)
        .contentType(startsWith("application/problem+json"))
        .body("type", equalTo("urn:stackemu:problem:teapot"))
        .body("detail", equalTo("short and stout"));
  }

  @Test
  void untranslatedErrorsStay500() {
    given()
        .get("/api/test-problems/untranslated")
        .then()
        .statusCode(500)
        .contentType(startsWith("application/problem+json"))
        .body("type", equalTo("urn:stackemu:problem:failed"));
  }
}
