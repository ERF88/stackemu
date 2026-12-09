package io.github.erf88.stackemu.services.aws.adapter.rest;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.ws.rs.core.HttpHeaders;
import java.io.ByteArrayInputStream;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.http.AbortableInputStream;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

class S3ResourceTest {
  private static ResponseInputStream<GetObjectResponse> object(String contentType) {
    return new ResponseInputStream<>(
        GetObjectResponse.builder().contentType(contentType).contentLength(2L).build(),
        AbortableInputStream.create(new ByteArrayInputStream("ok".getBytes())));
  }

  @Test
  void contentResponseIsSandboxed() {
    var response = S3Resource.contentResponse(object("image/svg+xml"), "icons/logo.svg", false);

    assertThat(response.getHeaderString("Content-Security-Policy")).isEqualTo("sandbox");
    assertThat(response.getHeaderString("X-Content-Type-Options")).isEqualTo("nosniff");
    assertThat(response.getMediaType()).hasToString("image/svg+xml");
    assertThat(response.getHeaderString(HttpHeaders.CONTENT_DISPOSITION)).isNull();
  }

  @Test
  void malformedStoredContentTypeFallsBackToOctetStream() {
    var response = S3Resource.contentResponse(object("not a type"), "odd.bin", false);

    assertThat(response.getMediaType()).hasToString("application/octet-stream");
    assertThat(response.getHeaderString("Content-Security-Policy")).isEqualTo("sandbox");
  }

  @Test
  void downloadNamesTheLastPathSegmentPercentEncoded() {
    var response =
        S3Resource.contentResponse(object("text/plain"), "reports/2026 Q4 ünï+%.txt", true);

    assertThat(response.getHeaderString(HttpHeaders.CONTENT_DISPOSITION))
        .isEqualTo("attachment; filename*=UTF-8''2026%20Q4%20%C3%BCn%C3%AF%2B%25.txt");
    assertThat(response.getHeaderString("Content-Security-Policy")).isEqualTo("sandbox");
  }

  @Test
  void downloadOfAKeyEndingInSlashUsesItsLastNamedSegment() {
    assertThat(
            S3Resource.contentResponse(object("text/plain"), "reports/q4/", true)
                .getHeaderString(HttpHeaders.CONTENT_DISPOSITION))
        .isEqualTo("attachment; filename*=UTF-8''q4");
    assertThat(
            S3Resource.contentResponse(object("text/plain"), "/", true)
                .getHeaderString(HttpHeaders.CONTENT_DISPOSITION))
        .isEqualTo("attachment; filename*=UTF-8''download");
  }
}
