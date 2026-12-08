package io.github.erf88.stackemu.services.aws.domain;

import java.util.List;

/** The {@code services.aws} section of stackemu.yaml: the resources to create at start. */
public record AwsSettings(S3 s3, Sqs sqs, Sns sns, Dynamodb dynamodb) {
  public AwsSettings {
    s3 = s3 == null ? new S3(null) : s3;
    sqs = sqs == null ? new Sqs(null) : sqs;
    sns = sns == null ? new Sns(null) : sns;
    dynamodb = dynamodb == null ? new Dynamodb(null) : dynamodb;
  }

  public record S3(List<String> buckets) {
    public S3 {
      buckets = buckets == null ? List.of() : List.copyOf(buckets);
    }
  }

  public record Sqs(List<QueueDecl> queues) {
    public Sqs {
      queues = queues == null ? List.of() : List.copyOf(queues);
    }
  }

  public record QueueDecl(String name, boolean fifo) {}

  public record Sns(List<TopicDecl> topics) {
    public Sns {
      topics = topics == null ? List.of() : List.copyOf(topics);
    }
  }

  public record TopicDecl(String name, List<SubscriptionDecl> subscriptions) {
    public TopicDecl {
      subscriptions = subscriptions == null ? List.of() : List.copyOf(subscriptions);
    }
  }

  public record SubscriptionDecl(String queue) {}

  public record Dynamodb(List<TableDecl> tables) {
    public Dynamodb {
      tables = tables == null ? List.of() : List.copyOf(tables);
    }
  }

  public record TableDecl(String name, KeyAttribute partitionKey, KeyAttribute sortKey) {}
}
