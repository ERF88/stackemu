package io.github.erf88.stackemu.services.aws.application;

import java.net.URI;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.awscore.client.builder.AwsClientBuilder;
import software.amazon.awssdk.core.client.builder.SdkSyncClientBuilder;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.sns.SnsClient;
import software.amazon.awssdk.services.sqs.SqsClient;

/** SDK clients for one MiniStack endpoint; closing them releases their connections. */
public record AwsClients(S3Client s3, SqsClient sqs, SnsClient sns, DynamoDbClient dynamo)
    implements AutoCloseable {
  public static AwsClients connect(URI endpoint) {
    return new AwsClients(
        build(S3Client.builder().forcePathStyle(true), endpoint),
        build(SqsClient.builder(), endpoint),
        build(SnsClient.builder(), endpoint),
        build(DynamoDbClient.builder(), endpoint));
  }

  private static <B extends AwsClientBuilder<B, C> & SdkSyncClientBuilder<B, C>, C> C build(
      B builder, URI endpoint) {
    return builder
        .endpointOverride(endpoint)
        .region(Region.of(AwsModule.REGION))
        .credentialsProvider(
            StaticCredentialsProvider.create(
                AwsBasicCredentials.create(AwsModule.ACCESS_KEY, AwsModule.SECRET_KEY)))
        .httpClientBuilder(UrlConnectionHttpClient.builder())
        .build();
  }

  @Override
  public void close() {
    s3.close();
    sqs.close();
    sns.close();
    dynamo.close();
  }
}
