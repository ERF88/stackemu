package io.github.erf88.stackemu.services.aws.adapter.rest;

import io.github.erf88.stackemu.services.aws.domain.Bucket;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import java.util.List;

/** S3 in the AWS console. */
@Path("/v1/services/aws/s3")
@Produces(MediaType.APPLICATION_JSON)
public class S3Resource {
  private final CurrentAws aws;

  public S3Resource(CurrentAws aws) {
    this.aws = aws;
  }

  @GET
  @Path("buckets")
  public List<Bucket> buckets() {
    return aws.clients().s3().listBuckets().buckets().stream()
        .map(bucket -> new Bucket(bucket.name(), bucket.creationDate()))
        .toList();
  }
}
