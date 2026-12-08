package io.github.erf88.stackemu.services.aws.application;

import io.github.erf88.stackemu.services.aws.domain.Bucket;
import io.github.erf88.stackemu.services.aws.domain.ObjectDetails;
import io.github.erf88.stackemu.services.aws.domain.ObjectListing;
import io.github.erf88.stackemu.services.aws.domain.ObjectSummary;
import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CommonPrefix;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;

/** What the console does with S3; SDK errors are left to the REST layer's translator. */
public class S3Operations {
  private static final int PAGE_SIZE = 200;

  private final S3Client s3;

  public S3Operations(S3Client s3) {
    this.s3 = s3;
  }

  public List<Bucket> buckets() {
    return s3.listBuckets().buckets().stream()
        .map(bucket -> new Bucket(bucket.name(), bucket.creationDate()))
        .toList();
  }

  public Bucket createBucket(String name) {
    s3.createBucket(request -> request.bucket(name));
    return new Bucket(name, Instant.now());
  }

  public void deleteBucket(String name) {
    s3.deleteBucket(request -> request.bucket(name));
  }

  /** One page of the folder under {@code prefix}; pass the previous page's token for the next. */
  public ObjectListing list(String bucket, String prefix, String token) {
    var page =
        s3.listObjectsV2(
            request ->
                request
                    .bucket(bucket)
                    .prefix(prefix == null || prefix.isEmpty() ? null : prefix)
                    .delimiter("/")
                    .maxKeys(PAGE_SIZE)
                    .continuationToken(token == null || token.isEmpty() ? null : token));
    return new ObjectListing(
        page.commonPrefixes().stream().map(CommonPrefix::prefix).toList(),
        page.contents().stream()
            .map(
                object ->
                    new ObjectSummary(
                        object.key(), object.size(), object.lastModified(), object.eTag()))
            .toList(),
        page.nextContinuationToken());
  }

  public void put(String bucket, String key, String contentType, long length, InputStream body) {
    s3.putObject(
        request -> request.bucket(bucket).key(key).contentType(contentType),
        RequestBody.fromInputStream(body, length));
  }

  public ObjectDetails details(String bucket, String key) {
    var head = s3.headObject(request -> request.bucket(bucket).key(key));
    return new ObjectDetails(
        key,
        head.contentLength(),
        head.contentType(),
        head.lastModified(),
        head.eTag(),
        head.metadata());
  }

  /** The object's bytes; the caller closes the stream. */
  public ResponseInputStream<GetObjectResponse> open(String bucket, String key) {
    return s3.getObject(request -> request.bucket(bucket).key(key));
  }

  public void delete(String bucket, String key) {
    s3.deleteObject(request -> request.bucket(bucket).key(key));
  }
}
