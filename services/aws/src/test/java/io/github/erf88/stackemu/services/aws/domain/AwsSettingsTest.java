package io.github.erf88.stackemu.services.aws.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class AwsSettingsTest {
  @Test
  void missingSectionsAndListsAreEmpty() {
    var settings = new AwsSettings(null, new AwsSettings.Sqs(null), null, null);

    assertThat(settings.s3().buckets()).isEmpty();
    assertThat(settings.sqs().queues()).isEmpty();
    assertThat(settings.sns().topics()).isEmpty();
    assertThat(settings.dynamodb().tables()).isEmpty();
  }

  @Test
  void fifoIsDecidedByTheName() {
    assertThat(Queue.isFifo("orders.fifo")).isTrue();
    assertThat(Queue.isFifo("orders")).isFalse();
  }
}
