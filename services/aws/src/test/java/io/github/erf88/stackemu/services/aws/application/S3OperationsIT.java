package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.services.aws.MiniStack;
import io.github.erf88.stackemu.services.aws.domain.Bucket;
import io.github.erf88.stackemu.services.aws.domain.ObjectSummary;
import java.io.ByteArrayInputStream;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class S3OperationsIT {
  private static GenericContainer<?> container;
  private static AwsClients aws;
  private static S3Operations s3;

  @BeforeAll
  static void start() {
    container = MiniStack.start();
    aws = AwsClients.connect(MiniStack.endpoint(container));
    s3 = new S3Operations(aws.s3());
  }

  @AfterAll
  static void stop() {
    aws.close();
    container.stop();
  }

  @Test
  void bucketLifecycle() {
    var created = s3.createBucket("lifecycle");
    assertThat(created.name()).isEqualTo("lifecycle");
    assertThat(s3.buckets()).extracting(Bucket::name).contains("lifecycle");

    put("lifecycle", "kept.txt", "x");
    assertThatThrownBy(() -> s3.deleteBucket("lifecycle"))
        .isInstanceOfSatisfying(
            S3Exception.class,
            e -> assertThat(e.awsErrorDetails().errorCode()).isEqualTo("BucketNotEmpty"));

    s3.delete("lifecycle", "kept.txt");
    s3.deleteBucket("lifecycle");
    assertThat(s3.buckets()).extracting(Bucket::name).doesNotContain("lifecycle");
  }

  @Test
  void listsByPrefixWithFolders() {
    s3.createBucket("folders");
    put("folders", "a.txt", "a");
    put("folders", "docs/b.txt", "b");
    put("folders", "docs/c/d.txt", "d");

    var root = s3.list("folders", "", null);
    assertThat(root.prefixes()).containsExactly("docs/");
    assertThat(root.objects()).extracting(ObjectSummary::key).containsExactly("a.txt");
    assertThat(root.nextToken()).isNull();

    var docs = s3.list("folders", "docs/", null);
    assertThat(docs.prefixes()).containsExactly("docs/c/");
    assertThat(docs.objects()).extracting(ObjectSummary::key).containsExactly("docs/b.txt");
  }

  @Test
  void keysWithSpecialCharactersRoundTrip() throws Exception {
    var key = "reports/2026 Q4 ünï+%?#.txt";
    s3.createBucket("special");
    put("special", key, "hello");

    assertThat(s3.list("special", "reports/", null).objects())
        .extracting(ObjectSummary::key)
        .containsExactly(key);
    assertThat(s3.details("special", key).key()).isEqualTo(key);
    try (var content = s3.open("special", key)) {
      assertThat(content.readAllBytes()).isEqualTo("hello".getBytes());
    }
    s3.delete("special", key);
    assertThat(s3.list("special", "", null).prefixes()).isEmpty();
    assertThatThrownBy(() -> s3.details("special", key)).isInstanceOf(SdkException.class);
  }

  @Test
  void detailsCarryContentTypeAndUserMetadata() {
    s3.createBucket("details");
    aws.s3()
        .putObject(
            PutObjectRequest.builder()
                .bucket("details")
                .key("page.html")
                .contentType("text/html")
                .metadata(Map.of("owner", "ana"))
                .build(),
            software.amazon.awssdk.core.sync.RequestBody.fromString("<p>hi</p>"));

    var details = s3.details("details", "page.html");
    assertThat(details.size()).isEqualTo(9);
    assertThat(details.contentType()).isEqualTo("text/html");
    assertThat(details.metadata()).containsEntry("owner", "ana");
    assertThat(details.etag()).isNotBlank();
    assertThat(details.lastModified()).isNotNull();
  }

  private static void put(String bucket, String key, String text) {
    var bytes = text.getBytes();
    s3.put(bucket, key, "text/plain", bytes.length, new ByteArrayInputStream(bytes));
  }
}
