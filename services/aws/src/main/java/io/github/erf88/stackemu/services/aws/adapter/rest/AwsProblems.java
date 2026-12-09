package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.core.problem.ProblemTranslator;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import jakarta.enterprise.context.ApplicationScoped;
import java.io.IOException;
import java.util.Optional;
import java.util.Set;
import software.amazon.awssdk.awscore.exception.AwsServiceException;
import software.amazon.awssdk.core.exception.SdkClientException;

/** Reports AWS SDK errors as problem+json. */
@ApplicationScoped
public class AwsProblems implements ProblemTranslator {
  private static final Set<String> NOT_FOUND =
      Set.of(
          "NoSuchBucket",
          "NoSuchKey",
          "AWS.SimpleQueueService.NonExistentQueue",
          "QueueDoesNotExist",
          "ResourceNotFoundException",
          "NotFound");
  private static final Set<String> CONFLICT =
      Set.of(
          "BucketAlreadyOwnedByYou",
          "BucketAlreadyExists",
          "BucketNotEmpty",
          "QueueAlreadyExists",
          "ResourceInUseException");
  private static final Set<String> INVALID =
      Set.of(
          "ValidationException",
          "InvalidParameter",
          "InvalidParameterValue",
          "InvalidAttributeValue",
          "MissingParameter",
          "InvalidBucketName");

  @Override
  public Optional<StackEmuProblem> translate(Throwable error) {
    return switch (error) {
      case AwsServiceException e -> Optional.of(service(e));
      case SdkClientException e ->
          Optional.of(
              causedByIo(e)
                  ? new StackEmuProblem(
                      "service-unreachable", 503, "AWS cannot be reached: " + e.getMessage())
                  : new StackEmuProblem(
                      "service-error", 502, "AWS request failed: " + e.getMessage()));
      default -> Optional.empty();
    };
  }

  private static boolean causedByIo(Throwable error) {
    for (var cause = error.getCause(); cause != null; cause = cause.getCause())
      if (cause instanceof IOException) return true;
    return false;
  }

  private static StackEmuProblem service(AwsServiceException e) {
    var details = e.awsErrorDetails();
    var code = details == null || details.errorCode() == null ? "" : details.errorCode();
    var detail =
        details == null || details.errorMessage() == null ? e.getMessage() : details.errorMessage();
    if (NOT_FOUND.contains(code) || e.statusCode() == 404)
      return new StackEmuProblem("not-found", 404, detail);
    if (CONFLICT.contains(code)) return new StackEmuProblem("conflict", 409, detail);
    if (INVALID.contains(code)) return new StackEmuProblem("invalid-request", 400, detail);
    return new StackEmuProblem("service-error", 502, detail);
  }
}
