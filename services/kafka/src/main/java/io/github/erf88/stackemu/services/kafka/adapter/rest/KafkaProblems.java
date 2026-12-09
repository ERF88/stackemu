package io.github.erf88.stackemu.services.kafka.adapter.rest;

import io.github.erf88.stackemu.core.problem.ProblemTranslator;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Optional;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutionException;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.errors.GroupIdNotFoundException;
import org.apache.kafka.common.errors.GroupNotEmptyException;
import org.apache.kafka.common.errors.InvalidConfigurationException;
import org.apache.kafka.common.errors.InvalidPartitionsException;
import org.apache.kafka.common.errors.InvalidReplicationFactorException;
import org.apache.kafka.common.errors.InvalidRequestException;
import org.apache.kafka.common.errors.InvalidTopicException;
import org.apache.kafka.common.errors.PolicyViolationException;
import org.apache.kafka.common.errors.RecordTooLargeException;
import org.apache.kafka.common.errors.TimeoutException;
import org.apache.kafka.common.errors.TopicExistsException;
import org.apache.kafka.common.errors.UnknownMemberIdException;
import org.apache.kafka.common.errors.UnknownTopicOrPartitionException;

/** Reports Kafka client errors as problem+json. */
@ApplicationScoped
public class KafkaProblems implements ProblemTranslator {
  @Override
  public Optional<StackEmuProblem> translate(Throwable error) {
    var cause = error;
    while ((cause instanceof ExecutionException || cause instanceof CompletionException)
        && cause.getCause() != null) cause = cause.getCause();
    return switch (cause) {
      case UnknownTopicOrPartitionException e -> problem("not-found", 404, e);
      case GroupIdNotFoundException e -> problem("not-found", 404, e);
      case TopicExistsException e -> problem("conflict", 409, e);
      case GroupNotEmptyException _ -> groupBusy();
      case UnknownMemberIdException _ -> groupBusy();
      case InvalidTopicException e -> problem("invalid-request", 400, e);
      case InvalidPartitionsException e -> problem("invalid-request", 400, e);
      case InvalidReplicationFactorException e -> problem("invalid-request", 400, e);
      case InvalidConfigurationException e -> problem("invalid-request", 400, e);
      case InvalidRequestException e -> problem("invalid-request", 400, e);
      case PolicyViolationException e -> problem("invalid-request", 400, e);
      case RecordTooLargeException e -> problem("invalid-request", 400, e);
      case TimeoutException e ->
          Optional.of(
              new StackEmuProblem(
                  "service-unreachable", 503, "Kafka did not answer in time: " + e.getMessage()));
      case KafkaException e ->
          Optional.of(
              new StackEmuProblem("service-error", 502, "Kafka request failed: " + e.getMessage()));
      default -> Optional.empty();
    };
  }

  private static Optional<StackEmuProblem> problem(String kind, int status, Throwable e) {
    return Optional.of(new StackEmuProblem(kind, status, e.getMessage()));
  }

  private static Optional<StackEmuProblem> groupBusy() {
    return Optional.of(
        new StackEmuProblem(
            "conflict", 409, "Stop the group's consumers before resetting its offsets"));
  }
}
