package io.github.erf88.stackemu.services.aws.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import java.net.ConnectException;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import software.amazon.awssdk.awscore.exception.AwsErrorDetails;
import software.amazon.awssdk.awscore.exception.AwsServiceException;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.s3.model.S3Exception;

class AwsProblemsTest {
  private final AwsProblems problems = new AwsProblems();

  @ParameterizedTest
  @ValueSource(
      strings = {
        "NoSuchBucket",
        "NoSuchKey",
        "AWS.SimpleQueueService.NonExistentQueue",
        "QueueDoesNotExist",
        "ResourceNotFoundException",
        "NotFound"
      })
  void missingResourcesAreNotFound(String code) {
    assertProblem(error(code, 400), "not-found", 404);
  }

  @Test
  void anyStatus404IsNotFound() {
    assertProblem(error(null, 404), "not-found", 404);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "BucketAlreadyOwnedByYou",
        "BucketAlreadyExists",
        "BucketNotEmpty",
        "QueueAlreadyExists",
        "ResourceInUseException"
      })
  void clashesAreConflicts(String code) {
    assertProblem(error(code, 400), "conflict", 409);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "ValidationException",
        "InvalidParameterValue",
        "InvalidAttributeValue",
        "MissingParameter",
        "InvalidBucketName"
      })
  void refusedInputIsInvalidRequest(String code) {
    assertProblem(error(code, 400), "invalid-request", 400);
  }

  @Test
  void otherServiceErrorsAreServiceErrorsWithTheSdkMessage() {
    var problem = assertProblem(error("InternalError", 500), "service-error", 502);

    assertThat(problem.getMessage()).isEqualTo("InternalError says no");
  }

  @Test
  void connectionErrorsAreServiceUnreachable() {
    assertProblem(
        SdkClientException.builder()
            .message("Unable to execute HTTP request")
            .cause(new ConnectException("Connection refused"))
            .build(),
        "service-unreachable",
        503);
  }

  @Test
  void otherClientErrorsAreFailedRequests() {
    var problem =
        assertProblem(
            SdkClientException.builder().message("Unable to marshall request").build(),
            "service-error",
            502);

    assertThat(problem.getMessage()).isEqualTo("AWS request failed: Unable to marshall request");
  }

  @Test
  void otherErrorsAreLeftToTheCaller() {
    assertThat(problems.translate(new IllegalStateException("boom"))).isEmpty();
  }

  private StackEmuProblem assertProblem(Throwable error, String kind, int status) {
    Optional<StackEmuProblem> problem = problems.translate(error);

    assertThat(problem).isPresent();
    assertThat(problem.get().kind()).isEqualTo(kind);
    assertThat(problem.get().status()).isEqualTo(status);
    return problem.get();
  }

  private static AwsServiceException error(String code, int status) {
    return S3Exception.builder()
        .awsErrorDetails(
            AwsErrorDetails.builder().errorCode(code).errorMessage(code + " says no").build())
        .statusCode(status)
        .build();
  }
}
