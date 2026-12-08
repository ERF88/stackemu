package io.github.erf88.stackemu.app.api;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.smallrye.mutiny.helpers.test.AssertSubscriber;
import org.junit.jupiter.api.Test;

class EventStreamTest {
  @Test
  void aSlowSubscriberSurvivesABurst() {
    var stream = new EventStream();
    var subscriber = stream.events().subscribe().withSubscriber(AssertSubscriber.create(1));

    for (var i = 0; i < 100; i++)
      stream.publish(new PlatformEvent.ImagePullProgress("alpha", "image", i));
    subscriber.request(1000);

    assertThat(subscriber.getFailure()).isNull();
    assertThat(subscriber.getItems()).hasSize(100);
  }
}
