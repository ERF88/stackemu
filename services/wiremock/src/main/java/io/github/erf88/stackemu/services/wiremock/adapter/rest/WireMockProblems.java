package io.github.erf88.stackemu.services.wiremock.adapter.rest;

import io.github.erf88.stackemu.core.problem.ProblemTranslator;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.wiremock.application.AdminException;
import io.github.erf88.stackemu.services.wiremock.application.AdminUnreachable;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Optional;

/** Reports admin API errors as problem+json. */
@ApplicationScoped
public class WireMockProblems implements ProblemTranslator {
  @Override
  public Optional<StackEmuProblem> translate(Throwable error) {
    return switch (error) {
      case AdminException e -> admin(e);
      case AdminUnreachable e ->
          problem("service-unreachable", 503, "WireMock did not answer in time: " + e.getMessage());
      default -> Optional.empty();
    };
  }

  private static Optional<StackEmuProblem> admin(AdminException e) {
    var status = e.status();
    if (status == 404) return problem("not-found", 404, "Not found in WireMock: " + e.reason());
    if (status == 422) return problem("invalid-request", 400, invalidMapping(e));
    if (status / 100 == 4) return problem("invalid-request", 400, e.reason());
    return problem("service-error", 502, "WireMock request failed: " + e.reason());
  }

  /** {@code <title> at <pointer>: <detail>} from the first error. */
  private static String invalidMapping(AdminException e) {
    var first = e.body() == null ? null : e.body().path("errors").path(0);
    if (first == null || !first.has("title")) return e.reason();
    var pointer = first.path("source").path("pointer").asText("");
    var at = pointer.isEmpty() ? "" : " at " + pointer;
    return first.path("title").asText() + at + ": " + first.path("detail").asText(e.reason());
  }

  private static Optional<StackEmuProblem> problem(String kind, int status, String detail) {
    return Optional.of(new StackEmuProblem(kind, status, detail));
  }
}
