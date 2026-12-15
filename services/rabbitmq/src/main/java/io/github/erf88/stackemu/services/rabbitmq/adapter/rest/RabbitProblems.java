package io.github.erf88.stackemu.services.rabbitmq.adapter.rest;

import io.github.erf88.stackemu.core.problem.ProblemTranslator;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.rabbitmq.application.ManagementException;
import io.github.erf88.stackemu.services.rabbitmq.application.ManagementUnreachable;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Optional;
import java.util.regex.Pattern;

/** Reports management API errors as problem+json. */
@ApplicationScoped
public class RabbitProblems implements ProblemTranslator {
  private static final Pattern DECLARED_NAME = Pattern.compile("for (?:queue|exchange) '([^']*)'");

  @Override
  public Optional<StackEmuProblem> translate(Throwable error) {
    return switch (error) {
      case ManagementException e -> management(e);
      case ManagementUnreachable e ->
          problem("service-unreachable", 503, "RabbitMQ did not answer in time: " + e.getMessage());
      default -> Optional.empty();
    };
  }

  private static Optional<StackEmuProblem> management(ManagementException e) {
    var reason = e.reason();
    var status = e.status();
    if (status == 404) return problem("not-found", 404, reason);
    if (status == 400 && reason.contains("inequivalent arg")) {
      return problem(
          "conflict",
          409,
          declaredName(reason) + " already exists with different settings: " + reason);
    }
    if (status == 400) return problem("invalid-request", 400, reason);
    if (status == 401 || status == 403) {
      return problem("service-error", 502, "RabbitMQ refused the request: " + reason);
    }
    return problem("service-error", 502, "RabbitMQ request failed: " + reason);
  }

  private static String declaredName(String reason) {
    var match = DECLARED_NAME.matcher(reason);
    return match.find() ? match.group(1) : "Resource";
  }

  private static Optional<StackEmuProblem> problem(String kind, int status, String detail) {
    return Optional.of(new StackEmuProblem(kind, status, detail));
  }
}
